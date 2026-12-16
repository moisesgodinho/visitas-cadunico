import type { Telefone } from '../types';
import { somenteDigitos } from './cpf';

/** Máscara progressiva: (00) 0000-0000 para fixo e (00) 00000-0000 para celular. */
export function formatarTelefone(valor: string): string {
  const d = somenteDigitos(valor).slice(0, 11);
  if (d.length === 0) return '';
  if (d.length <= 2) return `(${d}`;
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  if (resto.length <= 4) return `(${ddd}) ${resto}`;
  const corte = d.length === 11 ? 5 : 4;
  return `(${ddd}) ${resto.slice(0, corte)}-${resto.slice(corte)}`;
}

/** DDD + número: 10 dígitos (fixo) ou 11 (celular). */
export function validarTelefone(valor: string): boolean {
  const n = somenteDigitos(valor).length;
  return n === 10 || n === 11;
}

/** Texto de uma lista de telefones, ex.: "(31) 99999-0000; (31) 3333-0000 (recado)". */
export function descreverTelefones(telefones: Telefone[] | undefined): string {
  return (telefones ?? []).map((t) => `${formatarTelefone(t.numero)}${t.recado ? ' (recado)' : ''}`).join('; ');
}
