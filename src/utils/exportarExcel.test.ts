import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import { criarRegioesExemplo, criarVisitasExemplo } from '../data/mocks';
import { gerarPlanilha } from './exportarExcel';
import { priorizarFila } from './score';

describe('Exportação Excel', () => {
  it('gera planilha com título, cabeçalho e uma linha por visita', async () => {
    const fila = priorizarFila(criarVisitasExemplo(), criarRegioesExemplo());
    const buffer = await gerarPlanilha({
      titulo: 'Teste',
      nomeAba: 'Fila',
      nomeArquivo: 'teste.xlsx',
      visitas: fila,
    });

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const ws = wb.getWorksheet('Fila')!;
    const cabecalho = (ws.getRow(3).values as unknown[]).slice(1);
    expect(cabecalho).toEqual([
      'Prioridade', 'Pontuação', 'Data Solicitação', 'Nome Completo', 'CPF', 'Região', 'Bairro',
      'Rua/Logradouro', 'Número', 'Complemento', 'Ponto de Referência', 'Motivo da Visita',
      'Condições Prioritárias', 'Benefício', 'Status do Benefício', 'Situação',
    ]);
    expect(ws.rowCount).toBe(3 + fila.length);
    expect(ws.getCell(4, 4).value).toBe(fila[0].nome);
    expect(ws.getCell(4, 5).value).toMatch(/^\d{3}\.\d{3}\.\d{3}-\d{2}$/);
    expect(ws.pageSetup.orientation).toBe('landscape');
  });

  it('planilha de visitados inclui data da visita e itens 4 e 5', async () => {
    const visitados = priorizarFila(criarVisitasExemplo(), criarRegioesExemplo()).filter((v) => v.status === 'VISITADO');
    const buffer = await gerarPlanilha({
      titulo: 'Teste',
      nomeAba: 'Visitados',
      nomeArquivo: 'teste.xlsx',
      visitas: visitados,
      incluirRegistroVisita: true,
    });
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const ws = wb.getWorksheet('Visitados')!;
    const cabecalho = (ws.getRow(3).values as unknown[]).slice(1);
    expect(cabecalho.slice(-3)).toEqual(['Data da Visita', 'Informações Coletadas (item 4)', 'Conclusões (item 5)']);
    expect(ws.getCell(4, 19).value).toBe(visitados[0].regularizacao!.conclusoes);
  });
});
