import { describe, expect, it } from 'vitest';
import { criarRegioesExemplo, criarVisitasExemplo } from '../data/mocks';
import { gerarPdfRoteiro } from './exportarPdf';
import { ordenarRoteiro } from './roteiro';
import { priorizarFila } from './score';

describe('PDF do roteiro', () => {
  it('gera um PDF A4 paisagem com todas as visitas e numeração de páginas', async () => {
    const fila = priorizarFila(criarVisitasExemplo(), criarRegioesExemplo()).filter((v) => v.status !== 'VISITADO');
    const blob = await gerarPdfRoteiro({
      titulo: 'Roteiro de Visitas - Teste',
      subtitulo: 'Visita de origem: Fulana',
      visitas: ordenarRoteiro(fila, 'Centro'),
    });
    const conteudo = Buffer.from(await blob.arrayBuffer()).toString('latin1');
    expect(conteudo.startsWith('%PDF-')).toBe(true);
    const paginas = conteudo.match(/\/Type \/Page\b/g)?.length ?? 0;
    expect(paginas).toBeGreaterThan(1);
    // A4 paisagem: 841.89 x 595.28 pt
    expect(conteudo).toMatch(/\/MediaBox \[0 0 841\.8\d* 595\.2\d*\]/);
    expect(conteudo).toContain('Roteiro de Visitas - Teste');
    expect(conteudo).toContain(`de ${paginas}`);
    expect(conteudo).not.toContain('{total_paginas}');
  });
});
