import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Eu } from './api/tipos';
import { LABEL_PERFIL } from './api/tipos';
import { AdminView } from './components/AdminView';
import { AvisoDadosAntigos } from './components/AvisoDadosAntigos';
import { ConfigView } from './components/ConfigView';
import { Confirmacao } from './components/Confirmacao';
import { FormTrocarSenha } from './components/Entrada';
import { FilaView } from './components/FilaView';
import { InsucessoForm } from './components/InsucessoForm';
import { Icone } from './components/Icone';
import type { NomeIcone } from './components/Icone';
import { Modal } from './components/Modal';
import { NormasView } from './components/NormasView';
import { RegioesView } from './components/RegioesView';
import { RegistroVisita } from './components/RegistroVisita';
import { RegularizarForm } from './components/RegularizarForm';
import { SugestaoRegiao } from './components/SugestaoRegiao';
import { VisitaForm } from './components/VisitaForm';
import type { ModoFormulario } from './components/VisitaForm';
import { VisitadosView } from './components/VisitadosView';
import { useDados } from './hooks/useDados';
import type { Configuracao, Entrevistador, RegularizacaoDados, TentativaDados, Visita, VisitaDados, VisitaPriorizada } from './types';
import { LABEL_STATUS_VISITA } from './constants';
import { formatarCPF } from './utils/cpf';
import { hojeISO, isoParaBR } from './utils/date';
import { descreverTentativa, posicaoTentativa } from './utils/visitas';
import type { RefTentativa } from './utils/visitas';
import { exportarPlanilha, slugArquivo } from './utils/exportarExcel';
import { abrirAbaParaPdf, gerarPdfRoteiro, mostrarPdf } from './utils/exportarPdf';
import { abrirFormulariosCampo } from './utils/formularioCampoPdf';
import { ordenarRoteiro } from './utils/roteiro';
import { priorizarFila } from './utils/score';
import { logradouro } from './utils/endereco';
import { api } from './api/cliente';
import type { RuaConhecida } from './utils/ruas';

type Aba = 'fila' | 'rota' | 'visitados' | 'regioes' | 'normas' | 'config' | 'admin';

/** Visitados: data da visita mais recente primeiro; empate pela hora do registro. */
function compararVisitados(a: VisitaPriorizada, b: VisitaPriorizada): number {
  const ra = a.regularizacao;
  const rb = b.regularizacao;
  return (
    (rb?.dataVisita ?? '').localeCompare(ra?.dataVisita ?? '') ||
    (rb?.registradoEm ?? '').localeCompare(ra?.registradoEm ?? '')
  );
}

interface Aviso {
  id: number;
  msg: string;
  tipo: 'ok' | 'erro';
}

type EstadoForm = { aberto: false } | { aberto: true; modo: ModoFormulario; editando?: Visita };

interface Props {
  eu: Eu;
  onEuAtualizado: (eu: Eu) => void;
  onSair: () => void;
}

function horaCurta(d: Date): string {
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export default function App({ eu, onEuAtualizado, onSair }: Props) {
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const avisar = useCallback((msg: string, tipo: 'ok' | 'erro' = 'ok') => {
    setAviso({ id: Date.now(), msg, tipo });
  }, []);

  const dados = useDados(eu, avisar);
  const { visitas, regioes, alterarStatus, config } = dados;
  const ehAdmin = eu.perfil === 'ADMIN';

  const [aba, setAba] = useState<Aba>('fila');
  const [form, setForm] = useState<EstadoForm>({ aberto: false });
  const [sugestaoId, setSugestaoId] = useState<string | null>(null);
  const [trocandoSenha, setTrocandoSenha] = useState(false);
  /** Evita gravar duas vezes com cliques repetidos enquanto o servidor responde. */
  const gravando = useRef(false);
  const [menuAberto, setMenuAberto] = useState(false);
  const [regularizandoId, setRegularizandoId] = useState<string | null>(null);
  const [registroId, setRegistroId] = useState<string | null>(null);
  const [insucessoId, setInsucessoId] = useState<string | null>(null);
  /** Tentativa do histórico aberto que está sendo corrigida ou excluída (no lugar do histórico, que volta depois). */
  const [tentativaAlvo, setTentativaAlvo] = useState<{ acao: 'editar' | 'excluir'; ref: RefTentativa } | null>(null);
  const [excluindoId, setExcluindoId] = useState<string | null>(null);

  // Recalcula prioridades sempre que os dados mudam (o tempo de espera depende do dia atual).
  // Cada situação tem a sua aba: Pendentes na fila, Em Rota e Visitados (dos mais recentes aos mais antigos).
  const { fila, pendentes, emRota, visitados } = useMemo(() => {
    const todas = priorizarFila(visitas, regioes, undefined, config.pontosPorTentativa);
    return {
      fila: todas.filter((v) => v.status !== 'VISITADO'),
      pendentes: todas.filter((v) => v.status === 'PENDENTE'),
      emRota: todas.filter((v) => v.status === 'EM_ROTA'),
      visitados: todas.filter((v) => v.status === 'VISITADO').sort(compararVisitados),
    };
  }, [visitas, regioes, config.pontosPorTentativa]);
  const contagens = useMemo(
    () => ({
      pendentes: pendentes.length,
      altaPendentes: pendentes.filter((v) => v.nivel === 'ALTA').length,
      emRota: emRota.length,
      visitados: visitados.length,
    }),
    [pendentes, emRota, visitados],
  );
  const regularizando = regularizandoId ? fila.find((v) => v.id === regularizandoId) ?? null : null;
  const registroAberto = registroId ? [...fila, ...visitados].find((v) => v.id === registroId) ?? null : null;
  // Se um colega excluir a mesma tentativa antes, volta para o histórico atualizado.
  const numeroTentativa = registroAberto && tentativaAlvo ? posicaoTentativa(registroAberto, tentativaAlvo.ref) + 1 : 0;
  const tentativa = numeroTentativa > 0 ? registroAberto?.tentativas?.[numeroTentativa - 1] : undefined;
  const insucesso = insucessoId ? fila.find((v) => v.id === insucessoId) ?? null : null;
  const origemSugestao = sugestaoId ? fila.find((v) => v.id === sugestaoId) ?? null : null;
  // Se um colega excluir a mesma solicitação antes, a confirmação some sozinha.
  const excluindo = excluindoId ? visitas.find((v) => v.id === excluindoId) ?? null : null;

  const { incluirBairro: incluirBairroNoServidor, salvarEntrevistador } = dados;
  const incluirBairro = useCallback(
    async (regiaoId: string, bairro: string) => {
      const regiao = regioes.find((r) => r.id === regiaoId);
      if (!regiao) return false;
      const ok = await incluirBairroNoServidor(regiaoId, bairro);
      if (ok) avisar(`"${bairro}" incluído na ${regiao.nome}.`);
      return ok;
    },
    [regioes, incluirBairroNoServidor, avisar],
  );

  const lembrarEntrevistador = useCallback(
    (entrevistador: Entrevistador) => void salvarEntrevistador(entrevistador),
    [salvarEntrevistador],
  );

  /** Roda uma gravação por vez; devolve false se outra ainda estava em andamento. */
  async function umaGravacao(fn: () => Promise<boolean>): Promise<boolean> {
    if (gravando.current) return false;
    gravando.current = true;
    try {
      return await fn();
    } finally {
      gravando.current = false;
    }
  }

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), aviso.tipo === 'erro' ? 6000 : 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  // Ruas da base do CECAD para sugerir no endereço: atualizadas a cada vez que o formulário abre.
  const [ruasCecad, setRuasCecad] = useState<RuaConhecida[]>();
  useEffect(() => {
    if (!form.aberto) return;
    let ativo = true;
    api<RuaConhecida[]>('GET', '/api/cecad/ruas')
      .then((r) => ativo && setRuasCecad(r))
      .catch(() => {
        // Sem a consulta, o formulário sugere só as ruas das solicitações.
      });
    return () => {
      ativo = false;
    };
  }, [form.aberto]);

  const fecharForm = useCallback(() => setForm({ aberto: false }), []);
  const fecharSugestao = useCallback(() => setSugestaoId(null), []);
  const fecharRegularizacao = useCallback(() => setRegularizandoId(null), []);
  const fecharRegistro = useCallback(() => {
    setRegistroId(null);
    setTentativaAlvo(null);
  }, []);
  const fecharTentativa = useCallback(() => setTentativaAlvo(null), []);
  const fecharInsucesso = useCallback(() => setInsucessoId(null), []);
  const fecharExclusao = useCallback(() => setExcluindoId(null), []);

  async function salvar(d: VisitaDados) {
    if (!form.aberto) return;
    const { modo, editando } = form;
    await umaGravacao(async () => {
      let ok: boolean;
      if (modo === 'reabrir' && editando) {
        ok = await dados.atualizarVisita(editando.id, { ...d, status: 'PENDENTE' });
        if (ok) avisar(`${d.nome} voltou para a fila como Pendente.`);
      } else if (editando) {
        ok = await dados.atualizarVisita(editando.id, d);
        if (ok) avisar(d.status === 'VISITADO' ? 'Solicitação atualizada e movida para Visitados.' : 'Solicitação atualizada.');
      } else {
        ok = await dados.adicionarVisita(d);
        if (ok) avisar('Solicitação cadastrada na fila.');
      }
      if (ok) setForm({ aberto: false });
      return ok;
    });
  }

  function excluir(v: VisitaPriorizada) {
    setExcluindoId(v.id);
  }

  async function confirmarExclusao() {
    if (!excluindo) return;
    const alvo = excluindo;
    await umaGravacao(async () => {
      const ok = await dados.removerVisita(alvo.id);
      if (ok) {
        avisar(`Solicitação de ${alvo.nome} excluída.`);
        setExcluindoId(null);
      }
      return ok;
    });
  }

  function tirarDaRota(v: VisitaPriorizada) {
    void umaGravacao(async () => {
      const ok = await alterarStatus([v.id], 'PENDENTE');
      if (ok) avisar(`${v.nome} voltou para Pendente.`);
      return ok;
    });
  }

  async function confirmarRegularizacao(r: RegularizacaoDados) {
    if (!regularizando) return;
    const alvo = regularizando;
    await umaGravacao(async () => {
      const ok = await dados.regularizar(alvo.id, r);
      if (ok) {
        avisar(`Visita de ${alvo.nome} regularizada. Veja na aba "Visitados".`);
        setRegularizandoId(null);
      }
      return ok;
    });
  }

  function abrirEdicao(v: VisitaPriorizada, modo: ModoFormulario) {
    setForm({ aberto: true, modo, editando: visitas.find((x) => x.id === v.id) });
  }

  async function confirmarInsucesso(t: TentativaDados) {
    if (!insucesso) return;
    const alvo = insucesso;
    await umaGravacao(async () => {
      const total = (alvo.tentativas?.length ?? 0) + 1;
      const ok = await dados.registrarInsucesso(alvo.id, t);
      if (!ok) return false;
      const voltou = alvo.status === 'EM_ROTA' ? ' A visita saiu da rota e voltou para a fila.' : '';
      const limite = config.tentativasParaComunicar;
      const extra =
        total >= limite ? ` Já são ${limite} ou mais: comunicar o RUF (Comunicação Oficial) sobre a atualização no posto.` : '';
      avisar(`${total}ª tentativa sem sucesso registrada para ${alvo.nome}.${voltou}${extra}`, total >= limite ? 'erro' : 'ok');
      setInsucessoId(null);
      return true;
    });
  }

  /** Salva a correção de uma tentativa do histórico ou, com `t` null, exclui. */
  async function alterarTentativaAberta(t: TentativaDados | null) {
    if (!registroAberto || !tentativaAlvo) return;
    const alvo = registroAberto;
    const { ref } = tentativaAlvo;
    await umaGravacao(async () => {
      const ok = await dados.alterarInsucesso(alvo.id, ref, t);
      if (!ok) return false;
      avisar(`${numeroTentativa}ª tentativa de ${alvo.nome} ${t ? 'corrigida' : 'excluída'}.`);
      setTentativaAlvo(null);
      // Sem mais nada para mostrar, o histórico também fecha.
      const restante = alvo.regularizacao || alvo.regularizacoesAnteriores?.length || (alvo.tentativas?.length ?? 0) > 1;
      if (!t && !restante) setRegistroId(null);
      return true;
    });
  }

  function nomeDoRoteiro(origem: VisitaPriorizada): string {
    return origem.regiao?.nome ?? `Bairro ${origem.bairro}`;
  }

  /**
   * Gera o PDF do roteiro. A aba é aberta antes de qualquer espera, ainda dentro do clique,
   * para não ser barrada pelo bloqueador de pop-ups. Retorna true se o modal deve fechar.
   */
  async function gerarPdfRoteiroSelecionado(
    selecionadas: VisitaPriorizada[],
    colocarEmRota: boolean,
    incluirFormularios: boolean,
  ) {
    const origem = origemSugestao;
    if (!origem) return false;
    const janela = abrirAbaParaPdf();
    const nomeRegiao = nomeDoRoteiro(origem);
    try {
      const blob = await gerarPdfRoteiro({
        titulo: `Roteiro de Visitas - ${nomeRegiao}`,
        subtitulo: `Visita de origem: ${origem.nome} (${origem.bairro})`,
        visitas: selecionadas,
        formularios: incluirFormularios ? config : undefined,
      });
      const resultado = mostrarPdf(blob, janela, `roteiro_${slugArquivo(nomeRegiao)}_${hojeISO()}.pdf`);
      const onde = resultado === 'aberto' ? 'PDF aberto em nova aba' : 'PDF baixado (o navegador bloqueou a nova aba)';
      if (colocarEmRota) {
        const ok = await alterarStatus(
          selecionadas.map((v) => v.id),
          'EM_ROTA',
        );
        if (!ok) return false; // o aviso de erro já foi mostrado
        setSugestaoId(null);
        avisar(`${onde}. ${selecionadas.length} visita(s) colocada(s) em rota.`);
        return true;
      }
      avisar(`${onde}. A situação das visitas não foi alterada.`);
      return false;
    } catch (e) {
      console.error(e);
      janela?.close();
      avisar('Não foi possível gerar o PDF. Nenhuma situação foi alterada.', 'erro');
      return false;
    }
  }

  /** PDF das visitas que estão em rota (aba Em Rota), agrupadas por região, bairro e rua. */
  async function gerarPdfEmRota(lista: VisitaPriorizada[]) {
    const janela = abrirAbaParaPdf();
    const ordenadas = ordenarRoteiro(lista, '').sort((a, b) => {
      const ra = a.regiao?.nome ?? '\uffff';
      const rb = b.regiao?.nome ?? '\uffff';
      return ra.localeCompare(rb, 'pt-BR');
    });
    const regioesDaLista = [...new Set(ordenadas.map((v) => v.regiao?.nome ?? 'Sem região'))];
    try {
      const blob = await gerarPdfRoteiro({
        titulo: 'Visitas em Rota',
        subtitulo: `Regiões: ${regioesDaLista.join(', ')}`,
        visitas: ordenadas,
      });
      const resultado = mostrarPdf(blob, janela, `em-rota_${hojeISO()}.pdf`);
      avisar(resultado === 'aberto' ? 'PDF aberto em nova aba.' : 'PDF baixado (o navegador bloqueou a nova aba).');
    } catch (e) {
      console.error(e);
      janela?.close();
      avisar('Não foi possível gerar o PDF.', 'erro');
    }
  }

  /** Formulário de Campo (Anexo II) pré-preenchido, uma folha frente e verso por família. */
  async function imprimirFormularios(lista: VisitaPriorizada[]) {
    try {
      const r = await abrirFormulariosCampo(lista, config);
      const qtd = lista.length === 1 ? `de ${lista[0].nome}` : `de ${lista.length} famílias`;
      avisar(`Formulário de Campo ${qtd} ${r === 'aberto' ? 'aberto em nova aba' : 'baixado'}. Imprima frente e verso.`);
    } catch (e) {
      console.error(e);
      avisar('Não foi possível gerar o Formulário de Campo.', 'erro');
    }
  }

  /** Baixa a planilha do roteiro. Retorna true se o modal deve fechar. */
  async function exportarRoteiro(selecionadas: VisitaPriorizada[], colocarEmRota: boolean) {
    const origem = origemSugestao;
    if (!origem) return false;
    const nomeRegiao = nomeDoRoteiro(origem);
    try {
      await exportarPlanilha({
        titulo: `Roteiro de Visitas - ${nomeRegiao}`,
        subtitulo: `Visita de origem: ${origem.nome} (${origem.bairro})`,
        nomeAba: 'Roteiro',
        nomeArquivo: `roteiro_${slugArquivo(nomeRegiao)}_${hojeISO()}.xlsx`,
        // A planilha já sai com a situação que as visitas terão após a exportação.
        visitas: colocarEmRota ? selecionadas.map((v) => ({ ...v, status: 'EM_ROTA' as const })) : selecionadas,
      });
      if (colocarEmRota) {
        const ok = await alterarStatus(
          selecionadas.map((v) => v.id),
          'EM_ROTA',
        );
        if (!ok) return false;
        setSugestaoId(null);
        avisar(`Planilha do roteiro baixada. ${selecionadas.length} visita(s) colocada(s) em rota.`);
        return true;
      }
      avisar('Planilha do roteiro baixada. A situação das visitas não foi alterada.');
      return false;
    } catch (e) {
      console.error(e);
      avisar('Não foi possível gerar a planilha do roteiro. Nenhuma situação foi alterada.', 'erro');
      return false;
    }
  }

  async function salvarConfig(c: Configuracao) {
    return dados.salvarConfig(c, ehAdmin);
  }

  const paginas: Record<Aba, { titulo: string; icone: NomeIcone }> = {
    fila: { titulo: 'Fila de Visitas', icone: 'lista' },
    rota: { titulo: 'Em Rota', icone: 'rota' },
    visitados: { titulo: 'Visitados', icone: 'check' },
    regioes: { titulo: 'Configuração de Regiões', icone: 'mapa' },
    normas: { titulo: 'Normas e Anexos', icone: 'livro' },
    config: { titulo: 'Configurações', icone: 'engrenagem' },
    admin: { titulo: 'Administração', icone: 'escudo' },
  };
  const pagina = paginas[aba];

  function irPara(destino: Aba) {
    setAba(destino);
    setMenuAberto(false);
  }

  return (
    <div className={`app${menuAberto ? ' menu-aberto' : ''}`}>
      <header className="topo">
        <div className="topo-esquerda">
          <div className="topo-marca">
            <span className="topo-logo" aria-hidden>
              <Icone nome="casa" tamanho={26} />
            </span>
            <div className="topo-titulo">
              <h1>VISITAS DOMICILIARES</h1>
              <p>Gestão da fila e roteirização de visitas do Cadastro Único</p>
            </div>
          </div>
          <button
            type="button"
            className="btn-menu"
            onClick={() => setMenuAberto((m) => !m)}
            aria-label="Abrir ou fechar menu"
            aria-expanded={menuAberto}
          >
            <Icone nome="menu" tamanho={22} />
          </button>
        </div>
        <div className="topo-direita">
          <MenuUsuario eu={eu} onTrocarSenha={() => setTrocandoSenha(true)} onSair={onSair} />
        </div>
      </header>

      <div className="estrutura">
        <aside className="menu-lateral" aria-label="Menu principal">
          <nav>
            <button type="button" className={aba === 'fila' ? 'ativo' : ''} onClick={() => irPara('fila')}>
              <Icone nome="lista" /> Fila de Visitas
              <span className="menu-contador">{pendentes.length}</span>
            </button>
            <button type="button" className={aba === 'rota' ? 'ativo' : ''} onClick={() => irPara('rota')}>
              <Icone nome="rota" /> Em Rota
              <span className="menu-contador">{emRota.length}</span>
            </button>
            <button type="button" className={aba === 'visitados' ? 'ativo' : ''} onClick={() => irPara('visitados')}>
              <Icone nome="check" /> Visitados
              <span className="menu-contador">{visitados.length}</span>
            </button>
            <button type="button" className={aba === 'regioes' ? 'ativo' : ''} onClick={() => irPara('regioes')}>
              <Icone nome="mapa" /> Regiões
            </button>
            <button type="button" className={aba === 'normas' ? 'ativo' : ''} onClick={() => irPara('normas')}>
              <Icone nome="livro" /> Normas e Anexos
            </button>
            <button type="button" className={aba === 'config' ? 'ativo' : ''} onClick={() => irPara('config')}>
              <Icone nome="engrenagem" /> Configurações
            </button>
            {ehAdmin && (
              <button type="button" className={aba === 'admin' ? 'ativo' : ''} onClick={() => irPara('admin')}>
                <Icone nome="escudo" /> Administração
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMenuAberto(false);
                setForm({ aberto: true, modo: 'novo' });
              }}
            >
              <Icone nome="mais" /> Nova Solicitação
            </button>
          </nav>
          <div className="menu-rodape">
            <p className="menu-usuario">
              <Icone nome="usuario" tamanho={16} />
              <span>
                <strong>{eu.nome}</strong>
                <small>{LABEL_PERFIL[eu.perfil]}</small>
              </span>
            </p>
            <button type="button" onClick={() => setTrocandoSenha(true)}>
              <Icone nome="cadeado" /> Alterar senha
            </button>
            <button type="button" onClick={onSair}>
              <Icone nome="sair" /> Sair
            </button>
          </div>
        </aside>

        {menuAberto && <div className="menu-fundo" onClick={() => setMenuAberto(false)} aria-hidden="true" />}

        <div className="principal">
          {!dados.conectado && (
            <div className="faixa-erro" role="alert">
              Sem conexão com o servidor do Cadastro Único. Enquanto a conexão não voltar, nada pode ser salvo e a tela não recebe
              as alterações dos colegas.{' '}
              <button type="button" className="btn btn-pequeno" onClick={() => void dados.sincronizar()}>
                Tentar de novo
              </button>
            </div>
          )}
          <AvisoDadosAntigos avisar={avisar} />

          <main className="conteudo">
            <nav className="trilha" aria-label="Você está em">
              <Icone nome="casa" tamanho={15} />
              <Icone nome="direita" tamanho={12} className="trilha-seta" />
              <span>Visitas</span>
              <Icone nome="direita" tamanho={12} className="trilha-seta" />
              <span>{pagina.titulo}</span>
            </nav>
            <h2 className="titulo-pagina">
              <Icone nome={pagina.icone} tamanho={30} />
              {pagina.titulo}
            </h2>

            {dados.carga === 'carregando' && <p className="vazio carregando">Carregando os dados do servidor...</p>}
            {dados.carga === 'erro' && (
              <div className="vazio">
                <p>Não foi possível carregar os dados do servidor.</p>
                <button type="button" className="btn btn-primario" onClick={() => void dados.recarregar()}>
                  Tentar de novo
                </button>
              </div>
            )}

            {dados.carga === 'ok' && (aba === 'fila' || aba === 'rota') && (
              <FilaView
                key={aba}
                modo={aba}
                fila={aba === 'fila' ? pendentes : emRota}
                contagens={contagens}
                onVerEmRota={() => irPara('rota')}
                onVerVisitados={() => irPara('visitados')}
                onGerarPdf={gerarPdfEmRota}
                onFormularios={imprimirFormularios}
                regioes={regioes}
                onNova={() => setForm({ aberto: true, modo: 'novo' })}
                onEditar={(v) => abrirEdicao(v, 'editar')}
                onExcluir={excluir}
                onRegularizar={(v) => setRegularizandoId(v.id)}
                onTirarDaRota={tirarDaRota}
                onSemSucesso={(v) => setInsucessoId(v.id)}
                onVerHistorico={(v) => setRegistroId(v.id)}
                onSugerir={(v) => setSugestaoId(v.id)}
                tentativasParaComunicar={config.tentativasParaComunicar}
                avisar={avisar}
              />
            )}
            {dados.carga === 'ok' && aba === 'visitados' && (
              <VisitadosView
                visitados={visitados}
                todas={visitas}
                regioes={regioes}
                onVoltarParaFila={(v) => abrirEdicao(v, 'reabrir')}
                onVerRegistro={(v) => setRegistroId(v.id)}
                onExcluir={excluir}
                avisar={avisar}
              />
            )}
            {dados.carga === 'ok' && aba === 'regioes' && (
              <RegioesView
                regioes={regioes}
                visitas={visitas}
                onAlterar={ehAdmin ? dados.salvarRegioes : undefined}
                onIncluirBairro={dados.incluirBairro}
                avisar={avisar}
              />
            )}
            {aba === 'normas' && <NormasView />}
            {dados.carga === 'ok' && aba === 'config' && (
              <ConfigView
                // Recomeça o formulário quando as configurações gerais mudam no servidor.
                key={dados.versaoConfig}
                config={config}
                podeAlterarGeral={ehAdmin}
                onSalvar={salvarConfig}
                avisar={avisar}
              />
            )}
            {ehAdmin && aba === 'admin' && (
              <AdminView eu={eu} avisar={avisar} onDadosSubstituidos={() => void dados.recarregar()} />
            )}
          </main>

          <footer className="rodape-app">
            <span>
              Versão {__APP_VERSION__} · Dados no servidor do Cadastro Único
              {dados.sincronizadoEm && ` · Atualizado às ${horaCurta(dados.sincronizadoEm)}`}
            </span>
            <strong>Visitas Domiciliares · Cadastro Único</strong>
          </footer>
        </div>
      </div>

      {form.aberto && (
        <VisitaForm
          key={`${form.modo}-${form.editando?.id ?? 'nova'}`}
          modo={form.modo}
          inicial={form.editando}
          visitas={visitas}
          regioes={regioes}
          pontosPorTentativa={config.pontosPorTentativa}
          ruasCecad={ruasCecad}
          onSalvar={salvar}
          onFechar={fecharForm}
          onIncluirBairro={incluirBairro}
          onAbrirExistente={(v, modo) => setForm({ aberto: true, modo, editando: v })}
        />
      )}

      {regularizando && (
        <RegularizarForm
          key={regularizando.id}
          visita={regularizando}
          config={config}
          onLembrarEntrevistador={lembrarEntrevistador}
          onConfirmar={confirmarRegularizacao}
          onFechar={fecharRegularizacao}
        />
      )}

      {insucesso && (
        <InsucessoForm
          key={insucesso.id}
          visita={insucesso}
          config={config}
          onConfirmar={confirmarInsucesso}
          onLembrarEntrevistador={lembrarEntrevistador}
          onAvisar={avisar}
          onFechar={fecharInsucesso}
        />
      )}

      {registroAberto && !tentativa && (
        <RegistroVisita
          visita={registroAberto}
          config={config}
          onAvisar={avisar}
          onEditarTentativa={(ref) => setTentativaAlvo({ acao: 'editar', ref })}
          onExcluirTentativa={(ref) => setTentativaAlvo({ acao: 'excluir', ref })}
          onFechar={fecharRegistro}
        />
      )}

      {registroAberto && tentativa && tentativaAlvo?.acao === 'editar' && (
        <InsucessoForm
          key={tentativa.registradoEm}
          visita={registroAberto}
          config={config}
          tentativa={tentativa}
          numero={numeroTentativa}
          onConfirmar={alterarTentativaAberta}
          onLembrarEntrevistador={lembrarEntrevistador}
          onAvisar={avisar}
          onFechar={fecharTentativa}
        />
      )}

      {registroAberto && tentativa && tentativaAlvo?.acao === 'excluir' && (
        <Confirmacao
          key={tentativa.registradoEm}
          titulo="Excluir tentativa"
          textoConfirmar="Excluir"
          textoAguarde="Excluindo..."
          perigo
          onConfirmar={() => alterarTentativaAberta(null)}
          onCancelar={fecharTentativa}
        >
          <p>
            Deseja excluir a {numeroTentativa}ª tentativa sem sucesso de <strong>{registroAberto.nome}</strong>?
          </p>
          <div className="confirmacao-detalhes">
            <div>
              Data: <strong>{isoParaBR(tentativa.data)}</strong>
            </div>
            <div>Motivo: {descreverTentativa(tentativa)}</div>
          </div>
          <p className="texto-suave">
            {registroAberto.status !== 'VISITADO' && 'A prioridade na fila é recalculada sem ela. '}Esta ação não pode ser
            desfeita.
          </p>
        </Confirmacao>
      )}

      {origemSugestao && (
        <SugestaoRegiao
          origem={origemSugestao}
          fila={fila}
          onExportar={exportarRoteiro}
          onGerarPdf={gerarPdfRoteiroSelecionado}
          onFechar={fecharSugestao}
        />
      )}

      {excluindo && (
        <Confirmacao
          key={excluindo.id}
          titulo="Excluir solicitação"
          textoConfirmar="Excluir"
          textoAguarde="Excluindo..."
          perigo
          onConfirmar={confirmarExclusao}
          onCancelar={fecharExclusao}
        >
          <p>
            Deseja excluir a solicitação de <strong>{excluindo.nome}</strong>?
          </p>
          <div className="confirmacao-detalhes">
            {excluindo.cpf && (
              <div>
                CPF: <strong>{formatarCPF(excluindo.cpf)}</strong>
              </div>
            )}
            <div>
              Endereço:{' '}
              {[excluindo.rua && `${logradouro(excluindo)}${excluindo.numero ? `, ${excluindo.numero}` : ''}`, excluindo.bairro]
                .filter(Boolean)
                .join(' – ')}
            </div>
            <div>Situação: {LABEL_STATUS_VISITA[excluindo.status]}</div>
          </div>
          <p className="texto-suave">Esta ação não pode ser desfeita.</p>
        </Confirmacao>
      )}

      {trocandoSenha && (
        <Modal titulo="Alterar senha" onFechar={() => setTrocandoSenha(false)}>
          <FormTrocarSenha
            eu={eu}
            obrigatoria={false}
            onTrocada={(novo) => {
              setTrocandoSenha(false);
              onEuAtualizado(novo);
              avisar('Senha alterada. Nos outros computadores será preciso entrar de novo.');
            }}
            onCancelar={() => setTrocandoSenha(false)}
          />
        </Modal>
      )}

      {aviso && (
        <div key={aviso.id} className={`toast toast-${aviso.tipo}`} role="status">
          {aviso.msg}
        </div>
      )}
    </div>
  );
}

/** Nome de quem está usando, com as opções da própria conta. */
function MenuUsuario({ eu, onTrocarSenha, onSair }: { eu: Eu; onTrocarSenha: () => void; onSair: () => void }) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false);
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', fora);
      document.removeEventListener('keydown', esc);
    };
  }, [aberto]);

  return (
    <div className="menu-usuario-topo" ref={raiz}>
      <button type="button" className="btn-usuario" onClick={() => setAberto((a) => !a)} aria-expanded={aberto} aria-haspopup="menu">
        <Icone nome="usuario" tamanho={18} />
        <span>
          {eu.nome}
          <small>{LABEL_PERFIL[eu.perfil]}</small>
        </span>
        <Icone nome="baixo" tamanho={16} />
      </button>
      {aberto && (
        <div className="menu-usuario-lista" role="menu">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAberto(false);
              onTrocarSenha();
            }}
          >
            <Icone nome="cadeado" tamanho={16} /> Alterar senha
          </button>
          <button type="button" role="menuitem" onClick={onSair}>
            <Icone nome="sair" tamanho={16} /> Sair
          </button>
        </div>
      )}
    </div>
  );
}
