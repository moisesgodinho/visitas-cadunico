import type {
  CondicaoPrioritaria,
  MotivoInsucesso,
  MotivoVisita,
  NivelPrioridade,
  StatusBeneficio,
  StatusVisita,
} from './types';

interface Opcao<T extends string> {
  value: T;
  label: string;
  pontos: number;
}

export const MOTIVOS: Opcao<MotivoVisita>[] = [
  { value: 'AVERIGUACAO_UNIPESSOAL', label: 'Averiguação Cadastral (Unipessoal)', pontos: 25 },
  { value: 'REVISAO_CADASTRAL', label: 'Revisão Cadastral (Prazo)', pontos: 20 },
  { value: 'DENUNCIA', label: 'Apuração de Irregularidade / Denúncia', pontos: 30 },
  { value: 'BPC_LOAS', label: 'Solicitação / Manutenção BPC-LOAS', pontos: 25 },
  { value: 'INCLUSAO', label: 'Inclusão / Novo Cadastro', pontos: 10 },
  { value: 'ATUALIZACAO_ROTINA', label: 'Atualização de Rotina', pontos: 10 },
];

export const CONDICOES: Opcao<CondicaoPrioritaria>[] = [
  { value: 'IDOSO', label: 'Pessoa Idosa (60+)', pontos: 25 },
  { value: 'BAIXA_LOCOMOCAO', label: 'Baixa Locomoção / Acamado', pontos: 35 },
  { value: 'PCD', label: 'Pessoa com Deficiência (PcD)', pontos: 30 },
  { value: 'GESTANTE', label: 'Gestante de Risco / Puérpera', pontos: 25 },
  { value: 'ZONA_RURAL', label: 'Zona Rural / Difícil Acesso', pontos: 20 },
  { value: 'URGENCIA_TECNICA', label: 'Urgência Técnica (Coordenação)', pontos: 100 },
];

export const STATUS_BENEFICIO: Opcao<StatusBeneficio>[] = [
  { value: 'BLOQUEADO', label: 'Bloqueado', pontos: 50 },
  { value: 'SUSPENSO', label: 'Suspenso', pontos: 50 },
  { value: 'CANCELADO', label: 'Cancelado (Reversão)', pontos: 40 },
  { value: 'ATIVO', label: 'Ativo', pontos: 15 },
  { value: 'SEM_BENEFICIO', label: 'Não possui benefício', pontos: 5 },
];

export const STATUS_VISITA: { value: StatusVisita; label: string }[] = [
  { value: 'PENDENTE', label: 'Pendente' },
  { value: 'EM_ROTA', label: 'Em Rota' },
  { value: 'VISITADO', label: 'Visitado' },
];

export const NIVEIS: { value: NivelPrioridade; label: string }[] = [
  { value: 'ALTA', label: 'Alta' },
  { value: 'MEDIA', label: 'Média' },
  { value: 'BAIXA', label: 'Baixa' },
];

export const BENEFICIOS_SUGERIDOS = [
  'Bolsa Família',
  'BPC/LOAS',
  'Tarifa Social de Energia',
  'Auxílio Gás',
];

/** Limites de classificação: ALTA ≥ 80, MÉDIA 45–79, BAIXA < 45. */
export const LIMITE_ALTA = 80;
export const LIMITE_MEDIA = 45;

function mapa<T extends string>(lista: { value: T; label: string }[]): Record<T, string> {
  return Object.fromEntries(lista.map((o) => [o.value, o.label])) as Record<T, string>;
}

export const LABEL_MOTIVO = mapa(MOTIVOS);
export const LABEL_CONDICAO = mapa(CONDICOES);
export const LABEL_STATUS_BENEFICIO = mapa(STATUS_BENEFICIO);
export const LABEL_STATUS_VISITA = mapa(STATUS_VISITA);
export const LABEL_NIVEL = mapa(NIVEIS);

export const PONTOS_MOTIVO = Object.fromEntries(MOTIVOS.map((o) => [o.value, o.pontos])) as Record<MotivoVisita, number>;
export const PONTOS_CONDICAO = Object.fromEntries(CONDICOES.map((o) => [o.value, o.pontos])) as Record<CondicaoPrioritaria, number>;
export const PONTOS_STATUS_BENEFICIO = Object.fromEntries(STATUS_BENEFICIO.map((o) => [o.value, o.pontos])) as Record<StatusBeneficio, number>;

/** Motivos do item 3.2, agrupados como no Formulário de Campo (Anexo II). */
export const GRUPOS_INSUCESSO: { titulo: string; motivos: MotivoInsucesso[] }[] = [
  { titulo: '3.2.1 Família não localizada', motivos: ['ENDERECO_INEXISTENTE', 'DOMICILIO_NAO_LOCALIZADO'] },
  { titulo: '3.2.2 Família localizada', motivos: ['RUF_NAO_LOCALIZADO', 'RUF_RECUSOU', 'AMEACA_RISCO'] },
  { titulo: '3.2.3 Outro(s) motivo(s)', motivos: ['OUTRO'] },
];

export const LABEL_MOTIVO_INSUCESSO: Record<MotivoInsucesso, string> = {
  ENDERECO_INEXISTENTE: 'Endereço inexistente',
  DOMICILIO_NAO_LOCALIZADO: 'Domicílio não localizado',
  RUF_NAO_LOCALIZADO: 'RUF não localizado',
  RUF_RECUSOU: 'RUF recusou a prestar informação',
  AMEACA_RISCO: 'Ameaça ou risco à equipe',
  OUTRO: 'Outro(s) motivo(s)',
};

/** Encaminhamentos previstos no Anexo I (item 3.3) para cada motivo. */
export const ORIENTACAO_INSUCESSO: Partial<Record<MotivoInsucesso, string>> = {
  ENDERECO_INEXISTENTE:
    'Realizar os procedimentos de apuração de indícios de fraude (IN SAGICAD/MDS nº 18/2026) e, se for o caso, excluir o cadastro (arts. 24 e 25 da Portaria nº 810/2022).',
  DOMICILIO_NAO_LOCALIZADO:
    'Contatar a família para verificar o endereço e convocar o RUF ao posto para correção e novo agendamento. Após pelo menos 3 tentativas sem retorno, comunicar o RUF que o cadastro poderá ser excluído por desatualização cadastral. Se o local não for um domicílio, seguir a apuração de indícios de fraude.',
  RUF_NAO_LOCALIZADO:
    'Contatar o RUF para novo agendamento. Após pelo menos 3 tentativas, comunicar que o cadastro poderá ser excluído por desatualização cadastral. Em situação do art. 22, I a V, da Portaria MC nº 810/2022, substituir o RUF e realizar o cadastro com o novo RF.',
  RUF_RECUSOU: 'O cadastro deverá ser excluído, conforme o art. 25 da Portaria nº 810/2022.',
  AMEACA_RISCO:
    'Interromper a entrevista e deixar o local. Realizar nova tentativa de agendamento; após pelo menos 3 tentativas, comunicar o RUF sobre a possível exclusão por desatualização cadastral. Não confundir com domicílio em área de violência (IN SAGICAD/MDS nº 20/2026, art. 1º, I).',
};

/** A partir deste número de tentativas sem sucesso, a norma pede comunicar o RUF. */
export const TENTATIVAS_PARA_COMUNICAR = 3;
