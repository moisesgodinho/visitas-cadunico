import {
  LIMITE_ALTA,
  LIMITE_MEDIA,
  LIMITE_PONTOS_DESATUALIZACAO,
  PONTOS_POR_MES_DESATUALIZADO,
  PONTOS_CONDICAO,
  PONTOS_MOTIVO,
  PONTOS_STATUS_BENEFICIO,
} from '../constants';
import type { DetalheScore, NivelPrioridade, Regiao, Visita, VisitaPriorizada } from '../types';
import { diasDesde, mesesDesde } from './date';
import { encontrarRegiao } from './regioes';

type DadosScore = Pick<Visita, 'dataSolicitacao' | 'motivo' | 'statusBeneficio' | 'condicoes'> &
  Partial<Pick<Visita, 'ultimaAtualizacao'>>;

export function detalharScore(v: DadosScore, hoje: Date = new Date()): DetalheScore {
  const beneficio = PONTOS_STATUS_BENEFICIO[v.statusBeneficio] ?? 0;
  const motivo = PONTOS_MOTIVO[v.motivo] ?? 0;
  // Set evita contar a mesma condição duas vezes caso o dado venha duplicado.
  const condicoes = [...new Set(v.condicoes)].reduce((soma, c) => soma + (PONTOS_CONDICAO[c] ?? 0), 0);
  const espera = diasDesde(v.dataSolicitacao, hoje);
  // Prioriza cadastros desatualizados há mais tempo (IN SAGICAD/MDS nº 23/2026, Anexo I, item 6.1.2).
  const desatualizacao = v.ultimaAtualizacao
    ? Math.min(LIMITE_PONTOS_DESATUALIZACAO, mesesDesde(v.ultimaAtualizacao, hoje) * PONTOS_POR_MES_DESATUALIZADO)
    : 0;
  return {
    beneficio,
    motivo,
    condicoes,
    espera,
    desatualizacao,
    total: beneficio + motivo + condicoes + espera + desatualizacao,
  };
}

export function calcularScore(v: DadosScore, hoje: Date = new Date()): number {
  return detalharScore(v, hoje).total;
}

export function nivelPorScore(score: number): NivelPrioridade {
  if (score >= LIMITE_ALTA) return 'ALTA';
  if (score >= LIMITE_MEDIA) return 'MEDIA';
  return 'BAIXA';
}

export function priorizar(v: Visita, regioes: Regiao[], hoje: Date = new Date()): VisitaPriorizada {
  const detalhe = detalharScore(v, hoje);
  return {
    ...v,
    score: detalhe.total,
    nivel: nivelPorScore(detalhe.total),
    detalhe,
    diasEspera: detalhe.espera,
    regiao: encontrarRegiao(v.bairro, regioes),
  };
}

/**
 * Ordena a fila: visitas concluídas (Visitado) sempre no final; as demais por pontuação
 * decrescente. Empates: solicitação mais antiga primeiro, depois nome.
 */
export function compararFila(a: VisitaPriorizada, b: VisitaPriorizada): number {
  const aConcluida = a.status === 'VISITADO' ? 1 : 0;
  const bConcluida = b.status === 'VISITADO' ? 1 : 0;
  if (aConcluida !== bConcluida) return aConcluida - bConcluida;
  if (b.score !== a.score) return b.score - a.score;
  if (a.dataSolicitacao !== b.dataSolicitacao) return a.dataSolicitacao < b.dataSolicitacao ? -1 : 1;
  return a.nome.localeCompare(b.nome, 'pt-BR');
}

export function priorizarFila(visitas: Visita[], regioes: Regiao[], hoje: Date = new Date()): VisitaPriorizada[] {
  return visitas.map((v) => priorizar(v, regioes, hoje)).sort(compararFila);
}
