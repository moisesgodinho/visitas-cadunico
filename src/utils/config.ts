import { MAX_PONTOS_POR_TENTATIVA, PONTOS_POR_TENTATIVA_PADRAO, TENTATIVAS_PARA_COMUNICAR_PADRAO } from '../constants';
import type { Configuracao } from '../types';
import { ENTREVISTADOR_VAZIO } from './formularioCampo';

export const CONFIG_PADRAO: Configuracao = {
  tentativasParaComunicar: TENTATIVAS_PARA_COMUNICAR_PADRAO,
  entrevistador: ENTREVISTADOR_VAZIO,
  orgao: '',
  enderecoPosto: '',
  municipio: '',
  pontosPorTentativa: PONTOS_POR_TENTATIVA_PADRAO,
};

export function pontosPorTentativaValido(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isInteger(valor) && valor >= 0 && valor <= MAX_PONTOS_POR_TENTATIVA;
}

/** Completa uma configuração salva (ou vinda de backup) com os valores padrão. */
export function completarConfig(salva: Partial<Configuracao> | null | undefined): Configuracao {
  const tentativas = Number(salva?.tentativasParaComunicar);
  return {
    ...CONFIG_PADRAO,
    ...salva,
    tentativasParaComunicar:
      Number.isInteger(tentativas) && tentativas >= 1 && tentativas <= 10 ? tentativas : CONFIG_PADRAO.tentativasParaComunicar,
    entrevistador: { ...ENTREVISTADOR_VAZIO, ...salva?.entrevistador },
    municipio: typeof salva?.municipio === 'string' ? salva.municipio.trim().slice(0, 80) : '',
    // Configuração salva antes desta opção existir fica com o padrão.
    pontosPorTentativa: pontosPorTentativaValido(salva?.pontosPorTentativa)
      ? salva.pontosPorTentativa
      : CONFIG_PADRAO.pontosPorTentativa,
  };
}
