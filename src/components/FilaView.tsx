import { useMemo, useState } from 'react';
import { LABEL_NIVEL, NIVEIS, TENTATIVAS_PARA_COMUNICAR } from '../constants';
import type { NivelPrioridade, Regiao, VisitaPriorizada } from '../types';
import { hojeISO, isoParaBR } from '../utils/date';
import { exportarPlanilha } from '../utils/exportarExcel';
import { SEM_REGIAO, correspondeRegiao, criarBusca } from '../utils/filtros';
import { descreverTentativa } from '../utils/visitas';
import { BadgePrioridade } from './Badges';
import { CelulaBeneficio, CelulaEndereco, CelulaMotivo, CelulaPessoa } from './Celulas';
import { Icone } from './Icone';
import type { NomeIcone } from './Icone';

interface Filtros {
  busca: string;
  nivel: NivelPrioridade | '';
  regiao: string;
}

const FILTROS_VAZIOS: Filtros = { busca: '', nivel: '', regiao: '' };

export interface Contagens {
  pendentes: number;
  altaPendentes: number;
  emRota: number;
  visitados: number;
}

interface Props {
  /** fila: solicitações Pendentes · rota: solicitações Em Rota (aba própria). */
  modo: 'fila' | 'rota';
  /** Solicitações da aba, já priorizadas. */
  fila: VisitaPriorizada[];
  contagens: Contagens;
  onVerEmRota: () => void;
  onVerVisitados: () => void;
  /** Gera o PDF das visitas listadas (aba Em Rota). Chamado direto no clique. */
  onGerarPdf: (visitas: VisitaPriorizada[]) => void;
  regioes: Regiao[];
  onNova: () => void;
  onEditar: (v: VisitaPriorizada) => void;
  onExcluir: (v: VisitaPriorizada) => void;
  onRegularizar: (v: VisitaPriorizada) => void;
  onTirarDaRota: (v: VisitaPriorizada) => void;
  onSemSucesso: (v: VisitaPriorizada) => void;
  onVerHistorico: (v: VisitaPriorizada) => void;
  onSugerir: (v: VisitaPriorizada) => void;
  avisar: (msg: string, tipo?: 'ok' | 'erro') => void;
}

function aplicarFiltros(fila: VisitaPriorizada[], f: Filtros): VisitaPriorizada[] {
  const busca = criarBusca(f.busca);
  return fila.filter(
    (v) =>
      (!f.nivel || v.nivel === f.nivel) &&
      correspondeRegiao(v.regiao, f.regiao) &&
      busca(v),
  );
}

function descreverFiltros(f: Filtros, regioes: Regiao[]): string {
  const partes: string[] = [];
  if (f.nivel) partes.push(`Prioridade ${LABEL_NIVEL[f.nivel]}`);
  if (f.regiao === SEM_REGIAO) partes.push('Sem região');
  else if (f.regiao) partes.push(regioes.find((r) => r.id === f.regiao)?.nome ?? 'Região');
  if (f.busca.trim()) partes.push(`Busca "${f.busca.trim()}"`);
  return partes.length ? `Filtros: ${partes.join('; ')}` : 'Sem filtros';
}

/** Quantidade de tentativas sem sucesso; destaca quando já é preciso comunicar o RUF. */
function AvisoTentativas({ v, onClick }: { v: VisitaPriorizada; onClick: () => void }) {
  const tentativas = v.tentativas ?? [];
  const ultima = tentativas[tentativas.length - 1];
  const critico = tentativas.length >= TENTATIVAS_PARA_COMUNICAR;
  return (
    <button
      type="button"
      className={`aviso-tentativas botao${critico ? ' critico' : ''}`}
      onClick={onClick}
      title={`Última: ${descreverTentativa(ultima)} em ${isoParaBR(ultima.data)}. Clique para ver o histórico.`}
    >
      <Icone nome="alerta" tamanho={14} />
      <span>
        {tentativas.length} tentativa{tentativas.length > 1 ? 's' : ''} sem sucesso
        {critico && <small>Comunicar o RUF</small>}
      </span>
    </button>
  );
}

interface IndicadorProps {
  icone: NomeIcone;
  cor: string;
  rotulo: string;
  valor: number;
  onClick?: () => void;
}

function Indicador({ icone, cor, rotulo, valor, onClick }: IndicadorProps) {
  const conteudo = (
    <>
      <Icone nome={icone} tamanho={40} />
      <div>
        <span>{rotulo}</span>
        <strong>{valor}</strong>
      </div>
    </>
  );
  return onClick ? (
    <button type="button" className={`indicador indicador-${cor} indicador-clicavel`} onClick={onClick}>
      {conteudo}
      <Icone nome="direita" tamanho={18} className="indicador-seta" />
    </button>
  ) : (
    <div className={`indicador indicador-${cor}`}>{conteudo}</div>
  );
}

export function FilaView({
  modo,
  fila,
  contagens,
  onVerEmRota,
  onVerVisitados,
  onGerarPdf,
  regioes,
  onNova,
  onEditar,
  onExcluir,
  onRegularizar,
  onTirarDaRota,
  onSemSucesso,
  onVerHistorico,
  onSugerir,
  avisar,
}: Props) {
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VAZIOS);
  const [exportando, setExportando] = useState(false);

  const filtrada = useMemo(() => aplicarFiltros(fila, filtros), [fila, filtros]);
  const temFiltro = JSON.stringify(filtros) !== JSON.stringify(FILTROS_VAZIOS);

  const emRota = modo === 'rota';

  const atualizar = <K extends keyof Filtros>(campo: K, valor: Filtros[K]) => setFiltros((f) => ({ ...f, [campo]: valor }));

  async function exportarGeral() {
    if (filtrada.length === 0) {
      avisar('Não há registros para exportar com os filtros atuais.', 'erro');
      return;
    }
    setExportando(true);
    try {
      await exportarPlanilha({
        titulo: emRota ? 'Visitas em Rota - Cadastro Único' : 'Fila de Visitas Domiciliares - Cadastro Único',
        subtitulo: descreverFiltros(filtros, regioes),
        nomeAba: emRota ? 'Em Rota' : 'Fila de Visitas',
        nomeArquivo: `${emRota ? 'em-rota' : 'fila-visitas'}-cadunico_${hojeISO()}.xlsx`,
        visitas: filtrada,
      });
      avisar(`Planilha gerada com ${filtrada.length} registro(s).`);
    } catch (e) {
      console.error(e);
      avisar('Não foi possível gerar a planilha.', 'erro');
    } finally {
      setExportando(false);
    }
  }

  return (
    <section>
      {!emRota && (
        <div className="indicadores">
          <Indicador icone="relogio" cor="azul" rotulo="Pendentes" valor={contagens.pendentes} />
          <Indicador icone="alerta" cor="laranja" rotulo="Prioridade alta pendentes" valor={contagens.altaPendentes} />
          <Indicador icone="rota" cor="verde" rotulo="Em rota" valor={contagens.emRota} onClick={onVerEmRota} />
          <Indicador icone="check" cor="magenta" rotulo="Visitados" valor={contagens.visitados} onClick={onVerVisitados} />
        </div>
      )}

      {!emRota && contagens.altaPendentes > 0 && (
        <div className="cartao-alerta" role="alert">
          <Icone nome="alerta" tamanho={44} />
          <div className="cartao-alerta-texto">
            <strong>Solicitações de Prioridade ALTA aguardando visita</strong>
            <span>
              Use <em>Sugerir na Região</em> para aproveitar a mesma saída a campo com outras visitas próximas.
            </span>
          </div>
          <span className="cartao-alerta-numero">{contagens.altaPendentes}</span>
          <button
            type="button"
            className="btn btn-contorno-claro"
            onClick={() => setFiltros({ ...FILTROS_VAZIOS, nivel: 'ALTA' })}
          >
            Ver somente estas
          </button>
        </div>
      )}

      <div className="barra-ferramentas">
        <div className="filtros">
          <label className="campo campo-busca">
            <span>Buscar</span>
            <input
              type="search"
              placeholder="Nome, CPF, bairro ou rua"
              value={filtros.busca}
              onChange={(e) => atualizar('busca', e.target.value)}
            />
          </label>
          <label className="campo">
            <span>Prioridade</span>
            <select value={filtros.nivel} onChange={(e) => atualizar('nivel', e.target.value as NivelPrioridade | '')}>
              <option value="">Todas</option>
              {NIVEIS.map((n) => (
                <option key={n.value} value={n.value}>
                  {n.label}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span>Região</span>
            <select value={filtros.regiao} onChange={(e) => atualizar('regiao', e.target.value)}>
              <option value="">Todas</option>
              {regioes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nome}
                </option>
              ))}
              <option value={SEM_REGIAO}>Sem região</option>
            </select>
          </label>
          {temFiltro && (
            <button type="button" className="btn-link limpar" onClick={() => setFiltros(FILTROS_VAZIOS)}>
              Limpar filtros
            </button>
          )}
        </div>
      </div>

      <div className="linha-acoes">
        <p className="contagem">
          Exibindo <strong>{filtrada.length}</strong> de {fila.length} {emRota ? 'visita(s) em rota' : 'solicitação(ões) pendente(s)'},
          da maior para a menor prioridade.
        </p>
        <div className="acoes-principais">
          <button type="button" className="btn" onClick={exportarGeral} disabled={exportando}>
            <Icone nome="download" />{' '}
            {exportando ? 'Gerando...' : emRota ? 'Exportar Em Rota (.xlsx)' : 'Exportar Lista Geral (.xlsx)'}
          </button>
          {emRota ? (
            <button
              type="button"
              className="btn btn-primario"
              disabled={filtrada.length === 0}
              onClick={() => onGerarPdf(filtrada)}
            >
              <Icone nome="imprimir" /> Gerar PDF para impressão
            </button>
          ) : (
            <button type="button" className="btn btn-primario" onClick={onNova}>
              <Icone nome="mais" /> Nova Solicitação
            </button>
          )}
        </div>
      </div>

      {filtrada.length === 0 ? (
        <div className="vazio">
          {fila.length === 0 && emRota ? (
            <p>
              Nenhuma visita em rota. Use <em>Sugerir na Região</em> na fila para montar um roteiro.
            </p>
          ) : fila.length === 0 ? (
            <>
              <p>Nenhuma solicitação pendente.</p>
              <button type="button" className="btn btn-primario" onClick={onNova}>
                + Nova solicitação
              </button>
            </>
          ) : (
            <p>Nenhuma solicitação encontrada com os filtros atuais.</p>
          )}
        </div>
      ) : (
        <div className="tabela-container">
          <table className="tabela">
            <thead>
              <tr>
                <th>Prioridade</th>
                <th>Pessoa</th>
                <th>Endereço</th>
                <th>Motivo / Condições</th>
                <th>Benefício</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtrada.map((v) => (
                <tr key={v.id}>
                  <td className="col-prioridade">
                    <BadgePrioridade nivel={v.nivel} score={v.score} detalhe={v.detalhe} />
                    <div className="celula-linha">
                      <span className="texto-suave">Solicitado em</span>
                      <div>{isoParaBR(v.dataSolicitacao)}</div>
                      <div className="texto-suave">
                        {v.diasEspera === 0 ? 'hoje' : `há ${v.diasEspera} dia${v.diasEspera > 1 ? 's' : ''}`}
                      </div>
                    </div>
                  </td>
                  <CelulaPessoa v={v} />
                  <CelulaEndereco v={v} />
                  <CelulaMotivo v={v} />
                  <CelulaBeneficio v={v} />
                  <td className="col-acoes">
                    <div className="acoes-linha">
                      {(v.tentativas?.length ?? 0) > 0 && <AvisoTentativas v={v} onClick={() => onVerHistorico(v)} />}
                      <button type="button" className="btn btn-pequeno btn-sucesso" onClick={() => onRegularizar(v)}>
                        <Icone nome="check" tamanho={15} /> Regularizar
                      </button>
                      <button
                        type="button"
                        className="btn btn-pequeno btn-alerta-contorno"
                        onClick={() => onSemSucesso(v)}
                        title="Registrar visita sem sucesso (entrevista não realizada)"
                      >
                        <Icone nome="fechar" tamanho={15} /> Sem sucesso
                      </button>
                      {v.status === 'PENDENTE' ? (
                        <button type="button" className="btn btn-pequeno btn-destaque" onClick={() => onSugerir(v)}>
                          Sugerir na Região
                        </button>
                      ) : (
                        <button type="button" className="btn btn-pequeno" onClick={() => onTirarDaRota(v)}>
                          Tirar da rota
                        </button>
                      )}
                      <div className="acoes-secundarias">
                        <button type="button" className="btn btn-pequeno" onClick={() => onEditar(v)}>
                          Editar
                        </button>
                        <button type="button" className="btn btn-pequeno btn-perigo" onClick={() => onExcluir(v)}>
                          Excluir
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
