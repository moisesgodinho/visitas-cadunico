/**
 * Gera um identificador único. crypto.randomUUID só existe em contexto seguro (HTTPS ou
 * localhost); em intranet servida por HTTP simples usamos um fallback.
 */
export function gerarId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' && globalThis.isSecureContext) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
