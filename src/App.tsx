import { useCallback, useEffect, useMemo, useState } from 'react';
import { FilaView } from './components/FilaView';
import { InsucessoForm } from './components/InsucessoForm';
import { Icone } from './components/Icone';
import type { NomeIcone } from './components/Icone';
import { RegioesView } from './components/RegioesView';
import { RegistroVisita } from './components/RegistroVisita';
import { RegularizarForm } from './components/RegularizarForm';
import { SugestaoRegiao } from './components/SugestaoRegiao';
import { VisitaForm } from './components/VisitaForm';
import type { ModoFormulario } from './components/VisitaForm';
import { VisitadosView } from './components/VisitadosView';
import { TENTATIVAS_PARA_COMUNICAR } from './constants';
import { useDados } from './hooks/useDados';
import type { RegularizacaoDados, TentativaDados, Visita, VisitaDados, VisitaPriorizada } from './types';
import { hojeISO } from './utils/date';
import { exportarPlanilha, slugArquivo } from './utils/exportarExcel';
import { abrirAbaParaPdf, gerarPdfRoteiro, mostrarPdf } from './utils/exportarPdf';
import { ordenarRoteiro } from './utils/roteiro';
import { priorizarFila } from './utils/score';

type Aba = 'fila' | 'rota' | 'visitados' | 'regioes';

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

export default function App() {
  const dados = useDados();
  const { visitas, regioes, alterarStatus } = dados;

  const [aba, setAba] = useState<Aba>('fila');
  const [form, setForm] = useState<EstadoForm>({ aberto: false });
  const [sugestaoId, setSugestaoId] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [menuAberto, setMenuAberto] = useState(false);
  const [regularizandoId, setRegularizandoId] = useState<string | null>(null);
  const [registroId, setRegistroId] = useState<string | null>(null);
  const [insucessoId, setInsucessoId] = useState<string | null>(null);

  // Recalcula prioridades sempre que os dados mudam (o tempo de espera depende do dia atual).
  // Cada situação tem a sua aba: Pendentes na fila, Em Rota e Visitados (dos mais recentes aos mais antigos).
  const { fila, pendentes, emRota, visitados } = useMemo(() => {
    const todas = priorizarFila(visitas, regioes);
    return {
      fila: todas.filter((v) => v.status !== 'VISITADO'),
      pendentes: todas.filter((v) => v.status === 'PENDENTE'),
      emRota: todas.filter((v) => v.status === 'EM_ROTA'),
      visitados: todas.filter((v) => v.status === 'VISITADO').sort(compararVisitados),
    };
  }, [visitas, regioes]);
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
  const insucesso = insucessoId ? fila.find((v) => v.id === insucessoId) ?? null : null;
  const origemSugestao = sugestaoId ? fila.find((v) => v.id === sugestaoId) ?? null : null;

  const avisar = useCallback((msg: string, tipo: 'ok' | 'erro' = 'ok') => {
    setAviso({ id: Date.now(), msg, tipo });
  }, []);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), aviso.tipo === 'erro' ? 6000 : 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  const fecharForm = useCallback(() => setForm({ aberto: false }), []);
  const fecharSugestao = useCallback(() => setSugestaoId(null), []);
  const fecharRegularizacao = useCallback(() => setRegularizandoId(null), []);
  const fecharRegistro = useCallback(() => setRegistroId(null), []);
  const fecharInsucesso = useCallback(() => setInsucessoId(null), []);

  function salvar(d: VisitaDados) {
    if (form.aberto && form.modo === 'reabrir' && form.editando) {
      dados.atualizarVisita(form.editando.id, { ...d, status: 'PENDENTE' });
      avisar(`${d.nome} voltou para a fila como Pendente.`);
    } else if (form.aberto && form.editando) {
      dados.atualizarVisita(form.editando.id, d);
      avisar(d.status === 'VISITADO' ? 'Solicitação atualizada e movida para Visitados.' : 'Solicitação atualizada.');
    } else {
      dados.adicionarVisita(d);
      avisar('Solicitação cadastrada na fila.');
    }
    setForm({ aberto: false });
  }

  function excluir(v: VisitaPriorizada) {
    if (window.confirm(`Excluir a solicitação de ${v.nome}? Esta ação não pode ser desfeita.`)) {
      dados.removerVisita(v.id);
      avisar('Solicitação excluída.');
    }
  }

  function tirarDaRota(v: VisitaPriorizada) {
    alterarStatus([v.id], 'PENDENTE');
    avisar(`${v.nome} voltou para Pendente.`);
  }

  function confirmarRegularizacao(r: RegularizacaoDados) {
    if (!regularizando) return;
    dados.regularizar(regularizando.id, r);
    avisar(`Visita de ${regularizando.nome} regularizada. Veja na aba "Visitados".`);
    setRegularizandoId(null);
  }

  function abrirEdicao(v: VisitaPriorizada, modo: ModoFormulario) {
    setForm({ aberto: true, modo, editando: visitas.find((x) => x.id === v.id) });
  }

  function confirmarInsucesso(t: TentativaDados) {
    if (!insucesso) return;
    const total = (insucesso.tentativas?.length ?? 0) + 1;
    dados.registrarInsucesso(insucesso.id, t);
    const voltou = insucesso.status === 'EM_ROTA' ? ' A visita saiu da rota e voltou para a fila.' : '';
    const extra = total >= TENTATIVAS_PARA_COMUNICAR ? ' Já são 3 ou mais: comunicar o RUF sobre possível exclusão.' : '';
    avisar(`${total}ª tentativa sem sucesso registrada para ${insucesso.nome}.${voltou}${extra}`, total >= TENTATIVAS_PARA_COMUNICAR ? 'erro' : 'ok');
    setInsucessoId(null);
  }

  function nomeDoRoteiro(origem: VisitaPriorizada): string {
    return origem.regiao?.nome ?? `Bairro ${origem.bairro}`;
  }

  /**
   * Gera o PDF do roteiro. A aba é aberta antes de qualquer espera, ainda dentro do clique,
   * para não ser barrada pelo bloqueador de pop-ups. Retorna true se o modal deve fechar.
   */
  async function gerarPdfRoteiroSelecionado(selecionadas: VisitaPriorizada[], colocarEmRota: boolean) {
    const origem = origemSugestao;
    if (!origem) return false;
    const janela = abrirAbaParaPdf();
    const nomeRegiao = nomeDoRoteiro(origem);
    try {
      const blob = await gerarPdfRoteiro({
        titulo: `Roteiro de Visitas - ${nomeRegiao}`,
        subtitulo: `Visita de origem: ${origem.nome} (${origem.bairro})`,
        visitas: selecionadas,
      });
      const resultado = mostrarPdf(blob, janela, `roteiro_${slugArquivo(nomeRegiao)}_${hojeISO()}.pdf`);
      const onde = resultado === 'aberto' ? 'PDF aberto em nova aba' : 'PDF baixado (o navegador bloqueou a nova aba)';
      if (colocarEmRota) {
        alterarStatus(
          selecionadas.map((v) => v.id),
          'EM_ROTA',
        );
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
        alterarStatus(
          selecionadas.map((v) => v.id),
          'EM_ROTA',
        );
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

  function restaurar() {
    const ok = window.confirm(
      'Restaurar os dados de exemplo?\n\nTodas as solicitações e regiões atuais deste navegador serão substituídas pelos dados de teste.',
    );
    if (ok) {
      dados.restaurarExemplos();
      setSugestaoId(null);
      avisar('Dados de exemplo restaurados.');
    }
  }

  const paginas: Record<Aba, { titulo: string; icone: NomeIcone }> = {
    fila: { titulo: 'Fila de Visitas', icone: 'lista' },
    rota: { titulo: 'Em Rota', icone: 'rota' },
    visitados: { titulo: 'Visitados', icone: 'check' },
    regioes: { titulo: 'Configuração de Regiões', icone: 'mapa' },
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
              <p>Cadastro Único · Gestão da fila e roteirização de visitas do CRAS</p>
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
          <span>Uso interno · Intranet</span>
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
            <button type="button" onClick={restaurar}>
              <Icone nome="restaurar" /> Restaurar dados de exemplo
            </button>
          </div>
        </aside>

        {menuAberto && <div className="menu-fundo" onClick={() => setMenuAberto(false)} aria-hidden="true" />}

        <div className="principal">
          {dados.erroGravacao && (
            <div className="faixa-erro" role="alert">
              Não foi possível salvar no armazenamento do navegador (espaço cheio ou bloqueado). As alterações podem
              ser perdidas ao fechar a página.
            </div>
          )}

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

            {(aba === 'fila' || aba === 'rota') && (
              <FilaView
                key={aba}
                modo={aba}
                fila={aba === 'fila' ? pendentes : emRota}
                contagens={contagens}
                onVerEmRota={() => irPara('rota')}
                onVerVisitados={() => irPara('visitados')}
                onGerarPdf={gerarPdfEmRota}
                regioes={regioes}
                onNova={() => setForm({ aberto: true, modo: 'novo' })}
                onEditar={(v) => abrirEdicao(v, 'editar')}
                onExcluir={excluir}
                onRegularizar={(v) => setRegularizandoId(v.id)}
                onTirarDaRota={tirarDaRota}
                onSemSucesso={(v) => setInsucessoId(v.id)}
                onVerHistorico={(v) => setRegistroId(v.id)}
                onSugerir={(v) => setSugestaoId(v.id)}
                avisar={avisar}
              />
            )}
            {aba === 'visitados' && (
              <VisitadosView
                visitados={visitados}
                regioes={regioes}
                onVoltarParaFila={(v) => abrirEdicao(v, 'reabrir')}
                onVerRegistro={(v) => setRegistroId(v.id)}
                onExcluir={excluir}
                avisar={avisar}
              />
            )}
            {aba === 'regioes' && (
              <RegioesView regioes={regioes} visitas={visitas} onAlterar={dados.setRegioes} avisar={avisar} />
            )}
          </main>

          <footer className="rodape-app">
            <span>Versão {__APP_VERSION__} · Dados salvos somente neste navegador</span>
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
          onSalvar={salvar}
          onFechar={fecharForm}
          onAbrirExistente={(v, modo) => setForm({ aberto: true, modo, editando: v })}
        />
      )}

      {regularizando && (
        <RegularizarForm
          key={regularizando.id}
          visita={regularizando}
          onConfirmar={confirmarRegularizacao}
          onFechar={fecharRegularizacao}
        />
      )}

      {insucesso && (
        <InsucessoForm key={insucesso.id} visita={insucesso} onConfirmar={confirmarInsucesso} onFechar={fecharInsucesso} />
      )}

      {registroAberto && <RegistroVisita visita={registroAberto} onFechar={fecharRegistro} />}

      {origemSugestao && (
        <SugestaoRegiao
          origem={origemSugestao}
          fila={fila}
          onExportar={exportarRoteiro}
          onGerarPdf={gerarPdfRoteiroSelecionado}
          onFechar={fecharSugestao}
        />
      )}

      {aviso && (
        <div key={aviso.id} className={`toast toast-${aviso.tipo}`} role="status">
          {aviso.msg}
        </div>
      )}
    </div>
  );
}
