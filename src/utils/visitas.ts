import { LABEL_MOTIVO_INSUCESSO, LABEL_TIPO_CADASTRO } from '../constants';
import { LIMITE_OBSERVACOES } from '../types';
import type { RegularizacaoDados, StatusVisita, TentativaDados, TentativaSemSucesso, Visita } from '../types';
import { dateParaISO } from './date';
import { LIMITE_TIPO_LOGRADOURO } from './endereco';
import { limparFormulario } from './formularioCampo';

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
      indicioIrregularidade: dados.indicioIrregularidade ?? false,
      registradoEm: agora,
      formulario: limparFormulario(dados.formulario),
    },
    atualizadoEm: agora,
  };
}

/** Campo numérico de tamanho fixo vindo de fora (backup, outra versão): só dígitos, ou '' se não servir. */
function soDigitos(valor: unknown, tamanho: number): string {
  const d = typeof valor === 'string' ? valor.replace(/\D/g, '') : '';
  return d.length === tamanho ? d : '';
}

type CamposNovos =
  | 'telefones'
  | 'prontuario'
  | 'tipoCadastro'
  | 'codigoFamiliar'
  | 'cep'
  | 'ultimaAtualizacao'
  | 'dispensa'
  | 'observacoes'
  | 'tipoLogradouro';
type VisitaArmazenada = Omit<Visita, CamposNovos> & Partial<Pick<Visita, CamposNovos>> & { visitadoEm?: string };

/**
 * Ajusta dados gravados por versões anteriores: visitas marcadas como Visitado pelo
 * antigo seletor de situação (campo visitadoEm) ganham um registro com os textos vazios;
 * solicitações gravadas antes dos campos de telefones, prontuário, tipo de cadastro, código familiar, CEP, última
 * atualização, dispensa, observações e tipo de logradouro ficam com eles vazios.
 */
export function normalizarVisitas(lista: VisitaArmazenada[]): Visita[] {
  return lista.map(({ visitadoEm, ...armazenada }) => {
    const v: Visita = {
      ...armazenada,
      telefones: armazenada.telefones ?? [],
      prontuario: armazenada.prontuario ?? '',
      tipoCadastro: armazenada.tipoCadastro && armazenada.tipoCadastro in LABEL_TIPO_CADASTRO ? armazenada.tipoCadastro : '',
      codigoFamiliar: soDigitos(armazenada.codigoFamiliar, 11),
      cep: soDigitos(armazenada.cep, 8),
      ultimaAtualizacao: armazenada.ultimaAtualizacao ?? '',
      dispensa: armazenada.dispensa ?? '',
      observacoes: typeof armazenada.observacoes === 'string' ? armazenada.observacoes.slice(0, LIMITE_OBSERVACOES) : '',
      tipoLogradouro:
        typeof armazenada.tipoLogradouro === 'string' ? armazenada.tipoLogradouro.slice(0, LIMITE_TIPO_LOGRADOURO) : '',
    };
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
    ...(dados.motivo === 'RUF_NAO_LOCALIZADO' && { comunicacaoOficial: dados.comunicacaoOficial ?? false }),
    registradoEm: agora,
    formulario: limparFormulario(dados.formulario),
  };
  return { ...comStatus(v, 'PENDENTE'), tentativas: [...(v.tentativas ?? []), tentativa], atualizadoEm: agora };
}

/** Texto curto do motivo, incluindo o "qual" quando é Outro(s) motivo(s). */
export function descreverTentativa(t: TentativaSemSucesso): string {
  return t.motivo === 'OUTRO' && t.outroMotivo ? `Outro: ${t.outroMotivo}` : LABEL_MOTIVO_INSUCESSO[t.motivo];
}
