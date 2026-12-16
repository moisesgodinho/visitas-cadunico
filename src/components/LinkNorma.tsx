import type { ReactNode } from 'react';
import { NORMAS } from '../data/normas';
import type { IdNorma } from '../data/normas';
import { Icone } from './Icone';

/** Link para o documento oficial de uma norma (abre o site do MDS em nova aba). */
export function LinkNorma({ id, children }: { id: IdNorma; children?: ReactNode }) {
  const norma = NORMAS[id];
  return (
    <a
      className="link-norma"
      href={norma.links[0].url}
      target="_blank"
      rel="noopener noreferrer"
      title={`Abrir ${norma.titulo} no site do MDS (nova aba)`}
    >
      {children ?? norma.sigla}
      <Icone nome="externo" tamanho={12} aria-hidden />
    </a>
  );
}
