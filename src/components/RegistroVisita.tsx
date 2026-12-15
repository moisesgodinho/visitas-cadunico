import { LABEL_MOTIVO_INSUCESSO, ORIENTACAO_INSUCESSO } from '../constants';
import type { Regularizacao, TentativaSemSucesso, VisitaPriorizada } from '../types';
import { formatarCPF } from '../utils/cpf';
import { isoParaBR } from '../utils/date';
import { Modal } from './Modal';

interface Props {
  visita: VisitaPriorizada;
  onFechar: () => void;
}

function quando(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function Texto({ valor }: { valor: string }) {
  return valor ? <p className="registro-texto">{valor}</p> : <p className="texto-suave">Não informado.</p>;
}

function BlocoRegistro({ r }: { r: Regularizacao }) {
  return (
    <section className="registro-bloco">
      <p className="registro-data">
        <span className="etiqueta-registro sucesso">Entrevista realizada</span> Visita em{' '}
        <strong>{isoParaBR(r.dataVisita)}</strong>
        <span className="texto-suave"> · registrado em {quando(r.registradoEm)}</span>
      </p>
      <h4>4. Informações coletadas em entrevista domiciliar</h4>
      <Texto valor={r.informacoes} />
      <h4>5. Conclusões</h4>
      <Texto valor={r.conclusoes} />
    </section>
  );
}

function BlocoTentativa({ t, numero }: { t: TentativaSemSucesso; numero: number }) {
  return (
    <section className="registro-bloco">
      <p className="registro-data">
        <span className="etiqueta-registro alerta">{numero}ª tentativa sem sucesso</span> em{' '}
        <strong>{isoParaBR(t.data)}</strong>
        <span className="texto-suave"> · registrado em {quando(t.registradoEm)}</span>
      </p>
      <h4>Motivo</h4>
      <p className="registro-texto">
        {LABEL_MOTIVO_INSUCESSO[t.motivo]}
        {t.motivo === 'OUTRO' && t.outroMotivo && `: ${t.outroMotivo}`}
      </p>
      {ORIENTACAO_INSUCESSO[t.motivo] && <p className="texto-suave">{ORIENTACAO_INSUCESSO[t.motivo]}</p>}
      {t.observacoes && (
        <>
          <h4>Observações</h4>
          <Texto valor={t.observacoes} />
        </>
      )}
    </section>
  );
}

/** Histórico da solicitação: visita realizada, tentativas sem sucesso e visitas anteriores. */
export function RegistroVisita({ visita, onFechar }: Props) {
  const anteriores = visita.regularizacoesAnteriores ?? [];
  const tentativas = visita.tentativas ?? [];
  const vazio = !visita.regularizacao && tentativas.length === 0 && anteriores.length === 0;
  return (
    <Modal
      titulo="Histórico da visita"
      onFechar={onFechar}
      subtitulo={
        <>
          <strong>{visita.nome}</strong> · CPF {formatarCPF(visita.cpf)} · {visita.rua}, {visita.numero} · {visita.bairro}
        </>
      }
      rodape={
        <button type="button" className="btn" onClick={onFechar}>
          Voltar
        </button>
      }
    >
      {vazio && <p className="texto-suave">Nenhum registro para esta solicitação.</p>}
      {visita.regularizacao && <BlocoRegistro r={visita.regularizacao} />}
      {tentativas.length > 0 && (
        <>
          <h3 className="registro-secao">Tentativas sem sucesso ({tentativas.length})</h3>
          {tentativas
            .map((t, i) => ({ t, numero: i + 1 }))
            .reverse()
            .map(({ t, numero }) => (
              <BlocoTentativa key={t.registradoEm + numero} t={t} numero={numero} />
            ))}
        </>
      )}
      {anteriores.length > 0 && (
        <details className="registro-anteriores">
          <summary>Visitas realizadas anteriormente ({anteriores.length})</summary>
          {[...anteriores].reverse().map((r) => (
            <BlocoRegistro key={r.registradoEm} r={r} />
          ))}
        </details>
      )}
    </Modal>
  );
}
