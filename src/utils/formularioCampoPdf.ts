import type { PDFDocument, PDFEmbeddedPage, PDFFont, PDFPage } from 'pdf-lib';
import urlModelo from '../assets/anexo-ii-formulario-campo.pdf?url';
import type { Configuracao, MotivoCadastroDomicilio, VisitaPriorizada } from '../types';
import { formatarCep } from './cep';
import { formatarCPF } from './cpf';
import { hojeISO } from './date';
import { slugArquivo } from './exportarExcel';
import { sugerirFormulario } from './formularioCampo';
import { abrirAbaParaPdf, mostrarPdf } from './pdfComum';
import { descreverTelefones, formatarTelefone } from './telefone';
import { logradouro } from './endereco';

type BibliotecaPdf = typeof import('pdf-lib');

/**
 * Formulário de Campo impresso sobre o modelo oficial: as páginas 15 e 16 do PDF "Anexos da IN SAGICAD/MDS
 * nº 23/2026" (Anexo II, Modelo de Formulário de Campo), guardadas em src/assets. O sistema só escreve por
 * cima os dados já conhecidos: item 1 (família), item 2 (sugerido pelo motivo da solicitação) e item 7
 * (entrevistador padrão das Configurações). Duas páginas A4 por família (frente e verso).
 *
 * Os espaçamentos foram igualados a pedido da equipe (ver AJUSTES): no oficial a linha 1.1 é mais alta que as
 * demais do item 1 e há um espaço dobrado antes do 3.2.2 e do 3.2.3. O resto do desenho é o do MDS.
 *
 * Se o MDS publicar outra versão do Anexo II, troque o arquivo do modelo e confira as medidas abaixo.
 * Todas as medidas são do modelo original, em pontos, com a origem no canto inferior esquerdo da página.
 */

type Folha = 0 | 1;

interface Posicao {
  /** 0 = frente, 1 = verso. */
  folha: Folha;
  x: number;
  /** Linha de base do texto impresso no modelo (o valor é escrito na mesma linha do rótulo). */
  base: number;
}

/** Campo de texto: além da posição, os limites de cima e de baixo da linha da tabela. */
interface PosicaoTexto extends Posicao {
  topo: number;
  fundo: number;
}

/**
 * Ajuste de espaço numa altura `y` do modelo, sempre em área vazia (entre bordas e textos):
 * - altura negativa retira a faixa de `y` até `y - altura`, e o que está abaixo sobe;
 * - altura positiva abre espaço em `y` repetindo a faixa vazia logo abaixo, e o que está abaixo desce.
 * Nenhuma letra ou borda horizontal é cortada; as bordas verticais só encolhem ou esticam.
 */
export interface Ajuste {
  y: number;
  altura: number;
}

/**
 * Ajustes para igualar os espaçamentos:
 * - Linhas 1.1 a 1.8: todas com 15,24 pt de altura (a da maioria das linhas no oficial), com o texto a
 *   3,12 pt da borda de baixo (3,00 nas linhas 1.4 e 1.5, como no oficial).
 * - Item 3: a mesma distância (27,78 pt) entre todos os itens.
 */
export const AJUSTES: Record<Folha, Ajuste[]> = {
  0: [
    { y: 715.6, altura: -3.72 }, // 1.1: sobra abaixo do texto
    { y: 684.4, altura: -0.72 }, // 1.3
    { y: 650.9, altura: -0.12 }, // 1.6: acima do texto (abaixo dele não há folga)
    { y: 624.6, altura: 0.48 }, // 1.7
    { y: 609.9, altura: 0.48 }, // 1.8
    { y: 250.0, altura: -27.81 }, // espaço dobrado antes do 3.2.2
    { y: 110.0, altura: -27.92 }, // espaço dobrado antes do 3.2.3
  ],
  1: [],
};

/** Onde um ponto do modelo original fica na folha impressa, depois dos ajustes acima dele. */
export function ajustarY(folha: Folha, y: number): number {
  return AJUSTES[folha].reduce((novoY, a) => (a.y > y ? novoY - a.altura : novoY), y);
}

/**
 * Faixas do modelo (de cima para baixo) que, uma encostada na outra, formam a folha impressa: os
 * ajustes negativos ficam de fora e os positivos repetem a faixa vazia abaixo deles.
 */
function faixasDaFolha(alturaFolha: number, ajustes: Ajuste[]): { de: number; ate: number }[] {
  const faixas: { de: number; ate: number }[] = [];
  let topo = alturaFolha;
  for (const a of [...ajustes].sort((p, q) => q.y - p.y)) {
    if (a.altura < 0) {
      faixas.push({ de: a.y - a.altura, ate: topo });
    } else {
      faixas.push({ de: a.y, ate: topo }, { de: a.y - a.altura, ate: a.y });
    }
    topo = a.y;
  }
  faixas.push({ de: 0, ate: topo });
  return faixas;
}

function marcaNoPapel(p: Posicao): Posicao {
  return { ...p, base: ajustarY(p.folha, p.base) };
}

function textoNoPapel(p: PosicaoTexto): PosicaoTexto {
  return { ...p, base: ajustarY(p.folha, p.base), topo: ajustarY(p.folha, p.topo), fundo: ajustarY(p.folha, p.fundo) };
}

/** Fim útil das células da tabela (a borda direita fica em 558,5). */
const FIM_CELULA = 553;
/** Espessura das bordas horizontais da tabela. */
const BORDA = 0.96;
/** Distância entre o fim do rótulo impresso e o começo do dado escrito, igual em todos os campos. */
const ESPACO_APOS_ROTULO = 5;

/**
 * Campo escrito logo depois do rótulo. `fimRotulo` é onde termina o rótulo ("...(RUF):", "1.2 CPF DO RUF:");
 * `bordaCima` e `bordaBaixo`, as bordas horizontais da linha da tabela.
 */
function depoisDoRotulo(folha: Folha, fimRotulo: number, base: number, bordaCima: number, bordaBaixo: number): PosicaoTexto {
  return { folha, x: fimRotulo + ESPACO_APOS_ROTULO, base, topo: bordaCima, fundo: bordaBaixo + BORDA };
}

const CAMPOS = {
  nome: depoisDoRotulo(0, 392.39, 722.14, 733.3, 714.34),
  cpf: depoisDoRotulo(0, 131.1, 703.18, 714.34, 699.1),
  codigoFamiliar: depoisDoRotulo(0, 170.9, 687.94, 699.1, 683.14),
  endereco: depoisDoRotulo(0, 127.16, 671.86, 683.14, 667.9),
  complemento: depoisDoRotulo(0, 154.52, 656.62, 667.9, 652.66),
  cep: depoisDoRotulo(0, 85.27, 641.38, 652.66, 637.3),
  municipio: depoisDoRotulo(0, 145.02, 626.14, 637.3, 622.54),
  telefone: depoisDoRotulo(0, 123.82, 611.38, 622.54, 607.78),
  // "2.5 [] OUTRO(S). QUAL(IS)?": sem borda logo acima; o limite de cima é o espaço livre abaixo do 2.4.
  outroMotivo: depoisDoRotulo(0, 190.1, 428.93, 443, 425.33),
  entrevistadorNome: depoisDoRotulo(1, 98.5, 377.45, 388.61, 373.37),
  entrevistadorCpf: depoisDoRotulo(1, 84.55, 362.21, 373.37, 358.13),
  entrevistadorUnidade: depoisDoRotulo(1, 212.09, 346.97, 358.13, 342.89),
  entrevistadorTelefone: depoisDoRotulo(1, 218.69, 331.73, 342.89, 327.65),
  entrevistadorEmail: depoisDoRotulo(1, 200.12, 316.49, 327.65, 312.41),
} satisfies Record<string, PosicaoTexto>;

/** Centro de cada "[]" do item 2, onde vai o X. */
const MARCAS_ITEM_2: Record<MotivoCadastroDomicilio, Posicao> = {
  UNIPESSOAL: { folha: 0, x: 64.1, base: 553.87 },
  QUALIFICACAO: { folha: 0, x: 65.0, base: 526.15 },
  LOCOMOCAO: { folha: 0, x: 64.0, base: 484.51 },
  IRREGULARIDADE: { folha: 0, x: 64.0, base: 456.79 },
  OUTRO: { folha: 0, x: 64.0, base: 428.93 },
};

const TAMANHO_TEXTO = 10.5;
/** Menor letra numa linha só; abaixo disso o texto passa para duas linhas. */
const TAMANHO_UMA_LINHA = 8;
/** Menor letra em duas linhas; abaixo disso o fim do texto é cortado. */
const TAMANHO_MINIMO = 6;
/** Proporções da Helvetica: parte acima da base, abaixo dela e distância entre linhas. */
const ASCENDENTE = 0.72;
const DESCENDENTE = 0.21;
const ENTRELINHA = 1.05;

type CampoTexto = { tipo: 'texto'; posicao: PosicaoTexto; valor: string };
type CampoMarca = { tipo: 'marca'; posicao: Posicao };
export type Preenchimento = CampoTexto | CampoMarca;

/** O que é escrito no modelo para uma família. Separado do desenho para poder ser testado. */
export function montarPreenchimento(v: VisitaPriorizada, config: Configuracao): Preenchimento[] {
  const sugestao = sugerirFormulario(v, config.entrevistador);
  const r = config.entrevistador;
  const temEntrevistador = !!r.nome.trim();
  const endereco = [[logradouro(v), v.numero].filter((p) => p.trim()).join(', '), v.bairro].filter((p) => p.trim()).join(' - ');

  const campos: Preenchimento[] = [
    { tipo: 'texto', posicao: CAMPOS.nome, valor: v.nome },
    { tipo: 'texto', posicao: CAMPOS.cpf, valor: v.cpf ? formatarCPF(v.cpf) : '' },
    { tipo: 'texto', posicao: CAMPOS.codigoFamiliar, valor: v.codigoFamiliar ?? '' },
    { tipo: 'texto', posicao: CAMPOS.endereco, valor: endereco },
    { tipo: 'texto', posicao: CAMPOS.complemento, valor: v.complemento },
    { tipo: 'texto', posicao: CAMPOS.cep, valor: v.cep ? formatarCep(v.cep) : '' },
    { tipo: 'texto', posicao: CAMPOS.municipio, valor: config.municipio ?? '' },
    { tipo: 'texto', posicao: CAMPOS.telefone, valor: descreverTelefones(v.telefones) },
    ...sugestao.motivosDomicilio.map((m): CampoMarca => ({ tipo: 'marca', posicao: MARCAS_ITEM_2[m] })),
    { tipo: 'texto', posicao: CAMPOS.outroMotivo, valor: sugestao.outroMotivoDomicilio },
  ];
  if (temEntrevistador) {
    campos.push(
      { tipo: 'texto', posicao: CAMPOS.entrevistadorNome, valor: r.nome },
      { tipo: 'texto', posicao: CAMPOS.entrevistadorCpf, valor: r.cpf ? formatarCPF(r.cpf) : '' },
      { tipo: 'texto', posicao: CAMPOS.entrevistadorUnidade, valor: r.unidade },
      { tipo: 'texto', posicao: CAMPOS.entrevistadorTelefone, valor: r.telefone ? formatarTelefone(r.telefone) : '' },
      { tipo: 'texto', posicao: CAMPOS.entrevistadorEmail, valor: r.email },
    );
  }
  return campos.filter((c) => c.tipo === 'marca' || c.valor.trim());
}

/** Deixa só caracteres que a fonte padrão do PDF consegue escrever (as letras do português estão todas lá). */
function paraFonte(valor: string, fonte: PDFFont, suportados: Set<number>): string {
  const limpo = [...valor.normalize('NFC').replace(/\s+/g, ' ').trim()]
    .filter((c) => suportados.has(c.codePointAt(0) ?? 0))
    .join('');
  // Garante que nada vá quebrar a escrita (ex.: caractere de controle que passou pelo filtro).
  try {
    fonte.encodeText(limpo);
    return limpo;
  } catch {
    return limpo.replace(/[^\x20-\x7e\u00a0-\u00ff]/g, '');
  }
}

/** Quebra o texto em linhas que caibam na largura (palavra longa demais é partida no meio). */
function quebrarLinhas(texto: string, fonte: PDFFont, tamanho: number, largura: number): string[] {
  const cabe = (t: string) => fonte.widthOfTextAtSize(t, tamanho) <= largura;
  const linhas: string[] = [];
  let atual = '';
  for (const palavra of texto.split(' ')) {
    const junto = atual ? `${atual} ${palavra}` : palavra;
    if (cabe(junto)) {
      atual = junto;
      continue;
    }
    if (atual) linhas.push(atual);
    atual = '';
    let resto = palavra;
    while (!cabe(resto)) {
      let corte = resto.length - 1;
      while (corte > 1 && !cabe(resto.slice(0, corte))) corte--;
      linhas.push(resto.slice(0, corte));
      resto = resto.slice(corte);
    }
    atual = resto;
  }
  if (atual) linhas.push(atual);
  return linhas;
}

/**
 * Escreve o valor na linha do rótulo. Se não couber, diminui a letra; se ainda assim não couber, usa duas
 * linhas dentro da mesma célula da tabela; só em último caso corta o fim do texto.
 */
function escrever(pagina: PDFPage, fonte: PDFFont, suportados: Set<number>, valor: string, p: PosicaoTexto) {
  const texto = paraFonte(valor, fonte, suportados);
  if (!texto) return;
  const largura = FIM_CELULA - p.x;
  const desenhar = (linha: string, y: number, size: number) => pagina.drawText(linha, { x: p.x, y, size, font: fonte });

  for (let tamanho = TAMANHO_TEXTO; tamanho >= TAMANHO_UMA_LINHA; tamanho -= 0.25) {
    if (fonte.widthOfTextAtSize(texto, tamanho) <= largura) return desenhar(texto, p.base, tamanho);
  }

  // Duas linhas, centralizadas na altura da célula (descontando as bordas).
  const altura = p.topo - p.fundo - 1.5;
  const centro = (p.topo + p.fundo) / 2;
  const maiorQueCabe = Math.min(TAMANHO_UMA_LINHA, altura / (ASCENDENTE + ENTRELINHA + DESCENDENTE));
  for (let tamanho = Math.floor(maiorQueCabe * 4) / 4; tamanho >= TAMANHO_MINIMO; tamanho -= 0.25) {
    const linhas = quebrarLinhas(texto, fonte, tamanho, largura);
    if (linhas.length > 2) continue;
    const entrelinha = tamanho * ENTRELINHA;
    const primeiraBase = centro + (entrelinha - (ASCENDENTE - DESCENDENTE) * tamanho) / 2;
    linhas.forEach((linha, i) => desenhar(linha, primeiraBase - i * entrelinha, tamanho));
    return;
  }

  // Não coube nem em duas linhas: uma linha com o fim cortado.
  let cortado = texto;
  while (cortado && fonte.widthOfTextAtSize(`${cortado}...`, TAMANHO_MINIMO) > largura) cortado = cortado.slice(0, -1);
  desenhar(`${cortado.trimEnd()}...`, p.base, TAMANHO_MINIMO);
}

/** X sobre o "[]" do modelo. */
function marcar(pagina: PDFPage, p: Posicao) {
  const meio = 3.4;
  const centroY = p.base + 3.1;
  const linha = { thickness: 1.2 };
  pagina.drawLine({ start: { x: p.x - meio, y: centroY - meio }, end: { x: p.x + meio, y: centroY + meio }, ...linha });
  pagina.drawLine({ start: { x: p.x - meio, y: centroY + meio }, end: { x: p.x + meio, y: centroY - meio }, ...linha });
}

/**
 * Desenha a folha do modelo com os AJUSTES: cada faixa de faixasDaFolha() é desenhada recortada (clip)
 * logo abaixo da anterior.
 */
function desenharModelo(lib: BibliotecaPdf, pagina: PDFPage, fundo: PDFEmbeddedPage, ajustes: Ajuste[]) {
  if (ajustes.length === 0) {
    pagina.drawPage(fundo);
    return;
  }
  // Cada faixa desce um pouco além do seu fim (sempre sobre área vazia) e a faixa seguinte é desenhada por
  // cima dessa sobra, para as bordas verticais não ficarem com uma emenda clara na junção.
  const folga = 0.2;
  let cursor = fundo.height;
  for (const f of faixasDaFolha(fundo.height, ajustes)) {
    const deslocamento = cursor - f.ate;
    const sobra = f.de > 0 ? folga : 0;
    pagina.pushOperators(
      lib.pushGraphicsState(),
      lib.rectangle(0, f.de - sobra + deslocamento, fundo.width, f.ate - f.de + sobra),
      lib.clip(),
      lib.endPath(),
    );
    pagina.drawPage(fundo, { x: 0, y: deslocamento });
    pagina.pushOperators(lib.popGraphicsState());
    cursor -= f.ate - f.de;
  }
}

let modeloEmCache: Promise<ArrayBuffer> | null = null;

/** Baixa do próprio sistema o PDF do modelo oficial (uma vez por sessão). */
function carregarModelo(): Promise<ArrayBuffer> {
  if (!modeloEmCache) {
    const pedido = fetch(urlModelo).then((r) => {
      if (!r.ok) throw new Error(`Modelo do Formulário de Campo indisponível (HTTP ${r.status}).`);
      return r.arrayBuffer();
    });
    // Se falhar (ex.: servidor fora do ar), a próxima impressão tenta de novo.
    pedido.catch(() => {
      if (modeloEmCache === pedido) modeloEmCache = null;
    });
    modeloEmCache = pedido;
  }
  return modeloEmCache;
}

/** Acrescenta ao documento as duas folhas do modelo oficial de cada família, já preenchidas. */
async function anexarFormularios(pdf: PDFDocument, visitas: VisitaPriorizada[], config: Configuracao) {
  const lib = await import('pdf-lib');
  const { PDFDocument: Documento, StandardFonts } = lib;
  const modelo = await Documento.load(await carregarModelo());
  // As folhas do modelo entram uma vez no arquivo e servem de fundo para todas as famílias.
  const fundos: PDFEmbeddedPage[] = await pdf.embedPages(modelo.getPages());
  const [larguraFolha, alturaFolha] = [fundos[0].width, fundos[0].height];
  const fonte = await pdf.embedFont(StandardFonts.Helvetica);
  const suportados = new Set(fonte.getCharacterSet());

  for (const v of visitas) {
    const folhas = fundos.map((fundo, i) => {
      const pagina = pdf.addPage([larguraFolha, alturaFolha]);
      desenharModelo(lib, pagina, fundo, AJUSTES[i as Folha]);
      return pagina;
    });
    for (const campo of montarPreenchimento(v, config)) {
      const pagina = folhas[campo.posicao.folha];
      if (campo.tipo === 'marca') marcar(pagina, marcaNoPapel(campo.posicao));
      else escrever(pagina, fonte, suportados, campo.valor, textoNoPapel(campo.posicao));
    }
  }
}

function paraBlob(bytes: Uint8Array): Blob {
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' });
}

export async function gerarPdfFormularios(visitas: VisitaPriorizada[], config: Configuracao): Promise<Blob> {
  const { PDFDocument: Documento } = await import('pdf-lib');
  const pdf = await Documento.create();
  pdf.setTitle('Formulário de Campo - Cadastro Único');
  pdf.setCreator('Visitas CadÚnico');
  await anexarFormularios(pdf, visitas, config);
  return paraBlob(await pdf.save());
}

/** Junta a um PDF já pronto (ex.: o roteiro) os Formulários de Campo das famílias, depois das páginas dele. */
export async function juntarFormularios(
  pdfPronto: ArrayBuffer,
  visitas: VisitaPriorizada[],
  config: Configuracao,
): Promise<Blob> {
  const { PDFDocument: Documento } = await import('pdf-lib');
  const pdf = await Documento.load(pdfPronto);
  await anexarFormularios(pdf, visitas, config);
  return paraBlob(await pdf.save());
}

/** Abre os formulários em nova aba (ou baixa, se o navegador bloquear). Chamar direto no clique. */
export async function abrirFormulariosCampo(
  visitas: VisitaPriorizada[],
  config: Configuracao,
): Promise<'aberto' | 'baixado'> {
  const janela = abrirAbaParaPdf();
  try {
    const blob = await gerarPdfFormularios(visitas, config);
    const nome =
      visitas.length === 1
        ? `formulario-campo_${slugArquivo(visitas[0].nome)}_${hojeISO()}.pdf`
        : `formularios-campo_${visitas.length}-familias_${hojeISO()}.pdf`;
    return mostrarPdf(blob, janela, nome);
  } catch (erro) {
    janela?.close();
    throw erro;
  }
}
