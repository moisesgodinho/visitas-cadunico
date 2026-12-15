import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { LABEL_MOTIVO } from '../constants';
import { LIMITE_TEXTO_CAMPO } from '../types';
import type { RegularizacaoDados, VisitaPriorizada } from '../types';
import { formatarCPF } from '../utils/cpf';
import { brParaISO, hojeISO, isoParaBR, mascaraData } from '../utils/date';
import { Modal } from './Modal';

interface Props {
  visita: VisitaPriorizada;
  onConfirmar: (dados: RegularizacaoDados) => void;
  onFechar: () => void;
}

type Erros = Partial<Record<'data' | 'informacoes' | 'conclusoes', string>>;

/**
 * Registro da visita realizada, com os itens obrigatórios do Formulário de Campo
 * (Anexo II): data da entrevista, item 4 (informações coletadas) e item 5 (conclusões).
 */
export function RegularizarForm({ visita, onConfirmar, onFechar }: Props) {
  const uid = useId();
  const [data, setData] = useState(isoParaBR(hojeISO()));
  const [informacoes, setInformacoes] = useState('');
  const [conclusoes, setConclusoes] = useState('');
  const [tentouSalvar, setTentouSalvar] = useState(false);

  function validar(): Erros {
    const e: Erros = {};
    const iso = brParaISO(data);
    if (!iso) e.data = 'Informe uma data válida no formato DD/MM/AAAA.';
    else if (iso > hojeISO()) e.data = 'A data da visita não pode ser futura.';
    else if (iso < visita.dataSolicitacao)
      e.data = `A data da visita não pode ser anterior à solicitação (${isoParaBR(visita.dataSolicitacao)}).`;
    if (!informacoes.trim()) e.informacoes = 'Preenchimento obrigatório.';
    if (!conclusoes.trim()) e.conclusoes = 'Preenchimento obrigatório.';
    return e;
  }

  const erros: Erros = tentouSalvar ? validar() : {};

  function enviar(ev: FormEvent) {
    ev.preventDefault();
    setTentouSalvar(true);
    if (Object.keys(validar()).length > 0) {
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('.form-regularizar .campo-erro :is(input, textarea)')?.focus();
      });
      return;
    }
    onConfirmar({ dataVisita: brParaISO(data)!, informacoes, conclusoes });
  }

  const classe = (campo: keyof Erros) => `campo${erros[campo] ? ' campo-erro' : ''}`;

  function areaTexto(
    campo: 'informacoes' | 'conclusoes',
    rotulo: string,
    valor: string,
    alterar: (v: string) => void,
    dica?: string,
  ) {
    const restante = LIMITE_TEXTO_CAMPO - valor.length;
    return (
      <>
        {dica && <p className="dica-campo">{dica}</p>}
        <textarea
          value={valor}
          onChange={(e) => alterar(e.target.value.slice(0, LIMITE_TEXTO_CAMPO))}
          maxLength={LIMITE_TEXTO_CAMPO}
          rows={5}
          aria-label={rotulo}
          aria-describedby={`${uid}-${campo}-contador`}
        />
        <div className="rodape-campo">
          {erros[campo] ? <span className="msg-erro">{erros[campo]}</span> : <span />}
          <span
            id={`${uid}-${campo}-contador`}
            className={`contador-caracteres${restante <= 30 ? ' perto-limite' : ''}`}
          >
            {valor.length}/{LIMITE_TEXTO_CAMPO}
          </span>
        </div>
      </>
    );
  }

  return (
    <Modal
      titulo="Regularizar visita"
      largura="grande"
      onFechar={onFechar}
      subtitulo={<span className="texto-suave">Registro da visita conforme o Formulário de Campo (Anexo II).</span>}
      rodape={
        <>
          <span className="texto-suave rodape-info">Ao confirmar, a solicitação vai para a aba Visitados.</span>
          <button type="button" className="btn" onClick={onFechar}>
            Cancelar
          </button>
          <button type="submit" form={`${uid}-form`} className="btn btn-sucesso">
            Confirmar regularização
          </button>
        </>
      }
    >
      <form id={`${uid}-form`} onSubmit={enviar} noValidate className="form-visita form-regularizar">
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
              <dt>Motivo</dt>
              <dd>{LABEL_MOTIVO[visita.motivo]}</dd>
            </div>
          </dl>
        </fieldset>

        <fieldset>
          <legend>Data da visita</legend>
          <label className={`${classe('data')} campo-data`}>
            <span>Data da entrevista *</span>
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

        <fieldset>
          <legend>4. Informações coletadas em entrevista domiciliar *</legend>
          <div className={classe('informacoes')}>
            {areaTexto(
              'informacoes',
              'Informações coletadas em entrevista domiciliar',
              informacoes,
              setInformacoes,
              'Descreva de forma objetiva informações adicionais sobre condições de moradia, composição familiar, renda e demais observações relevantes, como possíveis inconsistências durante a entrevista.',
            )}
          </div>
        </fieldset>

        <fieldset>
          <legend>5. Conclusões *</legend>
          <div className={classe('conclusoes')}>{areaTexto('conclusoes', 'Conclusões', conclusoes, setConclusoes)}</div>
        </fieldset>
      </form>
    </Modal>
  );
}
