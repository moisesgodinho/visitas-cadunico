import type { CellHookData, RowInput } from 'jspdf-autotable';
import { LABEL_CONDICAO, LABEL_MOTIVO, LABEL_NIVEL, LABEL_STATUS_BENEFICIO } from '../constants';
import type { NivelPrioridade, VisitaPriorizada } from '../types';
import { formatarCPF } from './cpf';
import { dataHoraBR } from './date';
import { mesmoBairro } from './regioes';

export interface OpcoesPdfRoteiro {
  titulo: string;
  subtitulo?: string;
  /** Visitas já na ordem do roteiro (agrupadas por bairro). */
  visitas: VisitaPriorizada[];
}

type Cor = [number, number, number];

const AZUL: Cor = [30, 64, 175];
const AZUL_CLARO: Cor = [232, 240, 251];
const CINZA_TEXTO: Cor = [90, 90, 90];
const COR_NIVEL: Record<NivelPrioridade, { fundo: Cor; texto: Cor }> = {
  ALTA: { fundo: [253, 226, 226], texto: [153, 27, 27] },
  MEDIA: { fundo: [254, 243, 199], texto: [146, 64, 14] },
  BAIXA: { fundo: [220, 252, 231], texto: [22, 101, 52] },
};

const MARGEM = 10;
const TOTAL_PAGINAS = '{total_paginas}';
/** Início da tabela nas páginas seguintes (abaixo do título repetido). */
const TOPO_TABELA = 16;

/** Larguras (mm) das colunas numa página A4 paisagem com margens de 10 mm: soma 277. */
const COLUNAS = [
  { titulo: '#', largura: 8 },
  { titulo: 'Prioridade', largura: 20 },
  { titulo: 'Nome / CPF', largura: 42 },
  { titulo: 'Endereço', largura: 48 },
  { titulo: 'Ponto de referência', largura: 32 },
  { titulo: 'Motivo / Condições', largura: 45 },
  { titulo: 'Benefício', largura: 28 },
  { titulo: 'Anotações da visita', largura: 54 },
];

/** Os PDFs usam a fonte Helvetica padrão (Latin-1): troca símbolos que ela não tem. */
function texto(valor: string): string {
  return valor.replace(/[–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
}

interface Linhas {
  linhas: RowInput[];
  /** Nível de prioridade de cada linha de visita (pelo índice da linha). */
  niveis: Map<number, NivelPrioridade>;
  /** Índices das linhas de título de bairro. */
  titulosBairro: number[];
}

function montarLinhas(visitas: VisitaPriorizada[]): Linhas {
  const linhas: RowInput[] = [];
  const niveis = new Map<number, NivelPrioridade>();
  const titulosBairro: number[] = [];
  let bairroAtual = '';
  visitas.forEach((v, i) => {
    if (!bairroAtual || !mesmoBairro(bairroAtual, v.bairro)) {
      bairroAtual = v.bairro;
      const qtd = visitas.filter((x) => mesmoBairro(x.bairro, v.bairro)).length;
      titulosBairro.push(linhas.length);
      linhas.push([
        {
          content: texto(`Bairro: ${v.bairro}  (${qtd} visita${qtd > 1 ? 's' : ''})`),
          colSpan: COLUNAS.length,
          styles: { fillColor: AZUL_CLARO, textColor: AZUL, fontStyle: 'bold', minCellHeight: 0 },
        },
      ]);
    }
    niveis.set(linhas.length, v.nivel);
    linhas.push(
      [
        String(i + 1),
        `${LABEL_NIVEL[v.nivel].toUpperCase()}\n${v.score} pts`,
        `${v.nome}\nCPF ${formatarCPF(v.cpf)}`,
        `${v.rua}, ${v.numero}${v.complemento ? ` - ${v.complemento}` : ''}\n${v.bairro}`,
        v.referencia,
        [LABEL_MOTIVO[v.motivo], v.condicoes.map((c) => LABEL_CONDICAO[c]).join('; ')].filter(Boolean).join('\n'),
        [v.beneficio, LABEL_STATUS_BENEFICIO[v.statusBeneficio]].filter(Boolean).join('\n'),
        '',
      ].map(texto),
    );
  });
  return { linhas, niveis, titulosBairro };
}

type Bibliotecas = [typeof import('jspdf'), typeof import('jspdf-autotable')];

/**
 * Desenha o documento inteiro. `quebrarAntes` lista linhas que devem começar numa nova
 * página. Devolve o documento e a página em que cada linha foi desenhada.
 */
function desenhar(
  [{ jsPDF }, { autoTable }]: Bibliotecas,
  { titulo, subtitulo, visitas }: OpcoesPdfRoteiro,
  { linhas, niveis }: Linhas,
  quebrarAntes: Set<number>,
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setProperties({ title: texto(titulo), creator: 'Visitas CadÚnico' });
  const largura = doc.internal.pageSize.getWidth();
  const altura = doc.internal.pageSize.getHeight();

  // Cabeçalho da primeira página
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...AZUL);
  doc.text(texto(titulo), MARGEM, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...CINZA_TEXTO);
  const info = [subtitulo, `${visitas.length} visita(s)`, `Gerado em ${dataHoraBR()}`].filter(Boolean).join('   |   ');
  doc.text(texto(info), MARGEM, 21);

  // Campos para preenchimento à mão pela equipe
  doc.setTextColor(40, 40, 40);
  doc.setFontSize(9.5);
  const yCampos = 29;
  const campos: [string, number, number][] = [
    ['Entrevistador(es):', MARGEM, 95],
    ['Data da saída:', MARGEM + 135, 35],
    ['Veículo / placa:', MARGEM + 205, 45],
  ];
  for (const [rotulo, x, comprimento] of campos) {
    doc.text(rotulo, x, yCampos);
    const inicio = x + doc.getTextWidth(rotulo) + 2;
    doc.setDrawColor(150, 150, 150);
    doc.line(inicio, yCampos + 0.8, inicio + comprimento, yCampos + 0.8);
  }

  const paginaDaLinha: number[] = [];
  const cortes = [0, ...[...quebrarAntes].sort((a, b) => a - b), linhas.length];

  for (let k = 0; k < cortes.length - 1; k++) {
    const inicio = cortes[k];
    if (k > 0) doc.addPage();
    autoTable(doc, {
      startY: k === 0 ? yCampos + 6 : TOPO_TABELA,
      margin: { left: MARGEM, right: MARGEM, top: TOPO_TABELA, bottom: 14 },
      head: [COLUNAS.map((c) => c.titulo)],
      body: linhas.slice(inicio, cortes[k + 1]),
      theme: 'grid',
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      styles: {
        font: 'helvetica',
        fontSize: 8,
        cellPadding: 1.8,
        valign: 'top',
        textColor: [33, 33, 33],
        lineColor: [175, 180, 190],
        lineWidth: 0.15,
        overflow: 'linebreak',
      },
      headStyles: { fillColor: AZUL, textColor: 255, fontStyle: 'bold', valign: 'middle', minCellHeight: 8 },
      bodyStyles: { minCellHeight: 17 },
      columnStyles: Object.fromEntries(
        COLUNAS.map((c, i) => [i, { cellWidth: c.largura, ...(i <= 1 ? { halign: 'center' as const } : {}) }]),
      ),
      didParseCell: (d: CellHookData) => {
        if (d.section !== 'body') return;
        const nivel = niveis.get(inicio + d.row.index);
        if (nivel && d.column.index === 1) {
          d.cell.styles.fillColor = COR_NIVEL[nivel].fundo;
          d.cell.styles.textColor = COR_NIVEL[nivel].texto;
          d.cell.styles.fontStyle = 'bold';
        }
        if (nivel && d.column.index === 2) d.cell.styles.fontStyle = 'bold';
      },
      didDrawCell: (d: CellHookData) => {
        if (d.section === 'body' && d.column.index === 0) {
          paginaDaLinha[inicio + d.row.index] = doc.getCurrentPageInfo().pageNumber;
        }
      },
      didDrawPage: () => {
        const pagina = doc.getCurrentPageInfo().pageNumber;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(...CINZA_TEXTO);
        if (pagina > 1) doc.text(texto(titulo), MARGEM, 10);
        doc.text(texto(titulo), MARGEM, altura - 6);
        doc.text(`Página ${pagina} de ${TOTAL_PAGINAS}`, largura - MARGEM, altura - 6, { align: 'right' });
      },
    });
  }

  doc.putTotalPages(TOTAL_PAGINAS);
  return { doc, paginaDaLinha };
}

/** Gera o PDF do roteiro (A4 paisagem) pronto para impressão. */
export async function gerarPdfRoteiro(opcoes: OpcoesPdfRoteiro): Promise<Blob> {
  // Bibliotecas carregadas sob demanda: só baixadas quando alguém gera um PDF.
  const bibliotecas: Bibliotecas = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const linhas = montarLinhas(opcoes.visitas);

  // Evita título de bairro sozinho no fim da página: se ele cair numa página e a primeira
  // visita do bairro na seguinte, desenha de novo quebrando a página antes do título.
  const quebrarAntes = new Set<number>();
  for (let tentativa = 0; ; tentativa++) {
    const { doc, paginaDaLinha } = desenhar(bibliotecas, opcoes, linhas, quebrarAntes);
    const orfaos = linhas.titulosBairro.filter(
      (t) => t > 0 && !quebrarAntes.has(t) && paginaDaLinha[t] !== paginaDaLinha[t + 1],
    );
    if (orfaos.length === 0 || tentativa >= 20) return doc.output('blob');
    // Corrige um por vez: mover um título muda a posição de todos os seguintes.
    quebrarAntes.add(orfaos[0]);
  }
}

/**
 * Exibe o PDF na aba aberta previamente (aberta no clique, para não ser barrada pelo
 * bloqueador de pop-ups). Se a aba não existir, baixa o arquivo.
 */
export function mostrarPdf(blob: Blob, janela: Window | null, nomeArquivo: string): 'aberto' | 'baixado' {
  const url = URL.createObjectURL(blob);
  // Mantém o endereço válido por um tempo para o visualizador e eventuais recarregamentos.
  setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
  if (janela && !janela.closed) {
    janela.location.href = url;
    return 'aberto';
  }
  const a = document.createElement('a');
  a.href = url;
  a.download = nomeArquivo;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return 'baixado';
}

/** Abre uma aba vazia com aviso de carregamento; precisa ser chamada direto no clique. */
export function abrirAbaParaPdf(): Window | null {
  const janela = window.open('', '_blank');
  if (janela) {
    janela.document.title = 'Gerando PDF...';
    janela.document.body.style.font = '16px system-ui, sans-serif';
    janela.document.body.style.padding = '24px';
    janela.document.body.textContent = 'Gerando o PDF do roteiro...';
  }
  return janela;
}
