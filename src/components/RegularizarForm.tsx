import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { LABEL_MOTIVO, LABEL_TIPO_CADASTRO } from '../constants';
import { LIMITE_TEXTO_CAMPO } from '../types';
import type { Configuracao, Entrevistador, FormularioCampo, RegularizacaoDados, VisitaPriorizada } from '../types';
import { formatarCPF } from '../utils/cpf';
import { limparFormulario, sugerirFormulario, validarFormulario } from '../utils/formularioCampo';
import type { ErrosFormulario } from '../utils/formularioCampo';
import { CamposFormularioCampo } from './CamposFormularioCampo';
import { LinkNorma } from './LinkNorma';
import { descreverTelefones } from '../utils/telefone';
import { brParaISO, hojeISO, isoParaBR } from '../utils/date';
import { digitado } from '../utils/texto';
import { CampoData } from './CampoData';
import { Modal } from './Modal';
import { logradouro } from '../utils/endereco';

interface Props {
  visita: VisitaPriorizada;
  config: Configuracao;
  onConfirmar: (dados: RegularizacaoDados) => void;
  /** Guarda o item 7 como padrão deste computador. */
  onLembrarEntrevistador: (entrevistador: Entrevistador) => void;
  onFechar: () => void;
}

type Erros = Partial<Record<'data' | 'informacoes' | 'conclusoes', string>>;

/**
 * Registro da visita realizada, com os itens obrigatórios do Formulário de Campo (Anexo II):
 * data da entrevista, item 2 (motivo do cadastro em domicílio), item 4 (informações coletadas),
 * item 5 (conclusões), item 6 (encaminhamentos) e item 7 (entrevistador).
 */
export function RegularizarForm({ visita, config, onConfirmar, onLembrarEntrevistador, onFechar }: Props) {
  const uid = useId();
  // Em branco: a visita nem sempre é registrada no mesmo dia.
  const [data, setData] = useState('');
  const [informacoes, setInformacoes] = useState('');
  const [conclusoes, setConclusoes] = useState('');
  const [indicio, setIndicio] = useState(false);
  const [formulario, setFormulario] = useState<FormularioCampo>(() => sugerirFormulario(visita, config.entrevistador));
  const [lembrar, setLembrar] = useState(true);
  const [tentouSalvar, setTentouSalvar] = useState(false);

  function validar(): Erros {
    const e: Erros = {};
    const iso = brParaISO(data);
    if (!data) e.data = 'Informe a data da entrevista.';
    else if (!iso) e.data = 'Informe uma data válida no formato DD/MM/AAAA.';
    else if (iso > hojeISO()) e.data = 'A data da visita não pode ser futura.';
    else if (iso < visita.dataSolicitacao)
      e.data = `A data da visita não pode ser anterior à solicitação (${isoParaBR(visita.dataSolicitacao)}).`;
    if (!informacoes.trim()) e.informacoes = 'Preenchimento obrigatório.';
    if (!conclusoes.trim()) e.conclusoes = 'Preenchimento obrigatório.';
    return e;
  }

  const erros: Erros = tentouSalvar ? validar() : {};
  const errosFormulario: ErrosFormulario = tentouSalvar ? validarFormulario(formulario) : {};

  function enviar(ev: FormEvent) {
    ev.preventDefault();
    setTentouSalvar(true);
    if (Object.keys(validar()).length > 0 || Object.keys(validarFormulario(formulario)).length > 0) {
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('.form-regularizar .campo-erro :is(input, textarea)')?.focus();
      });
      return;
    }
    if (lembrar) onLembrarEntrevistador(limparFormulario(formulario).entrevistador);
    onConfirmar({ dataVisita: brParaISO(data)!, informacoes, conclusoes, indicioIrregularidade: indicio, formulario });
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
          onChange={(e) => alterar(digitado(e).slice(0, LIMITE_TEXTO_CAMPO))}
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
      subtitulo={
        <span className="texto-suave">
          Registro da visita conforme o Formulário de Campo (<LinkNorma id="ANEXO_II" />).
        </span>
      }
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
              <dd>{visita.cpf ? formatarCPF(visita.cpf) : 'Sem CPF'}</dd>
            </div>
            {visita.prontuario && (
              <div>
                <dt>Prontuário</dt>
                <dd>{visita.prontuario}</dd>
              </div>
            )}
            {visita.tipoCadastro && (
              <div>
                <dt>Tipo de cadastro</dt>
                <dd>{LABEL_TIPO_CADASTRO[visita.tipoCadastro]}</dd>
              </div>
            )}
            {visita.telefones.length > 0 && (
              <div>
                <dt>Telefones</dt>
                <dd>{descreverTelefones(visita.telefones)}</dd>
              </div>
            )}
            <div>
              <dt>Endereço</dt>
              <dd>
                {logradouro(visita)}, {visita.numero}
                {visita.complemento && ` - ${visita.complemento}`} · {visita.bairro}
              </dd>
            </div>
            <div>
              <dt>Motivo</dt>
              <dd>{LABEL_MOTIVO[visita.motivo]}</dd>
            </div>
            {visita.observacoes && (
              <div>
                <dt>Observações da solicitação</dt>
                <dd>{visita.observacoes}</dd>
              </div>
            )}
          </dl>
        </fieldset>

        <fieldset>
          <legend>Data da visita</legend>
          <div className={`${classe('data')} campo-data`}>
            <label htmlFor={`${uid}-data`}>Data da entrevista *</label>
            <CampoData
              id={`${uid}-data`}
              value={data}
              onChange={setData}
              minimo={visita.dataSolicitacao}
              maximo={hojeISO()}
            />
            {erros.data && <span className="msg-erro">{erros.data}</span>}
          </div>
        </fieldset>

        <CamposFormularioCampo
          valor={formulario}
          onChange={setFormulario}
          erros={errosFormulario}
          lembrar={lembrar}
          onLembrar={setLembrar}
          parte="motivos"
        />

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
          <label className={`check-cartao check-indicio${indicio ? ' marcado' : ''}`}>
            <input type="checkbox" checked={indicio} onChange={(e) => setIndicio(e.target.checked)} />
            <span>
              <strong>Indício de irregularidade</strong> (omissão ou declaração inverídica mantida pelo RUF). Descreva-o no
              item 4: o registro subsidia o Relatório Circunstanciado (<LinkNorma id="IN18" />).
            </span>
          </label>
        </fieldset>

        <CamposFormularioCampo
          valor={formulario}
          onChange={setFormulario}
          erros={errosFormulario}
          lembrar={lembrar}
          onLembrar={setLembrar}
          parte="encaminhamentos"
        />
      </form>
    </Modal>
  );
}
