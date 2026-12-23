export type MotivoVisita =
  /** Unipessoal (o código é de quando o motivo era "Averiguação Cadastral (Unipessoal)"). */
  | 'AVERIGUACAO_UNIPESSOAL'
  | 'AVERIGUACAO_CADASTRAL'
  | 'REVISAO_CADASTRAL'
  | 'DENUNCIA'
  | 'BPC_LOAS'
  | 'EXCLUSAO_RENDA_CNIS'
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

/**
 * Situações excepcionais em que não é exigida a entrevista em domicílio
 * (IN SAGICAD/MDS nº 20/2026, art. 1º, incisos I a IX e § 1º, com a redação da IN nº 22/2026).
 */
export type SituacaoDispensa =
  | 'AREA_VIOLENCIA'
  | 'DIFICIL_ACESSO'
  | 'CALAMIDADE'
  | 'PROTECAO'
  | 'SITUACAO_RUA'
  | 'INDIGENA'
  | 'QUILOMBOLA'
  | 'DOMICILIO_COLETIVO'
  | 'GPTE'
  | 'UNIPESSOAL_SEM_BENEFICIO';

/** Item 2 do Formulário de Campo – Motivo de cadastro em domicílio. */
export type MotivoCadastroDomicilio = 'UNIPESSOAL' | 'QUALIFICACAO' | 'LOCOMOCAO' | 'IRREGULARIDADE' | 'OUTRO';

/** Item 6 do Formulário de Campo – Encaminhamentos. */
export type Encaminhamento = 'POSTO' | 'SERVICOS_CRAS_CREAS' | 'DOCUMENTACAO' | 'GESTORES_PROGRAMAS' | 'OUTRO' | 'NENHUM';

/** Item 7 do Formulário de Campo – Identificação do(a) entrevistador(a) social. */
export interface Entrevistador {
  nome: string;
  /** Somente dígitos. */
  cpf: string;
  unidade: string;
  /** Somente dígitos. */
  telefone: string;
  email: string;
}

/** Itens 2, 6 e 7 do Formulário de Campo, preenchidos tanto na entrevista realizada quanto na não realizada. */
export interface FormularioCampo {
  motivosDomicilio: MotivoCadastroDomicilio[];
  /** Obrigatório quando motivosDomicilio inclui OUTRO (até 80 caracteres). */
  outroMotivoDomicilio: string;
  encaminhamentos: Encaminhamento[];
  /** Obrigatório quando encaminhamentos inclui OUTRO. */
  outroEncaminhamento: string;
  entrevistador: Entrevistador;
}

/** Preferências deste computador (ficam no navegador, como os demais dados). */
export interface Configuracao {
  /** Tentativas sem sucesso a partir das quais o aviso "Comunicar o RUF" aparece (IN 23/2026 sugere até 3). */
  tentativasParaComunicar: number;
  /** Item 7 pré-preenchido nos registros de visita. */
  entrevistador: Entrevistador;
  /** Nome do órgão municipal impresso na Comunicação Oficial (Anexo III). */
  orgao: string;
  /** Endereço do posto do Cadastro Único impresso na Comunicação Oficial (Anexo III). */
  enderecoPosto: string;
  /** Município/UF impresso no item 1.7 do Formulário de Campo (ex.: "Belo Horizonte/MG"). */
  municipio: string;
  /** Pontos que cada tentativa sem sucesso tira da prioridade (0 desliga). */
  pontosPorTentativa: number;
}

export interface Telefone {
  /** DDD + número, somente dígitos (10 ou 11). */
  numero: string;
  /** Telefone de recado (de outra pessoa, para deixar mensagem). */
  recado: boolean;
}

/** Quantos telefones podem ser informados por solicitação. */
export const MAX_TELEFONES = 2;

/** Situação do cadastro da família informada na solicitação (ao lado do nº do prontuário). */
export type TipoCadastro = 'NOVO' | 'ATUALIZACAO' | 'TRANSFERENCIA';

export interface Visita {
  id: string;
  /** Data da solicitação no formato ISO (AAAA-MM-DD). Exibida como DD/MM/AAAA. */
  dataSolicitacao: string;
  nome: string;
  /** Somente os 11 dígitos, sem máscara; '' quando a pessoa não tem CPF. */
  cpf: string;
  /** Número do prontuário da família no CRAS (opcional, texto livre). */
  prontuario: string;
  /** Cadastro novo, atualização ou transferência; '' se não informado. */
  tipoCadastro: TipoCadastro | '';
  /** Código familiar no Cadastro Único: 11 dígitos ou '' (item 1.3 do Formulário de Campo). */
  codigoFamiliar: string;
  /** Até MAX_TELEFONES telefones de contato. */
  telefones: Telefone[];
  /** Tipo do logradouro (RUA, AVENIDA...); '' nas solicitações antigas, em que ele pode estar junto com `rua`. */
  tipoLogradouro: string;
  /** Nome do logradouro, sem o tipo. */
  rua: string;
  numero: string;
  complemento: string;
  bairro: string;
  referencia: string;
  /** 8 dígitos ou '' (item 1.6 do Formulário de Campo). */
  cep: string;
  motivo: MotivoVisita;
  condicoes: CondicaoPrioritaria[];
  beneficio: string;
  statusBeneficio: StatusBeneficio;
  /** Data (AAAA-MM-DD) da última atualização do cadastro da família; '' se não informada. */
  ultimaAtualizacao: string;
  /** Situação que dispensa a entrevista em domicílio (IN 20/2026); '' se nenhuma. */
  dispensa: SituacaoDispensa | '';
  /** Observações da solicitação (ex.: "Vai solicitar BPC"); '' se não houver. Até LIMITE_OBSERVACOES caracteres. */
  observacoes: string;
  status: StatusVisita;
  criadoEm: string;
  atualizadoEm: string;
  /** Registro do Formulário de Campo da visita atual (presente quando a situação é Visitado). */
  regularizacao?: Regularizacao;
  /** Registros de visitas anteriores, guardados quando a solicitação volta para a fila. */
  regularizacoesAnteriores?: Regularizacao[];
  /** Tentativas de visita sem sucesso (item 3.2 do Formulário de Campo). */
  tentativas?: TentativaSemSucesso[];
  /** Controle do servidor: versão do registro (para detectar alterações simultâneas). */
  versao?: number;
  /** Controle do servidor: nome de quem fez a última alteração. */
  atualizadoPor?: string;
}

/** Motivos de entrevista não realizada (item 3.2 do Formulário de Campo, Anexo II). */
export type MotivoInsucesso =
  | 'ENDERECO_INEXISTENTE'
  | 'DOMICILIO_NAO_LOCALIZADO'
  | 'RUF_NAO_LOCALIZADO'
  | 'RUF_RECUSOU'
  | 'AMEACA_RISCO'
  | 'OUTRO'
  /** Recusa da entrevista no domicílio (IN 23/2026, Anexo I, item 2.6): registrada no item 3.2.3. */
  | 'RECUSA_DOMICILIO';

/** Limite do texto de "Outro(s) motivo(s)" (item 3.2.3). */
export const LIMITE_OUTRO_MOTIVO = 80;

export interface TentativaSemSucesso {
  /** Data da tentativa (AAAA-MM-DD). */
  data: string;
  motivo: MotivoInsucesso;
  /** Obrigatório quando o motivo é OUTRO. */
  outroMotivo: string;
  observacoes: string;
  /** Comunicação Oficial (Anexo III da IN 23/2026) deixada no local. */
  comunicacaoOficial?: boolean;
  registradoEm: string;
  /** Itens 2, 6 e 7 (ausentes em registros feitos antes desses campos existirem). */
  formulario?: FormularioCampo;
}

export type TentativaDados = Omit<TentativaSemSucesso, 'registradoEm' | 'formulario'> & { formulario: FormularioCampo };

/** Limite de caracteres dos itens 4 e 5 do Formulário de Campo (Anexo II). */
export const LIMITE_TEXTO_CAMPO = 350;

/** Limite de caracteres das observações da solicitação. */
export const LIMITE_OBSERVACOES = 350;

/** Dados do Formulário de Campo (Anexo II) preenchidos ao regularizar a visita. */
export interface Regularizacao {
  /** Data da visita/entrevista (AAAA-MM-DD). */
  dataVisita: string;
  /** Item 4 – Informações coletadas em entrevista domiciliar. */
  informacoes: string;
  /** Item 5 – Conclusões. */
  conclusoes: string;
  /** Indício de irregularidade mantido pelo RUF: subsidia o Relatório Circunstanciado (IN 18/2026). */
  indicioIrregularidade?: boolean;
  /** Data/hora (ISO) em que o registro foi feito no sistema. */
  registradoEm: string;
  /** Itens 2, 6 e 7 (ausentes em registros feitos antes desses campos existirem). */
  formulario?: FormularioCampo;
}

export type RegularizacaoDados = Omit<Regularizacao, 'registradoEm' | 'formulario'> & { formulario: FormularioCampo };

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
  /** Pontos por meses desde a última atualização cadastral. */
  desatualizacao: number;
  /** Pontos descontados pelas tentativas sem sucesso (já subtraídos do total). */
  tentativas: number;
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
