import { logradouro } from '../utils/endereco';
import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import {
  GRUPOS_INSUCESSO,
  LABEL_MOTIVO,
  LABEL_MOTIVO_INSUCESSO,
  LABEL_TIPO_CADASTRO,
  ORIENTACAO_INSUCESSO,
} from '../constants';
import { LIMITE_OUTRO_MOTIVO, LIMITE_TEXTO_CAMPO } from '../types';
import type {
  Configuracao,
  Entrevistador,
  FormularioCampo,
  MotivoInsucesso,
  TentativaDados,
  TentativaSemSucesso,
  VisitaPriorizada,
} from '../types';
import { abrirComunicacaoOficial } from '../utils/comunicacaoOficial';
import { limparFormulario, sugerirFormulario, validarFormulario } from '../utils/formularioCampo';
import type { ErrosFormulario } from '../utils/formularioCampo';
import { CamposFormularioCampo } from './CamposFormularioCampo';
import { LinkNorma } from './LinkNorma';
import { formatarCPF } from '../utils/cpf';
import { descreverTelefones } from '../utils/telefone';
import { brParaISO, hojeISO, isoParaBR } from '../utils/date';
import { digitado, maiusculoSemAcento } from '../utils/texto';
import { CampoData } from './CampoData';
import { Icone } from './Icone';
import { Modal } from './Modal';

interface Props {
  visita: VisitaPriorizada;
  config: Configuracao;
  /** Tentativa já registrada que está sendo corrigida (ausente num registro novo). */
  tentativa?: TentativaSemSucesso;
  /** Número (1ª, 2ª...) da tentativa que está sendo corrigida. */
  numero?: number;
  onConfirmar: (dados: TentativaDados) => void;
  /** Guarda o item 7 como padrão deste computador. */
  onLembrarEntrevistador: (entrevistador: Entrevistador) => void;
  /** Mensagem rápida (toast) da aplicação. */
  onAvisar: (mensagem: string) => void;
  onFechar: () => void;
}

type Erros = Partial<Record<'data' | 'motivo' | 'outro', string>>;

/** Registro de entrevista não realizada, com os motivos do item 3.2 do Formulário de Campo. */
export function InsucessoForm({
  visita,
  config,
  tentativa,
  numero,
  onConfirmar,
  onLembrarEntrevistador,
  onAvisar,
  onFechar,
}: Props) {
  const uid = useId();
  // Em branco: a tentativa nem sempre é registrada no mesmo dia.
  const [data, setData] = useState(tentativa ? isoParaBR(tentativa.data) : '');
  const [motivo, setMotivo] = useState<MotivoInsucesso | null>(tentativa?.motivo ?? null);
  const [outroMotivo, setOutroMotivo] = useState(maiusculoSemAcento(tentativa?.outroMotivo ?? ''));
  const [observacoes, setObservacoes] = useState(maiusculoSemAcento(tentativa?.observacoes ?? ''));
  const [comunicacao, setComunicacao] = useState(tentativa?.comunicacaoOficial ?? false);
  const [formulario, setFormulario] = useState<FormularioCampo>(
    () => tentativa?.formulario ?? sugerirFormulario(visita, config.entrevistador),
  );
  // Na correção, o entrevistador pode ser outra pessoa: não vira o padrão de quem está corrigindo.
  const [lembrar, setLembrar] = useState(!tentativa);
  const [tentouSalvar, setTentouSalvar] = useState(false);

  const anteriores = visita.tentativas?.length ?? 0;
  const numeroTentativa = numero ?? anteriores + 1;
  // Solicitação reaberta com data nova: a tentativa antiga continua valendo com a data que já tinha.
  const dataMinima = tentativa && tentativa.data < visita.dataSolicitacao ? tentativa.data : visita.dataSolicitacao;

  function validar(): Erros {
    const e: Erros = {};
    const iso = brParaISO(data);
    if (!data) e.data = 'Informe a data da tentativa.';
    else if (!iso) e.data = 'Informe uma data válida no formato DD/MM/AAAA.';
    else if (iso > hojeISO()) e.data = 'A data da tentativa não pode ser futura.';
    else if (iso < dataMinima)
      e.data = `A data não pode ser anterior à solicitação (${isoParaBR(visita.dataSolicitacao)}).`;
    if (!motivo) e.motivo = 'Selecione o motivo.';
    else if (motivo === 'OUTRO' && !outroMotivo.trim()) e.outro = 'Informe qual(is) motivo(s).';
    return e;
  }

  const erros: Erros = tentouSalvar ? validar() : {};
  const errosFormulario: ErrosFormulario = tentouSalvar ? validarFormulario(formulario) : {};

  function enviar(ev: FormEvent) {
    ev.preventDefault();
    setTentouSalvar(true);
    if (Object.keys(validar()).length > 0 || Object.keys(validarFormulario(formulario)).length > 0 || !motivo) {
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('.form-insucesso .campo-erro :is(input, textarea)')?.focus();
      });
      return;
    }
    if (lembrar) onLembrarEntrevistador(limparFormulario(formulario).entrevistador);
    onConfirmar({
      data: brParaISO(data)!,
      motivo,
      outroMotivo,
      observacoes,
      comunicacaoOficial: motivo === 'RUF_NAO_LOCALIZADO' ? comunicacao : undefined,
      formulario,
    });
  }

  async function imprimirComunicacao() {
    try {
      const r = await abrirComunicacaoOficial({
        nomeRuf: visita.nome,
        orgao: config.orgao,
        enderecoPosto: config.enderecoPosto,
      });
      onAvisar(r === 'aberto' ? 'Comunicação Oficial aberta em nova aba.' : 'Comunicação Oficial baixada.');
    } catch {
      onAvisar('Não foi possível gerar a Comunicação Oficial.');
    }
  }

  const orientacao = motivo ? ORIENTACAO_INSUCESSO[motivo] : undefined;

  return (
    <Modal
      titulo={tentativa ? `Editar a ${numeroTentativa}ª tentativa sem sucesso` : 'Registrar visita sem sucesso'}
      largura="grande"
      onFechar={onFechar}
      subtitulo={
        <span className="texto-suave">
          Entrevista não realizada, conforme o item 3.2 do Formulário de Campo (<LinkNorma id="ANEXO_II" />).
        </span>
      }
      rodape={
        <>
          <span className="texto-suave rodape-info">
            {tentativa ? (
              'Corrige o registro desta tentativa. A situação da solicitação não muda.'
            ) : (
              <>
                Esta será a {numeroTentativa}ª tentativa sem sucesso.{' '}
                {visita.status === 'EM_ROTA'
                  ? 'A solicitação sai da rota e volta para a fila como Pendente.'
                  : 'A solicitação continua na fila como Pendente.'}
              </>
            )}
          </span>
          <button type="button" className="btn" onClick={onFechar}>
            Cancelar
          </button>
          <button type="submit" form={`${uid}-form`} className={`btn ${tentativa ? 'btn-primario' : 'btn-alerta'}`}>
            {tentativa ? 'Salvar alterações' : 'Registrar tentativa'}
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
              <dt>Motivo da visita</dt>
              <dd>{LABEL_MOTIVO[visita.motivo]}</dd>
            </div>
            {visita.observacoes && (
              <div>
                <dt>Observações da solicitação</dt>
                <dd>{visita.observacoes}</dd>
              </div>
            )}
          </dl>
          {!tentativa && anteriores > 0 && (
            <p className={`aviso-tentativas${numeroTentativa >= config.tentativasParaComunicar ? ' critico' : ''}`}>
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
          <div className={`campo campo-data${erros.data ? ' campo-erro' : ''}`}>
            <label htmlFor={`${uid}-data`}>Data *</label>
            <CampoData
              id={`${uid}-data`}
              value={data}
              onChange={setData}
              minimo={dataMinima}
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

        <fieldset className={erros.motivo || erros.outro ? 'campo-erro' : undefined}>
          <legend>3.2 Motivo da entrevista não realizada *</legend>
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
                onChange={(e) => setOutroMotivo(digitado(e).slice(0, LIMITE_OUTRO_MOTIVO))}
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
              <strong>
                Orientação (<LinkNorma id="ANEXO_I">IN SAGICAD/MDS nº 23/2026, Anexo I</LinkNorma>):
              </strong>{' '}
              {orientacao}
            </div>
          )}

          {motivo === 'RUF_NAO_LOCALIZADO' && (
            <div className="comunicacao-oficial">
              <label className={`check-cartao${comunicacao ? ' marcado' : ''}`}>
                <input type="checkbox" checked={comunicacao} onChange={(e) => setComunicacao(e.target.checked)} />
                <span>
                  <strong>Comunicação Oficial deixada no domicílio</strong> (<LinkNorma id="ANEXO_III" />), convocando o RUF a comparecer
                  ao posto do Cadastro Único.
                </span>
              </label>
              <button type="button" className="btn btn-pequeno" onClick={imprimirComunicacao}>
                <Icone nome="imprimir" tamanho={16} />
                Imprimir Comunicação Oficial
              </button>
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
            onChange={(e) => setObservacoes(digitado(e).slice(0, LIMITE_TEXTO_CAMPO))}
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
