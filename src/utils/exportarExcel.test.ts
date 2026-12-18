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
      'Prioridade', 'Pontuação', 'Data Solicitação', 'Nome Completo', 'CPF', 'Nº Prontuário', 'Tipo de Cadastro', 'Telefones', 'Região',
      'Bairro',
      'Rua/Logradouro', 'Número', 'Complemento', 'Ponto de Referência', 'Motivo da Visita',
      'Condições Prioritárias', 'Benefício', 'Status do Benefício', 'Última Atualização Cadastral',
      'Dispensa da Entrevista em Domicílio', 'Observações', 'Situação',
    ]);
    expect(ws.rowCount).toBe(3 + fila.length);
    expect(ws.getCell(4, 4).value).toBe(fila[0].nome);
    expect(ws.getCell(4, 5).value).toMatch(/^\d{3}\.\d{3}\.\d{3}-\d{2}$/);
    expect(ws.pageSetup.orientation).toBe('landscape');
  });

  it('planilha de visitados inclui data da visita e itens 2, 4, 5, 6 e 7', async () => {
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
    expect(cabecalho.slice(-8)).toEqual([
      'Data da Visita',
      'Motivo do Cadastro em Domicílio (item 2)',
      'Informações Coletadas (item 4)',
      'Conclusões (item 5)',
      'Indício de Irregularidade',
      'Encaminhamentos (item 6)',
      'Entrevistador(a) (item 7)',
      'Tentativas sem Sucesso',
    ]);
    const col = (titulo: string) => cabecalho.indexOf(titulo) + 1;
    const r = visitados[0].regularizacao!;
    expect(ws.getCell(4, col('Conclusões (item 5)')).value).toBe(r.conclusoes);
    expect(ws.getCell(4, col('Entrevistador(a) (item 7)')).value).toMatch(/^Entrevistadora de Exemplo · CPF /);
    expect(ws.getCell(4, col('Encaminhamentos (item 6)')).value).not.toBe('');
  });
});
