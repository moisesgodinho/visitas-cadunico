export const CHAVE_VISITAS = 'cadunico-visitas:v1:visitas';
export const CHAVE_REGIOES = 'cadunico-visitas:v1:regioes';

export function lerArmazenado<T>(chave: string): T | null {
  try {
    const bruto = localStorage.getItem(chave);
    return bruto ? (JSON.parse(bruto) as T) : null;
  } catch {
    return null;
  }
}

export function salvarArmazenado<T>(chave: string, valor: T): boolean {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
    return true;
  } catch {
    return false;
  }
}
