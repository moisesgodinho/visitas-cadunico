/**
 * Leitura de planilhas .xlsx linha a linha, sem bibliotecas: o arquivo (um .zip) é aberto com o
 * DecompressionStream nativo do navegador e a primeira aba é lida em partes, sem montar a planilha inteira na
 * memória. Serve para arquivos grandes, como as extrações do CECAD (milhares de linhas e centenas de colunas),
 * que o exceljs só abre ocupando centenas de MB.
 *
 * Os valores saem como estão no arquivo: números como número (datas do Excel também, como número de série),
 * textos como texto. Fórmulas valem pelo último resultado gravado.
 */

export type ValorCelula = string | number | boolean | null;

export class ErroPlanilha extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'ErroPlanilha';
  }
}

type Bytes = Uint8Array<ArrayBuffer>;

interface EntradaZip {
  metodo: number;
  inicio: number;
  tamanho: number;
}

const ARQUIVO_INVALIDO = 'O arquivo não é uma planilha .xlsx válida.';

/** Lê o diretório central do .zip: nome de cada arquivo interno e onde estão os dados dele. */
function lerEntradasZip(bytes: Bytes): Map<string, EntradaZip> {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // O registro de fim do diretório central fica nos últimos 22 bytes (mais um comentário de até 64 KB).
  let fim = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xffff); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      fim = i;
      break;
    }
  }
  if (fim < 0) throw new ErroPlanilha(ARQUIVO_INVALIDO);
  const total = dv.getUint16(fim + 10, true);
  let p = dv.getUint32(fim + 16, true);
  if (total === 0xffff || p === 0xffffffff) throw new ErroPlanilha('Planilha grande demais para ser lida aqui.');

  const nomes = new TextDecoder();
  const entradas = new Map<string, EntradaZip>();
  for (let n = 0; n < total; n++) {
    if (p + 46 > bytes.length || dv.getUint32(p, true) !== 0x02014b50) throw new ErroPlanilha(ARQUIVO_INVALIDO);
    const metodo = dv.getUint16(p + 10, true);
    const tamanho = dv.getUint32(p + 20, true);
    const tamNome = dv.getUint16(p + 28, true);
    const tamExtra = dv.getUint16(p + 30, true);
    const tamComentario = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const nome = nomes.decode(bytes.subarray(p + 46, p + 46 + tamNome)).replace(/\\/g, '/').replace(/^\//, '');
    if (local + 30 > bytes.length || dv.getUint32(local, true) !== 0x04034b50) throw new ErroPlanilha(ARQUIVO_INVALIDO);
    const inicio = local + 30 + dv.getUint16(local + 26, true) + dv.getUint16(local + 28, true);
    if (inicio + tamanho > bytes.length) throw new ErroPlanilha(ARQUIVO_INVALIDO);
    entradas.set(nome, { metodo, inicio, tamanho });
    p += 46 + tamNome + tamExtra + tamComentario;
  }
  return entradas;
}

/** Conteúdo de um arquivo interno do .zip, em partes de texto à medida que é descompactado. */
async function* textoDaEntrada(bytes: Bytes, e: EntradaZip): AsyncGenerator<string> {
  const dados = bytes.subarray(e.inicio, e.inicio + e.tamanho);
  if (e.metodo === 0) {
    yield new TextDecoder().decode(dados);
    return;
  }
  if (e.metodo !== 8) throw new ErroPlanilha('A planilha usa uma compressão que não é suportada.');
  const leitor = new Blob([dados])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'))
    .pipeThrough(new TextDecoderStream())
    .getReader();
  try {
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) return;
      yield value;
    }
  } catch (erro) {
    if (erro instanceof ErroPlanilha) throw erro;
    throw new ErroPlanilha(ARQUIVO_INVALIDO);
  } finally {
    leitor.releaseLock();
  }
}

async function textoCompleto(partes: AsyncIterable<string>): Promise<string> {
  let texto = '';
  for await (const parte of partes) texto += parte;
  return texto;
}

/** Cada elemento `<tag ...>...</tag>` (ou `<tag .../>`) do texto, sem juntar o arquivo inteiro na memória. */
async function* elementos(partes: AsyncIterable<string>, tag: string): AsyncGenerator<string> {
  const abre = `<${tag}`;
  const fecha = `</${tag}>`;
  let buffer = '';
  for await (const parte of partes) {
    buffer += parte;
    let pos = 0;
    for (;;) {
      const inicio = buffer.indexOf(abre, pos);
      if (inicio < 0) {
        // Guarda o finalzinho: pode ser o começo de um "<row" cortado entre duas partes.
        pos = Math.max(pos, buffer.length - abre.length + 1);
        break;
      }
      const seguinte = buffer.charAt(inicio + abre.length);
      if (!seguinte) {
        pos = inicio;
        break;
      }
      if (!/[\s>/]/.test(seguinte)) {
        // Outra tag que começa igual (ex.: <rowBreaks>).
        pos = inicio + abre.length;
        continue;
      }
      const fimTag = buffer.indexOf('>', inicio);
      if (fimTag < 0) {
        pos = inicio;
        break;
      }
      if (buffer.charAt(fimTag - 1) === '/') {
        yield buffer.slice(inicio, fimTag + 1);
        pos = fimTag + 1;
        continue;
      }
      const fim = buffer.indexOf(fecha, fimTag);
      if (fim < 0) {
        pos = inicio;
        break;
      }
      yield buffer.slice(inicio, fim + fecha.length);
      pos = fim + fecha.length;
    }
    buffer = buffer.slice(pos);
  }
}

const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodificarXml(s: string): string {
  const semEntidades = s.includes('&')
    ? s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, e: string) => {
        if (e.charAt(0) !== '#') return ENTIDADES[e];
        const codigo = e.charAt(1) === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return codigo > 0 && codigo <= 0x10ffff ? String.fromCodePoint(codigo) : '';
      })
    : s;
  // O Excel grava caracteres de controle como _x000D_.
  return semEntidades.includes('_x')
    ? semEntidades.replace(/_x([0-9A-Fa-f]{4})_/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))
    : semEntidades;
}

/** Texto de um <si> ou <is>: junta os trechos <t>, sem a transcrição fonética (<rPh>). */
function textoRico(xml: string): string {
  let texto = '';
  for (const m of xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) texto += m[1];
  return decodificarXml(texto);
}

function atributo(tag: string, nome: string): string | undefined {
  return new RegExp(`\\s${nome}="([^"]*)"`).exec(tag)?.[1];
}

/** Coluna "AB" → índice 27 (base 0). */
function indiceColuna(letras: string): number {
  let n = 0;
  for (const c of letras) n = n * 26 + (c.charCodeAt(0) - 64);
  return n - 1;
}

/** Caminho da primeira aba, conforme a pasta de trabalho (com alternativa para arquivos sem os índices). */
async function caminhoPrimeiraAba(bytes: Bytes, entradas: Map<string, EntradaZip>): Promise<string> {
  const livro = entradas.get('xl/workbook.xml');
  const relacoes = entradas.get('xl/_rels/workbook.xml.rels');
  if (livro && relacoes) {
    const primeira = /<sheet\b[^>]*>/.exec(await textoCompleto(textoDaEntrada(bytes, livro)))?.[0];
    const id = primeira && atributo(primeira, 'r:id');
    if (id) {
      for (const m of (await textoCompleto(textoDaEntrada(bytes, relacoes))).matchAll(/<Relationship\b[^>]*>/g)) {
        if (atributo(m[0], 'Id') !== id) continue;
        const alvo = atributo(m[0], 'Target') ?? '';
        const caminho = alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo}`;
        if (entradas.has(caminho)) return caminho;
      }
    }
  }
  const abas = [...entradas.keys()].filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort();
  if (abas.length === 0) throw new ErroPlanilha('A planilha não tem nenhuma aba.');
  return abas[0];
}

async function lerCompartilhados(bytes: Bytes, entradas: Map<string, EntradaZip>): Promise<string[]> {
  const entrada = entradas.get('xl/sharedStrings.xml');
  if (!entrada) return [];
  const lista: string[] = [];
  for await (const si of elementos(textoDaEntrada(bytes, entrada), 'si')) lista.push(textoRico(si));
  return lista;
}

const RE_CELULA = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;

function lerLinha(xml: string, compartilhados: string[]): ValorCelula[] {
  const valores: ValorCelula[] = [];
  let proxima = 0;
  for (const m of xml.matchAll(RE_CELULA)) {
    const atributos = m[1];
    const conteudo = m[2] ?? '';
    const ref = /\sr="([A-Z]+)\d*"/.exec(atributos)?.[1];
    const coluna = ref ? indiceColuna(ref) : proxima;
    proxima = coluna + 1;
    const tipo = atributo(atributos, 't') ?? 'n';
    const v = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(conteudo)?.[1];
    let valor: ValorCelula = null;
    if (tipo === 's') valor = v === undefined ? null : (compartilhados[Number(v)] ?? null);
    else if (tipo === 'inlineStr') valor = textoRico(conteudo);
    else if (tipo === 'str' || tipo === 'd') valor = v === undefined ? null : decodificarXml(v);
    else if (tipo === 'b') valor = v === '1';
    else if (tipo !== 'e' && v !== undefined && v.trim() !== '') {
      const n = Number(v);
      valor = Number.isFinite(n) ? n : decodificarXml(v);
    }
    while (valores.length < coluna) valores.push(null);
    valores[coluna] = valor;
  }
  return valores;
}

/** Linhas da primeira aba da planilha, na ordem, cada uma com os valores por coluna (vazias como null). */
export async function* linhasXlsx(arquivo: Blob): AsyncGenerator<ValorCelula[]> {
  const bytes: Bytes = new Uint8Array(await arquivo.arrayBuffer());
  const entradas = lerEntradasZip(bytes);
  const compartilhados = await lerCompartilhados(bytes, entradas);
  const aba = entradas.get(await caminhoPrimeiraAba(bytes, entradas))!;
  for await (const linha of elementos(textoDaEntrada(bytes, aba), 'row')) {
    yield lerLinha(linha, compartilhados);
  }
}
