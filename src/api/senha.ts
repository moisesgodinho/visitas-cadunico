/** Regras de senha, conferidas no navegador (para avisar antes) e no servidor. */

export const TAMANHO_MINIMO_SENHA = 8;

export const REGRAS_SENHA = `Pelo menos ${TAMANHO_MINIMO_SENHA} caracteres, com letras e números, sem conter o nome de usuário.`;

export function problemaNovaSenha(senha: string, login: string): string | null {
  if (senha.length < TAMANHO_MINIMO_SENHA) return `A senha precisa ter pelo menos ${TAMANHO_MINIMO_SENHA} caracteres.`;
  if (senha.length > 200) return 'A senha é longa demais.';
  if (!/[A-Za-zÀ-ÿ]/.test(senha) || !/\d/.test(senha)) return 'Use letras e números na senha.';
  if (senha.toLowerCase().includes(login.toLowerCase())) return 'A senha não pode conter o nome de usuário.';
  return null;
}
