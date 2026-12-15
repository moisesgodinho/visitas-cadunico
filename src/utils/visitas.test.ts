import { describe, expect, it } from 'vitest';
import { criarVisitasExemplo } from '../data/mocks';
import { LIMITE_TEXTO_CAMPO } from '../types';
import type { Visita } from '../types';
import { comStatus, descreverTentativa, normalizarVisitas, registrarTentativa, regularizarVisita } from './visitas';

const base = criarVisitasExemplo(new Date(2026, 11, 15)).find((v) => v.status === 'PENDENTE')!;
const AGORA = '2026-12-15T13:00:00.000Z';

describe('Regularização (Formulário de Campo)', () => {
  it('marca como Visitado com data e itens 4 e 5', () => {
    const v = regularizarVisita(base, { dataVisita: '2026-12-14', informacoes: '  Casa simples. ', conclusoes: 'Ok' }, AGORA);
    expect(v.status).toBe('VISITADO');
    expect(v.regularizacao).toEqual({ dataVisita: '2026-12-14', informacoes: 'Casa simples.', conclusoes: 'Ok', registradoEm: AGORA });
  });

  it('guarda o registro no histórico quando volta para a fila', () => {
    const visitada = regularizarVisita(base, { dataVisita: '2026-12-14', informacoes: 'a', conclusoes: 'b' }, AGORA);
    const reaberta = comStatus(visitada, 'PENDENTE');
    expect(reaberta.status).toBe('PENDENTE');
    expect(reaberta.regularizacao).toBeUndefined();
    expect(reaberta.regularizacoesAnteriores).toHaveLength(1);

    const nova = regularizarVisita(reaberta, { dataVisita: '2026-12-15', informacoes: 'c', conclusoes: 'd' }, AGORA);
    expect(comStatus(nova, 'EM_ROTA').regularizacoesAnteriores).toHaveLength(2);
  });

  it('Pendente ↔ Em Rota não mexe no histórico', () => {
    expect(comStatus(base, 'EM_ROTA')).toEqual({ ...base, status: 'EM_ROTA' });
  });

  it('converte visitados gravados pela versão anterior (visitadoEm)', () => {
    const antiga = { ...base, status: 'VISITADO' as const, visitadoEm: '2026-12-10T15:00:00.000Z' };
    const [v] = normalizarVisitas([antiga as Visita & { visitadoEm: string }]);
    expect(v).not.toHaveProperty('visitadoEm');
    expect(v.regularizacao).toMatchObject({ dataVisita: '2026-12-10', informacoes: '', conclusoes: '' });
  });

  it('textos dos dados de exemplo respeitam o limite de 350 caracteres', () => {
    for (const v of criarVisitasExemplo()) {
      if (!v.regularizacao) continue;
      expect(v.regularizacao.informacoes.length).toBeLessThanOrEqual(LIMITE_TEXTO_CAMPO);
      expect(v.regularizacao.conclusoes.length).toBeLessThanOrEqual(LIMITE_TEXTO_CAMPO);
    }
  });
});

describe('Visita sem sucesso (item 3.2 do Formulário de Campo)', () => {
  const emRota = comStatus({ ...base, tentativas: undefined }, 'EM_ROTA');

  it('registra a tentativa e devolve a visita em rota para Pendente', () => {
    const v = registrarTentativa(
      emRota,
      { data: '2026-12-14', motivo: 'RUF_NAO_LOCALIZADO', outroMotivo: 'ignorado', observacoes: ' Ninguém em casa. ' },
      AGORA,
    );
    expect(v.status).toBe('PENDENTE');
    expect(v.tentativas).toEqual([
      { data: '2026-12-14', motivo: 'RUF_NAO_LOCALIZADO', outroMotivo: '', observacoes: 'Ninguém em casa.', registradoEm: AGORA },
    ]);
  });

  it('acumula as tentativas e descreve o "Outro(s) motivo(s)"', () => {
    const t1 = registrarTentativa(emRota, { data: '2026-12-10', motivo: 'RUF_RECUSOU', outroMotivo: '', observacoes: '' }, AGORA);
    const t2 = registrarTentativa(t1, { data: '2026-12-14', motivo: 'OUTRO', outroMotivo: ' Cão bravo ', observacoes: '' }, AGORA);
    expect(t2.tentativas).toHaveLength(2);
    expect(descreverTentativa(t2.tentativas![1])).toBe('Outro: Cão bravo');
    expect(descreverTentativa(t2.tentativas![0])).not.toMatch(/^Outro/);
  });

  it('tentativas dos dados de exemplo são posteriores à solicitação e não futuras', () => {
    const hoje = '2026-12-15';
    const comTentativas = criarVisitasExemplo(new Date(2026, 11, 15)).filter((v) => v.tentativas?.length);
    expect(comTentativas.length).toBeGreaterThan(0);
    for (const v of comTentativas) {
      for (const t of v.tentativas!) {
        expect(t.data >= v.dataSolicitacao && t.data <= hoje).toBe(true);
      }
    }
  });
});
