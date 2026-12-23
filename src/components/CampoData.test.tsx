// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CampoData } from './CampoData';

function Exemplo({ inicial = '', aoEnviar }: { inicial?: string; aoEnviar?: () => void }) {
  const [valor, setValor] = useState(inicial);
  return (
    <form onSubmit={aoEnviar}>
      <label htmlFor="data">Data</label>
      <CampoData id="data" value={valor} onChange={setValor} maximo="2026-12-23" />
      <button type="button">Outro</button>
    </form>
  );
}
const campo = () => screen.getByLabelText<HTMLInputElement>('Data');
const calendario = () => screen.queryByRole('dialog', { name: 'Escolher data' });
const dia = (nome: string) => screen.getByRole<HTMLButtonElement>('button', { name: nome });

beforeEach(() => {
  // O jsdom não implementa a rolagem.
  Element.prototype.scrollIntoView = () => {};
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 10) });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('CampoData', () => {
  it('abre ao clicar, no mês atual com hoje marcado, e preenche a data escolhida', async () => {
    const usuario = userEvent.setup();
    render(<Exemplo />);
    expect(campo().value).toBe('');
    expect(calendario()).toBeNull();
    await usuario.click(campo());
    expect(screen.getByLabelText<HTMLSelectElement>('Mês').selectedOptions[0].text).toBe('Dezembro');
    expect(screen.getByLabelText<HTMLInputElement>('Ano').value).toBe('2026');
    expect(dia('23 de dezembro de 2026').getAttribute('aria-current')).toBe('date');
    // De domingo a sábado, com os dias vizinhos: 29/11 a 09/01, como no calendário do gov.br.
    const dias = within(calendario()!).getAllByRole('button').filter((b) => b.dataset.dia);
    expect([dias.length, dias[0].dataset.dia, dias[41].dataset.dia]).toEqual([42, '2026-11-29', '2027-01-09']);
    // Depois de hoje não dá para escolher.
    expect(dia('24 de dezembro de 2026').disabled).toBe(true);
    expect(dia('Próximo mês').disabled).toBe(true);

    await usuario.click(dia('5 de dezembro de 2026'));
    expect(campo().value).toBe('05/12/2026');
    expect(calendario()).toBeNull();
  });

  it('muda de mês e de ano pelas setas, pela lista e pelo ano digitado', async () => {
    const usuario = userEvent.setup();
    const aoEnviar = vi.fn();
    render(<Exemplo aoEnviar={aoEnviar} />);
    await usuario.click(dia('Abrir calendário'));
    await usuario.click(dia('Mês anterior'));
    expect(dia('30 de novembro de 2026')).toBeTruthy();
    await usuario.selectOptions(screen.getByLabelText('Mês'), 'Fevereiro');
    const ano = screen.getByLabelText('Ano');
    await usuario.clear(ano);
    await usuario.type(ano, '2024{Enter}');
    expect(aoEnviar).not.toHaveBeenCalled();
    await usuario.click(dia('29 de fevereiro de 2024'));
    expect(campo().value).toBe('29/02/2024');
  });

  it('continua aceitando a data digitada; o calendário acompanha', async () => {
    const usuario = userEvent.setup();
    render(<Exemplo />);
    await usuario.click(campo());
    await usuario.keyboard('10032025');
    expect(campo().value).toBe('10/03/2025');
    expect(document.activeElement).toBe(campo());
    expect(dia('10 de março de 2025').getAttribute('aria-pressed')).toBe('true');
  });

  it('teclado: setas andam pelos dias, Enter escolhe, Esc fecha só o calendário e Tab para fora fecha', async () => {
    const usuario = userEvent.setup();
    const noDocumento = vi.fn();
    document.addEventListener('keydown', noDocumento);
    render(<Exemplo inicial="31/03/2026" />);
    await usuario.tab();
    expect(calendario()).toBeNull();
    await usuario.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(dia('31 de março de 2026'));
    await usuario.keyboard('{PageUp}');
    expect(document.activeElement).toBe(dia('28 de fevereiro de 2026'));
    await usuario.keyboard('{ArrowRight}{ArrowDown}');
    expect(document.activeElement).toBe(dia('8 de março de 2026'));
    noDocumento.mockClear();
    await usuario.keyboard('{Escape}');
    document.removeEventListener('keydown', noDocumento);
    expect(noDocumento).not.toHaveBeenCalled();
    expect(calendario()).toBeNull();
    expect(campo().value).toBe('31/03/2026');

    await usuario.keyboard('{ArrowDown}{ArrowLeft}{Enter}');
    expect(campo().value).toBe('30/03/2026');
    await usuario.keyboard('{ArrowDown}');
    await usuario.tab();
    expect(calendario()).toBeNull();
  });
});
