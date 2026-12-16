import { describe, expect, it } from 'vitest';
import type { Visita } from '../types';
import { mesclarVisitas } from './useDados';

const v = (id: string, versao: number, nome = `Família ${id}`) => ({ id, versao, nome }) as unknown as Visita;

describe('mesclarVisitas', () => {
  it('acrescenta novas e substitui pela versão mais nova, mantendo a ordem', () => {
    const r = mesclarVisitas([v('a', 1), v('b', 1)], [v('b', 2, 'B nova'), v('c', 1)]);
    expect(r.map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(r[1].nome).toBe('B nova');
  });

  it('não troca uma cópia mais nova por uma mais antiga (resposta atrasada)', () => {
    const r = mesclarVisitas([v('a', 3, 'atual')], [v('a', 2, 'velha')]);
    expect(r[0].nome).toBe('atual');
  });

  it('remove as excluídas', () => {
    expect(mesclarVisitas([v('a', 1), v('b', 1)], [], ['a']).map((x) => x.id)).toEqual(['b']);
  });
});
