// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FilaNoCecad } from '../api/tipos';
import { criarVisitasExemplo } from '../data/mocks';
import type { Visita } from '../types';
import { priorizarFila } from '../utils/score';
import { FilaView } from './FilaView';

// Só dados fictícios. A API é simulada: nenhum servidor é usado.
const api = vi.hoisted(() => vi.fn());
vi.mock('../api/cliente', async (original) => ({ ...(await original<typeof import('../api/cliente')>()), api }));

const HOJE = new Date(2026, 11, 15);
const base = criarVisitasExemplo(HOJE)[0];
const visita = (id: string, nome: string, ultimaAtualizacao: string): Visita => ({
  ...base,
  id,
  nome,
  cpf: `0000000000${id.length}`,
  status: 'PENDENTE',
  dataSolicitacao: '2026-11-01',
  ultimaAtualizacao,
});
const VISITAS = [
  visita('a', 'Pessoa Atualizada', '2026-11-20'),
  visita('bb', 'Pessoa Fora da Base', '2025-01-01'),
  visita('ccc', 'Pessoa Comum', '2025-01-01'),
];

function abrir() {
  const fila = priorizarFila(VISITAS, [], HOJE);
  const nada = vi.fn();
  render(
    <FilaView
      modo="fila"
      fila={fila}
      contagens={{ pendentes: fila.length, altaPendentes: 0, emRota: 0, visitados: 0 }}
      onVerEmRota={nada}
      onVerVisitados={nada}
      onGerarPdf={nada}
      onFormularios={nada}
      regioes={[]}
      onNova={nada}
      onEditar={nada}
      onExcluir={nada}
      onRegularizar={nada}
      onTirarDaRota={nada}
      onSemSucesso={nada}
      onVerHistorico={nada}
      onSugerir={nada}
      tentativasParaComunicar={3}
      avisar={nada}
    />,
  );
}

const linhaDe = (seletor: string) => document.querySelector(seletor)?.closest('tr')?.textContent ?? '';
const contagem = () => document.querySelector('.contagem')?.textContent ?? '';

beforeAll(() => {
  // O jsdom não implementa a rolagem até a opção destacada da lista.
  Element.prototype.scrollIntoView = () => {};
});
beforeEach(() => {
  api.mockReset();
});
afterEach(cleanup);

describe('Fila cruzada com a base do CECAD', () => {
  it('marca quem atualizou o cadastro depois do pedido e quem está fora da base', async () => {
    const resposta: FilaNoCecad = {
      situacao: { referencia: '2026-11-30', carregadaEm: '2026-12-01T10:00:00.000Z', carregadaPor: 'Admin', familias: 2, pessoas: 2 },
      foraDaBase: ['bb'],
    };
    api.mockResolvedValue(resposta);
    abrir();

    expect(api).toHaveBeenCalledWith('GET', '/api/cecad/fila');
    expect(linhaDe('.selo-cecad.atualizado')).toContain('Pessoa Atualizada');
    expect(linhaDe('.selo-cecad.atualizado')).toContain('Cadastro atualizado em 20/11/2026');
    await waitFor(() => expect(linhaDe('.selo-cecad.fora')).toContain('Pessoa Fora da Base'));
    expect(document.querySelectorAll('.selo-cecad')).toHaveLength(2);
    expect(screen.getByRole('note').textContent).toContain('1 solicitação(ões) com cadastro atualizado depois do pedido');

    // Filtro pelo cartão de aviso e pelo seletor CECAD.
    const usuario = userEvent.setup();
    expect(contagem()).toContain('Exibindo 3 de 3');
    await usuario.click(screen.getByRole('button', { name: 'Ver somente estas' }));
    expect(contagem()).toContain('Exibindo 1 de 3');
    expect(screen.queryByRole('note')).toBeNull();

    await usuario.click(screen.getByRole('combobox', { name: 'CECAD' }));
    await usuario.click(screen.getByRole('option', { name: 'Fora da base do CECAD' }));
    expect(contagem()).toContain('Exibindo 1 de 3');
    expect(document.querySelector('tbody')?.textContent).toContain('Pessoa Fora da Base');
  });

  it('sem base carregada (ou sem servidor), a fila aparece normal, sem o aviso de fora da base', async () => {
    api.mockRejectedValue(new Error('sem conexão'));
    abrir();
    await waitFor(() => expect(api).toHaveBeenCalled());
    expect(contagem()).toContain('Exibindo 3 de 3');
    expect(document.querySelectorAll('.selo-cecad.fora')).toHaveLength(0);
    expect(document.querySelectorAll('.selo-cecad.atualizado')).toHaveLength(1);
  });
});
