import type { VisitaPriorizada } from '../types';
import { logradouro, separarTipoLogradouro } from './endereco';
import { mesmoBairro, normalizarBairro } from './regioes';

/** Nome da rua sem o tipo, para RUA e AVENIDA de mesmo nome ficarem juntas (também nas solicitações antigas). */
const nomeDaRua = (v: VisitaPriorizada) => normalizarBairro(separarTipoLogradouro(logradouro(v)).rua);

/**
 * Ordena o roteiro para o trabalho de campo: bairro de origem primeiro, depois
 * agrupado por bairro, rua e número (comparação natural: "9" antes de "10").
 */
export function ordenarRoteiro(visitas: VisitaPriorizada[], bairroOrigem: string): VisitaPriorizada[] {
  return [...visitas].sort((a, b) => {
    const aOrigem = mesmoBairro(a.bairro, bairroOrigem) ? 0 : 1;
    const bOrigem = mesmoBairro(b.bairro, bairroOrigem) ? 0 : 1;
    if (aOrigem !== bOrigem) return aOrigem - bOrigem;
    const porBairro = normalizarBairro(a.bairro).localeCompare(normalizarBairro(b.bairro), 'pt-BR');
    if (porBairro !== 0) return porBairro;
    const porRua = nomeDaRua(a).localeCompare(nomeDaRua(b), 'pt-BR');
    if (porRua !== 0) return porRua;
    return a.numero.localeCompare(b.numero, 'pt-BR', { numeric: true });
  });
}
