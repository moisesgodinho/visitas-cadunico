export type MotivoVisita =
  | 'AVERIGUACAO_UNIPESSOAL'
  | 'REVISAO_CADASTRAL'
  | 'DENUNCIA'
  | 'BPC_LOAS'
  | 'INCLUSAO'
  | 'ATUALIZACAO_ROTINA';

export type CondicaoPrioritaria =
  | 'IDOSO'
  | 'BAIXA_LOCOMOCAO'
  | 'PCD'
  | 'GESTANTE'
  | 'ZONA_RURAL'
  | 'URGENCIA_TECNICA';

export type StatusBeneficio = 'BLOQUEADO' | 'SUSPENSO' | 'CANCELADO' | 'ATIVO' | 'SEM_BENEFICIO';

export type StatusVisita = 'PENDENTE' | 'EM_ROTA' | 'VISITADO';

export type NivelPrioridade = 'ALTA' | 'MEDIA' | 'BAIXA';

export interface Visita {
  id: string;
  /** Data da solicitação no formato ISO (AAAA-MM-DD). Exibida como DD/MM/AAAA. */
  dataSolicitacao: string;
  nome: string;
  /** Somente os 11 dígitos, sem máscara. */
  cpf: string;
  rua: string;
  numero: string;
  complemento: string;
  bairro: string;
  referencia: string;
  motivo: MotivoVisita;
  condicoes: CondicaoPrioritaria[];
  beneficio: string;
  statusBeneficio: StatusBeneficio;
  status: StatusVisita;
  criadoEm: string;
  atualizadoEm: string;
  /** Registro do Formulário de Campo da visita atual (presente quando a situação é Visitado). */
  regularizacao?: Regularizacao;
  /** Registros de visitas anteriores, guardados quando a solicitação volta para a fila. */
  regularizacoesAnteriores?: Regularizacao[];
  /** Tentativas de visita sem sucesso (item 3.2 do Formulário de Campo). */
  tentativas?: TentativaSemSucesso[];
}

/** Motivos de entrevista não realizada (item 3.2 do Formulário de Campo, Anexo II). */
export type MotivoInsucesso =
  | 'ENDERECO_INEXISTENTE'
  | 'DOMICILIO_NAO_LOCALIZADO'
  | 'RUF_NAO_LOCALIZADO'
  | 'RUF_RECUSOU'
  | 'AMEACA_RISCO'
  | 'OUTRO';

/** Limite do texto de "Outro(s) motivo(s)" (item 3.2.3). */
export const LIMITE_OUTRO_MOTIVO = 80;

export interface TentativaSemSucesso {
  /** Data da tentativa (AAAA-MM-DD). */
  data: string;
  motivo: MotivoInsucesso;
  /** Obrigatório quando o motivo é OUTRO. */
  outroMotivo: string;
  observacoes: string;
  registradoEm: string;
}

export type TentativaDados = Omit<TentativaSemSucesso, 'registradoEm'>;

/** Limite de caracteres dos itens 4 e 5 do Formulário de Campo (Anexo II). */
export const LIMITE_TEXTO_CAMPO = 350;

/** Dados do Formulário de Campo (Anexo II) preenchidos ao regularizar a visita. */
export interface Regularizacao {
  /** Data da visita/entrevista (AAAA-MM-DD). */
  dataVisita: string;
  /** Item 4 – Informações coletadas em entrevista domiciliar. */
  informacoes: string;
  /** Item 5 – Conclusões. */
  conclusoes: string;
  /** Data/hora (ISO) em que o registro foi feito no sistema. */
  registradoEm: string;
}

export type RegularizacaoDados = Omit<Regularizacao, 'registradoEm'>;

/** Dados editáveis no formulário (sem campos de controle). */
export type VisitaDados = Omit<
  Visita,
  'id' | 'criadoEm' | 'atualizadoEm' | 'regularizacao' | 'regularizacoesAnteriores' | 'tentativas'
>;

export interface Regiao {
  id: string;
  nome: string;
  bairros: string[];
}

export interface DetalheScore {
  beneficio: number;
  motivo: number;
  condicoes: number;
  espera: number;
  total: number;
}

/** Visita com prioridade calculada no momento da exibição. */
export interface VisitaPriorizada extends Visita {
  score: number;
  nivel: NivelPrioridade;
  detalhe: DetalheScore;
  diasEspera: number;
  regiao: Regiao | null;
}
