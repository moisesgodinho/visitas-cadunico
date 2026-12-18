import { useMemo, useState } from 'react';
import { LABEL_CONDICAO, LABEL_MOTIVO } from '../constants';
import type { VisitaPriorizada } from '../types';
import { formatarCPF } from '../utils/cpf';
import { isoParaBR } from '../utils/date';
import { mesmoBairro } from '../utils/regioes';
import { ordenarRoteiro } from '../utils/roteiro';
import { BadgePrioridade, BadgeBeneficio } from './Badges';
import { Icone } from './Icone';
import { Modal } from './Modal';
import { logradouro } from '../utils/endereco';

type Formato = 'xlsx' | 'pdf';
const NOME_FORMATO: Record<Formato, string> = { xlsx: 'Planilha', pdf: 'PDF' };
const ARTIGO_FORMATO: Record<Formato, string> = { xlsx: 'a planilha', pdf: 'o PDF' };
const GERADO_FORMATO: Record<Formato, string> = { xlsx: 'gerada', pdf: 'gerado' };

interface Props {
  origem: VisitaPriorizada;
  /** Fila completa já priorizada (sem filtros da tela). */
  fila: VisitaPriorizada[];
  /** Planilha do roteiro. Retorna true quando o modal deve ser fechado. */
  onExportar: (selecionadas: VisitaPriorizada[], colocarEmRota: boolean) => Promise<boolean>;
  /**
   * PDF do roteiro. Deve ser chamado direto no clique (abre a aba do PDF antes de gerar).
   * Retorna true quando o modal deve ser fechado.
   */
  onGerarPdf: (selecionadas: VisitaPriorizada[], colocarEmRota: boolean, incluirFormularios: boolean) => Promise<boolean>;
  onFechar: () => void;
}

export function SugestaoRegiao({ origem, fila, onExportar, onGerarPdf, onFechar }: Props) {
  const regiao = origem.regiao;
  const [selecionadas, setSelecionadas] = useState<Set<string>>(() => new Set([origem.id]));
  const [exportando, setExportando] = useState<Formato | null>(null);
  /** Formato escolhido: o rodapé pergunta se as visitas devem ir para Em Rota antes de gerar. */
  const [perguntandoRota, setPerguntandoRota] = useState<Formato | null>(null);
  /** Acrescenta ao PDF do roteiro o Formulário de Campo (Anexo II) de cada família. */
  const [incluirFormularios, setIncluirFormularios] = useState(true);

  const { doBairro, outrosBairros } = useMemo(() => {
    const candidatos = fila.filter((v) => {
      if (v.id === origem.id || v.status !== 'PENDENTE') return false;
      return regiao ? v.regiao?.id === regiao.id : mesmoBairro(v.bairro, origem.bairro);
    });
    // A fila já vem ordenada por prioridade; aqui só separamos por bairro.
    return {
      doBairro: candidatos.filter((v) => mesmoBairro(v.bairro, origem.bairro)),
      outrosBairros: candidatos.filter((v) => !mesmoBairro(v.bairro, origem.bairro)),
    };
  }, [fila, origem, regiao]);

  const todos = useMemo(() => [origem, ...doBairro, ...outrosBairros], [origem, doBairro, outrosBairros]);

  function alternar(id: string) {
    setSelecionadas((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  function selecionarGrupo(lista: VisitaPriorizada[], marcar: boolean) {
    setSelecionadas((atual) => {
      const novo = new Set(atual);
      for (const v of lista) {
        if (marcar) novo.add(v.id);
        else novo.delete(v.id);
      }
      return novo;
    });
  }

  function escolhidasEmOrdem(): VisitaPriorizada[] {
    return ordenarRoteiro(
      todos.filter((v) => selecionadas.has(v.id)),
      origem.bairro,
    );
  }

  async function gerar(formato: Formato, colocarEmRota: boolean) {
    const escolhidas = escolhidasEmOrdem();
    if (escolhidas.length === 0) return;
    setExportando(formato);
    // Chamado de forma síncrona no clique: para o PDF, a aba é aberta antes de qualquer espera.
    const pendente = formato === 'pdf' ? onGerarPdf(escolhidas, colocarEmRota, incluirFormularios) : onExportar(escolhidas, colocarEmRota);
    const fechar = await pendente.catch(() => false);
    if (!fechar) {
      setExportando(null);
      setPerguntandoRota(null);
    }
  }

  function linha(v: VisitaPriorizada, ehOrigem = false) {
    const marcado = selecionadas.has(v.id);
    return (
      <label key={v.id} className={`sugestao-item${marcado ? ' marcado' : ''}${ehOrigem ? ' origem' : ''}`}>
        <input type="checkbox" checked={marcado} onChange={() => alternar(v.id)} />
        <div className="sugestao-info">
          <div className="sugestao-linha1">
            <strong>{v.nome}</strong>
            {ehOrigem && <span className="etiqueta">Visita de origem</span>}
            <span className="texto-suave">CPF {formatarCPF(v.cpf)}</span>
          </div>
          <div className="sugestao-linha2">
            {logradouro(v)}, {v.numero}
            {v.complemento && ` - ${v.complemento}`} · <strong>{v.bairro}</strong>
            {v.referencia && <span className="texto-suave"> · Ref.: {v.referencia}</span>}
          </div>
          <div className="sugestao-linha3">
            <span>{LABEL_MOTIVO[v.motivo]}</span>
            <BadgeBeneficio status={v.statusBeneficio} />
            {v.condicoes.map((c) => (
              <span key={c} className="chip">
                {LABEL_CONDICAO[c]}
              </span>
            ))}
            <span className="texto-suave">Solicitado em {isoParaBR(v.dataSolicitacao)}</span>
          </div>
        </div>
        <BadgePrioridade nivel={v.nivel} score={v.score} detalhe={v.detalhe} />
      </label>
    );
  }

  function cabecalhoGrupo(titulo: string, lista: VisitaPriorizada[]) {
    const todosMarcados = lista.length > 0 && lista.every((v) => selecionadas.has(v.id));
    return (
      <div className="grupo-cabecalho">
        <h3>
          {titulo} <span className="contador">{lista.length}</span>
        </h3>
        {lista.length > 0 && (
          <button type="button" className="btn-link" onClick={() => selecionarGrupo(lista, !todosMarcados)}>
            {todosMarcados ? 'Desmarcar todos' : 'Selecionar todos'}
          </button>
        )}
      </div>
    );
  }

  return (
    <Modal
      titulo="Sugerir visitas na mesma região"
      largura="grande"
      onFechar={onFechar}
      subtitulo={
        regiao ? (
          <>
            Bairro <strong>{origem.bairro}</strong> pertence à <strong>{regiao.nome}</strong>
          </>
        ) : (
          <span className="msg-aviso">
            O bairro <strong>{origem.bairro}</strong> não está vinculado a nenhuma região. Mostrando apenas pendências do
            mesmo bairro. Vincule-o em "Regiões" para ampliar a sugestão.
          </span>
        )
      }
      rodape={
        perguntandoRota ? (
          <div className="pergunta-rota" role="group" aria-label="Colocar visitas em rota">
            <div className="pergunta-rota-texto">
              <strong>
                {NOME_FORMATO[perguntandoRota]}: colocar as {selecionadas.size} visita(s) selecionada(s) em rota?
              </strong>
              <span className="texto-suave">
                Se sim, elas passam para <em>Em Rota</em>. Se não, {ARTIGO_FORMATO[perguntandoRota]} é {GERADO_FORMATO[perguntandoRota]} e a
                situação não muda.
              </span>
            </div>
            <div className="pergunta-rota-botoes">
              <button
                type="button"
                className="btn-link"
                onClick={() => setPerguntandoRota(null)}
                disabled={exportando !== null}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => gerar(perguntandoRota, false)}
                disabled={exportando !== null}
              >
                Não, só gerar {ARTIGO_FORMATO[perguntandoRota]}
              </button>
              <button
                type="button"
                className="btn btn-primario"
                onClick={() => gerar(perguntandoRota, true)}
                disabled={exportando !== null}
                autoFocus
              >
                {exportando ? 'Gerando...' : 'Sim, colocar em rota'}
              </button>
            </div>
          </div>
        ) : (
          <>
            <span className="texto-suave rodape-info">
              <strong>{selecionadas.size}</strong> visita(s) selecionada(s).
              <label className="check-simples check-formularios">
                <input
                  type="checkbox"
                  checked={incluirFormularios}
                  onChange={(e) => setIncluirFormularios(e.target.checked)}
                />
                Incluir no PDF o Formulário de Campo de cada família
              </label>
            </span>
            <button type="button" className="btn" onClick={onFechar}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn"
              disabled={selecionadas.size === 0 || exportando !== null}
              onClick={() => setPerguntandoRota('xlsx')}
            >
              <Icone nome="download" /> Exportar Roteiro Selecionado (.xlsx)
            </button>
            <button
              type="button"
              className="btn btn-primario"
              disabled={selecionadas.size === 0 || exportando !== null}
              onClick={() => setPerguntandoRota('pdf')}
            >
              <Icone nome="imprimir" /> Gerar PDF para impressão
            </button>
          </>
        )
      }
    >
      <div className="sugestao-grupo">{linha(origem, true)}</div>

      <div className="sugestao-grupo">
        {cabecalhoGrupo(`Pendentes no mesmo bairro (${origem.bairro})`, doBairro)}
        {doBairro.length === 0 ? (
          <p className="vazio-pequeno">Nenhuma outra pendência neste bairro.</p>
        ) : (
          doBairro.map((v) => linha(v))
        )}
      </div>

      {regiao && (
        <div className="sugestao-grupo">
          {cabecalhoGrupo('Pendentes em outros bairros da região', outrosBairros)}
          {outrosBairros.length === 0 ? (
            <p className="vazio-pequeno">Nenhuma outra pendência na região.</p>
          ) : (
            outrosBairros.map((v) => linha(v))
          )}
        </div>
      )}
    </Modal>
  );
}
