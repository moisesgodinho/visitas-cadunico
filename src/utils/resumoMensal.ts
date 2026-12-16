import { GRUPOS_INSUCESSO } from '../constants';
import type { MotivoInsucesso, Visita } from '../types';

export interface ResumoMensal {
  /** Entrevistas realizadas no domicílio (inclui registros de visitas reabertas). */
  realizadas: number;
  /** Entrevistas não realizadas (tentativas sem sucesso). */
  naoRealizadas: number;
  porMotivo: { motivo: MotivoInsucesso; quantidade: number }[];
  comunicacoesOficiais: number;
  indicios: number;
}

/** "AAAA-MM" de uma data ISO. */
const mesDe = (iso: string) => iso.slice(0, 7);

/** Meses (AAAA-MM) com algum registro, do mais recente para o mais antigo; inclui sempre o mês atual. */
export function mesesComRegistros(visitas: Visita[], mesAtual: string): string[] {
  const meses = new Set<string>([mesAtual]);
  for (const v of visitas) {
    for (const r of [v.regularizacao, ...(v.regularizacoesAnteriores ?? [])]) if (r) meses.add(mesDe(r.dataVisita));
    for (const t of v.tentativas ?? []) meses.add(mesDe(t.data));
  }
  return [...meses].sort().reverse();
}

/**
 * Resultado das visitas do mês, para o registro e acompanhamento pela gestão municipal
 * (IN SAGICAD/MDS nº 23/2026, Anexo I).
 */
export function resumirMes(visitas: Visita[], mes: string): ResumoMensal {
  const contagem = new Map<MotivoInsucesso, number>();
  let realizadas = 0;
  let comunicacoesOficiais = 0;
  let indicios = 0;
  for (const v of visitas) {
    for (const r of [v.regularizacao, ...(v.regularizacoesAnteriores ?? [])]) {
      if (!r || mesDe(r.dataVisita) !== mes) continue;
      realizadas++;
      if (r.indicioIrregularidade) indicios++;
    }
    for (const t of v.tentativas ?? []) {
      if (mesDe(t.data) !== mes) continue;
      contagem.set(t.motivo, (contagem.get(t.motivo) ?? 0) + 1);
      if (t.comunicacaoOficial) comunicacoesOficiais++;
    }
  }
  // Mantém a ordem do Formulário de Campo (3.2.1, 3.2.2, 3.2.3).
  const ordem = GRUPOS_INSUCESSO.flatMap((g) => g.motivos);
  const porMotivo = ordem.filter((m) => contagem.has(m)).map((motivo) => ({ motivo, quantidade: contagem.get(motivo)! }));
  return {
    realizadas,
    naoRealizadas: porMotivo.reduce((s, p) => s + p.quantidade, 0),
    porMotivo,
    comunicacoesOficiais,
    indicios,
  };
}

const NOMES_MES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

/** "2026-12" → "Dezembro/2026". */
export function nomeDoMes(mes: string): string {
  const [ano, m] = mes.split('-').map(Number);
  return `${NOMES_MES[m - 1]}/${ano}`;
}
