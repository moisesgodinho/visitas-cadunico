// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConsultaCecad, SituacaoCecad } from '../api/tipos';
import { criarVisitasExemplo } from '../data/mocks';
import { LIMITE_OBSERVACOES } from '../types';
import type { Visita } from '../types';
import type { FamiliaCecad } from '../utils/cecad';
import { VisitaForm } from './VisitaForm';

// Só dados fictícios. A API é simulada: nenhum servidor é usado.
const api = vi.hoisted(() => vi.fn());
vi.mock('../api/cliente', async (original) => ({ ...(await original<typeof import('../api/cliente')>()), api }));

const SITUACAO: SituacaoCecad = {
  referencia: '2026-11-30',
  carregadaEm: '2026-12-01T10:00:00.000Z',
  carregadaPor: 'Admin Teste',
  familias: 1,
  pessoas: 2,
};
const FAMILIA: FamiliaCecad = {
  codigoFamiliar: '00012345678',
  rua: 'RUA DAS PALMEIRAS',
  numero: '45',
  complemento: '',
  bairro: 'CENTRO',
  referencia: 'PERTO DA PRACA',
  cep: '30110000',
  telefones: [{ numero: '31988887777', recado: false }],
  ultimaAtualizacao: '2025-08-20',
  bolsaFamilia: true,
  rural: false,
  temPcd: false,
  nascimentoMaisVelho: '1980-01-01',
};
const encontrada = (cpf: string): ConsultaCecad => ({
  situacao: SITUACAO,
  pessoa: { cpf, nome: 'JOANA FICTICIA DA SILVA', codigoFamiliar: FAMILIA.codigoFamiliar },
  familia: FAMILIA,
});

const EXEMPLO = criarVisitasExemplo(new Date(2026, 11, 15))[0];

function abrir(modo: 'novo' | 'editar', inicial?: Visita) {
  const onSalvar = vi.fn();
  render(
    <VisitaForm
      modo={modo}
      inicial={inicial}
      visitas={[]}
      regioes={[]}
      onSalvar={onSalvar}
      onFechar={vi.fn()}
      onIncluirBairro={vi.fn()}
      onAbrirExistente={vi.fn()}
    />,
  );
  return onSalvar;
}

const campo = (rotulo: RegExp) => screen.getByLabelText<HTMLInputElement>(rotulo);

beforeAll(() => {
  // O jsdom não implementa a rolagem até a opção destacada da lista.
  Element.prototype.scrollIntoView = () => {};
});
beforeEach(() => {
  api.mockReset();
});
afterEach(cleanup);

describe('VisitaForm com a base do CECAD', () => {
  it('nova solicitação: o CPF preenche os dados; trocar o CPF desfaz o preenchimento', async () => {
    const usuario = userEvent.setup();
    api.mockImplementation(async (_m: string, caminho: string) => encontrada(caminho.slice(-11)));
    abrir('novo');

    await usuario.type(campo(/^CPF/), '38172645007');
    expect(api).toHaveBeenCalledWith('GET', '/api/cecad/38172645007');
    await waitFor(() => expect(campo(/Nome completo/).value).toMatch(/joana/i));
    expect(campo(/Código familiar/).value).toBe('00012345678');
    expect(campo(/^CEP/).value).toBe('30110-000');
    expect(campo(/Última atualização cadastral/).value).toBe('20/08/2025');
    // Base carregada antes do campo de tipo: o tipo vem separado do começo do nome.
    expect(campo(/Tipo de logradouro/).value).toBe('RUA');
    expect(campo(/Nome da rua/).value).toBe('DAS PALMEIRAS');
    expect(screen.getByRole('status').textContent).toMatch(/Dados preenchidos com a base do CECAD/);

    await usuario.type(campo(/^CPF/), '{backspace}');
    expect(campo(/Nome completo/).value).toBe('');
    expect(campo(/Tipo de logradouro/).value).toBe('');
    expect(campo(/Nome da rua/).value).toBe('');
    expect(campo(/Código familiar/).value).toBe('');
    expect(campo(/Última atualização cadastral/).value).toBe('');
  });

  it('edição: "Completar com a base do CECAD" preenche só o que está vazio e atualiza a data mais antiga', async () => {
    const usuario = userEvent.setup();
    api.mockResolvedValue(encontrada(EXEMPLO.cpf));
    abrir('editar', { ...EXEMPLO, nome: 'Nome Digitado Na Mao', codigoFamiliar: '', cep: '', ultimaAtualizacao: '2024-01-01' });
    expect(api).not.toHaveBeenCalled();

    await usuario.click(screen.getByRole('button', { name: /Completar com a base do CECAD/ }));
    await waitFor(() => expect(campo(/Código familiar/).value).toBe('00012345678'));
    expect(api).toHaveBeenCalledWith('GET', `/api/cecad/${EXEMPLO.cpf}`);
    expect(campo(/Nome completo/).value).toBe('NOME DIGITADO NA MAO');
    expect(campo(/^CEP/).value).toBe('30110-000');
    expect(campo(/Última atualização cadastral/).value).toBe('20/08/2025');
    expect(screen.queryByRole('button', { name: /Completar com a base do CECAD/ })).toBeNull();
  });

  it('edição: avisa quando não há nada a completar ou não há base carregada', async () => {
    const usuario = userEvent.setup();
    api.mockResolvedValueOnce(encontrada(EXEMPLO.cpf));
    abrir('editar', {
      ...EXEMPLO,
      codigoFamiliar: '00012345678',
      cep: '30110000',
      referencia: 'Ao lado da padaria',
      beneficio: 'Bolsa Família',
      ultimaAtualizacao: '2025-10-01',
    });
    const botao = screen.getByRole('button', { name: /Completar com a base do CECAD/ });
    await usuario.click(botao);
    expect(await screen.findByText(/Nada a completar com a base do CECAD/)).toBeTruthy();
    expect(campo(/Última atualização cadastral/).value).toBe('01/10/2025');

    api.mockResolvedValueOnce({ situacao: null, pessoa: null, familia: null });
    await usuario.click(botao);
    expect(await screen.findByText(/Nenhuma base do CECAD carregada/)).toBeTruthy();
  });
});

describe('VisitaForm: pessoa sem CPF', () => {
  it('"Não tem CPF" limpa o CPF e desfaz o que a base do CECAD preencheu', async () => {
    const usuario = userEvent.setup();
    api.mockImplementation(async (_m: string, caminho: string) => encontrada(caminho.slice(-11)));
    abrir('novo');
    await usuario.type(campo(/^CPF/), '38172645007');
    await waitFor(() => expect(campo(/Nome completo/).value).toMatch(/joana/i));

    await usuario.click(screen.getByRole('checkbox', { name: 'Não tem CPF' }));
    expect(campo(/^CPF/).value).toBe('');
    expect(campo(/^CPF/).disabled).toBe(true);
    expect(campo(/Nome completo/).value).toBe('');
    expect(campo(/Código familiar/).value).toBe('');
    expect(screen.getByText(/Sem CPF, a base do CECAD não é consultada/)).toBeTruthy();
    expect(api).toHaveBeenCalledTimes(1);
  });

  it('grava com o CPF vazio; ao editar, a opção já vem marcada', async () => {
    const usuario = userEvent.setup();
    const onSalvar = abrir('editar', EXEMPLO);
    await usuario.click(screen.getByRole('checkbox', { name: 'Não tem CPF' }));
    await usuario.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    expect(onSalvar).toHaveBeenCalledWith(expect.objectContaining({ cpf: '', nome: EXEMPLO.nome.toUpperCase() }));

    cleanup();
    abrir('editar', { ...EXEMPLO, cpf: '' });
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Não tem CPF' }).checked).toBe(true);
    expect(campo(/^CPF/).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: /Completar com a base do CECAD/ })).toBeNull();
  });
});

describe('VisitaForm: tipo de logradouro', () => {
  it('vem preenchido pela base do CECAD', async () => {
    const usuario = userEvent.setup();
    api.mockResolvedValue({ ...encontrada('38172645007'), familia: { ...FAMILIA, tipoLogradouro: 'AVENIDA', rua: 'DOUTOR BRASIL' } });
    abrir('novo');
    await usuario.type(campo(/^CPF/), '38172645007');
    await waitFor(() => expect(campo(/Tipo de logradouro/).value).toBe('AVENIDA'));
    expect(campo(/Nome da rua/).value).toBe('DOUTOR BRASIL');
  });

  it('solicitação antiga, com o tipo junto do nome: abre separada e grava separada', async () => {
    const usuario = userEvent.setup();
    const onSalvar = abrir('editar', { ...EXEMPLO, tipoLogradouro: '', rua: 'Av. Sete de Setembro' });
    expect(campo(/Tipo de logradouro/).value).toBe('AVENIDA');
    expect(campo(/Nome da rua/).value).toBe('SETE DE SETEMBRO');
    await usuario.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    expect(onSalvar).toHaveBeenCalledWith(expect.objectContaining({ tipoLogradouro: 'AVENIDA', rua: 'SETE DE SETEMBRO' }));
  });
});

describe('VisitaForm: tipo de cadastro e observações', () => {
  it('escolhe cadastro novo, atualização ou transferência e grava junto com as observações', async () => {
    const usuario = userEvent.setup();
    const onSalvar = abrir('editar', { ...EXEMPLO, tipoCadastro: '' });
    // O nº do prontuário saiu do formulário, mas o das solicitações antigas é mantido ao salvar.
    expect(EXEMPLO.prontuario).not.toBe('');
    expect(screen.queryByLabelText(/prontuário/i)).toBeNull();
    const seletor = screen.getByRole('combobox', { name: 'Tipo de cadastro' });
    expect(seletor.textContent).toContain('Não informado');

    await usuario.click(seletor);
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Não informado',
      'Cadastro novo',
      'Atualização',
      'Transferência',
    ]);
    await usuario.click(screen.getByRole('option', { name: 'Transferência' }));
    await usuario.type(screen.getByRole('textbox', { name: 'Observações' }), '  Vai solicitar BPC  ');
    expect(document.querySelector('.form-visita .contador-caracteres')?.textContent).toBe(`21/${LIMITE_OBSERVACOES}`);
    await usuario.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    expect(onSalvar).toHaveBeenCalledWith(
      expect.objectContaining({
        tipoCadastro: 'TRANSFERENCIA',
        observacoes: 'VAI SOLICITAR BPC',
        cpf: EXEMPLO.cpf,
        prontuario: EXEMPLO.prontuario,
      }),
    );
  });
});
