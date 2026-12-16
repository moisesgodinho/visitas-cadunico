import type { jsPDF } from 'jspdf';
import {
  ENCAMINHAMENTOS,
  LABEL_DISPENSA,
  LABEL_MOTIVO,
  LABEL_MOTIVO_INSUCESSO,
  LABEL_NIVEL,
  MOTIVOS_DOMICILIO,
} from '../constants';
import type { Configuracao, VisitaPriorizada } from '../types';
import { formatarCPF } from './cpf';
import { dataHoraBR, hojeISO, isoParaBR } from './date';
import { slugArquivo } from './exportarExcel';
import { sugerirFormulario } from './formularioCampo';
import { abrirAbaParaPdf, mostrarPdf, texto } from './pdfComum';
import { descreverTelefones, formatarTelefone } from './telefone';

/**
 * Formulário de Campo (modelo do Anexo II da IN SAGICAD/MDS nº 21/2026, versão da IN nº 23/2026)
 * impresso por família, com os dados já conhecidos preenchidos: item 1 (família), item 2 (sugerido pelo
 * motivo da solicitação) e item 7 (entrevistador padrão das Configurações). Duas páginas A4 retrato por
 * família (frente e verso), com espaço para os itens 3 a 6 à mão.
 */

type Cor = [number, number, number];
const AZUL_ESCURO: Cor = [12, 50, 111];
const AZUL_CLARO: Cor = [232, 240, 251];
const CINZA: Cor = [100, 100, 100];
const PRETO: Cor = [20, 20, 20];

const MARGEM = 14;
const LARGURA = 210 - MARGEM * 2;
const ALTURA_PAGINA = 297;
const ENTRELINHA_ESCRITA = 7.5;

function cor(doc: jsPDF, c: Cor) {
  doc.setTextColor(c[0], c[1], c[2]);
}

/** Faixa de título de cada item. Retorna o y logo abaixo dela. */
function secao(doc: jsPDF, titulo: string, y: number, detalhe?: string): number {
  doc.setFillColor(...AZUL_CLARO);
  doc.rect(MARGEM, y, LARGURA, 6.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  cor(doc, AZUL_ESCURO);
  doc.text(texto(titulo), MARGEM + 2, y + 4.5);
  if (detalhe) {
    const x = MARGEM + 2 + doc.getTextWidth(texto(titulo)) + 2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(texto(detalhe), x, y + 4.5);
  }
  return y + 6.5 + 5;
}

/** Campo com rótulo pequeno e valor (pré-preenchido ou em branco) sobre uma linha. */
function campo(doc: jsPDF, rotulo: string, valor: string, x: number, y: number, largura: number) {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  cor(doc, CINZA);
  doc.text(texto(rotulo), x, y);
  if (valor) {
    doc.setFontSize(10);
    cor(doc, PRETO);
    let linha = texto(valor);
    // Diminui a fonte antes de cortar o texto.
    if (doc.getTextWidth(linha) > largura - 4) doc.setFontSize(8.5);
    linha = doc.splitTextToSize(linha, largura - 4)[0];
    doc.text(linha, x + 1, y + 5);
  }
  doc.setDrawColor(150, 150, 150);
  doc.setLineWidth(0.2);
  doc.line(x, y + 6.5, x + largura - 3, y + 6.5);
}

const ALTURA_CAMPO = 11;

/** Caixa de marcação com rótulo. Retorna a altura ocupada. */
function opcao(doc: jsPDF, x: number, y: number, rotulo: string, marcado: boolean, largura: number): number {
  doc.setDrawColor(60, 60, 60);
  doc.setLineWidth(0.3);
  doc.rect(x, y - 3, 3.5, 3.5);
  if (marcado) {
    doc.setLineWidth(0.5);
    doc.line(x + 0.6, y - 2.4, x + 2.9, y - 0.1);
    doc.line(x + 2.9, y - 2.4, x + 0.6, y - 0.1);
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  cor(doc, PRETO);
  const linhas: string[] = doc.splitTextToSize(texto(rotulo), largura - 7);
  doc.text(linhas, x + 5.5, y);
  return linhas.length * 3.8;
}

/** Opções distribuídas em colunas, linha a linha. Retorna o y abaixo delas. */
function opcoesEmColunas(
  doc: jsPDF,
  itens: { rotulo: string; marcado: boolean }[],
  y: number,
  colunas: number,
  x = MARGEM + 2,
  largura = LARGURA - 2,
): number {
  const larguraColuna = largura / colunas;
  for (let i = 0; i < itens.length; i += colunas) {
    let altura = 0;
    itens.slice(i, i + colunas).forEach((item, j) => {
      altura = Math.max(altura, opcao(doc, x + j * larguraColuna, y, item.rotulo, item.marcado, larguraColuna));
    });
    y += altura + 2.4;
  }
  return y;
}

/** "Qual(is)?" com linha para escrever (e o texto, se já houver). */
function qual(doc: jsPDF, x: number, y: number, largura: number, valor = ''): number {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  cor(doc, PRETO);
  doc.text('Qual(is)?', x, y);
  const inicio = x + doc.getTextWidth('Qual(is)?') + 2;
  if (valor) doc.text(doc.splitTextToSize(texto(valor), largura - (inicio - x))[0], inicio + 1, y - 0.6);
  doc.setDrawColor(150, 150, 150);
  doc.setLineWidth(0.2);
  doc.line(inicio, y + 0.8, x + largura, y + 0.8);
  return y + 6;
}

/** Linhas pautadas para escrita à mão. */
function linhasEscrita(doc: jsPDF, y: number, quantidade: number): number {
  doc.setDrawColor(170, 170, 170);
  doc.setLineWidth(0.2);
  for (let i = 1; i <= quantidade; i++) doc.line(MARGEM + 1, y + i * ENTRELINHA_ESCRITA - 3, MARGEM + LARGURA - 1, y + i * ENTRELINHA_ESCRITA - 3);
  return y + quantidade * ENTRELINHA_ESCRITA + 2;
}

function rodape(doc: jsPDF, v: VisitaPriorizada, pagina: number, indice: number, total: number, geradoEm: string) {
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  cor(doc, CINZA);
  const esquerda = `Formulário de Campo · ${v.nome} · CPF ${formatarCPF(v.cpf)}`;
  doc.text(texto(esquerda), MARGEM, ALTURA_PAGINA - 8);
  const direita = `Folha ${pagina} de 2${total > 1 ? ` · Família ${indice + 1} de ${total}` : ''} · Gerado em ${geradoEm}`;
  doc.text(texto(direita), MARGEM + LARGURA, ALTURA_PAGINA - 8, { align: 'right' });
}

/** Informações da fila que ajudam em campo, separadas do formulário oficial. */
function usoInterno(v: VisitaPriorizada): string {
  const partes = [
    `Prioridade ${LABEL_NIVEL[v.nivel]} (${v.score} pts)`,
    `Solicitação de ${isoParaBR(v.dataSolicitacao)}: ${LABEL_MOTIVO[v.motivo]}`,
    v.regiao ? v.regiao.nome : '',
    v.prontuario ? `Prontuário ${v.prontuario}` : '',
    v.referencia ? `Ref.: ${v.referencia}` : '',
    v.dispensa ? `Situação de dispensa: ${LABEL_DISPENSA[v.dispensa]}` : '',
  ];
  const tentativas = v.tentativas ?? [];
  if (tentativas.length) {
    const u = tentativas[tentativas.length - 1];
    partes.push(
      `Tentativas sem sucesso: ${tentativas.length} (última em ${isoParaBR(u.data)}: ${LABEL_MOTIVO_INSUCESSO[u.motivo]})`,
    );
  }
  return partes.filter(Boolean).join(' · ');
}

function desenharFamilia(
  doc: jsPDF,
  v: VisitaPriorizada,
  config: Configuracao,
  indice: number,
  total: number,
  geradoEm: string,
) {
  const sugestao = sugerirFormulario(v, config.entrevistador);
  const r = config.entrevistador;
  const temEntrevistador = !!r.nome.trim();

  // ---------- Folha 1 ----------
  let y = 14;
  doc.setDrawColor(60, 60, 60);
  doc.setLineWidth(0.4);
  doc.rect(MARGEM, y - 5, LARGURA, 19);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  cor(doc, AZUL_ESCURO);
  doc.text('FORMULÁRIO DE CAMPO', MARGEM + 3, y + 1);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  cor(doc, PRETO);
  doc.text(texto('Cadastro Único · Cadastramento em domicílio'), MARGEM + 3, y + 6.5);
  doc.setFontSize(7);
  cor(doc, CINZA);
  doc.text(texto('Modelo do Anexo II da IN SAGICAD/MDS nº 21/2026 (versão da IN SAGICAD/MDS nº 23/2026)'), MARGEM + 3, y + 11);
  if (config.orgao.trim()) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    cor(doc, PRETO);
    doc.text(doc.splitTextToSize(texto(config.orgao.trim()), 62), MARGEM + LARGURA - 3, y + 1, { align: 'right' });
  }
  y += 19;

  // Uso interno (não faz parte do modelo)
  doc.setFontSize(7.5);
  const linhasInterno: string[] = doc.splitTextToSize(texto(usoInterno(v)), LARGURA - 6);
  const alturaInterno = linhasInterno.length * 3.3 + 6.5;
  doc.setFillColor(245, 245, 245);
  doc.rect(MARGEM, y - 2, LARGURA, alturaInterno, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  cor(doc, CINZA);
  doc.text(texto('USO INTERNO DO CRAS (não faz parte do Formulário de Campo)'), MARGEM + 3, y + 1.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  cor(doc, PRETO);
  doc.text(linhasInterno, MARGEM + 3, y + 5);
  y += alturaInterno + 4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  cor(doc, CINZA);
  doc.text('Data da entrevista', MARGEM, y);
  doc.setFontSize(10);
  doc.text('____/____/________', MARGEM, y + 6);
  y += ALTURA_CAMPO + 2;

  // 1. Família
  y = secao(doc, '1. Família', y);
  campo(doc, '1.1 Nome do Responsável pela Unidade Familiar (RUF)', v.nome, MARGEM, y, 128);
  campo(doc, '1.2 CPF', formatarCPF(v.cpf), MARGEM + 128, y, LARGURA - 128);
  y += ALTURA_CAMPO;
  campo(doc, '1.3 Código familiar', '', MARGEM, y, 46);
  campo(doc, '1.4 Endereço', `${v.rua}, ${v.numero} - ${v.bairro}`, MARGEM + 46, y, LARGURA - 46);
  y += ALTURA_CAMPO;
  campo(doc, '1.5 Complemento', v.complemento, MARGEM, y, 70);
  campo(doc, '1.6 CEP', '', MARGEM + 70, y, 36);
  campo(doc, '1.7 Município/UF', '', MARGEM + 106, y, LARGURA - 106);
  y += ALTURA_CAMPO;
  campo(doc, '1.8 Telefone', descreverTelefones(v.telefones), MARGEM, y, LARGURA);
  y += ALTURA_CAMPO + 1;

  // 2. Motivo de cadastro em domicílio
  y = secao(doc, '2. Motivo de cadastro em domicílio', y, '(pode marcar mais de uma opção; pré-marcado pela solicitação, confirme na visita)');
  y = opcoesEmColunas(
    doc,
    MOTIVOS_DOMICILIO.map((m) => ({ rotulo: m.label, marcado: sugestao.motivosDomicilio.includes(m.value) })),
    y,
    2,
  );
  y = qual(doc, MARGEM + 2, y + 1, LARGURA - 4, sugestao.outroMotivoDomicilio) + 2;

  // 3. Entrevista
  y = secao(doc, '3. Entrevista', y);
  opcao(doc, MARGEM + 2, y, '3.1 Realizada', false, 50);
  opcao(doc, MARGEM + 55, y, '3.2 Não realizada (marque o motivo abaixo)', false, 100);
  y += 7;
  const coluna = (LARGURA - 4) / 3;
  const grupos: { titulo: string; itens: string[] }[] = [
    { titulo: '3.2.1 Família não localizada', itens: ['Endereço inexistente', 'Domicílio não localizado'] },
    {
      titulo: '3.2.2 Família localizada',
      itens: ['RUF não localizado', 'RUF recusou a prestar informação', 'Ameaça ou risco à equipe'],
    },
    { titulo: '3.2.3 Outro(s) motivo(s)', itens: ['Outro(s)'] },
  ];
  let fimGrupos = y;
  grupos.forEach((g, i) => {
    const x = MARGEM + 2 + i * coluna;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    cor(doc, PRETO);
    doc.text(texto(g.titulo), x, y);
    let yy = y + 5;
    for (const item of g.itens) yy += opcao(doc, x, yy, item, false, coluna) + 2.2;
    if (i === 2) yy = qual(doc, x, yy + 1, coluna - 4);
    fimGrupos = Math.max(fimGrupos, yy);
  });
  y = fimGrupos + 1;
  opcao(doc, MARGEM + 2, y, 'Comunicação Oficial (Anexo III) deixada no domicílio - controle interno, quando o RUF não for localizado', false, LARGURA - 4);
  y += 7;

  // 4. Informações coletadas
  y = secao(doc, '4. Informações coletadas em entrevista domiciliar', y, '(até 350 caracteres)');
  const linhasItem4 = Math.max(5, Math.floor((ALTURA_PAGINA - 16 - y) / ENTRELINHA_ESCRITA));
  linhasEscrita(doc, y - 2, linhasItem4);
  rodape(doc, v, 1, indice, total, geradoEm);

  // ---------- Folha 2 ----------
  doc.addPage('a4', 'portrait');
  y = 12;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  cor(doc, AZUL_ESCURO);
  doc.text(texto(`FORMULÁRIO DE CAMPO (continuação) · ${v.nome} · CPF ${formatarCPF(v.cpf)}`), MARGEM, y);
  y += 6;

  // 5. Conclusões
  y = secao(doc, '5. Conclusões', y, '(até 350 caracteres)');
  y = linhasEscrita(doc, y - 2, 9) + 2;

  // 6. Encaminhamentos
  y = secao(doc, '6. Encaminhamentos', y, '(marque ao menos uma opção; "Nenhum" exclui as demais)');
  y = opcoesEmColunas(
    doc,
    ENCAMINHAMENTOS.map((e) => ({ rotulo: e.label, marcado: false })),
    y,
    2,
  );
  y = qual(doc, MARGEM + 2, y + 1, LARGURA - 4) + 3;

  // 7. Entrevistador
  y = secao(
    doc,
    '7. Identificação do(a) entrevistador(a) social',
    y,
    temEntrevistador ? '(preenchido com o entrevistador padrão; corrija se for outra pessoa)' : undefined,
  );
  campo(doc, '7.1 Nome', temEntrevistador ? r.nome : '', MARGEM, y, 128);
  campo(doc, '7.2 CPF', temEntrevistador && r.cpf ? formatarCPF(r.cpf) : '', MARGEM + 128, y, LARGURA - 128);
  y += ALTURA_CAMPO;
  campo(doc, '7.3 Unidade referenciada', temEntrevistador ? r.unidade : '', MARGEM, y, 62);
  campo(
    doc,
    '7.4 Telefone institucional',
    temEntrevistador && r.telefone ? formatarTelefone(r.telefone) : '',
    MARGEM + 62,
    y,
    46,
  );
  campo(doc, '7.5 E-mail institucional', temEntrevistador ? r.email : '', MARGEM + 108, y, LARGURA - 108);
  y += ALTURA_CAMPO + 18;

  doc.setDrawColor(60, 60, 60);
  doc.setLineWidth(0.3);
  const xAssinatura = MARGEM + LARGURA - 90;
  doc.line(xAssinatura, y, MARGEM + LARGURA, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  cor(doc, CINZA);
  doc.text('Assinatura do(a) entrevistador(a)', xAssinatura + 45, y + 4, { align: 'center' });
  y += 14;

  // Espaço livre para anotações da equipe
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text(texto('ANOTAÇÕES DA EQUIPE (uso interno)'), MARGEM, y);
  linhasEscrita(doc, y + 1, Math.max(0, Math.floor((ALTURA_PAGINA - 16 - y) / ENTRELINHA_ESCRITA)));
  rodape(doc, v, 2, indice, total, geradoEm);
}

/**
 * Acrescenta ao documento os formulários das famílias (2 páginas cada). Se o documento já tiver
 * páginas (ex.: o roteiro), os formulários começam numa nova página.
 */
export function adicionarFormularios(doc: jsPDF, visitas: VisitaPriorizada[], config: Configuracao, novoDocumento: boolean) {
  const geradoEm = dataHoraBR();
  visitas.forEach((v, i) => {
    if (i > 0 || !novoDocumento) doc.addPage('a4', 'portrait');
    desenharFamilia(doc, v, config, i, visitas.length, geradoEm);
  });
}

export async function gerarPdfFormularios(visitas: VisitaPriorizada[], config: Configuracao): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setProperties({ title: 'Formulário de Campo - Cadastro Único', creator: 'Visitas CadÚnico' });
  adicionarFormularios(doc, visitas, config, true);
  return doc.output('blob');
}

/** Abre os formulários em nova aba (ou baixa, se o navegador bloquear). Chamar direto no clique. */
export async function abrirFormulariosCampo(
  visitas: VisitaPriorizada[],
  config: Configuracao,
): Promise<'aberto' | 'baixado'> {
  const janela = abrirAbaParaPdf();
  try {
    const blob = await gerarPdfFormularios(visitas, config);
    const nome =
      visitas.length === 1
        ? `formulario-campo_${slugArquivo(visitas[0].nome)}_${hojeISO()}.pdf`
        : `formularios-campo_${visitas.length}-familias_${hojeISO()}.pdf`;
    return mostrarPdf(blob, janela, nome);
  } catch (erro) {
    janela?.close();
    throw erro;
  }
}
