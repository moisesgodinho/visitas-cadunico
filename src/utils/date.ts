/** Converte AAAA-MM-DD em Date no fuso local (evita o deslocamento de UTC). */
export function parseISOLocal(iso: string): Date {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d);
}

export function dateParaISO(data: Date): string {
  const a = data.getFullYear();
  const m = String(data.getMonth() + 1).padStart(2, '0');
  const d = String(data.getDate()).padStart(2, '0');
  return `${a}-${m}-${d}`;
}

export function hojeISO(): string {
  return dateParaISO(new Date());
}

export function isoParaBR(iso: string): string {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

/** Converte DD/MM/AAAA em AAAA-MM-DD. Retorna null se a data não existir no calendário. */
export function brParaISO(br: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(br.trim());
  if (!m) return null;
  const [, dd, mm, aaaa] = m;
  const data = new Date(Number(aaaa), Number(mm) - 1, Number(dd));
  if (
    data.getFullYear() !== Number(aaaa) ||
    data.getMonth() !== Number(mm) - 1 ||
    data.getDate() !== Number(dd)
  ) {
    return null;
  }
  return `${aaaa}-${mm}-${dd}`;
}

/** Aplica a máscara DD/MM/AAAA progressivamente. */
export function mascaraData(valor: string): string {
  const d = valor.replace(/\D/g, '').slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** Dias corridos entre a data ISO e hoje (nunca negativo). */
export function diasDesde(iso: string, hoje: Date = new Date()): number {
  const inicio = parseISOLocal(iso);
  const fim = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  const dias = Math.round((fim.getTime() - inicio.getTime()) / 86_400_000);
  return Math.max(0, dias);
}

/** Meses completos entre a data ISO e hoje (nunca negativo). Ex.: 15/01 → 14/03 = 1 mês. */
export function mesesDesde(iso: string, hoje: Date = new Date()): number {
  const inicio = parseISOLocal(iso);
  let meses = (hoje.getFullYear() - inicio.getFullYear()) * 12 + (hoje.getMonth() - inicio.getMonth());
  if (hoje.getDate() < inicio.getDate()) meses -= 1;
  return Math.max(0, meses);
}

export function adicionarDias(base: Date, dias: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  d.setDate(d.getDate() + dias);
  return d;
}

export function dataHoraBR(data: Date = new Date()): string {
  return data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}
