// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { BairrosCecad as RespostaBairros } from '../api/tipos';
import type { Regiao } from '../types';
import { BairrosCecad } from './BairrosCecad';

// Só dados fictícios. A API é simulada: nenhum servidor é usado.
const api = vi.hoisted(() => vi.fn());
vi.mock('../api/cliente', async (original) => ({ ...(await original<typeof import('../api/cliente')>()), api }));

const RESPOSTA: RespostaBairros = {
  situacao: { referencia: '2026-11-30', carregadaEm: '2026-12-01T10:00:00.000Z', carregadaPor: 'Admin', familias: 10, pessoas: 20 },
  bairros: [
    { nome: 'SAO JOSE', familias: 5 },
    { nome: 'CENTRO', familias: 3 },
    { nome: 'BELA VISTA', familias: 2 },
  ],
  semBairro: 1,
};
const REGIOES: Regiao[] = [{ id: 'r1', nome: 'Região Norte', bairros: ['Centro'] }];

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

describe('Bairros da base do CECAD (aba Regiões)', () => {
  it('lista os bairros sem região e vincula os marcados de uma vez', async () => {
    const usuario = userEvent.setup();
    api.mockResolvedValue(RESPOSTA);
    const onIncluirBairro = vi.fn(async () => true);
    const avisar = vi.fn();
    render(<BairrosCecad regioes={REGIOES} podeCriarRegioes onIncluirBairro={onIncluirBairro} avisar={avisar} />);

    expect(await screen.findByRole('checkbox', { name: 'Marcar SAO JOSE' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Marcar BELA VISTA' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'Marcar Centro' })).toBeNull();

    await usuario.click(screen.getByRole('checkbox', { name: 'Marcar SAO JOSE' }));
    await usuario.click(screen.getByRole('checkbox', { name: 'Marcar BELA VISTA' }));
    await usuario.click(screen.getByRole('combobox', { name: 'Vincular os bairros marcados a uma região' }));
    await usuario.click(screen.getByRole('option', { name: 'Região Norte' }));

    expect(onIncluirBairro).toHaveBeenCalledWith('r1', ['SAO JOSE', 'BELA VISTA']);
    expect(avisar).toHaveBeenCalledWith('2 bairros vinculados à Região Norte.');
  });

  it('sem base carregada, explica onde carregar as planilhas', async () => {
    api.mockResolvedValue({ situacao: null, bairros: [], semBairro: 0 });
    render(<BairrosCecad regioes={REGIOES} podeCriarRegioes onIncluirBairro={vi.fn()} avisar={vi.fn()} />);
    expect(await screen.findByText(/Depois que o administrador carregar as planilhas do CECAD/)).toBeTruthy();
  });
});
