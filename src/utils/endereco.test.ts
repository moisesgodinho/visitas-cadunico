import { describe, expect, it } from 'vitest';
import { logradouro, separarTipoLogradouro } from './endereco';

describe('Tipo de logradouro', () => {
  it('separa o tipo que veio junto com o nome, inclusive abreviado', () => {
    expect(separarTipoLogradouro('RUA GIRASSOL')).toEqual({ tipoLogradouro: 'RUA', rua: 'GIRASSOL' });
    expect(separarTipoLogradouro('  Av.  Brasil ')).toEqual({ tipoLogradouro: 'AVENIDA', rua: 'Brasil' });
    expect(separarTipoLogradouro('Praça da Matriz')).toEqual({ tipoLogradouro: 'PRACA', rua: 'da Matriz' });
    expect(separarTipoLogradouro('TV 3')).toEqual({ tipoLogradouro: 'TRAVESSA', rua: '3' });
  });

  it('sem tipo reconhecido na frente, tudo fica no nome', () => {
    expect(separarTipoLogradouro('Lote 34')).toEqual({ tipoLogradouro: '', rua: 'Lote 34' });
    expect(separarTipoLogradouro('QUADRA 5')).toEqual({ tipoLogradouro: '', rua: 'QUADRA 5' });
    expect(separarTipoLogradouro('RUA')).toEqual({ tipoLogradouro: '', rua: 'RUA' });
    expect(separarTipoLogradouro('')).toEqual({ tipoLogradouro: '', rua: '' });
  });

  it('exibe tipo e nome juntos; solicitação antiga (sem tipo) fica como estava', () => {
    expect(logradouro({ tipoLogradouro: 'AVENIDA', rua: 'BRASIL' })).toBe('AVENIDA BRASIL');
    expect(logradouro({ tipoLogradouro: '', rua: 'RUA GIRASSOL' })).toBe('RUA GIRASSOL');
    expect(logradouro({ rua: 'LOTE 34' })).toBe('LOTE 34');
  });
});
