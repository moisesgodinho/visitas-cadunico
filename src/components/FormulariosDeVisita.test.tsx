// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { criarVisitasExemplo } from '../data/mocks';
import { CONFIG_PADRAO } from '../utils/config';
import { priorizarFila } from '../utils/score';
import { InsucessoForm } from './InsucessoForm';
import { RegistroVisita } from './RegistroVisita';
import { RegularizarForm } from './RegularizarForm';
import type { TentativaSemSucesso } from '../types';

// Só dados fictícios.
const HOJE = new Date(2026, 11, 23, 10);
const [visita] = priorizarFila(
  [{ ...criarVisitasExemplo(HOJE)[0], status: 'PENDENTE', dataSolicitacao: '2026-12-10', tentativas: [] }],
  [],
  HOJE,
);
const config = {
  ...CONFIG_PADRAO,
  entrevistador: {
    nome: 'PESSOA DE TESTE',
    cpf: '52998224725',
    unidade: 'UNIDADE DE TESTE',
    telefone: '3133334444',
    email: 'teste@exemplo.com',
  },
};
const campo = (rotulo: string) => screen.getByLabelText<HTMLInputElement>(rotulo);
const botao = (nome: string) => screen.getByRole<HTMLButtonElement>('button', { name: nome });

beforeEach(() => {
  // O jsdom não implementa a rolagem.
  Element.prototype.scrollIntoView = () => {};
  vi.useFakeTimers({ toFake: ['Date'], now: HOJE });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Abre o calendário e confere os limites: da data da solicitação até hoje. */
async function conferirCalendario(usuario: ReturnType<typeof userEvent.setup>, rotulo: string) {
  await usuario.click(campo(rotulo));
  expect(botao('9 de dezembro de 2026').disabled).toBe(true);
  expect(botao('10 de dezembro de 2026').disabled).toBe(false);
  expect(botao('23 de dezembro de 2026').disabled).toBe(false);
  expect(botao('24 de dezembro de 2026').disabled).toBe(true);
  expect(botao('Mês anterior').disabled).toBe(true);
  await usuario.click(botao('15 de dezembro de 2026'));
  expect(campo(rotulo).value).toBe('15/12/2026');
}

describe('Data da visita e da tentativa', () => {
  it('Regularizar: em branco, obrigatória e escolhida no calendário', async () => {
    const usuario = userEvent.setup();
    const onConfirmar = vi.fn();
    render(
      <RegularizarForm visita={visita} config={config} onConfirmar={onConfirmar} onLembrarEntrevistador={vi.fn()} onFechar={vi.fn()} />,
    );
    expect(campo('Data da entrevista *').value).toBe('');
    await usuario.type(screen.getByLabelText('Informações coletadas em entrevista domiciliar'), 'ok');
    await usuario.type(screen.getByLabelText('Conclusões'), 'ok');
    await usuario.click(screen.getByLabelText(/Nenhum/));
    await usuario.click(botao('Confirmar regularização'));
    expect(screen.getByText('Informe a data da entrevista.')).toBeTruthy();
    expect(onConfirmar).not.toHaveBeenCalled();

    await conferirCalendario(usuario, 'Data da entrevista *');
    await usuario.click(botao('Confirmar regularização'));
    expect(onConfirmar).toHaveBeenCalledWith(expect.objectContaining({ dataVisita: '2026-12-15' }));
  });

  it('Visita sem sucesso: em branco, obrigatória e escolhida no calendário', async () => {
    const usuario = userEvent.setup();
    const onConfirmar = vi.fn();
    render(
      <InsucessoForm
        visita={visita}
        config={config}
        onConfirmar={onConfirmar}
        onLembrarEntrevistador={vi.fn()}
        onAvisar={vi.fn()}
        onFechar={vi.fn()}
      />,
    );
    expect(campo('Data *').value).toBe('');
    await usuario.click(screen.getAllByRole('radio')[0]);
    await usuario.click(screen.getByLabelText(/Nenhum/));
    await usuario.click(botao('Registrar tentativa'));
    expect(screen.getByText('Informe a data da tentativa.')).toBeTruthy();
    expect(onConfirmar).not.toHaveBeenCalled();

    await conferirCalendario(usuario, 'Data *');
    await usuario.click(botao('Registrar tentativa'));
    expect(onConfirmar).toHaveBeenCalledWith(expect.objectContaining({ data: '2026-12-15' }));
  });
});

describe('Editar e excluir tentativas', () => {
  const tentativa = (data: string, extra: Partial<TentativaSemSucesso> = {}): TentativaSemSucesso => ({
    data,
    motivo: 'OUTRO',
    outroMotivo: 'PORTAO TRANCADO',
    observacoes: 'VOLTAR A TARDE',
    registradoEm: `${data}T12:00:00.000Z`,
    formulario: {
      motivosDomicilio: ['LOCOMOCAO'],
      outroMotivoDomicilio: '',
      encaminhamentos: ['NENHUM'],
      outroEncaminhamento: '',
      entrevistador: { ...config.entrevistador, nome: 'COLEGA DE TESTE' },
    },
    ...extra,
  });
  const comDuas = { ...visita, tentativas: [tentativa('2026-12-12'), tentativa('2026-12-18')] };

  it('o histórico tem Editar e Excluir em cada tentativa', async () => {
    const usuario = userEvent.setup();
    const onEditar = vi.fn();
    const onExcluir = vi.fn();
    render(
      <RegistroVisita
        visita={comDuas}
        config={config}
        onAvisar={vi.fn()}
        onEditarTentativa={onEditar}
        onExcluirTentativa={onExcluir}
        onFechar={vi.fn()}
      />,
    );
    await usuario.click(botao('Editar a 1ª tentativa'));
    expect(onEditar).toHaveBeenCalledWith({ indice: 0, registradoEm: comDuas.tentativas[0].registradoEm });
    await usuario.click(botao('Excluir a 2ª tentativa'));
    expect(onExcluir).toHaveBeenCalledWith({ indice: 1, registradoEm: comDuas.tentativas[1].registradoEm });
  });

  it('editar abre preenchido e salva só o que mudou, sem trocar o entrevistador padrão', async () => {
    const usuario = userEvent.setup();
    const onConfirmar = vi.fn();
    const onLembrar = vi.fn();
    render(
      <InsucessoForm
        visita={comDuas}
        config={config}
        tentativa={comDuas.tentativas[1]}
        numero={2}
        onConfirmar={onConfirmar}
        onLembrarEntrevistador={onLembrar}
        onAvisar={vi.fn()}
        onFechar={vi.fn()}
      />,
    );
    expect(screen.getByText('Editar a 2ª tentativa sem sucesso')).toBeTruthy();
    expect(campo('Data *').value).toBe('18/12/2026');
    expect(screen.getByDisplayValue('PORTAO TRANCADO')).toBeTruthy();
    expect(screen.getByDisplayValue('COLEGA DE TESTE')).toBeTruthy();
    await usuario.click(campo('Data *'));
    await usuario.click(botao('17 de dezembro de 2026'));
    await usuario.click(botao('Salvar alterações'));
    const { registradoEm: _, ...original } = comDuas.tentativas[1];
    expect(onConfirmar).toHaveBeenCalledWith({ ...original, data: '2026-12-17', comunicacaoOficial: undefined });
    expect(onLembrar).not.toHaveBeenCalled();
  });

  it('solicitação reaberta com data nova: a tentativa antiga pode ser corrigida mantendo a data dela', async () => {
    const usuario = userEvent.setup();
    const onConfirmar = vi.fn();
    const antiga = tentativa('2026-11-30');
    render(
      <InsucessoForm
        visita={{ ...visita, tentativas: [antiga] }}
        config={config}
        tentativa={antiga}
        numero={1}
        onConfirmar={onConfirmar}
        onLembrarEntrevistador={vi.fn()}
        onAvisar={vi.fn()}
        onFechar={vi.fn()}
      />,
    );
    await usuario.type(screen.getByLabelText('Observações'), ' ok');
    await usuario.click(botao('Salvar alterações'));
    expect(onConfirmar).toHaveBeenCalledWith(expect.objectContaining({ data: '2026-11-30', observacoes: 'VOLTAR A TARDE OK' }));
  });
});
