import { maiusculoSemAcento } from './texto';

/** Tipos de logradouro oferecidos como sugestão no formulário (dá para digitar outro). */
export const TIPOS_LOGRADOURO = [
  'RUA',
  'AVENIDA',
  'TRAVESSA',
  'ALAMEDA',
  'ESTRADA',
  'RODOVIA',
  'PRACA',
  'BECO',
  'VIELA',
  'LARGO',
  'LADEIRA',
  'PASSAGEM',
  'ACESSO',
  'CAMINHO',
  'VIA',
  'VILA',
  'QUADRA',
  'CONJUNTO',
  'CONDOMINIO',
  'LOTEAMENTO',
  'SITIO',
  'CHACARA',
  'FAZENDA',
];

export const LIMITE_TIPO_LOGRADOURO = 40;

/** Tipos separados do nome quando vêm na frente dele: palavras que quase nunca são o próprio nome da rua. */
const SEPARAVEIS = new Set(['RUA', 'AVENIDA', 'TRAVESSA', 'ALAMEDA', 'ESTRADA', 'RODOVIA', 'PRACA', 'BECO', 'VIELA', 'LARGO', 'LADEIRA', 'PASSAGEM']);

const ABREVIACOES: Record<string, string> = {
  R: 'RUA',
  AV: 'AVENIDA',
  TV: 'TRAVESSA',
  TRAV: 'TRAVESSA',
  AL: 'ALAMEDA',
  EST: 'ESTRADA',
  ESTR: 'ESTRADA',
  ROD: 'RODOVIA',
  PC: 'PRACA',
  PCA: 'PRACA',
};

/**
 * Separa o tipo do nome do logradouro quando vieram juntos (solicitações antigas e bases do CECAD carregadas antes
 * do campo existir): "RUA GIRASSOL" → RUA + GIRASSOL, "Av. Brasil" → AVENIDA + Brasil. Sem um tipo reconhecido na
 * frente, tudo fica no nome.
 */
export function separarTipoLogradouro(texto: string): { tipoLogradouro: string; rua: string } {
  const limpo = texto.trim().replace(/\s+/g, ' ');
  const partes = /^([^\s.]+)\.?\s+(.+)$/.exec(limpo);
  if (partes) {
    const palavra = maiusculoSemAcento(partes[1]);
    const tipo = SEPARAVEIS.has(palavra) ? palavra : ABREVIACOES[palavra];
    if (tipo) return { tipoLogradouro: tipo, rua: partes[2] };
  }
  return { tipoLogradouro: '', rua: limpo };
}

/** Tipo e nome do logradouro juntos, para exibir ("RUA GIRASSOL"). */
export function logradouro(v: { tipoLogradouro?: string; rua: string }): string {
  return [v.tipoLogradouro ?? '', v.rua]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(' ');
}
