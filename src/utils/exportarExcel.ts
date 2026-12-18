import { logradouro } from './endereco';
import type { Borders, Fill, Worksheet } from 'exceljs';
import {
  LABEL_CONDICAO,
  LABEL_DISPENSA,
  LABEL_MOTIVO,
  LABEL_NIVEL,
  LABEL_STATUS_BENEFICIO,
  LABEL_STATUS_VISITA,
  LABEL_TIPO_CADASTRO,
} from '../constants';
import type { NivelPrioridade, VisitaPriorizada } from '../types';
import { formatarCPF } from './cpf';
import { descreverTelefones } from './telefone';
import { dataHoraBR, isoParaBR } from './date';
import { descreverEncaminhamentos, descreverEntrevistador, descreverMotivosDomicilio } from './formularioCampo';

interface Coluna {
  titulo: string;
  largura: number;
  valor: (v: VisitaPriorizada) => string | number;
  centralizar?: boolean;
}

const COLUNAS: Coluna[] = [
  { titulo: 'Prioridade', largura: 11, valor: (v) => LABEL_NIVEL[v.nivel].toUpperCase(), centralizar: true },
  { titulo: 'Pontuação', largura: 10, valor: (v) => v.score, centralizar: true },
  { titulo: 'Data Solicitação', largura: 12, valor: (v) => isoParaBR(v.dataSolicitacao), centralizar: true },
  { titulo: 'Nome Completo', largura: 30, valor: (v) => v.nome },
  { titulo: 'CPF', largura: 15, valor: (v) => (v.cpf ? formatarCPF(v.cpf) : 'Sem CPF'), centralizar: true },
  { titulo: 'Nº Prontuário', largura: 13, valor: (v) => v.prontuario, centralizar: true },
  { titulo: 'Tipo de Cadastro', largura: 15, valor: (v) => (v.tipoCadastro ? LABEL_TIPO_CADASTRO[v.tipoCadastro] : ''), centralizar: true },
  { titulo: 'Telefones', largura: 26, valor: (v) => descreverTelefones(v.telefones) },
  { titulo: 'Região', largura: 22, valor: (v) => v.regiao?.nome ?? 'Sem região' },
  { titulo: 'Bairro', largura: 20, valor: (v) => v.bairro },
  { titulo: 'Rua/Logradouro', largura: 28, valor: (v) => logradouro(v) },
  { titulo: 'Número', largura: 8, valor: (v) => v.numero, centralizar: true },
  { titulo: 'Complemento', largura: 14, valor: (v) => v.complemento },
  { titulo: 'Ponto de Referência', largura: 26, valor: (v) => v.referencia },
  { titulo: 'Motivo da Visita', largura: 26, valor: (v) => LABEL_MOTIVO[v.motivo] },
  { titulo: 'Condições Prioritárias', largura: 30, valor: (v) => v.condicoes.map((c) => LABEL_CONDICAO[c]).join('; ') },
  { titulo: 'Benefício', largura: 18, valor: (v) => v.beneficio },
  { titulo: 'Status do Benefício', largura: 16, valor: (v) => LABEL_STATUS_BENEFICIO[v.statusBeneficio] },
  {
    titulo: 'Última Atualização Cadastral',
    largura: 13,
    valor: (v) => (v.ultimaAtualizacao ? isoParaBR(v.ultimaAtualizacao) : ''),
    centralizar: true,
  },
  { titulo: 'Dispensa da Entrevista em Domicílio', largura: 24, valor: (v) => (v.dispensa ? LABEL_DISPENSA[v.dispensa] : '') },
  { titulo: 'Observações', largura: 30, valor: (v) => v.observacoes },
  { titulo: 'Situação', largura: 11, valor: (v) => LABEL_STATUS_VISITA[v.status], centralizar: true },
];

/** Colunas do registro do Formulário de Campo, usadas na planilha de visitados. */
const COLUNAS_REGISTRO: Coluna[] = [
  { titulo: 'Data da Visita', largura: 12, valor: (v) => (v.regularizacao ? isoParaBR(v.regularizacao.dataVisita) : ''), centralizar: true },
  { titulo: 'Motivo do Cadastro em Domicílio (item 2)', largura: 30, valor: (v) => descreverMotivosDomicilio(v.regularizacao?.formulario) },
  { titulo: 'Informações Coletadas (item 4)', largura: 50, valor: (v) => v.regularizacao?.informacoes ?? '' },
  { titulo: 'Conclusões (item 5)', largura: 50, valor: (v) => v.regularizacao?.conclusoes ?? '' },
  {
    titulo: 'Indício de Irregularidade',
    largura: 12,
    valor: (v) => (v.regularizacao?.indicioIrregularidade ? 'Sim' : 'Não'),
    centralizar: true,
  },
  { titulo: 'Encaminhamentos (item 6)', largura: 30, valor: (v) => descreverEncaminhamentos(v.regularizacao?.formulario) },
  { titulo: 'Entrevistador(a) (item 7)', largura: 36, valor: (v) => descreverEntrevistador(v.regularizacao?.formulario?.entrevistador) },
  { titulo: 'Tentativas sem Sucesso', largura: 11, valor: (v) => v.tentativas?.length ?? 0, centralizar: true },
];

const COR_NIVEL: Record<NivelPrioridade, { fundo: string; texto: string }> = {
  ALTA: { fundo: 'FFFDE2E2', texto: 'FF991B1B' },
  MEDIA: { fundo: 'FFFEF3C7', texto: 'FF92400E' },
  BAIXA: { fundo: 'FFDCFCE7', texto: 'FF166534' },
};

const BORDA_FINA: Partial<Borders> = {
  top: { style: 'thin', color: { argb: 'FFBFC5CE' } },
  left: { style: 'thin', color: { argb: 'FFBFC5CE' } },
  bottom: { style: 'thin', color: { argb: 'FFBFC5CE' } },
  right: { style: 'thin', color: { argb: 'FFBFC5CE' } },
};

function preenchimento(argb: string): Fill {
  return { type: 'pattern', pattern: 'solid', fgColor: { argb } };
}

/** Carrega o exceljs sob demanda (biblioteca grande) e trata a interop CommonJS/ESM. */
async function carregarExcelJS() {
  const mod = await import('exceljs');
  return (mod as unknown as { default?: typeof mod }).default ?? mod;
}

interface OpcoesPlanilha {
  titulo: string;
  subtitulo?: string;
  nomeAba: string;
  nomeArquivo: string;
  visitas: VisitaPriorizada[];
  /** Acrescenta data da visita e os itens 2, 4, 5, 6 e 7 do Formulário de Campo. */
  incluirRegistroVisita?: boolean;
}

function montarAba(ws: Worksheet, { titulo, subtitulo, visitas, incluirRegistroVisita }: OpcoesPlanilha) {
  const colunas = incluirRegistroVisita ? [...COLUNAS, ...COLUNAS_REGISTRO] : COLUNAS;
  const total = colunas.length;
  ws.columns = colunas.map((c) => ({ width: c.largura }));

  // Linha 1: título
  ws.mergeCells(1, 1, 1, total);
  const celTitulo = ws.getCell(1, 1);
  celTitulo.value = titulo;
  celTitulo.font = { bold: true, size: 14, color: { argb: 'FF1E3A8A' } };
  ws.getRow(1).height = 22;

  // Linha 2: informações da emissão
  ws.mergeCells(2, 1, 2, total);
  const celSub = ws.getCell(2, 1);
  celSub.value = [subtitulo, `Gerado em ${dataHoraBR()}`, `${visitas.length} registro(s)`].filter(Boolean).join('   •   ');
  celSub.font = { size: 9, italic: true, color: { argb: 'FF4B5563' } };

  // Linha 3: cabeçalho
  const cabecalho = ws.getRow(3);
  colunas.forEach((c, i) => {
    const cel = cabecalho.getCell(i + 1);
    cel.value = c.titulo;
    cel.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } };
    cel.fill = preenchimento('FF1E40AF');
    cel.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cel.border = BORDA_FINA;
  });
  cabecalho.height = 28;

  // Dados
  visitas.forEach((v, idx) => {
    const linha = ws.getRow(4 + idx);
    const zebra = idx % 2 === 1 ? 'FFF5F7FA' : undefined;
    colunas.forEach((c, i) => {
      const cel = linha.getCell(i + 1);
      cel.value = c.valor(v);
      cel.font = { size: 9 };
      cel.alignment = { vertical: 'top', horizontal: c.centralizar ? 'center' : 'left', wrapText: true };
      cel.border = BORDA_FINA;
      if (zebra) cel.fill = preenchimento(zebra);
    });
    const celNivel = linha.getCell(1);
    celNivel.fill = preenchimento(COR_NIVEL[v.nivel].fundo);
    celNivel.font = { size: 9, bold: true, color: { argb: COR_NIVEL[v.nivel].texto } };
  });

  if (visitas.length > 0) {
    ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3 + visitas.length, column: total } };
  }
}

async function baixar(buffer: ArrayBuffer, nomeArquivo: string) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function gerarPlanilha(opcoes: OpcoesPlanilha): Promise<ArrayBuffer> {
  const ExcelJS = await carregarExcelJS();
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Visitas CadÚnico';
  wb.created = new Date();

  const ws = wb.addWorksheet(opcoes.nomeAba, {
    views: [{ state: 'frozen', ySplit: 3 }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: '3:3',
      horizontalCentered: true,
      margins: { left: 0.25, right: 0.25, top: 0.4, bottom: 0.5, header: 0.2, footer: 0.25 },
    },
    headerFooter: {
      oddFooter: '&L&8' + opcoes.titulo.replace(/&/g, '&&') + '&R&8Página &P de &N',
    },
  });

  montarAba(ws, opcoes);
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

export async function exportarPlanilha(opcoes: OpcoesPlanilha): Promise<void> {
  const buffer = await gerarPlanilha(opcoes);
  await baixar(buffer, opcoes.nomeArquivo);
}

/** Converte um texto em trecho seguro para nome de arquivo. */
export function slugArquivo(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}
