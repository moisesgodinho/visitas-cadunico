import type {
  CondicaoPrioritaria,
  MotivoInsucesso,
  MotivoVisita,
  Regiao,
  StatusBeneficio,
  StatusVisita,
  Visita,
} from '../types';
import { completarCPF } from '../utils/cpf';
import { adicionarDias, dateParaISO } from '../utils/date';

/** Dados fictícios para testes. As datas são relativas ao dia em que os mocks são carregados. */

export function criarRegioesExemplo(): Regiao[] {
  return [
    {
      id: 'reg-1',
      nome: 'Região 1 - Centro e Entorno',
      bairros: ['Centro', 'Vila Nova', 'Jardim América', 'São José'],
    },
    {
      id: 'reg-2',
      nome: 'Região 2 - Setor Leste',
      bairros: ['Bela Vista', 'Parque das Flores', 'Vila Esperança', 'Jardim Primavera', 'Conjunto Habitacional Sol Nascente'],
    },
    {
      id: 'reg-3',
      nome: 'Região 3 - Zona Rural',
      bairros: ['Sítio Boa Vista', 'Assentamento Nova Conquista', 'Povoado Lagoa Grande', 'Comunidade Capão Seco'],
    },
  ];
}

interface Semente {
  diasAtras: number;
  nome: string;
  cpfBase: string;
  rua: string;
  numero: string;
  complemento?: string;
  bairro: string;
  referencia?: string;
  motivo: MotivoVisita;
  condicoes: CondicaoPrioritaria[];
  beneficio?: string;
  statusBeneficio: StatusBeneficio;
  status?: StatusVisita;
  /** Para visitas já realizadas: quando aconteceram e o registro do Formulário de Campo. */
  visita?: { haDias: number; informacoes: string; conclusoes: string };
  /** Tentativas sem sucesso já registradas (item 3.2 do Formulário de Campo). */
  tentativas?: { haDias: number; motivo: MotivoInsucesso; outroMotivo?: string; observacoes?: string }[];
}

const SEMENTES: Semente[] = [
  { diasAtras: 12, nome: 'Maria Aparecida dos Santos', cpfBase: '529982247', rua: 'Rua Sete de Setembro', numero: '145', bairro: 'Centro', referencia: 'Ao lado da padaria Pão Quente', motivo: 'AVERIGUACAO_UNIPESSOAL', condicoes: ['IDOSO'], beneficio: 'Bolsa Família', statusBeneficio: 'BLOQUEADO' },
  { diasAtras: 3, nome: 'José Carlos Ferreira', cpfBase: '153509460', rua: 'Rua das Acácias', numero: '22', complemento: 'Casa 2', bairro: 'Vila Nova', motivo: 'BPC_LOAS', condicoes: ['BAIXA_LOCOMOCAO', 'IDOSO'], beneficio: 'BPC/LOAS', statusBeneficio: 'SUSPENSO' },
  { diasAtras: 30, nome: 'Ana Paula Oliveira Lima', cpfBase: '286271371', rua: 'Avenida Brasil', numero: '890', complemento: 'Apto 12', bairro: 'Jardim América', referencia: 'Prédio azul em frente à escola', motivo: 'REVISAO_CADASTRAL', condicoes: [], beneficio: 'Bolsa Família', statusBeneficio: 'ATIVO',
    tentativas: [
      { haDias: 24, motivo: 'RUF_NAO_LOCALIZADO', observacoes: 'Vizinha informou que a responsável trabalha durante o dia.' },
      { haDias: 15, motivo: 'RUF_NAO_LOCALIZADO', observacoes: 'Retorno no fim da tarde; ninguém atendeu.' },
      { haDias: 6, motivo: 'OUTRO', outroMotivo: 'Portaria do prédio não autorizou a entrada', observacoes: 'Deixado aviso com o porteiro.' },
    ] },
  { diasAtras: 5, nome: 'Francisca Rodrigues Sousa', cpfBase: '742913805', rua: 'Rua Santo Antônio', numero: '310', bairro: 'São José', motivo: 'DENUNCIA', condicoes: [], beneficio: 'Bolsa Família', statusBeneficio: 'ATIVO' },
  { diasAtras: 1, nome: 'Antônio Marcos Pereira', cpfBase: '618374920', rua: 'Rua do Comércio', numero: '78', bairro: 'Centro', motivo: 'ATUALIZACAO_ROTINA', condicoes: [], statusBeneficio: 'SEM_BENEFICIO' },
  { diasAtras: 8, nome: 'Luzia Gomes da Silva', cpfBase: '390572816', rua: 'Rua Ipê Amarelo', numero: '15', bairro: 'Bela Vista', referencia: 'Portão verde', motivo: 'AVERIGUACAO_UNIPESSOAL', condicoes: ['PCD'], beneficio: 'Bolsa Família', statusBeneficio: 'CANCELADO' },
  { diasAtras: 20, nome: 'Raimundo Nonato Alves', cpfBase: '804615273', rua: 'Rua Girassol', numero: '402', bairro: 'Parque das Flores', motivo: 'BPC_LOAS', condicoes: ['PCD', 'BAIXA_LOCOMOCAO'], beneficio: 'BPC/LOAS', statusBeneficio: 'BLOQUEADO' },
  { diasAtras: 2, nome: 'Juliana Costa Barbosa', cpfBase: '257830164', rua: 'Rua da Esperança', numero: '57', complemento: 'Fundos', bairro: 'Vila Esperança', motivo: 'INCLUSAO', condicoes: ['GESTANTE'], statusBeneficio: 'SEM_BENEFICIO' },
  { diasAtras: 15, nome: 'Sebastião Ribeiro Neto', cpfBase: '963182047', rua: 'Rua Primavera', numero: '1001', bairro: 'Jardim Primavera', motivo: 'REVISAO_CADASTRAL', condicoes: ['IDOSO'], beneficio: 'Tarifa Social de Energia', statusBeneficio: 'ATIVO' },
  { diasAtras: 4, nome: 'Patrícia Mendes Cardoso', cpfBase: '471206398', rua: 'Rua Ipê Roxo', numero: '88', bairro: 'Bela Vista', motivo: 'ATUALIZACAO_ROTINA', condicoes: [], beneficio: 'Auxílio Gás', statusBeneficio: 'ATIVO' },
  { diasAtras: 6, nome: 'Benedita Conceição Rocha', cpfBase: '185649302', rua: 'Estrada Municipal km 12', numero: 'S/N', bairro: 'Sítio Boa Vista', referencia: 'Depois da ponte de madeira, porteira branca', motivo: 'AVERIGUACAO_UNIPESSOAL', condicoes: ['ZONA_RURAL', 'IDOSO'], beneficio: 'Bolsa Família', statusBeneficio: 'SUSPENSO' },
  { diasAtras: 25, nome: 'Manoel Messias Araújo', cpfBase: '639517284', rua: 'Rua Principal', numero: '12', bairro: 'Povoado Lagoa Grande', referencia: 'Próximo à igreja', motivo: 'REVISAO_CADASTRAL', condicoes: ['ZONA_RURAL'], beneficio: 'Bolsa Família', statusBeneficio: 'ATIVO' },
  { diasAtras: 1, nome: 'Rosângela Martins Teixeira', cpfBase: '820473156', rua: 'Lote 34', numero: '34', bairro: 'Assentamento Nova Conquista', motivo: 'DENUNCIA', condicoes: ['ZONA_RURAL', 'URGENCIA_TECNICA'], beneficio: 'Bolsa Família', statusBeneficio: 'ATIVO' },
  { diasAtras: 10, nome: 'Edson Luiz Monteiro', cpfBase: '347186925', rua: 'Rua Beira Rio', numero: '9', bairro: 'Comunidade Capão Seco', motivo: 'INCLUSAO', condicoes: ['ZONA_RURAL'], statusBeneficio: 'SEM_BENEFICIO' },
  { diasAtras: 9, nome: 'Cláudia Regina Nascimento', cpfBase: '596031847', rua: 'Rua Bahia', numero: '230', bairro: 'Vila Nova', motivo: 'INCLUSAO', condicoes: [], statusBeneficio: 'SEM_BENEFICIO' },
  { diasAtras: 18, nome: 'Severino Batista Lopes', cpfBase: '714852039', rua: 'Rua das Margaridas', numero: '66', bairro: 'Parque das Flores', motivo: 'ATUALIZACAO_ROTINA', condicoes: ['IDOSO'], beneficio: 'Tarifa Social de Energia', statusBeneficio: 'ATIVO',
    tentativas: [{ haDias: 5, motivo: 'DOMICILIO_NAO_LOCALIZADO', observacoes: 'Numeração da rua não segue a ordem; voltar com o ponto de referência.' }] },
  { diasAtras: 7, nome: 'Daniela Fernandes Pinto', cpfBase: '268594130', rua: 'Quadra 5', numero: '17', complemento: 'Bloco B', bairro: 'Conjunto Habitacional Sol Nascente', motivo: 'AVERIGUACAO_UNIPESSOAL', condicoes: ['GESTANTE'], beneficio: 'Bolsa Família', statusBeneficio: 'BLOQUEADO' },
  { diasAtras: 40, nome: 'Geraldo Magela Correia', cpfBase: '935728461', rua: 'Rua Goiás', numero: '501', bairro: 'Jardim América', motivo: 'BPC_LOAS', condicoes: ['IDOSO'], beneficio: 'BPC/LOAS', statusBeneficio: 'ATIVO', status: 'EM_ROTA' },
  { diasAtras: 35, nome: 'Terezinha de Jesus Moura', cpfBase: '402619578', rua: 'Rua Sete de Setembro', numero: '320', bairro: 'Centro', motivo: 'REVISAO_CADASTRAL', condicoes: ['IDOSO', 'BAIXA_LOCOMOCAO'], beneficio: 'Bolsa Família', statusBeneficio: 'SUSPENSO', status: 'VISITADO',
    visita: { haDias: 3, informacoes: 'Casa de alvenaria com 4 cômodos, em bom estado. Reside com o neto de 17 anos, estudante. Renda declarada: aposentadoria de um salário mínimo. Documentos conferidos sem divergências.', conclusoes: 'Composição familiar confirmada e cadastro atualizado em domicílio. Indicado acompanhamento pelo CRAS devido à baixa mobilidade.' } },
  { diasAtras: 28, nome: 'Marlene Aparecida Fonseca', cpfBase: '506183729', rua: 'Rua das Hortênsias', numero: '210', bairro: 'Parque das Flores', motivo: 'AVERIGUACAO_UNIPESSOAL', condicoes: [], beneficio: 'Bolsa Família', statusBeneficio: 'BLOQUEADO', status: 'VISITADO',
    visita: { haDias: 6, informacoes: 'Família unipessoal confirmada no local. Moradia simples, cedida por parente. Declarou trabalho informal como diarista, com renda variável de cerca de R$ 600 mensais.', conclusoes: 'Sem inconsistências identificadas. Averiguação concluída e dados atualizados; benefício pode ser desbloqueado.' } },
  { diasAtras: 22, nome: 'Joaquim Pedro Albuquerque', cpfBase: '843027516', rua: 'Estrada da Lagoa', numero: 'S/N', bairro: 'Povoado Lagoa Grande', referencia: 'Casa amarela após o campo de futebol', motivo: 'BPC_LOAS', condicoes: ['ZONA_RURAL', 'PCD'], beneficio: 'BPC/LOAS', statusBeneficio: 'SUSPENSO', status: 'VISITADO',
    visita: { haDias: 1, informacoes: 'Acesso por estrada de terra, cerca de 40 minutos da sede. Pessoa com deficiência física, usa cadeira de rodas. Reside com a mãe idosa, que é a cuidadora.', conclusoes: 'Mantidos os critérios do BPC. Cadastro atualizado; família orientada sobre a próxima revisão cadastral.' } },
  { diasAtras: 2, nome: 'Paulo Henrique Vieira', cpfBase: '781340925', rua: 'Rua Nova', numero: '45', bairro: 'Santa Luzia', referencia: 'Bairro ainda sem região cadastrada', motivo: 'ATUALIZACAO_ROTINA', condicoes: [], beneficio: 'Bolsa Família', statusBeneficio: 'ATIVO' },
];

export function criarVisitasExemplo(hoje: Date = new Date()): Visita[] {
  const agora = new Date().toISOString();
  return SEMENTES.map((s, i) => ({
    id: `mock-${String(i + 1).padStart(2, '0')}`,
    dataSolicitacao: dateParaISO(adicionarDias(hoje, -s.diasAtras)),
    nome: s.nome,
    cpf: completarCPF(s.cpfBase),
    rua: s.rua,
    numero: s.numero,
    complemento: s.complemento ?? '',
    bairro: s.bairro,
    referencia: s.referencia ?? '',
    motivo: s.motivo,
    condicoes: s.condicoes,
    beneficio: s.beneficio ?? '',
    statusBeneficio: s.statusBeneficio,
    status: s.status ?? 'PENDENTE',
    criadoEm: agora,
    atualizadoEm: agora,
    ...(s.visita && {
      regularizacao: {
        dataVisita: dateParaISO(adicionarDias(hoje, -s.visita.haDias)),
        informacoes: s.visita.informacoes,
        conclusoes: s.visita.conclusoes,
        registradoEm: agora,
      },
    }),
    ...(s.tentativas && {
      tentativas: s.tentativas.map((t) => ({
        data: dateParaISO(adicionarDias(hoje, -t.haDias)),
        motivo: t.motivo,
        outroMotivo: t.outroMotivo ?? '',
        observacoes: t.observacoes ?? '',
        registradoEm: agora,
      })),
    }),
  }));
}
