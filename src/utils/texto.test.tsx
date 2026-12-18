// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { digitado, maiusculoSemAcento } from './texto';

afterEach(cleanup);

describe('Texto no padrão do Cadastro Único', () => {
  it('maiúsculas e sem acentos; números e pontuação ficam', () => {
    expect(maiusculoSemAcento('Conceição Araújo, nº 12 - ÂNGELA à vista; Müller')).toBe(
      'CONCEICAO ARAUJO, Nº 12 - ANGELA A VISTA; MULLER',
    );
    expect(maiusculoSemAcento('JA ESTA CERTO 123')).toBe('JA ESTA CERTO 123');
  });

  it('ao digitar no meio do texto, converte e mantém o cursor no lugar', () => {
    function Campo() {
      const [valor, setValor] = useState('RUA SAO JOSE');
      return <input aria-label="campo" value={valor} onChange={(e) => setValor(digitado(e))} />;
    }
    const { getByLabelText } = render(<Campo />);
    const campo = getByLabelText('campo') as HTMLInputElement;
    // Como o navegador faz quando a pessoa põe "ã" depois de "RUA S" (cursor na posição 6).
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(campo, 'RUA SãO JOSE');
    campo.setSelectionRange(6, 6);
    fireEvent.input(campo);
    expect(campo.value).toBe('RUA SAO JOSE');
    expect([campo.selectionStart, campo.selectionEnd]).toEqual([6, 6]);
  });
});
