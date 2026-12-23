import { LABEL_MOTIVO_INSUCESSO, ORIENTACAO_INSUCESSO } from '../constants';
import type { Configuracao, FormularioCampo, Regularizacao, TentativaSemSucesso, VisitaPriorizada } from '../types';
import { abrirComunicacaoOficial } from '../utils/comunicacaoOficial';
import { rotuloCpf } from '../utils/cpf';
import { isoParaBR } from '../utils/date';
import { descreverEncaminhamentos, descreverEntrevistador, descreverMotivosDomicilio } from '../utils/formularioCampo';
import { Icone } from './Icone';
import { LinkNorma } from './LinkNorma';
import { Modal } from './Modal';
import { logradouro } from '../utils/endereco';
import type { RefTentativa } from '../utils/visitas';

interface Props {
  visita: VisitaPriorizada;
  config: Configuracao;
  onAvisar: (msg: string, tipo?: 'ok' | 'erro') => void;
  onEditarTentativa: (ref: RefTentativa) => void;
  onExcluirTentativa: (ref: RefTentativa) => void;
  onFechar: () => void;
}

function quando(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function Texto({ valor }: { valor: string }) {
  return valor ? <p className="registro-texto">{valor}</p> : <p className="texto-suave">Não informado.</p>;
}

/** Itens 2, 6 e 7 do Formulário de Campo, quando o registro os tem. */
function ItensFormulario({ f, parte }: { f?: FormularioCampo; parte: 'motivos' | 'encaminhamentos' }) {
  if (!f) return null;
  if (parte === 'motivos') {
    return (
      <>
        <h4>2. Motivo de cadastro em domicílio</h4>
        <Texto valor={descreverMotivosDomicilio(f)} />
      </>
    );
  }
  return (
    <>
      <h4>6. Encaminhamentos</h4>
      <Texto valor={descreverEncaminhamentos(f)} />
      <h4>7. Entrevistador(a)</h4>
      <Texto valor={descreverEntrevistador(f.entrevistador)} />
    </>
  );
}

function BlocoRegistro({ r }: { r: Regularizacao }) {
  return (
    <section className="registro-bloco">
      <p className="registro-data">
        <span className="etiqueta-registro sucesso">Entrevista realizada</span> Visita em{' '}
        <strong>{isoParaBR(r.dataVisita)}</strong>
        <span className="texto-suave"> · registrado em {quando(r.registradoEm)}</span>
        {r.indicioIrregularidade && <span className="etiqueta-registro atencao">Indício de irregularidade</span>}
      </p>
      <ItensFormulario f={r.formulario} parte="motivos" />
      <h4>4. Informações coletadas em entrevista domiciliar</h4>
      <Texto valor={r.informacoes} />
      <h4>5. Conclusões</h4>
      <Texto valor={r.conclusoes} />
      <ItensFormulario f={r.formulario} parte="encaminhamentos" />
    </section>
  );
}

function BlocoTentativa({
  t,
  numero,
  onEditar,
  onExcluir,
}: {
  t: TentativaSemSucesso;
  numero: number;
  onEditar: () => void;
  onExcluir: () => void;
}) {
  return (
    <section className="registro-bloco">
      <div className="registro-topo">
        <p className="registro-data">
          <span className="etiqueta-registro atencao">{numero}ª tentativa sem sucesso</span> em{' '}
          <strong>{isoParaBR(t.data)}</strong>
          <span className="texto-suave"> · registrado em {quando(t.registradoEm)}</span>
        </p>
        <div className="registro-acoes">
          <button type="button" className="btn btn-pequeno" onClick={onEditar} aria-label={`Editar a ${numero}ª tentativa`}>
            Editar
          </button>
          <button
            type="button"
            className="btn btn-pequeno btn-perigo"
            onClick={onExcluir}
            aria-label={`Excluir a ${numero}ª tentativa`}
          >
            Excluir
          </button>
        </div>
      </div>
      <ItensFormulario f={t.formulario} parte="motivos" />
      <h4>3. Motivo da entrevista não realizada</h4>
      <p className="registro-texto">
        {LABEL_MOTIVO_INSUCESSO[t.motivo]}
        {t.motivo === 'OUTRO' && t.outroMotivo && `: ${t.outroMotivo}`}
      </p>
      {t.motivo === 'RUF_NAO_LOCALIZADO' && t.comunicacaoOficial !== undefined && (
        <p className="registro-texto">
          Comunicação Oficial (<LinkNorma id="ANEXO_III" />) {t.comunicacaoOficial ? 'deixada no domicílio.' : 'não foi deixada.'}
        </p>
      )}
      {ORIENTACAO_INSUCESSO[t.motivo] && (
        <p className="texto-suave">
          {ORIENTACAO_INSUCESSO[t.motivo]} (<LinkNorma id="ANEXO_I" />)
        </p>
      )}
      {t.observacoes && (
        <>
          <h4>Observações</h4>
          <Texto valor={t.observacoes} />
        </>
      )}
      <ItensFormulario f={t.formulario} parte="encaminhamentos" />
    </section>
  );
}

/** Histórico da solicitação: visita realizada, tentativas sem sucesso e visitas anteriores. */
export function RegistroVisita({ visita, config, onAvisar, onEditarTentativa, onExcluirTentativa, onFechar }: Props) {
  const anteriores = visita.regularizacoesAnteriores ?? [];
  const tentativas = visita.tentativas ?? [];
  const vazio = !visita.regularizacao && tentativas.length === 0 && anteriores.length === 0;
  // Comunicação Oficial: útil enquanto a família não foi entrevistada e o RUF não foi localizado.
  const podeComunicar = visita.status !== 'VISITADO' && tentativas.some((t) => t.motivo === 'RUF_NAO_LOCALIZADO');

  async function imprimirComunicacao() {
    try {
      const r = await abrirComunicacaoOficial({
        nomeRuf: visita.nome,
        orgao: config.orgao,
        enderecoPosto: config.enderecoPosto,
      });
      onAvisar(r === 'aberto' ? 'Comunicação Oficial aberta em nova aba.' : 'Comunicação Oficial baixada.');
    } catch (e) {
      console.error(e);
      onAvisar('Não foi possível gerar a Comunicação Oficial.', 'erro');
    }
  }

  return (
    <Modal
      titulo="Histórico da visita"
      onFechar={onFechar}
      subtitulo={
        <>
          <strong>{visita.nome}</strong> · {rotuloCpf(visita.cpf)} · {logradouro(visita)}, {visita.numero} · {visita.bairro}
        </>
      }
      rodape={
        <>
          {podeComunicar && (
            <button type="button" className="btn" onClick={imprimirComunicacao}>
              <Icone nome="imprimir" tamanho={16} />
              Comunicação Oficial
            </button>
          )}
          <button type="button" className="btn" onClick={onFechar}>
            Voltar
          </button>
        </>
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
              <BlocoTentativa
                key={t.registradoEm + numero}
                t={t}
                numero={numero}
                onEditar={() => onEditarTentativa({ indice: numero - 1, registradoEm: t.registradoEm })}
                onExcluir={() => onExcluirTentativa({ indice: numero - 1, registradoEm: t.registradoEm })}
              />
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
