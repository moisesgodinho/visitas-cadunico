import type { Regiao } from '../types';
import { maiusculoSemAcento } from './texto';

/** Normaliza nomes de bairro para comparação: sem acentos, minúsculo, espaços simples. */
export function normalizarBairro(bairro: string): string {
  return bairro
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Nome de bairro no padrão do Cadastro Único (maiúsculas, sem acentos, espaços simples): "Vila  São José" →
 * "VILA SAO JOSE".
 */
export function nomeDeBairro(nome: string): string {
  return maiusculoSemAcento(nome.trim().replace(/\s+/g, ' '));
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
