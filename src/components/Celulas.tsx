import { LABEL_CONDICAO, LABEL_MOTIVO } from '../constants';
import type { VisitaPriorizada } from '../types';
import { formatarCPF } from '../utils/cpf';
import { BadgeBeneficio } from './Badges';

/** Células compartilhadas entre as tabelas da Fila e dos Visitados. */

export function CelulaPessoa({ v }: { v: VisitaPriorizada }) {
  return (
    <td className="col-pessoa">
      <strong className="celula-destaque">{v.nome}</strong>
      <div className="texto-suave nowrap">CPF {formatarCPF(v.cpf)}</div>
    </td>
  );
}

export function CelulaEndereco({ v }: { v: VisitaPriorizada }) {
  return (
    <td className="col-endereco">
      <div>
        {v.rua}, {v.numero}
        {v.complemento && ` - ${v.complemento}`}
      </div>
      <div className="celula-linha">
        <strong>{v.bairro}</strong>
        <span className={v.regiao ? 'texto-suave' : 'msg-aviso'}> · {v.regiao?.nome ?? 'Sem região'}</span>
      </div>
      {v.referencia && <div className="texto-suave celula-linha">Ref.: {v.referencia}</div>}
    </td>
  );
}

export function CelulaMotivo({ v }: { v: VisitaPriorizada }) {
  return (
    <td className="col-motivo">
      {LABEL_MOTIVO[v.motivo]}
      {v.condicoes.length > 0 && (
        <div className="chips celula-linha">
          {v.condicoes.map((c) => (
            <span key={c} className={`chip${c === 'URGENCIA_TECNICA' ? ' chip-urgente' : ''}`}>
              {LABEL_CONDICAO[c]}
            </span>
          ))}
        </div>
      )}
    </td>
  );
}

export function CelulaBeneficio({ v }: { v: VisitaPriorizada }) {
  return (
    <td className="col-beneficio">
      {v.beneficio && <div>{v.beneficio}</div>}
      <div className="celula-linha">
        <BadgeBeneficio status={v.statusBeneficio} />
      </div>
    </td>
  );
}
