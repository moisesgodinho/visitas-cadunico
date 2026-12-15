import { LABEL_MOTIVO_INSUCESSO } from '../constants';
import type { RegularizacaoDados, StatusVisita, TentativaDados, TentativaSemSucesso, Visita } from '../types';
import { dateParaISO } from './date';

/**
 * Aplica uma mudança de situação. Quando uma visita já realizada volta para a fila,
 * o registro do Formulário de Campo é guardado no histórico em vez de ser descartado.
 */
export function comStatus(v: Visita, status: StatusVisita): Visita {
  if (v.status === 'VISITADO' && status !== 'VISITADO' && v.regularizacao) {
    const { regularizacao, ...resto } = v;
    return { ...resto, status, regularizacoesAnteriores: [...(v.regularizacoesAnteriores ?? []), regularizacao] };
  }
  return { ...v, status };
}

/** Marca a visita como Visitado com os dados do Formulário de Campo. */
export function regularizarVisita(v: Visita, dados: RegularizacaoDados, agora: string): Visita {
  return {
    ...v,
    status: 'VISITADO',
    regularizacao: {
      dataVisita: dados.dataVisita,
      informacoes: dados.informacoes.trim(),
      conclusoes: dados.conclusoes.trim(),
      registradoEm: agora,
    },
    atualizadoEm: agora,
  };
}

type VisitaArmazenada = Visita & { visitadoEm?: string };

/**
 * Ajusta dados gravados por versões anteriores: visitas marcadas como Visitado pelo
 * antigo seletor de situação (campo visitadoEm) ganham um registro com os textos vazios.
 */
export function normalizarVisitas(lista: VisitaArmazenada[]): Visita[] {
  return lista.map(({ visitadoEm, ...v }) => {
    if (v.status !== 'VISITADO' || v.regularizacao) return v;
    const quando = visitadoEm ?? v.atualizadoEm;
    return {
      ...v,
      regularizacao: { dataVisita: dateParaISO(new Date(quando)), informacoes: '', conclusoes: '', registradoEm: quando },
    };
  });
}

/**
 * Registra uma tentativa de visita sem sucesso. A solicitação continua na fila
 * como Pendente (se estava Em Rota, sai da rota) para nova tentativa.
 */
export function registrarTentativa(v: Visita, dados: TentativaDados, agora: string): Visita {
  const tentativa: TentativaSemSucesso = {
    data: dados.data,
    motivo: dados.motivo,
    outroMotivo: dados.motivo === 'OUTRO' ? dados.outroMotivo.trim() : '',
    observacoes: dados.observacoes.trim(),
    registradoEm: agora,
  };
  return { ...comStatus(v, 'PENDENTE'), tentativas: [...(v.tentativas ?? []), tentativa], atualizadoEm: agora };
}

/** Texto curto do motivo, incluindo o "qual" quando é Outro(s) motivo(s). */
export function descreverTentativa(t: TentativaSemSucesso): string {
  return t.motivo === 'OUTRO' && t.outroMotivo ? `Outro: ${t.outroMotivo}` : LABEL_MOTIVO_INSUCESSO[t.motivo];
}
