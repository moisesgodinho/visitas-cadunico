import type {
  CondicaoPrioritaria,
  Encaminhamento,
  MotivoCadastroDomicilio,
  MotivoInsucesso,
  SituacaoDispensa,
  MotivoVisita,
  NivelPrioridade,
  StatusBeneficio,
  StatusVisita,
  TipoCadastro,
} from './types';

interface Opcao<T extends string> {
  value: T;
  label: string;
  pontos: number;
}

export const MOTIVOS: Opcao<MotivoVisita>[] = [
  // O código antigo (de quando os dois eram um motivo só) continua: o que já foi registrado fica como Unipessoal.
  { value: 'AVERIGUACAO_UNIPESSOAL', label: 'Unipessoal', pontos: 25 },
  { value: 'AVERIGUACAO_CADASTRAL', label: 'Averiguação Cadastral', pontos: 25 },
  { value: 'REVISAO_CADASTRAL', label: 'Revisão Cadastral (Prazo)', pontos: 20 },
  { value: 'DENUNCIA', label: 'Apuração de Irregularidade / Denúncia', pontos: 30 },
  { value: 'BPC_LOAS', label: 'Solicitação / Manutenção BPC-LOAS', pontos: 25 },
  { value: 'EXCLUSAO_RENDA_CNIS', label: 'Exclusão de Pessoa com Renda (CNIS)', pontos: 20 },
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

export const TIPOS_CADASTRO: { value: TipoCadastro; label: string }[] = [
  { value: 'NOVO', label: 'Cadastro novo' },
  { value: 'ATUALIZACAO', label: 'Atualização' },
  { value: 'TRANSFERENCIA', label: 'Transferência' },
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
export const LABEL_TIPO_CADASTRO = mapa(TIPOS_CADASTRO);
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
  { titulo: '3.2.3 Outro(s) motivo(s)', motivos: ['RECUSA_DOMICILIO', 'OUTRO'] },
];

export const LABEL_MOTIVO_INSUCESSO: Record<MotivoInsucesso, string> = {
  ENDERECO_INEXISTENTE: 'Endereço inexistente',
  DOMICILIO_NAO_LOCALIZADO: 'Domicílio não localizado',
  RUF_NAO_LOCALIZADO: 'RUF não localizado',
  RUF_RECUSOU: 'RUF recusou a prestar informação',
  AMEACA_RISCO: 'Ameaça ou risco à equipe',
  OUTRO: 'Outro(s) motivo(s)',
  RECUSA_DOMICILIO: 'Família recusou a entrevista no domicílio',
};

/** Orientações do Anexo I da IN SAGICAD/MDS nº 23/2026 (item 5.4 e, para a recusa no domicílio, itens 2.5 e 2.6). */
export const ORIENTACAO_INSUCESSO: Partial<Record<MotivoInsucesso, string>> = {
  ENDERECO_INEXISTENTE:
    'Realizar os procedimentos de apuração de indícios de irregularidades (IN SAGICAD/MDS nº 18/2026) e, se for o caso, excluir o cadastro (arts. 24 e 25 da Portaria MC nº 810/2022).',
  DOMICILIO_NAO_LOCALIZADO:
    'Se houver possível erro no endereço, contatar a família e convocar o RUF ao posto para corrigir o endereço e agendar o Cadastro Domiciliar. Sugere-se até 3 tentativas (o município define a quantidade). Se o local não for um domicílio (comércio, escola etc.) e ninguém morar ali, seguir a apuração de indícios de irregularidades (IN 18/2026) e, se for o caso, excluir o cadastro.',
  RUF_NAO_LOCALIZADO:
    'Contatar o RUF para novo agendamento. Se não for localizado ou não der retorno, a gestão pode deixar no local a Comunicação Oficial (Anexo III) informando que o cadastro poderá ser excluído por desatualização cadastral. Sugere-se até 3 tentativas (o município define a quantidade). Em situação do art. 22, I a V, da Portaria MC nº 810/2022, substituir o RF e realizar o cadastro com a nova pessoa designada.',
  RUF_RECUSOU: 'O cadastro deverá ser excluído, conforme o art. 25, II, da Portaria MC nº 810/2022.',
  AMEACA_RISCO:
    'Interromper a entrevista e deixar o local sem confrontar o RUF. Realizar nova tentativa de agendamento; sem retorno, comunicar o RUF que o cadastro poderá ser excluído por desatualização cadastral. Não confundir com domicílio em área de violência, que é hipótese de dispensa da entrevista em domicílio (IN SAGICAD/MDS nº 20/2026, art. 1º, I).',
  RECUSA_DOMICILIO:
    'Informar que a entrevista no domicílio é obrigatória e as repercussões no cadastro e nos benefícios. Se a família mantiver a recusa, ela pode ser atendida no posto do Cadastro Único, mas sem a marcação "Em domicílio" no campo 1.08 do formulário de cadastramento. Não é o mesmo que "RUF recusou a prestar informação", que leva à exclusão do cadastro.',
};

/** Valor inicial da configuração: a IN 23/2026 sugere até 3 tentativas, mas o município define a quantidade. */
export const TENTATIVAS_PARA_COMUNICAR_PADRAO = 3;

/** Item 2 do Formulário de Campo (Anexo II). */
export const MOTIVOS_DOMICILIO: { value: MotivoCadastroDomicilio; label: string }[] = [
  { value: 'UNIPESSOAL', label: '2.1 Família unipessoal' },
  { value: 'QUALIFICACAO', label: '2.2 Ação de Qualificação Cadastral (Averiguação e Revisão)' },
  { value: 'LOCOMOCAO', label: '2.3 Família com dificuldade de locomoção' },
  { value: 'IRREGULARIDADE', label: '2.4 Apuração de indícios de irregularidades' },
  { value: 'OUTRO', label: '2.5 Outro(s)' },
];

/** Item 6 do Formulário de Campo (Anexo II). */
export const ENCAMINHAMENTOS: { value: Encaminhamento; label: string }[] = [
  { value: 'POSTO', label: '6.1 Atualização ou inclusão no CRAS/posto do Cadastro Único' },
  { value: 'SERVICOS_CRAS_CREAS', label: '6.2 Serviços no CRAS/CREAS' },
  { value: 'DOCUMENTACAO', label: '6.3 Serviços de documentação' },
  { value: 'GESTORES_PROGRAMAS', label: '6.4 Comunicação a gestores de programas de que a família é beneficiária' },
  { value: 'OUTRO', label: '6.5 Outro(s)' },
  { value: 'NENHUM', label: '6.6 Nenhum' },
];

/** Situações de dispensa da entrevista em domicílio (IN SAGICAD/MDS nº 20/2026, art. 1º, com a redação da IN nº 22/2026). */
export const SITUACOES_DISPENSA: { value: SituacaoDispensa; label: string }[] = [
  { value: 'AREA_VIOLENCIA', label: 'Domicílio em área de violência' },
  { value: 'DIFICIL_ACESSO', label: 'Domicílio em localidade de difícil acesso' },
  { value: 'CALAMIDADE', label: 'Município em calamidade, emergência ou desastre' },
  { value: 'PROTECAO', label: 'Família em programa de proteção ou medida protetiva' },
  { value: 'SITUACAO_RUA', label: 'Família em situação de rua' },
  { value: 'INDIGENA', label: 'Família indígena' },
  { value: 'QUILOMBOLA', label: 'Família quilombola' },
  { value: 'DOMICILIO_COLETIVO', label: 'Família em domicílio coletivo' },
  { value: 'GPTE', label: 'Outro Grupo Populacional Tradicional e Específico (GPTE)' },
  { value: 'UNIPESSOAL_SEM_BENEFICIO', label: 'Unipessoal que não recebe programa ou benefício federal (§ 1º)' },
];

/**
 * Até esta data, a entrevista em domicílio não é exigida para requerentes e beneficiários do BPC nem para a
 * atualização de unipessoais que já recebem o Bolsa Família (Portaria MDS nº 1.199/2026).
 */
export const FIM_SUSPENSAO_BPC = '2027-07-01';

/** Cadastro desatualizado: 1 ponto por mês completo desde a última atualização, até o limite abaixo. */
export const PONTOS_POR_MES_DESATUALIZADO = 1;
export const LIMITE_PONTOS_DESATUALIZACAO = 48;

/**
 * Tentativa sem sucesso: a família desce um pouco na fila (pontos por tentativa, ajustáveis em Configurações) e
 * volta a subir com os dias de espera. Só as primeiras tentativas contam, para ela não sumir do fim da fila.
 */
export const PONTOS_POR_TENTATIVA_PADRAO = 15;
export const MAX_PONTOS_POR_TENTATIVA = 50;
export const MAX_TENTATIVAS_DESCONTADAS = 3;

export const LABEL_MOTIVO_DOMICILIO = mapa(MOTIVOS_DOMICILIO);
export const LABEL_ENCAMINHAMENTO = mapa(ENCAMINHAMENTOS);
export const LABEL_DISPENSA = mapa(SITUACOES_DISPENSA);
