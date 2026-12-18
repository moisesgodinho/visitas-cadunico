import type { CondicaoPrioritaria, Telefone } from '../types';
import { MAX_TELEFONES } from '../types';
import { validarCPF } from './cpf';
import { brParaISO, dateParaISO } from './date';
import { LIMITE_TIPO_LOGRADOURO, separarTipoLogradouro } from './endereco';
import { maiusculoSemAcento } from './texto';
import type { ValorCelula } from './leitorXlsx';
import { ErroPlanilha, linhasXlsx } from './leitorXlsx';

/**
 * Base do CECAD: as planilhas extraídas do CECAD (TUDO.xlsx, ou PESSOA.xlsx com FAMILIA.xlsx) são lidas no
 * navegador e só o necessário para pré-preencher as solicitações vai para o servidor: nome e CPF de cada pessoa
 * e, por família, endereço, telefones, data da última atualização e as marcações usadas nas condições
 * prioritárias. Documentos, renda e demais dados das planilhas não saem do computador de quem carrega.
 */

export interface FamiliaCecad {
  /** 11 dígitos. */
  codigoFamiliar: string;
  /** RUA, AVENIDA... Ausente nas bases carregadas antes deste campo existir, em que o tipo veio junto com `rua`. */
  tipoLogradouro?: string;
  /** Título e nome do logradouro ("DOUTOR JOSE ALVES"). */
  rua: string;
  numero: string;
  complemento: string;
  bairro: string;
  referencia: string;
  /** 8 dígitos ou ''. */
  cep: string;
  telefones: Telefone[];
  /** AAAA-MM-DD ou ''. */
  ultimaAtualizacao: string;
  bolsaFamilia: boolean;
  rural: boolean;
  /** Algum membro da família com deficiência. */
  temPcd: boolean;
  /** Nascimento (AAAA-MM-DD) do membro mais velho, para saber se há pessoa idosa na data da consulta; '' se não houver. */
  nascimentoMaisVelho: string;
}

export interface PessoaCecad {
  cpf: string;
  nome: string;
  codigoFamiliar: string;
}

export interface BaseCecad {
  /** Data de referência da extração (AAAA-MM-DD), a mais recente das planilhas; '' se não informada. */
  referencia: string;
  familias: FamiliaCecad[];
  pessoas: PessoaCecad[];
}

/** Resumo da leitura, mostrado antes de enviar. */
export interface LeituraCecad {
  base: BaseCecad;
  linhas: number;
  /** Pessoas com CPF cuja família não estava nas planilhas (faltou FAMILIA.xlsx). */
  semFamilia: number;
}

// ---------- Conversão dos valores das planilhas ----------

const limpar = (s: string) => s.replace(/\s+/g, ' ').trim();

function texto(v: ValorCelula | undefined): string {
  if (v === null || v === undefined || typeof v === 'boolean') return '';
  if (typeof v === 'number') return Number.isInteger(v) ? v.toFixed(0) : String(v);
  return limpar(v);
}

/**
 * Número de tamanho fixo (CPF, código familiar, CEP). As planilhas do CECAD guardam esses campos como número,
 * o que tira os zeros à esquerda: eles são repostos aqui.
 */
function digitos(v: ValorCelula | undefined, tamanho: number): string {
  const d = texto(v).replace(/\D/g, '');
  if (!d || /^0+$/.test(d) || d.length > tamanho) return '';
  return d.padStart(tamanho, '0');
}

/** Data em número de série do Excel, AAAA-MM-DD ou DD/MM/AAAA → AAAA-MM-DD ('' se inválida). */
function data(v: ValorCelula | undefined): string {
  if (typeof v === 'number') {
    // Série do Excel: o dia 25569 é 01/01/1970.
    if (v < 1 || v > 2958465) return '';
    return new Date(Math.round((v - 25569) * 86_400_000)).toISOString().slice(0, 10);
  }
  const s = texto(v);
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (iso) return brParaISO(`${iso[3]}/${iso[2]}/${iso[1]}`) ?? '';
  const br = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s);
  return br ? (brParaISO(br[0]) ?? '') : '';
}

function telefone(ddd: ValorCelula | undefined, numero: ValorCelula | undefined, tipo: ValorCelula | undefined): Telefone | null {
  const n = texto(numero).replace(/\D/g, '');
  if (!n || /^0+$/.test(n)) return null;
  const completo = n.length >= 10 ? n : texto(ddd).replace(/\D/g, '') + n;
  if (completo.length !== 10 && completo.length !== 11) return null;
  // Tipo "O - Recado" no Cadastro Único.
  return { numero: completo, recado: texto(tipo).toUpperCase() === 'O' };
}

const maisRecente = (a: string, b: string) => (b > a ? b : a);

// ---------- Montagem da base a partir das linhas ----------

/** Lê o valor de uma coluna, com ou sem o prefixo "d." (família) ou "p." (pessoa) no cabeçalho. */
type Leitor = (prefixo: 'd' | 'p', campo: string) => ValorCelula | undefined;

/**
 * Junta as linhas de uma ou mais planilhas do CECAD. TUDO.xlsx traz família e pessoa na mesma linha;
 * FAMILIA.xlsx e PESSOA.xlsx se completam pelo código familiar.
 */
export class MontagemCecad {
  private familias = new Map<string, FamiliaCecad>();
  private membros = new Map<string, { temPcd: boolean; nascimentoMaisVelho: string }>();
  private pessoas = new Map<string, PessoaCecad>();
  private referencia = '';
  linhas = 0;

  /** Confere o cabeçalho de uma planilha e devolve a função que recebe cada linha de dados dela. */
  planilha(nomeArquivo: string, cabecalho: ValorCelula[]): (linha: ValorCelula[]) => void {
    const colunas = new Map<string, number>();
    cabecalho.forEach((c, i) => {
      const nome = texto(c).toLowerCase();
      if (nome && !colunas.has(nome)) colunas.set(nome, i);
    });
    const tem = (prefixo: 'd' | 'p', campo: string) => colunas.has(`${prefixo}.${campo}`) || colunas.has(campo);
    const temFamilia = tem('d', 'cod_familiar_fam') && tem('d', 'nom_logradouro_fam');
    const temPessoa = tem('p', 'cod_familiar_fam') && tem('p', 'num_cpf_pessoa') && tem('p', 'nom_pessoa');
    if (!temFamilia && !temPessoa) {
      throw new ErroPlanilha(
        `"${nomeArquivo}" não parece uma extração do CECAD: a primeira linha precisa ter os nomes das colunas ` +
          '(como d.cod_familiar_fam, p.num_cpf_pessoa e p.nom_pessoa).',
      );
    }
    return (linha) => {
      const ler: Leitor = (prefixo, campo) => {
        const i = colunas.get(`${prefixo}.${campo}`) ?? colunas.get(campo);
        return i === undefined ? undefined : linha[i];
      };
      this.linhas++;
      this.referencia = maisRecente(this.referencia, data(ler(temFamilia ? 'd' : 'p', 'ref_cad')));
      if (temFamilia) this.lerFamilia(ler);
      if (temPessoa) this.lerPessoa(ler);
    };
  }

  private lerFamilia(ler: Leitor) {
    const codigo = digitos(ler('d', 'cod_familiar_fam'), 11);
    // Na planilha TUDO os dados da família se repetem em cada pessoa: basta a primeira.
    if (!codigo || this.familias.has(codigo)) return;
    const telefones = [
      telefone(ler('d', 'num_ddd_contato_1_fam'), ler('d', 'num_tel_contato_1_fam'), ler('d', 'ic_tipo_contato_1_fam')),
      telefone(ler('d', 'num_ddd_contato_2_fam'), ler('d', 'num_tel_contato_2_fam'), ler('d', 'ic_tipo_contato_2_fam')),
    ].filter((t): t is Telefone => t !== null);
    this.familias.set(codigo, {
      codigoFamiliar: codigo,
      tipoLogradouro: limpar(texto(ler('d', 'nom_tip_logradouro_fam'))),
      rua: limpar([ler('d', 'nom_titulo_logradouro_fam'), ler('d', 'nom_logradouro_fam')].map(texto).join(' ')),
      numero: texto(ler('d', 'num_logradouro_fam')),
      complemento: [ler('d', 'des_complemento_fam'), ler('d', 'des_complemento_adic_fam')]
        .map(texto)
        .filter(Boolean)
        .join(', '),
      bairro: texto(ler('d', 'nom_localidade_fam')),
      referencia: texto(ler('d', 'txt_referencia_local_fam')),
      cep: digitos(ler('d', 'num_cep_logradouro_fam'), 8),
      telefones: telefones.filter((t, i) => telefones.findIndex((o) => o.numero === t.numero) === i).slice(0, MAX_TELEFONES),
      ultimaAtualizacao: data(ler('d', 'dat_atual_fam')),
      bolsaFamilia: texto(ler('d', 'marc_pbf')) === '1',
      rural: texto(ler('d', 'cod_local_domic_fam')) === '2',
      temPcd: false,
      nascimentoMaisVelho: '',
    });
  }

  private lerPessoa(ler: Leitor) {
    const codigo = digitos(ler('p', 'cod_familiar_fam'), 11);
    if (!codigo) return;
    const membros = this.membros.get(codigo) ?? { temPcd: false, nascimentoMaisVelho: '' };
    if (texto(ler('p', 'cod_deficiencia_memb')) === '1') membros.temPcd = true;
    const nascimento = data(ler('p', 'dta_nasc_pessoa'));
    if (nascimento && (!membros.nascimentoMaisVelho || nascimento < membros.nascimentoMaisVelho)) {
      membros.nascimentoMaisVelho = nascimento;
    }
    this.membros.set(codigo, membros);

    const cpf = digitos(ler('p', 'num_cpf_pessoa'), 11);
    const nome = texto(ler('p', 'nom_pessoa'));
    if (cpf && validarCPF(cpf) && nome) this.pessoas.set(cpf, { cpf, nome, codigoFamiliar: codigo });
  }

  resultado(): LeituraCecad {
    const pessoas = [...this.pessoas.values()];
    // Só as famílias de quem tem CPF interessam (a consulta é pelo CPF).
    const codigos = new Set(pessoas.map((p) => p.codigoFamiliar));
    const familias: FamiliaCecad[] = [];
    for (const [codigo, f] of this.familias) {
      if (!codigos.has(codigo)) continue;
      familias.push({ ...f, ...this.membros.get(codigo) });
    }
    const comFamilia = new Set(familias.map((f) => f.codigoFamiliar));
    return {
      base: { referencia: this.referencia, familias, pessoas },
      linhas: this.linhas,
      semFamilia: pessoas.filter((p) => !comFamilia.has(p.codigoFamiliar)).length,
    };
  }
}

/** Lê as planilhas escolhidas (primeira linha de cada uma com os nomes das colunas). */
export async function lerPlanilhasCecad(arquivos: File[]): Promise<LeituraCecad> {
  const montagem = new MontagemCecad();
  for (const arquivo of arquivos) {
    if (!/\.xlsx$/i.test(arquivo.name)) {
      throw new ErroPlanilha(`"${arquivo.name}" não é uma planilha .xlsx. Extraia do CECAD no formato Excel (.xlsx).`);
    }
    let receber: ((linha: ValorCelula[]) => void) | null = null;
    for await (const linha of linhasXlsx(arquivo)) {
      if (receber) receber(linha);
      else if (linha.some((v) => v !== null && v !== '')) receber = montagem.planilha(arquivo.name, linha);
    }
    if (!receber) throw new ErroPlanilha(`"${arquivo.name}" está vazia.`);
  }
  const leitura = montagem.resultado();
  if (leitura.base.pessoas.length === 0) {
    throw new ErroPlanilha(
      'Nenhuma pessoa com CPF foi encontrada. Envie TUDO.xlsx, ou PESSOA.xlsx junto com FAMILIA.xlsx.',
    );
  }
  return leitura;
}

// ---------- Validação no servidor ----------

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const ehTextoAte = (x: unknown, max: number): x is string => typeof x === 'string' && x.length <= max;
const ehDataOuVazio = (x: unknown) => x === '' || (typeof x === 'string' && DATA_ISO.test(x));

/** Confere uma família recebida; retorna o campo inválido ou null. */
function campoInvalidoFamilia(f: Record<string, unknown>): string | null {
  if (typeof f.codigoFamiliar !== 'string' || !/^\d{11}$/.test(f.codigoFamiliar)) return 'codigoFamiliar';
  if (f.tipoLogradouro !== undefined && !ehTextoAte(f.tipoLogradouro, LIMITE_TIPO_LOGRADOURO)) return 'tipoLogradouro';
  for (const [campo, max] of [
    ['rua', 300],
    ['numero', 30],
    ['complemento', 300],
    ['bairro', 200],
    ['referencia', 500],
  ] as const) {
    if (!ehTextoAte(f[campo], max)) return campo;
  }
  if (typeof f.cep !== 'string' || !/^(\d{8})?$/.test(f.cep)) return 'cep';
  if (
    !Array.isArray(f.telefones) ||
    f.telefones.length > MAX_TELEFONES ||
    !f.telefones.every(
      (t) =>
        typeof t === 'object' &&
        t !== null &&
        typeof (t as Telefone).numero === 'string' &&
        /^\d{10,11}$/.test((t as Telefone).numero) &&
        typeof (t as Telefone).recado === 'boolean',
    )
  ) {
    return 'telefones';
  }
  if (!ehDataOuVazio(f.ultimaAtualizacao)) return 'ultimaAtualizacao';
  if (!ehDataOuVazio(f.nascimentoMaisVelho)) return 'nascimentoMaisVelho';
  for (const campo of ['bolsaFamilia', 'rural', 'temPcd'] as const) {
    if (typeof f[campo] !== 'boolean') return campo;
  }
  return null;
}

export class ErroBaseCecad extends Error {}

/** Confere a base enviada ao servidor e devolve só os campos conhecidos. */
export function validarBaseCecad(corpo: unknown): BaseCecad {
  const ehObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
  if (!ehObjeto(corpo) || !Array.isArray(corpo.familias) || !Array.isArray(corpo.pessoas)) {
    throw new ErroBaseCecad('Base do CECAD inválida.');
  }
  if (!ehDataOuVazio(corpo.referencia)) throw new ErroBaseCecad('Base do CECAD inválida (data de referência).');
  if (corpo.pessoas.length === 0) throw new ErroBaseCecad('A base do CECAD não tem nenhuma pessoa com CPF.');

  const familias = corpo.familias.map((f, i): FamiliaCecad => {
    const campo = ehObjeto(f) ? campoInvalidoFamilia(f) : 'familia';
    if (campo) throw new ErroBaseCecad(`Base do CECAD inválida (família ${i + 1}, campo "${campo}").`);
    const x = f as unknown as FamiliaCecad;
    return {
      codigoFamiliar: x.codigoFamiliar,
      tipoLogradouro: x.tipoLogradouro ?? '',
      rua: x.rua,
      numero: x.numero,
      complemento: x.complemento,
      bairro: x.bairro,
      referencia: x.referencia,
      cep: x.cep,
      telefones: x.telefones.map((t) => ({ numero: t.numero, recado: t.recado })),
      ultimaAtualizacao: x.ultimaAtualizacao,
      bolsaFamilia: x.bolsaFamilia,
      rural: x.rural,
      temPcd: x.temPcd,
      nascimentoMaisVelho: x.nascimentoMaisVelho,
    };
  });
  const pessoas = corpo.pessoas.map((p, i): PessoaCecad => {
    const ok =
      ehObjeto(p) &&
      typeof p.cpf === 'string' &&
      /^\d{11}$/.test(p.cpf) &&
      validarCPF(p.cpf) &&
      typeof p.nome === 'string' &&
      !!p.nome.trim() &&
      p.nome.length <= 200 &&
      typeof p.codigoFamiliar === 'string' &&
      /^\d{11}$/.test(p.codigoFamiliar);
    if (!ok) throw new ErroBaseCecad(`Base do CECAD inválida (pessoa ${i + 1}).`);
    const x = p as unknown as PessoaCecad;
    return { cpf: x.cpf, nome: x.nome.trim(), codigoFamiliar: x.codigoFamiliar };
  });
  return { referencia: corpo.referencia as string, familias, pessoas };
}

// ---------- Uso no formulário ----------

/** Dados de uma solicitação nova vindos da base do CECAD (no formato gravado). */
export interface PreenchimentoCecad {
  nome: string;
  codigoFamiliar: string;
  telefones: Telefone[];
  tipoLogradouro: string;
  rua: string;
  numero: string;
  complemento: string;
  bairro: string;
  referencia: string;
  cep: string;
  ultimaAtualizacao: string;
  beneficio: string;
  condicoes: CondicaoPrioritaria[];
}

/** Idade completa em anos na data `hoje`. */
function idade(nascimentoIso: string, hoje: Date): number {
  const [a, m, d] = nascimentoIso.split('-').map(Number);
  let anos = hoje.getFullYear() - a;
  if (hoje.getMonth() + 1 < m || (hoje.getMonth() + 1 === m && hoje.getDate() < d)) anos--;
  return anos;
}

export function preencherComCecad(pessoa: PessoaCecad, familia: FamiliaCecad | null, hoje: Date): PreenchimentoCecad {
  const condicoes: CondicaoPrioritaria[] = [];
  if (familia?.nascimentoMaisVelho && idade(familia.nascimentoMaisVelho, hoje) >= 60) condicoes.push('IDOSO');
  if (familia?.temPcd) condicoes.push('PCD');
  if (familia?.rural) condicoes.push('ZONA_RURAL');
  const ultima = familia?.ultimaAtualizacao ?? '';
  const texto = (valor: string | undefined) => maiusculoSemAcento(valor ?? '');
  // Base carregada antes do campo de tipo existir: o tipo está no começo do nome ("RUA DAS FLORES").
  const endereco = familia?.tipoLogradouro
    ? { tipoLogradouro: familia.tipoLogradouro, rua: familia.rua }
    : separarTipoLogradouro(familia?.rua ?? '');
  return {
    nome: texto(pessoa.nome),
    codigoFamiliar: pessoa.codigoFamiliar,
    telefones: familia?.telefones ?? [],
    tipoLogradouro: texto(endereco.tipoLogradouro),
    rua: texto(endereco.rua),
    numero: texto(familia?.numero),
    complemento: texto(familia?.complemento),
    bairro: texto(familia?.bairro),
    referencia: texto(familia?.referencia),
    cep: familia?.cep ?? '',
    // Data futura não é aceita no formulário (ex.: relógio do computador atrasado).
    ultimaAtualizacao: ultima && ultima <= dateParaISO(hoje) ? ultima : '',
    beneficio: familia?.bolsaFamilia ? 'Bolsa Família' : '',
    condicoes,
  };
}

/** "07/2026" a partir de "2026-07-31". */
export function mesReferencia(iso: string): string {
  const m = /^(\d{4})-(\d{2})/.exec(iso);
  return m ? `${m[2]}/${m[1]}` : '';
}
