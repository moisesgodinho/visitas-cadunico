import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { criarRegioesExemplo, criarVisitasExemplo } from '../data/mocks';
import { CONFIG_PADRAO } from './config';
import { formatarCPF } from './cpf';
import { gerarPdfRoteiro } from './exportarPdf';
import { sugerirFormulario } from './formularioCampo';
import { AJUSTES, ajustarY, gerarPdfFormularios, montarPreenchimento } from './formularioCampoPdf';
import type { Preenchimento } from './formularioCampoPdf';
import { priorizarFila } from './score';

const fila = priorizarFila(criarVisitasExemplo(), criarRegioesExemplo());
const modelo = readFileSync(new URL('../assets/anexo-ii-formulario-campo.pdf', import.meta.url));
const comEntrevistador = {
  ...CONFIG_PADRAO,
  entrevistador: { nome: 'Ana Souza', cpf: '52998224725', unidade: 'CRAS Centro', telefone: '3132450000', email: 'ana@x.gov.br' },
};

// No navegador o modelo vem do próprio sistema por fetch; aqui, do arquivo.
beforeAll(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new Uint8Array(modelo))));
});
afterAll(() => {
  vi.unstubAllGlobals();
});

async function abrir(blob: Blob) {
  return PDFDocument.load(await blob.arrayBuffer());
}

function textos(campos: Preenchimento[], folha: 0 | 1) {
  return campos.flatMap((c) => (c.tipo === 'texto' && c.posicao.folha === folha ? [c.valor] : []));
}

describe('Formulário de Campo impresso (modelo oficial do Anexo II)', () => {
  it('o modelo guardado é o Anexo II: 2 folhas A4', async () => {
    const pdf = await PDFDocument.load(modelo);
    expect(pdf.getPageCount()).toBe(2);
    const { width, height } = pdf.getPage(0).getSize();
    expect(Math.round(width)).toBe(595);
    expect(Math.round(height)).toBe(842);
  });

  it('gera 2 folhas A4 por família, sem repetir o modelo dentro do arquivo', async () => {
    const um = await gerarPdfFormularios(fila.slice(0, 1), comEntrevistador);
    const tres = await gerarPdfFormularios(fila.slice(0, 3), comEntrevistador);
    const pdf = await abrir(tres);
    expect(pdf.getPageCount()).toBe(6);
    for (const pagina of pdf.getPages()) expect(Math.round(pagina.getWidth())).toBe(595);
    // As folhas oficiais entram uma vez só; cada família a mais acrescenta só o texto.
    expect(tres.size - um.size).toBeLessThan(20_000);
  });

  it('preenche o item 1, marca o item 2 pela solicitação e preenche o item 7', () => {
    const v = fila[0];
    const campos = montarPreenchimento(v, comEntrevistador);
    const frente = textos(campos, 0);
    expect(frente).toContain(v.nome);
    expect(frente).toContain(formatarCPF(v.cpf));
    expect(frente.some((t) => t.includes(v.bairro))).toBe(true);
    const marcas = campos.filter((c) => c.tipo === 'marca');
    expect(marcas).toHaveLength(sugerirFormulario(v, comEntrevistador.entrevistador).motivosDomicilio.length);
    expect(textos(campos, 1)).toEqual(['Ana Souza', '529.982.247-25', 'CRAS Centro', '(31) 3245-0000', 'ana@x.gov.br']);
  });

  it('município/UF (1.7) vem das Configurações', () => {
    const sem = textos(montarPreenchimento(fila[0], comEntrevistador), 0);
    const com = textos(montarPreenchimento(fila[0], { ...comEntrevistador, municipio: 'Belo Horizonte/MG' }), 0);
    expect(com.filter((t) => !sem.includes(t))).toEqual(['Belo Horizonte/MG']);
  });

  it('código familiar (1.3) e CEP (1.6) quando a solicitação tem', () => {
    const sem = textos(montarPreenchimento(fila[0], comEntrevistador), 0);
    const com = textos(montarPreenchimento({ ...fila[0], codigoFamiliar: '00123456789', cep: '01234567' }, comEntrevistador), 0);
    expect(com.filter((t) => !sem.includes(t))).toEqual(['00123456789', '01234-567']);
  });

  it('sem entrevistador padrão, o item 7 fica em branco', () => {
    const campos = montarPreenchimento(fila[0], { ...CONFIG_PADRAO, entrevistador: { ...comEntrevistador.entrevistador, nome: '' } });
    expect(textos(campos, 1)).toEqual([]);
  });

  it('nome comprido e caracteres fora da fonte não impedem a impressão', async () => {
    const v = { ...fila[0], nome: `${'Maria '.repeat(30)}– “Teste” 😀`, complemento: 'Casa\t2\nfundos' };
    const pdf = await abrir(await gerarPdfFormularios([v], comEntrevistador));
    expect(pdf.getPageCount()).toBe(2);
  });

  describe('espaçamentos igualados sobre o modelo', () => {
    // Medidas da frente do modelo original (pontos, origem embaixo): bordas horizontais (0,96 pt de espessura,
    // a partir do y dado) e linhas de texto. O texto é Times de 12 pt: maiúsculas e algarismos sobem 8,2 pt
    // e descem 0,2; com acento sobem 10,7; parênteses e Ç descem 2,6.
    const BORDAS_ITEM_1 = [733.3, 714.34, 699.1, 683.14, 667.9, 652.66, 637.3, 622.54, 607.78];
    const BASES_ITEM_3 = [398.81, 371.09, 343.25, 315.41, 287.69, 232.1, 204.26, 176.42, 148.7, 93.0];
    const BORDAS_FRENTE = [765.84, 749.38, ...BORDAS_ITEM_1, 565.15, 425.33, 410.09, 61.56];
    const [NORMAL, ALTA, RASA, FUNDA] = [8.2, 10.7, 0.2, 2.6];
    const TEXTOS_FRENTE: { base: number; sobe: number; desce: number }[] = [
      { base: 753.22, sobe: NORMAL, desce: RASA }, // Data da Entrevista:
      { base: 738.1, sobe: ALTA, desce: RASA }, // 1. SOBRE A FAMÍLIA
      { base: 722.14, sobe: ALTA, desce: FUNDA }, // 1.1 ... (RUF):
      { base: 703.18, sobe: NORMAL, desce: RASA }, // 1.2 CPF DO RUF:
      { base: 687.94, sobe: ALTA, desce: RASA }, // 1.3 CÓDIGO FAMILIAR:
      { base: 671.86, sobe: NORMAL, desce: FUNDA }, // 1.4 ENDEREÇO:
      { base: 656.62, sobe: NORMAL, desce: RASA }, // 1.5 COMPLEMENTO:
      { base: 641.38, sobe: NORMAL, desce: RASA }, // 1.6 CEP:
      { base: 626.14, sobe: ALTA, desce: RASA }, // 1.7 MUNICÍPIO/UF:
      { base: 611.38, sobe: NORMAL, desce: RASA }, // 1.8 TELEFONE:
      // Itens 2 e 3: limites folgados para qualquer letra.
      ...[596.47, 568.75, 553.87, 526.15, 512.35, 484.51, 456.79, 428.93, 414.17, ...BASES_ITEM_3].map((base) => ({
        base,
        sobe: ALTA,
        desce: FUNDA,
      })),
    ];
    const diferencas = (ys: number[]) => ys.slice(1).map((y, i) => ajustarY(0, ys[i]) - ajustarY(0, y));

    it('linhas 1.1 a 1.8 com a mesma altura', () => {
      for (const d of diferencas(BORDAS_ITEM_1)) expect(d).toBeCloseTo(15.24, 2);
    });

    it('itens do 3 com a mesma distância entre si', () => {
      for (const d of diferencas(BASES_ITEM_3)) {
        expect(d).toBeGreaterThan(27.7);
        expect(d).toBeLessThan(27.86);
      }
    });

    it('as faixas retiradas ou repetidas só passam por espaço vazio (sem textos nem bordas horizontais)', () => {
      for (const a of AJUSTES[0]) {
        // Faixa afetada, mais a sobra de 0,2 pt que o desenho usa abaixo de cada faixa.
        const [de, ate] = a.altura < 0 ? [a.y - 0.2, a.y - a.altura] : [a.y - a.altura - 0.2, a.y];
        for (const t of TEXTOS_FRENTE) expect(ate <= t.base - t.desce || de >= t.base + t.sobe, `${a.y} x texto ${t.base}`).toBe(true);
        for (const y of BORDAS_FRENTE) expect(ate <= y || de >= y + 0.96, `${a.y} x borda ${y}`).toBe(true);
      }
    });
  });

  it('pode ser anexado ao PDF do roteiro', async () => {
    const visitas = fila.slice(0, 2);
    const sem = await abrir(await gerarPdfRoteiro({ titulo: 'Roteiro', visitas }));
    const com = await abrir(await gerarPdfRoteiro({ titulo: 'Roteiro', visitas, formularios: CONFIG_PADRAO }));
    expect(com.getPageCount()).toBe(sem.getPageCount() + 4);
  });
});
