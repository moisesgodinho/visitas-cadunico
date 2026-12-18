/**
 * Normas e anexos citados no sistema, com os endereços oficiais (site do MDS no gov.br).
 * Os documentos abrem fora da intranet: é preciso acesso à internet.
 */

export type IdNorma =
  | 'IN21'
  | 'ANEXO_I'
  | 'ANEXO_II'
  | 'ANEXO_III'
  | 'IN20'
  | 'IN18'
  | 'P1199'
  | 'P810'
  | 'INFORME93';

export interface LinkDocumento {
  rotulo: string;
  url: string;
}

export interface Norma {
  id: IdNorma;
  /** Nome curto usado nos links. */
  sigla: string;
  titulo: string;
  /** Número, data ou observação sobre a versão. */
  detalhe: string;
  paraQueServe: string;
  /** Onde a norma aparece neste sistema. */
  noSistema: string[];
  /** O primeiro é o documento principal (usado nos links espalhados pelo sistema). */
  links: LinkDocumento[];
}

export interface GrupoNormas {
  titulo: string;
  normas: IdNorma[];
}

const BASE = 'https://www.gov.br/mds/pt-br';
const ANEXOS_IN_23 = `${BASE}/acesso-a-informacao/legislacao/instrucoes/AnexosdaIN232026.pdf`;
const ANEXOS_IN_21_ORIGINAL = `${BASE}/acesso-a-informacao/legislacao/instrucoes/AnexoINn21.pdf`;

export const NORMAS: Record<IdNorma, Norma> = {
  IN21: {
    id: 'IN21',
    sigla: 'IN SAGICAD nº 21/2026',
    titulo: 'Instrução Normativa SAGICAD/MDS nº 21/2026',
    detalhe: 'De 4 de maio de 2026. Regras nacionais do cadastramento em domicílio.',
    paraQueServe:
      'Define quando e como fazer a entrevista do Cadastro Único no domicílio da família: organização das visitas pela gestão municipal, equipe de campo (o entrevistador vai acompanhado de outra pessoa da equipe, art. 4º, IV) e registro de cada visita no Formulário de Campo.',
    noSistema: [
      'Fila de visitas, roteiros e situação Em Rota',
      'Campo "Acompanhante" no PDF do roteiro',
      'Registro das visitas realizadas e sem sucesso',
    ],
    links: [
      {
        rotulo: 'Texto da IN nº 21/2026 (PDF)',
        url: `${BASE}/acesso-a-informacao/legislacao/instrucoes/INSTRUONORMATIVASAGICADN21DE4DEMAIODE2026INSTRUONORMATIVASAGICADN21DE4DEMAIODE2026.pdf`,
      },
    ],
  },
  ANEXO_I: {
    id: 'ANEXO_I',
    sigla: 'Anexo I',
    titulo: 'Anexo I: Orientações técnicas do cadastramento em domicílio',
    detalhe: 'Anexo da IN nº 21/2026, na versão atualizada pela IN SAGICAD/MDS nº 23/2026.',
    paraQueServe:
      'Detalha os procedimentos da visita: como priorizar as famílias (por exemplo, cadastros desatualizados há mais tempo), o que fazer em cada motivo de entrevista não realizada (sugere até 3 tentativas, a critério do município, e a Comunicação Oficial quando o responsável não é localizado) e como registrar e acompanhar os resultados.',
    noSistema: [
      'Orientação mostrada ao registrar "Sem sucesso"',
      'Pontos por desatualização cadastral na prioridade',
      'Número de tentativas em Configurações',
      'Resultado do mês na aba Visitados',
    ],
    links: [
      { rotulo: 'Anexos atualizados pela IN nº 23/2026 (PDF)', url: ANEXOS_IN_23 },
      { rotulo: 'Versão original dos anexos da IN nº 21 (PDF)', url: ANEXOS_IN_21_ORIGINAL },
    ],
  },
  ANEXO_II: {
    id: 'ANEXO_II',
    sigla: 'Anexo II',
    titulo: 'Anexo II: Formulário de Campo',
    detalhe: 'Anexo da IN nº 21/2026, na versão atualizada pela IN SAGICAD/MDS nº 23/2026.',
    paraQueServe:
      'Formulário preenchido em cada visita: data, família, motivo do cadastro em domicílio (item 2), entrevista realizada ou não e o motivo (item 3), informações coletadas (item 4), conclusões (item 5), encaminhamentos (item 6) e identificação do entrevistador (item 7).',
    noSistema: [
      'Formulário de Campo impresso (o próprio modelo oficial, já preenchido)',
      'Telas "Regularizar" e "Sem sucesso"',
      'Histórico da visita',
      'Planilha de Visitados (.xlsx)',
    ],
    links: [{ rotulo: 'Anexos atualizados pela IN nº 23/2026 (PDF)', url: ANEXOS_IN_23 }],
  },
  ANEXO_III: {
    id: 'ANEXO_III',
    sigla: 'Anexo III',
    titulo: 'Anexo III: Comunicação Oficial',
    detalhe: 'Anexo da IN nº 21/2026, na versão atualizada pela IN SAGICAD/MDS nº 23/2026.',
    paraQueServe:
      'Modelo de aviso deixado no domicílio quando o responsável familiar não é localizado. Convoca a família a atualizar o cadastro no posto do Cadastro Único e informa que, sem atualização, o cadastro pode ser excluído e os benefícios bloqueados, suspensos ou cancelados.',
    noSistema: [
      'Botão "Imprimir Comunicação Oficial" no "Sem sucesso" e no histórico',
      'Órgão e endereço do posto em Configurações',
    ],
    links: [{ rotulo: 'Anexos atualizados pela IN nº 23/2026 (PDF)', url: ANEXOS_IN_23 }],
  },
  IN20: {
    id: 'IN20',
    sigla: 'IN SAGICAD nº 20/2026',
    titulo: 'Instrução Normativa SAGICAD/MDS nº 20/2026',
    detalhe: 'De 21 de janeiro de 2026, com as alterações da IN SAGICAD/MDS nº 22/2026 (texto consolidado).',
    paraQueServe:
      'Lista as situações em que a entrevista em domicílio é dispensada: área de violência, localidade de difícil acesso, calamidade ou emergência, programa de proteção, situação de rua, famílias indígenas, quilombolas e de outros grupos tradicionais, domicílio coletivo e unipessoais sem benefício federal. Nesses casos a família pode ser convocada ao posto ou atendida em mutirão.',
    noSistema: [
      'Campo "Situação de dispensa" na solicitação',
      'Aviso ao marcar Zona Rural / Difícil Acesso',
      'Etiqueta de dispensa na fila e coluna na planilha',
    ],
    links: [
      {
        rotulo: 'Texto consolidado da IN nº 20/2026 (PDF)',
        url: `${BASE}/acesso-a-informacao/legislacao/instrucoes/instrucao-normativa-sagicad-mds-no-20-de-21-de-janeiro-de-2026/InstrucaoNormativaSAGICAD_MDSn20Consolidada.pdf`,
      },
      {
        rotulo: 'Anexo: identificação e registro das situações (PDF)',
        url: `${BASE}/acesso-a-informacao/legislacao/instrucoes/instrucao-normativa-sagicad-mds-no-20-de-21-de-janeiro-de-2026/AnexoINn20Consolidada.pdf`,
      },
      {
        rotulo: 'IN nº 22/2026, que alterou a IN nº 20 (DOU, PDF)',
        url: `${BASE}/acesso-a-informacao/legislacao/instrucoes/INSTRUCAONORMATIVASAGICAD_MDSN22DE3DEAGOSTODE2026DOUImprensaNacional.pdf`,
      },
    ],
  },
  IN18: {
    id: 'IN18',
    sigla: 'IN SAGICAD/MDS nº 18/2026',
    titulo: 'Instrução Normativa SAGICAD/MDS nº 18/2026',
    detalhe: 'De 16 de janeiro de 2026. Gestão de riscos e tratamento de irregularidades.',
    paraQueServe:
      'Trata da prevenção e do tratamento de indícios de irregularidade no Cadastro Único. Os indícios são comunicados por meio do Relatório Circunstanciado (modelo na página da norma), e o Formulário de Campo da visita serve de base para esse relatório.',
    noSistema: [
      'Opção "Indício de irregularidade" ao regularizar a visita',
      'Orientações de alguns motivos de "Sem sucesso"',
    ],
    links: [
      {
        rotulo: 'Página da IN nº 18/2026 e modelo do Relatório Circunstanciado',
        url: `${BASE}/acesso-a-informacao/legislacao/instrucoes/instrucao-normativa-sagicad-mds-no-18-de-16-de-janeiro-de-2026`,
      },
    ],
  },
  P1199: {
    id: 'P1199',
    sigla: 'Portaria MDS nº 1.199/2026',
    titulo: 'Portaria MDS nº 1.199/2026',
    detalhe: 'De 15 de julho de 2026. Explicada no Informe Cadastro Único nº 97.',
    paraQueServe:
      'Adia para 1º de julho de 2027 a exigência de entrevista em domicílio para requerentes e beneficiários do BPC e para a atualização cadastral de famílias unipessoais do Bolsa Família. Até lá essas famílias podem ser atendidas no posto.',
    noSistema: ['Aviso ao escolher o motivo "Solicitação / Manutenção BPC-LOAS"'],
    links: [
      {
        rotulo: 'Informe Cadastro Único nº 97 (PDF)',
        url: `${BASE}/acoes-e-programas/cadastro-unico/informes/2026/informe_cadastro_unico_n_97_reeditado.pdf`,
      },
    ],
  },
  P810: {
    id: 'P810',
    sigla: 'Portaria MC nº 810/2022',
    titulo: 'Portaria MC nº 810/2022',
    detalhe: 'De 14 de setembro de 2022. Regulamento do Cadastro Único.',
    paraQueServe:
      'Regulamenta a gestão do Cadastro Único: atualização do cadastro a cada dois anos, substituição do responsável familiar (art. 22) e exclusão de cadastros (arts. 24 e 25), entre outros pontos.',
    noSistema: ['Orientações de "Sem sucesso" (substituição do RF e exclusão do cadastro)'],
    links: [
      {
        rotulo: 'Página da Portaria nº 810/2022',
        url: `${BASE}/acesso-a-informacao/legislacao/portaria/portaria-mc-no-810-de-14-de-setembro-de-2022`,
      },
    ],
  },
  INFORME93: {
    id: 'INFORME93',
    sigla: 'Informe nº 93',
    titulo: 'Informe Cadastro Único nº 93',
    detalhe: 'De 11 de maio de 2026. Material de apoio do MDS.',
    paraQueServe:
      'Explica a IN nº 21/2026 aos municípios: o que muda no cadastramento em domicílio e como usar o Formulário de Campo, inclusive para subsidiar o Relatório Circunstanciado.',
    noSistema: ['Leitura de apoio para a equipe'],
    links: [
      {
        rotulo: 'Informe nº 93 (PDF)',
        url: `${BASE}/acoes-e-programas/cadastro-unico/informes/2026/informe_cadastro_unico_n_93.pdf`,
      },
    ],
  },
};

export const GRUPOS_NORMAS: GrupoNormas[] = [
  { titulo: 'Cadastramento em domicílio', normas: ['IN21', 'ANEXO_I', 'ANEXO_II', 'ANEXO_III'] },
  { titulo: 'Dispensa e suspensão da entrevista em domicílio', normas: ['IN20', 'P1199'] },
  { titulo: 'Irregularidades e regras gerais do Cadastro Único', normas: ['IN18', 'P810'] },
  { titulo: 'Material de apoio', normas: ['INFORME93'] },
];
