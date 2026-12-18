import { LABEL_CONDICAO, LABEL_DISPENSA, LABEL_MOTIVO, LABEL_TIPO_CADASTRO } from '../constants';
import type { ReactNode } from 'react';
import type { VisitaPriorizada } from '../types';
import { formatarCPF } from '../utils/cpf';
import { formatarTelefone } from '../utils/telefone';
import { BadgeBeneficio } from './Badges';
import { Icone } from './Icone';
import { logradouro } from '../utils/endereco';

/** Células compartilhadas entre as tabelas da Fila e dos Visitados. */

export function CelulaPessoa({ v, children }: { v: VisitaPriorizada; children?: ReactNode }) {
  return (
    <td className="col-pessoa">
      <strong className="celula-destaque">{v.nome}</strong>
      <div className="texto-suave nowrap">CPF {formatarCPF(v.cpf)}</div>
      {v.prontuario && <div className="texto-suave nowrap">Prontuário {v.prontuario}</div>}
      {v.tipoCadastro && <div className="texto-suave nowrap">{LABEL_TIPO_CADASTRO[v.tipoCadastro]}</div>}
      {v.telefones.length > 0 && (
        <ul className="lista-telefones">
          {v.telefones.map((t) => (
            <li key={t.numero}>
              <Icone nome="telefone" tamanho={13} />
              <a href={`tel:${t.numero}`}>{formatarTelefone(t.numero)}</a>
              {t.recado && <span className="tag-recado">recado</span>}
            </li>
          ))}
        </ul>
      )}
      {children}
    </td>
  );
}

export function CelulaEndereco({ v }: { v: VisitaPriorizada }) {
  return (
    <td className="col-endereco">
      <div>
        {logradouro(v)}, {v.numero}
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
      {(v.condicoes.length > 0 || v.dispensa) && (
        <div className="chips celula-linha">
          {v.condicoes.map((c) => (
            <span key={c} className={`chip${c === 'URGENCIA_TECNICA' ? ' chip-urgente' : ''}`}>
              {LABEL_CONDICAO[c]}
            </span>
          ))}
          {v.dispensa && (
            <span
              className="chip chip-dispensa"
              title={`Dispensa da entrevista em domicílio (IN 20/2026): ${LABEL_DISPENSA[v.dispensa]}`}
            >
              Dispensa: {LABEL_DISPENSA[v.dispensa]}
            </span>
          )}
        </div>
      )}
      {v.observacoes && <div className="obs-solicitacao">Obs.: {v.observacoes}</div>}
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
