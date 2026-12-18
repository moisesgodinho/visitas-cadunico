import { useEffect, useMemo, useState } from 'react';
import { api } from '../api/cliente';
import type { FilaNoCecad } from '../api/tipos';
import { LABEL_NIVEL, NIVEIS } from '../constants';
import type { NivelPrioridade, Regiao, Visita, VisitaPriorizada } from '../types';
import { mesReferencia } from '../utils/cecad';
import { hojeISO, isoParaBR } from '../utils/date';
import { exportarPlanilha } from '../utils/exportarExcel';
import { SEM_REGIAO, correspondeRegiao, criarBusca } from '../utils/filtros';
import { descreverTentativa } from '../utils/visitas';
import { BadgePrioridade } from './Badges';
import { CelulaBeneficio, CelulaEndereco, CelulaMotivo, CelulaPessoa } from './Celulas';
import { Icone } from './Icone';
import { Select } from './Select';
import type { NomeIcone } from './Icone';

type FiltroCecad = '' | 'ATUALIZADO' | 'FORA';

interface Filtros {
  busca: string;
  nivel: NivelPrioridade | '';
  regiao: string;
  cecad: FiltroCecad;
}

const FILTROS_VAZIOS: Filtros = { busca: '', nivel: '', regiao: '', cecad: '' };

/** A última atualização cadastral (vinda do CECAD ou digitada) é posterior ao pedido: a visita pode não ser mais necessária. */
export function atualizadoDepoisDoPedido(v: Visita): boolean {
  return !!v.ultimaAtualizacao && v.ultimaAtualizacao > v.dataSolicitacao;
}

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
  /** Formulário de Campo (Anexo II) pré-preenchido das famílias. Chamado direto no clique. */
  onFormularios: (visitas: VisitaPriorizada[]) => void;
  regioes: Regiao[];
  onNova: () => void;
  onEditar: (v: VisitaPriorizada) => void;
  onExcluir: (v: VisitaPriorizada) => void;
  onRegularizar: (v: VisitaPriorizada) => void;
  onTirarDaRota: (v: VisitaPriorizada) => void;
  onSemSucesso: (v: VisitaPriorizada) => void;
  onVerHistorico: (v: VisitaPriorizada) => void;
  onSugerir: (v: VisitaPriorizada) => void;
  /** A partir de quantas tentativas sem sucesso aparece "Comunicar o RUF" (Configurações). */
  tentativasParaComunicar: number;
  avisar: (msg: string, tipo?: 'ok' | 'erro') => void;
}

function aplicarFiltros(fila: VisitaPriorizada[], f: Filtros, foraDaBase: Set<string>): VisitaPriorizada[] {
  const busca = criarBusca(f.busca);
  return fila.filter(
    (v) =>
      (!f.nivel || v.nivel === f.nivel) &&
      correspondeRegiao(v.regiao, f.regiao) &&
      (f.cecad !== 'ATUALIZADO' || atualizadoDepoisDoPedido(v)) &&
      (f.cecad !== 'FORA' || foraDaBase.has(v.id)) &&
      busca(v),
  );
}

function descreverFiltros(f: Filtros, regioes: Regiao[]): string {
  const partes: string[] = [];
  if (f.nivel) partes.push(`Prioridade ${LABEL_NIVEL[f.nivel]}`);
  if (f.regiao === SEM_REGIAO) partes.push('Sem região');
  else if (f.regiao) partes.push(regioes.find((r) => r.id === f.regiao)?.nome ?? 'Região');
  if (f.cecad === 'ATUALIZADO') partes.push('Cadastro atualizado depois do pedido');
  if (f.cecad === 'FORA') partes.push('Fora da base do CECAD');
  if (f.busca.trim()) partes.push(`Busca "${f.busca.trim()}"`);
  return partes.length ? `Filtros: ${partes.join('; ')}` : 'Sem filtros';
}

/** Quantidade de tentativas sem sucesso; destaca quando já é preciso comunicar o RUF. */
function AvisoTentativas({ v, limite, onClick }: { v: VisitaPriorizada; limite: number; onClick: () => void }) {
  const tentativas = v.tentativas ?? [];
  const ultima = tentativas[tentativas.length - 1];
  const critico = tentativas.length >= limite;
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
  onFormularios,
  regioes,
  onNova,
  onEditar,
  onExcluir,
  onRegularizar,
  onTirarDaRota,
  onSemSucesso,
  onVerHistorico,
  onSugerir,
  tentativasParaComunicar,
  avisar,
}: Props) {
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_VAZIOS);
  const [exportando, setExportando] = useState(false);
  const [noCecad, setNoCecad] = useState<FilaNoCecad | null>(null);

  // Quem está fora da base do CECAD: consulta de novo quando entram ou saem solicitações (ou mudam de CPF).
  const chaveFila = useMemo(() => fila.map((v) => `${v.id}:${v.cpf}`).join(','), [fila]);
  useEffect(() => {
    if (!chaveFila) return; // fila vazia: nada a conferir
    let ativo = true;
    api<FilaNoCecad>('GET', '/api/cecad/fila')
      .then((r) => ativo && setNoCecad(r))
      .catch(() => {
        // Sem a consulta, a fila funciona igual: só não mostra o aviso "Fora da base do CECAD".
      });
    return () => {
      ativo = false;
    };
  }, [chaveFila]);
  const foraDaBase = useMemo(() => new Set(noCecad?.foraDaBase ?? []), [noCecad]);
  const atualizados = useMemo(() => fila.filter(atualizadoDepoisDoPedido).length, [fila]);
  const temCecad = !!noCecad?.situacao;
  const referenciaCecad = noCecad?.situacao?.referencia ? ` (referência ${mesReferencia(noCecad.situacao.referencia)})` : '';

  const filtrada = useMemo(() => aplicarFiltros(fila, filtros, foraDaBase), [fila, filtros, foraDaBase]);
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

      {atualizados > 0 && filtros.cecad !== 'ATUALIZADO' && (
        <div className="cartao-info" role="note">
          <Icone nome="restaurar" tamanho={32} />
          <div className="cartao-alerta-texto">
            <strong>
              {atualizados} {emRota ? 'visita(s) em rota' : 'solicitação(ões)'} com cadastro atualizado depois do pedido
            </strong>
            <span>A família já atualizou o cadastro depois da data da solicitação: confira se a visita ainda é necessária.</span>
          </div>
          <button type="button" className="btn btn-pequeno" onClick={() => setFiltros({ ...FILTROS_VAZIOS, cecad: 'ATUALIZADO' })}>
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
            <Select
              value={filtros.nivel}
              onChange={(v) => atualizar('nivel', v as NivelPrioridade | '')}
              opcoes={[{ value: '', label: 'Todas' }, ...NIVEIS]}
            />
          </label>
          <label className="campo">
            <span>Região</span>
            <Select
              value={filtros.regiao}
              onChange={(v) => atualizar('regiao', v)}
              opcoes={[
                { value: '', label: 'Todas' },
                ...regioes.map((r) => ({ value: r.id, label: r.nome })),
                { value: SEM_REGIAO, label: 'Sem região' },
              ]}
            />
          </label>
          {(temCecad || atualizados > 0 || filtros.cecad) && (
            <label className="campo">
              <span>CECAD</span>
              <Select
                value={filtros.cecad}
                onChange={(v) => atualizar('cecad', v as FiltroCecad)}
                opcoes={[
                  { value: '', label: 'Todas' },
                  { value: 'ATUALIZADO', label: 'Cadastro atualizado depois do pedido' },
                  ...(temCecad ? [{ value: 'FORA', label: 'Fora da base do CECAD' }] : []),
                ]}
              />
            </label>
          )}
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
            <>
              <button
                type="button"
                className="btn"
                disabled={filtrada.length === 0}
                onClick={() => onFormularios(filtrada)}
                title="Formulário de Campo (Anexo II) pré-preenchido de cada família listada"
              >
                <Icone nome="lista" /> Formulários de Campo (PDF)
              </button>
              <button
                type="button"
                className="btn btn-primario"
                disabled={filtrada.length === 0}
                onClick={() => onGerarPdf(filtrada)}
              >
                <Icone nome="imprimir" /> Gerar PDF para impressão
              </button>
            </>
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
        <div className="tabela-container cartoes">
          <table className="tabela tabela-cartoes">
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
                <tr key={v.id} className={`linha-${v.nivel.toLowerCase()}`}>
                  <td className="col-prioridade">
                    <BadgePrioridade nivel={v.nivel} score={v.score} detalhe={v.detalhe} />
                    <div className="celula-linha">
                      <span className="texto-suave">Solicitado em</span>
                      <div>{isoParaBR(v.dataSolicitacao)}</div>
                      <div className="texto-suave">
                        {v.diasEspera === 0 ? 'hoje' : `há ${v.diasEspera} dia${v.diasEspera > 1 ? 's' : ''}`}
                        {v.diasEspera > 0 && (
                          <span className="pontos-espera" title="Cada dia de espera soma 1 ponto de prioridade">
                            +{v.diasEspera} pts
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  <CelulaPessoa v={v}>
                    {(v.tentativas?.length ?? 0) > 0 && <AvisoTentativas v={v} limite={tentativasParaComunicar} onClick={() => onVerHistorico(v)} />}
                    {atualizadoDepoisDoPedido(v) && (
                      <span
                        className="selo-cecad atualizado"
                        title="A última atualização cadastral é posterior à data da solicitação: confira se a visita ainda é necessária."
                      >
                        <Icone nome="restaurar" tamanho={14} /> Cadastro atualizado em {isoParaBR(v.ultimaAtualizacao)}
                      </span>
                    )}
                    {foraDaBase.has(v.id) && (
                      <span
                        className="selo-cecad fora"
                        title={`CPF não encontrado na base do CECAD${referenciaCecad}. Confira se a família foi excluída, mudou de município ou se o CPF está certo.`}
                      >
                        <Icone nome="alerta" tamanho={14} /> Fora da base do CECAD
                      </span>
                    )}
                  </CelulaPessoa>
                  <CelulaEndereco v={v} />
                  <CelulaMotivo v={v} />
                  <CelulaBeneficio v={v} />
                  <td className="col-acoes">
                    <div className="acoes-linha">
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
                        <button
                          type="button"
                          className="btn btn-pequeno btn-icone-pequeno"
                          onClick={() => onFormularios([v])}
                          title="Imprimir o Formulário de Campo (Anexo II) desta família"
                          aria-label={`Imprimir o Formulário de Campo de ${v.nome}`}
                        >
                          <Icone nome="imprimir" tamanho={15} />
                        </button>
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
