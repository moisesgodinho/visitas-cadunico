export function somenteDigitos(valor: string): string {
  return valor.replace(/\D/g, '');
}

/** Aplica a máscara 000.000.000-00 progressivamente enquanto o usuário digita. */
export function formatarCPF(valor: string): string {
  const d = somenteDigitos(valor).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

function digitoVerificador(base: string): number {
  const pesoInicial = base.length + 1;
  let soma = 0;
  for (let i = 0; i < base.length; i++) soma += Number(base[i]) * (pesoInicial - i);
  const resto = (soma * 10) % 11;
  return resto === 10 ? 0 : resto;
}

/** Valida os dois dígitos verificadores do CPF. Rejeita sequências repetidas (111.111.111-11). */
/** "CPF 000.000.000-00", ou "Sem CPF" para quem não tem (CPF vazio). */
export function rotuloCpf(cpf: string): string {
  return cpf ? `CPF ${formatarCPF(cpf)}` : 'Sem CPF';
}

export function validarCPF(valor: string): boolean {
  const d = somenteDigitos(valor);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv1 = digitoVerificador(d.slice(0, 9));
  const dv2 = digitoVerificador(d.slice(0, 10));
  return dv1 === Number(d[9]) && dv2 === Number(d[10]);
}

/** Completa uma base de 9 dígitos com os dígitos verificadores (usado nos dados de exemplo). */
export function completarCPF(base9: string): string {
  const dv1 = digitoVerificador(base9);
  const dv2 = digitoVerificador(base9 + dv1);
  return `${base9}${dv1}${dv2}`;
}
