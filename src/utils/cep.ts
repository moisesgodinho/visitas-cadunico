import { somenteDigitos } from './cpf';

/** CEP com máscara 00000-000 (aceita digitação parcial). */
export function formatarCep(valor: string): string {
  const d = somenteDigitos(valor).slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}
