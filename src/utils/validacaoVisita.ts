import { LABEL_CONDICAO, LABEL_MOTIVO, LABEL_STATUS_BENEFICIO, LABEL_STATUS_VISITA, LABEL_TIPO_CADASTRO } from '../constants';
import { LIMITE_OBSERVACOES } from '../types';
import type { Regiao } from '../types';
import { LIMITE_TIPO_LOGRADOURO } from './endereco';

/** Validações de estrutura usadas no backup e no servidor (dados vindos de fora do formulário). */

export const ehObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
export const ehTexto = (x: unknown): x is string => typeof x === 'string';
const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Confere os campos essenciais de uma solicitação; retorna o nome do primeiro campo inválido. */
export function campoInvalidoVisita(v: Record<string, unknown>): string | null {
  for (const campo of ['id', 'nome', 'cpf', 'rua', 'numero', 'bairro'] as const) {
    if (!ehTexto(v[campo]) || (campo !== 'numero' && campo !== 'cpf' && !v[campo])) return campo;
  }
  // CPF vazio: pessoa que não tem CPF.
  if (v.cpf !== '' && !/^\d{11}$/.test(v.cpf as string)) return 'cpf';
  if (!ehTexto(v.dataSolicitacao) || !DATA_ISO.test(v.dataSolicitacao)) return 'dataSolicitacao';
  if (!ehTexto(v.motivo) || !(v.motivo in LABEL_MOTIVO)) return 'motivo';
  if (!ehTexto(v.statusBeneficio) || !(v.statusBeneficio in LABEL_STATUS_BENEFICIO)) return 'statusBeneficio';
  if (!ehTexto(v.status) || !(v.status in LABEL_STATUS_VISITA)) return 'status';
  if (!Array.isArray(v.condicoes) || !v.condicoes.every((c) => ehTexto(c) && c in LABEL_CONDICAO)) return 'condicoes';
  if (v.tipoCadastro !== undefined && v.tipoCadastro !== '' && !(ehTexto(v.tipoCadastro) && v.tipoCadastro in LABEL_TIPO_CADASTRO)) {
    return 'tipoCadastro';
  }
  if (v.observacoes !== undefined && (!ehTexto(v.observacoes) || v.observacoes.length > LIMITE_OBSERVACOES)) return 'observacoes';
  if (v.tipoLogradouro !== undefined && (!ehTexto(v.tipoLogradouro) || v.tipoLogradouro.length > LIMITE_TIPO_LOGRADOURO)) {
    return 'tipoLogradouro';
  }
  if (v.telefones !== undefined && !Array.isArray(v.telefones)) return 'telefones';
  if (v.tentativas !== undefined && !Array.isArray(v.tentativas)) return 'tentativas';
  return null;
}

/** Confere uma lista de regiões; retorna o índice (base 0) da primeira inválida ou -1. */
export function regiaoInvalida(lista: unknown[]): number {
  const ids = new Set<string>();
  for (let i = 0; i < lista.length; i++) {
    const r = lista[i];
    const ok =
      ehObjeto(r) &&
      ehTexto(r.id) &&
      !!r.id &&
      ehTexto(r.nome) &&
      !!r.nome.trim() &&
      Array.isArray(r.bairros) &&
      r.bairros.every(ehTexto) &&
      !ids.has(r.id);
    if (!ok) return i;
    ids.add((r as unknown as Regiao).id);
  }
  return -1;
}
