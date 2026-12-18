import type { Regiao } from '../types';

/** Normaliza nomes de bairro para comparação: sem acentos, minúsculo, espaços simples. */
export function normalizarBairro(bairro: string): string {
  return bairro
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const PALAVRAS_MINUSCULAS = new Set(['a', 'as', 'ao', 'aos', 'da', 'das', 'de', 'do', 'dos', 'e', 'em', 'na', 'nas', 'no', 'nos', 'o', 'os']);
const ROMANO = /^(i{1,3}|iv|vi{0,3}|ix|xi{0,3}|x{2,3})$/;

/**
 * Nome de bairro todo em maiúsculas (como vem do CECAD) em forma de título: "PARQUE DAS FLORES" → "Parque das
 * Flores", "VILA SAO JOSE II" → "Vila Sao Jose II". Nomes que já têm minúsculas ficam como estão.
 */
export function nomeDeBairro(nome: string): string {
  const limpo = nome.trim().replace(/\s+/g, ' ');
  if (limpo !== limpo.toUpperCase()) return limpo;
  const palavras = limpo.toLowerCase().split(' ');
  return palavras
    .map((p, i) => {
      if (ROMANO.test(p)) return p.toUpperCase();
      // Letra sozinha no fim é quadra/setor ("SETOR A"), não artigo.
      if (p.length === 1 && i === palavras.length - 1) return p.toUpperCase();
      if (i > 0 && PALAVRAS_MINUSCULAS.has(p)) return p;
      return p.replace(/(^|[-'’/(.])(\p{L})/gu, (_, antes: string, letra: string) => antes + letra.toUpperCase());
    })
    .join(' ');
}

export function mesmoBairro(a: string, b: string): boolean {
  return normalizarBairro(a) === normalizarBairro(b);
}

export function encontrarRegiao(bairro: string, regioes: Regiao[]): Regiao | null {
  const alvo = normalizarBairro(bairro);
  if (!alvo) return null;
  return regioes.find((r) => r.bairros.some((b) => normalizarBairro(b) === alvo)) ?? null;
}

/** Todos os bairros vinculados a regiões, em ordem alfabética (para sugestão no formulário). */
export function bairrosDasRegioes(regioes: Regiao[]): string[] {
  const vistos = new Map<string, string>();
  for (const r of regioes) for (const b of r.bairros) vistos.set(normalizarBairro(b), b);
  return [...vistos.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
