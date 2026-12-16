import { describe, expect, it } from 'vitest';
import { criarRegioesExemplo, criarVisitasExemplo } from '../data/mocks';
import { CONFIG_PADRAO } from './config';
import { gerarPdfRoteiro } from './exportarPdf';
import { gerarPdfFormularios } from './formularioCampoPdf';
import { priorizarFila } from './score';

const fila = priorizarFila(criarVisitasExemplo(), criarRegioesExemplo());

async function conteudo(blob: Blob) {
  const bruto = new TextDecoder('latin1').decode(await blob.arrayBuffer());
  return { bruto, paginas: (bruto.match(/\/Type \/Page\b/g) ?? []).length };
}

describe('Formulário de Campo impresso', () => {
  it('gera 2 páginas por família, com os dados da família e do entrevistador', async () => {
    const config = {
      ...CONFIG_PADRAO,
      entrevistador: { nome: 'Ana Souza', cpf: '52998224725', unidade: 'CRAS Centro', telefone: '3132450000', email: 'ana@x.gov.br' },
    };
    const { bruto, paginas } = await conteudo(await gerarPdfFormularios(fila.slice(0, 3), config));
    expect(paginas).toBe(6);
    expect(bruto).toContain(fila[0].nome);
    expect(bruto).toContain('Ana Souza');
    expect(bruto).toContain('FORMUL');
  });

  it('pode ser anexado ao PDF do roteiro', async () => {
    const visitas = fila.slice(0, 2);
    const sem = await conteudo(await gerarPdfRoteiro({ titulo: 'Roteiro', visitas }));
    const com = await conteudo(await gerarPdfRoteiro({ titulo: 'Roteiro', visitas, formularios: CONFIG_PADRAO }));
    expect(com.paginas).toBe(sem.paginas + 4);
  });
});
