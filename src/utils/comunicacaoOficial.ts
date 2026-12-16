import { abrirAbaParaPdf, mostrarPdf, texto } from './pdfComum';
import { slugArquivo } from './exportarExcel';
import { hojeISO } from './date';

export interface DadosComunicacao {
  nomeRuf: string;
  /** Nome do órgão municipal (Configurações). */
  orgao: string;
  /** Endereço do posto do Cadastro Único (Configurações). */
  enderecoPosto: string;
}

/**
 * Comunicação Oficial deixada no domicílio quando o RUF não é localizado
 * (modelo do Anexo III da IN SAGICAD/MDS nº 23/2026). A4 retrato.
 */
export async function gerarPdfComunicacao({ nomeRuf, orgao, enderecoPosto }: DadosComunicacao): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setProperties({ title: 'Comunicação Oficial - Cadastro Único', creator: 'Visitas CadÚnico' });
  const largura = doc.internal.pageSize.getWidth();
  const margem = 22;
  const util = largura - margem * 2;

  // Cabeçalho em três colunas, como no modelo: Ministério | Comunicação Oficial | Município
  doc.setDrawColor(60, 60, 60);
  doc.setLineWidth(0.3);
  const yTopo = 20;
  const altCab = 28;
  const terco = util / 3;
  doc.rect(margem, yTopo, util, altCab);
  doc.line(margem + terco, yTopo, margem + terco, yTopo + altCab);
  doc.line(margem + terco * 2, yTopo, margem + terco * 2, yTopo + altCab);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    doc.splitTextToSize(texto('Ministério do Desenvolvimento e Assistência Social, Família e Combate à Fome'), terco - 6),
    margem + terco / 2,
    yTopo + 9,
    { align: 'center' },
  );
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(['COMUNICAÇÃO', 'OFICIAL'], margem + terco * 1.5, yTopo + 9, { align: 'center' });
  doc.text('CADASTRO ÚNICO', margem + terco * 1.5, yTopo + 22, { align: 'center' });
  doc.setFontSize(9);
  doc.text(
    doc.splitTextToSize(texto(orgao || 'Prefeitura Municipal'), terco - 6),
    margem + terco * 2.5,
    yTopo + 12,
    { align: 'center' },
  );

  // Destinatário
  let y = yTopo + altCab + 14;
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  const rotulo = 'Nome do Responsável pela Unidade Familiar:';
  doc.text(rotulo, margem, y);
  // Mede o rótulo ainda em negrito; nomes longos vão para a linha de baixo.
  const larguraRotulo = doc.getTextWidth(rotulo) + 2;
  doc.setFont('helvetica', 'normal');
  const nome = texto(nomeRuf);
  if (larguraRotulo + doc.getTextWidth(nome) <= util) {
    doc.text(nome, margem + larguraRotulo, y);
  } else {
    y += 6;
    doc.text(doc.splitTextToSize(nome, util), margem, y);
  }

  // Corpo do texto do modelo
  y += 16;
  doc.text('Prezada(o),', margem, y);
  y += 10;
  const paragrafos = [
    'Comunicamos que a equipe municipal do Cadastro Único não conseguiu localizar sua família para realizar a entrevista do Cadastro Único em seu domicílio. Solicitamos que compareça ao Posto do Cadastro Único, que normalmente fica no Centro de Referência de Assistência Social (CRAS), para atualização cadastral.',
    'Caso não seja atualizado, o cadastro de sua família poderá ser excluído e, se for beneficiário de programas sociais, como o Programa Bolsa Família (PBF) ou o Benefício de Prestação Continuada (BPC), seu benefício poderá ser bloqueado, suspenso ou cancelado.',
  ];
  for (const p of paragrafos) {
    const linhas = doc.splitTextToSize(texto(p), util - 8);
    doc.text(linhas, margem + 8, y, { lineHeightFactor: 1.5 });
    y += linhas.length * 11 * 0.3528 * 1.5 + 6;
  }
  y += 4;
  doc.text('Atenciosamente,', margem + 8, y);

  // Assinatura
  y += 30;
  doc.line(largura / 2 - 45, y, largura / 2 + 45, y);
  doc.setFont('helvetica', 'bold');
  doc.text('ASSINATURA DO ÓRGÃO MUNICIPAL', largura / 2, y + 6, { align: 'center' });

  // Endereço do posto (linhas em branco quando não configurado)
  y += 24;
  doc.text('Endereço do Posto do Cadastro Único:', margem, y);
  doc.setFont('helvetica', 'normal');
  y += 8;
  if (enderecoPosto.trim()) {
    const linhas = doc.splitTextToSize(texto(enderecoPosto.trim()), util);
    doc.text(linhas, margem, y, { lineHeightFactor: 1.5 });
  } else {
    doc.setDrawColor(150, 150, 150);
    for (let i = 0; i < 4; i++) doc.line(margem, y + i * 9, margem + util, y + i * 9);
  }

  return doc.output('blob');
}

/** Abre a Comunicação Oficial em nova aba (ou baixa, se o navegador bloquear). */
export async function abrirComunicacaoOficial(dados: DadosComunicacao): Promise<'aberto' | 'baixado'> {
  const janela = abrirAbaParaPdf();
  try {
    const blob = await gerarPdfComunicacao(dados);
    return mostrarPdf(blob, janela, `comunicacao-oficial_${slugArquivo(dados.nomeRuf)}_${hojeISO()}.pdf`);
  } catch (erro) {
    janela?.close();
    throw erro;
  }
}
