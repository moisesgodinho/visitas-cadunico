// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Confirmacao } from './Confirmacao';

afterEach(cleanup);

function abrir(onConfirmar: () => unknown, onCancelar = vi.fn()) {
  render(
    <Confirmacao
      titulo="Excluir a região?"
      textoConfirmar="Excluir região"
      textoAguarde="Excluindo..."
      perigo
      onConfirmar={onConfirmar}
      onCancelar={onCancelar}
    >
      <p>Os bairros ficam sem região.</p>
    </Confirmacao>,
  );
  return onCancelar;
}

describe('Confirmacao (pergunta dentro da página)', () => {
  it('abre com o foco em Cancelar; Esc e Cancelar fecham sem confirmar', async () => {
    const usuario = userEvent.setup();
    const onConfirmar = vi.fn();
    const onCancelar = abrir(onConfirmar);
    expect(screen.getByRole('dialog', { name: 'Excluir a região?' }).textContent).toContain('Os bairros ficam sem região.');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancelar' }));

    await usuario.keyboard('{Escape}');
    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onCancelar).toHaveBeenCalledTimes(2);
    expect(onConfirmar).not.toHaveBeenCalled();
  });

  it('enquanto a ação roda, mostra o texto de espera e não fecha nem confirma de novo', async () => {
    const usuario = userEvent.setup();
    let terminar = () => {};
    const onConfirmar = vi.fn(
      () =>
        new Promise<void>((ok) => {
          terminar = ok;
        }),
    );
    const onCancelar = abrir(onConfirmar);

    await usuario.click(screen.getByRole('button', { name: 'Excluir região' }));
    const aguarde = screen.getByRole<HTMLButtonElement>('button', { name: 'Excluindo...' });
    expect(aguarde.disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Cancelar' }).disabled).toBe(true);
    await usuario.keyboard('{Escape}');
    expect(onCancelar).not.toHaveBeenCalled();
    expect(onConfirmar).toHaveBeenCalledTimes(1);

    terminar();
    expect((await screen.findByRole<HTMLButtonElement>('button', { name: 'Excluir região' })).disabled).toBe(false);
  });
});
