import type { Regiao, Visita } from '../types';
import { somenteDigitos } from './cpf';
import { normalizarBairro } from './regioes';
import { logradouro } from './endereco';

/**
 * Cria um testador de busca textual por nome, bairro, rua ou prontuário (sem acentos) e por CPF ou telefone.
 * A busca por CPF só é usada quando o termo contém apenas números e pontuação de CPF,
 * para que "Rua 7" não encontre CPFs que tenham o dígito 7.
 */
export function criarBusca(termoBruto: string): (v: Visita) => boolean {
  const termo = normalizarBairro(termoBruto);
  if (!termo) return () => true;
  const digitos = /^[\d.\-\s()]+$/.test(termoBruto.trim()) ? somenteDigitos(termoBruto) : '';
  return (v) =>
    normalizarBairro(`${v.nome} | ${v.bairro} | ${logradouro(v)} | ${v.prontuario ?? ''}`).includes(termo) ||
    (digitos.length > 0 && (v.cpf.includes(digitos) || (v.telefones ?? []).some((t) => t.numero.includes(digitos))));
}

/** Valor do filtro de região que seleciona as solicitações cujo bairro não tem região. */
export const SEM_REGIAO = '__sem_regiao__';

/** Filtro de região: '' = todas, SEM_REGIAO = sem região, ou o id da região. */
export function correspondeRegiao(regiaoDaVisita: Regiao | null, filtro: string): boolean {
  if (!filtro) return true;
  if (filtro === SEM_REGIAO) return regiaoDaVisita === null;
  return regiaoDaVisita?.id === filtro;
}
