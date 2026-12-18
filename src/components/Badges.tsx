import { LABEL_NIVEL, LABEL_STATUS_BENEFICIO } from '../constants';
import type { DetalheScore, NivelPrioridade, StatusBeneficio } from '../types';

export function BadgePrioridade({ nivel, score, detalhe }: { nivel: NivelPrioridade; score: number; detalhe?: DetalheScore }) {
  const dica = detalhe
    ? `Benefício: ${detalhe.beneficio} + Motivo: ${detalhe.motivo} + Condições: ${detalhe.condicoes} + Espera: ${detalhe.espera} + Desatualização: ${detalhe.desatualizacao}${
        detalhe.tentativas > 0 ? ` − Tentativas sem sucesso: ${detalhe.tentativas}` : ''
      } = ${detalhe.total} pts`
    : undefined;
  return (
    <span className={`badge-prioridade nivel-${nivel.toLowerCase()}`} title={dica}>
      <strong>{LABEL_NIVEL[nivel].toUpperCase()}</strong>
      <span>{score} pts</span>
    </span>
  );
}

export function BadgeBeneficio({ status }: { status: StatusBeneficio }) {
  return <span className={`badge-beneficio beneficio-${status.toLowerCase()}`}>{LABEL_STATUS_BENEFICIO[status]}</span>;
}
