import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import {
  GRUPOS_INSUCESSO,
  LABEL_MOTIVO,
  LABEL_MOTIVO_INSUCESSO,
  ORIENTACAO_INSUCESSO,
  TENTATIVAS_PARA_COMUNICAR,
} from '../constants';
import { LIMITE_OUTRO_MOTIVO, LIMITE_TEXTO_CAMPO } from '../types';
import type { MotivoInsucesso, TentativaDados, VisitaPriorizada } from '../types';
import { formatarCPF } from '../utils/cpf';
import { brParaISO, hojeISO, isoParaBR, mascaraData } from '../utils/date';
import { Icone } from './Icone';
import { Modal } from './Modal';

interface Props {
  visita: VisitaPriorizada;
  onConfirmar: (dados: TentativaDados) => void;
  onFechar: () => void;
}

type Erros = Partial<Record<'data' | 'motivo' | 'outro', string>>;

/** Registro de entrevista não realizada, com os motivos do item 3.2 do Formulário de Campo. */
export function InsucessoForm({ visita, onConfirmar, onFechar }: Props) {
  const uid = useId();
  const [data, setData] = useState(isoParaBR(hojeISO()));
  const [motivo, setMotivo] = useState<MotivoInsucesso | null>(null);
  const [outroMotivo, setOutroMotivo] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [tentouSalvar, setTentouSalvar] = useState(false);

  const anteriores = visita.tentativas?.length ?? 0;
  const numeroTentativa = anteriores + 1;

  function validar(): Erros {
    const e: Erros = {};
    const iso = brParaISO(data);
    if (!iso) e.data = 'Informe uma data válida no formato DD/MM/AAAA.';
    else if (iso > hojeISO()) e.data = 'A data da tentativa não pode ser futura.';
    else if (iso < visita.dataSolicitacao)
      e.data = `A data não pode ser anterior à solicitação (${isoParaBR(visita.dataSolicitacao)}).`;
    if (!motivo) e.motivo = 'Selecione o motivo.';
    else if (motivo === 'OUTRO' && !outroMotivo.trim()) e.outro = 'Informe qual(is) motivo(s).';
    return e;
  }

  const erros: Erros = tentouSalvar ? validar() : {};

  function enviar(ev: FormEvent) {
    ev.preventDefault();
    setTentouSalvar(true);
    if (Object.keys(validar()).length > 0 || !motivo) {
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('.form-insucesso .campo-erro :is(input, textarea)')?.focus();
      });
      return;
    }
    onConfirmar({ data: brParaISO(data)!, motivo, outroMotivo, observacoes });
  }

  const orientacao = motivo ? ORIENTACAO_INSUCESSO[motivo] : undefined;

  return (
    <Modal
      titulo="Registrar visita sem sucesso"
      largura="grande"
      onFechar={onFechar}
      subtitulo={
        <span className="texto-suave">
          Entrevista não realizada, conforme o item 3.2 do Formulário de Campo (Anexo II).
        </span>
      }
      rodape={
        <>
          <span className="texto-suave rodape-info">
            Esta será a {numeroTentativa}ª tentativa sem sucesso.{' '}
            {visita.status === 'EM_ROTA'
              ? 'A solicitação sai da rota e volta para a fila como Pendente.'
              : 'A solicitação continua na fila como Pendente.'}
          </span>
          <button type="button" className="btn" onClick={onFechar}>
            Cancelar
          </button>
          <button type="submit" form={`${uid}-form`} className="btn btn-alerta">
            Registrar tentativa
          </button>
        </>
      }
    >
      <form id={`${uid}-form`} onSubmit={enviar} noValidate className="form-visita form-insucesso">
        <fieldset>
          <legend>Família</legend>
          <dl className="resumo-familia">
            <div>
              <dt>Responsável</dt>
              <dd>{visita.nome}</dd>
            </div>
            <div>
              <dt>CPF</dt>
              <dd>{formatarCPF(visita.cpf)}</dd>
            </div>
            <div>
              <dt>Endereço</dt>
              <dd>
                {visita.rua}, {visita.numero}
                {visita.complemento && ` - ${visita.complemento}`} · {visita.bairro}
              </dd>
            </div>
            <div>
              <dt>Motivo da visita</dt>
              <dd>{LABEL_MOTIVO[visita.motivo]}</dd>
            </div>
          </dl>
          {anteriores > 0 && (
            <p className={`aviso-tentativas${numeroTentativa >= TENTATIVAS_PARA_COMUNICAR ? ' critico' : ''}`}>
              <Icone nome="alerta" tamanho={16} />
              {anteriores} tentativa(s) anterior(es) sem sucesso
              {visita.tentativas?.length
                ? ` (última: ${LABEL_MOTIVO_INSUCESSO[visita.tentativas[visita.tentativas.length - 1].motivo]})`
                : ''}
              .
            </p>
          )}
        </fieldset>

        <fieldset>
          <legend>Data da tentativa</legend>
          <label className={`campo campo-data${erros.data ? ' campo-erro' : ''}`}>
            <span>Data *</span>
            <input
              inputMode="numeric"
              placeholder="DD/MM/AAAA"
              value={data}
              onChange={(e) => setData(mascaraData(e.target.value))}
              maxLength={10}
            />
            {erros.data && <span className="msg-erro">{erros.data}</span>}
          </label>
        </fieldset>

        <fieldset className={erros.motivo || erros.outro ? 'campo-erro' : undefined}>
          <legend>Motivo da entrevista não realizada *</legend>
          <div className="grupos-insucesso" role="radiogroup" aria-label="Motivo da entrevista não realizada">
            {GRUPOS_INSUCESSO.map((g) => (
              <div key={g.titulo} className="grupo-insucesso">
                <h4>{g.titulo}</h4>
                {g.motivos.map((m) => (
                  <label key={m} className={`opcao-insucesso${motivo === m ? ' marcado' : ''}`}>
                    <input
                      type="radio"
                      name={`${uid}-motivo`}
                      checked={motivo === m}
                      onChange={() => setMotivo(m)}
                    />
                    <span>{m === 'OUTRO' ? 'Outro(s) motivo(s)' : LABEL_MOTIVO_INSUCESSO[m]}</span>
                  </label>
                ))}
              </div>
            ))}
          </div>
          {erros.motivo && <span className="msg-erro">{erros.motivo}</span>}

          {motivo === 'OUTRO' && (
            <label className={`campo campo-outro${erros.outro ? ' campo-erro' : ''}`}>
              <span>Qual(is)? *</span>
              <input
                value={outroMotivo}
                onChange={(e) => setOutroMotivo(e.target.value.slice(0, LIMITE_OUTRO_MOTIVO))}
                maxLength={LIMITE_OUTRO_MOTIVO}
                autoFocus
              />
              <div className="rodape-campo">
                {erros.outro ? <span className="msg-erro">{erros.outro}</span> : <span />}
                <span className="contador-caracteres">
                  {outroMotivo.length}/{LIMITE_OUTRO_MOTIVO}
                </span>
              </div>
            </label>
          )}

          {orientacao && (
            <div className="orientacao-insucesso" role="note">
              <strong>Encaminhamento previsto (Anexo I):</strong> {orientacao}
            </div>
          )}
        </fieldset>

        <fieldset>
          <legend>Observações</legend>
          <p className="dica-campo">
            Opcional. Ex.: informações de vizinhos sobre a ausência do RUF, ponto de referência correto, melhor horário.
          </p>
          <textarea
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value.slice(0, LIMITE_TEXTO_CAMPO))}
            maxLength={LIMITE_TEXTO_CAMPO}
            rows={3}
            aria-label="Observações"
          />
          <div className="rodape-campo">
            <span />
            <span className="contador-caracteres">
              {observacoes.length}/{LIMITE_TEXTO_CAMPO}
            </span>
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}
