import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ErroApi, mensagemDeErro } from '../api/cliente';
import type { ConfigGeral, DadosIniciais, Eu, ItemAlteracao, RegioesServidor, Sincronizacao } from '../api/tipos';
import type {
  Configuracao,
  Entrevistador,
  Regiao,
  RegularizacaoDados,
  StatusVisita,
  TentativaDados,
  Visita,
  VisitaDados,
} from '../types';
import { CONFIG_PADRAO } from '../utils/config';
import { alterarTentativa, comStatus, registrarTentativa, regularizarVisita } from '../utils/visitas';
import type { RefTentativa } from '../utils/visitas';

/** De quanto em quanto tempo a tela busca o que os colegas alteraram. */
export const INTERVALO_SINCRONIZACAO_MS = 15_000;

type Avisar = (msg: string, tipo?: 'ok' | 'erro') => void;

/**
 * Junta registros vindos do servidor à lista local. Uma cópia mais antiga (versão menor)
 * nunca substitui uma mais nova; excluídas saem da lista.
 */
export function mesclarVisitas(lista: Visita[], chegadas: Visita[], excluidas: string[] = []): Visita[] {
  const mapa = new Map(lista.map((v) => [v.id, v]));
  for (const id of excluidas) mapa.delete(id);
  for (const v of chegadas) {
    const local = mapa.get(v.id);
    if (!local || (v.versao ?? 0) >= (local.versao ?? 0)) mapa.set(v.id, v);
  }
  return [...mapa.values()];
}

function ehVisita(x: unknown): x is Visita {
  return typeof x === 'object' && x !== null && 'id' in x && 'cpf' in x;
}

/**
 * Estado central da aplicação, guardado no servidor do Cadastro Único e compartilhado pela equipe.
 * As alterações são gravadas no servidor antes de aparecerem na tela; as dos colegas chegam
 * pela sincronização periódica. Se duas pessoas alteram a mesma solicitação, a segunda recebe
 * um aviso de conflito e a tela é atualizada com a versão do servidor.
 */
export function useDados(eu: Eu, avisar: Avisar) {
  const [visitas, setVisitas] = useState<Visita[]>([]);
  const [regioes, setRegioes] = useState<Regiao[]>([]);
  const [configGeral, setConfigGeral] = useState<ConfigGeral | null>(null);
  const [entrevistador, setEntrevistador] = useState<Entrevistador>(eu.entrevistador);
  const [carga, setCarga] = useState<'carregando' | 'ok' | 'erro'>('carregando');
  const [conectado, setConectado] = useState(true);
  const [sincronizadoEm, setSincronizadoEm] = useState<Date | null>(null);

  // Cópias em ref para as funções lerem sempre o estado mais recente.
  const visitasRef = useRef<Visita[]>([]);
  const configRef = useRef<ConfigGeral | null>(null);
  const entrevistadorRef = useRef(eu.entrevistador);
  const regioesConfirmadas = useRef<RegioesServidor>({ lista: [], versao: 0 });
  const seqRef = useRef(0);
  /** Muda a cada alteração local: respostas de sincronização que cruzaram com ela são descartadas. */
  const geracaoRef = useRef(0);
  const sincronizandoRef = useRef(false);
  const avisarRef = useRef(avisar);
  useEffect(() => {
    avisarRef.current = avisar;
  }, [avisar]);

  const aplicarVisitas = useCallback((fn: (atual: Visita[]) => Visita[]) => {
    visitasRef.current = fn(visitasRef.current);
    setVisitas(visitasRef.current);
  }, []);

  const aplicarConfig = useCallback((c: ConfigGeral) => {
    configRef.current = c;
    setConfigGeral(c);
  }, []);

  // ---------- Regiões: gravadas em fila, com a tela atualizada na hora ----------
  const filaRegioes = useRef<Promise<unknown>>(Promise.resolve());
  const regioesPendentes = useRef(0);
  /** Muda quando uma gravação de regiões falha: as que estavam na fila depois dela são canceladas. */
  const epocaRegioes = useRef(0);

  const aplicarRegioes = useCallback((r: RegioesServidor) => {
    regioesConfirmadas.current = r;
    if (regioesPendentes.current === 0) setRegioes(r.lista);
  }, []);

  // ---------- Leitura ----------
  const sincronizar = useCallback(async () => {
    if (sincronizandoRef.current) return;
    sincronizandoRef.current = true;
    const geracao = geracaoRef.current;
    try {
      const s = await api<Sincronizacao>('GET', `/api/sincronizar?desde=${seqRef.current}`);
      setConectado(true);
      setSincronizadoEm(new Date());
      if (geracao !== geracaoRef.current) return; // houve alteração local no meio: busca de novo na próxima vez
      seqRef.current = s.seq;
      if (s.visitas.length > 0 || s.excluidas.length > 0) aplicarVisitas((l) => mesclarVisitas(l, s.visitas, s.excluidas));
      if (s.regioes) aplicarRegioes(s.regioes);
      if (s.config) aplicarConfig(s.config);
    } catch (e) {
      if (e instanceof ErroApi && e.semConexao) setConectado(false);
    } finally {
      sincronizandoRef.current = false;
    }
  }, [aplicarVisitas, aplicarRegioes, aplicarConfig]);

  const carregar = useCallback(async () => {
    geracaoRef.current++;
    try {
      const d = await api<DadosIniciais>('GET', '/api/dados');
      seqRef.current = d.seq;
      aplicarVisitas(() => d.visitas);
      aplicarRegioes(d.regioes);
      aplicarConfig(d.config);
      setCarga('ok');
      setConectado(true);
      setSincronizadoEm(new Date());
    } catch (e) {
      setCarga((c) => (c === 'ok' ? c : 'erro'));
      if (e instanceof ErroApi && e.semConexao) setConectado(false);
      if (!(e instanceof ErroApi && e.status === 401)) avisarRef.current(mensagemDeErro(e, 'Não foi possível carregar os dados.'), 'erro');
    } finally {
      geracaoRef.current++;
    }
  }, [aplicarVisitas, aplicarRegioes, aplicarConfig]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  // Sincroniza de tempos em tempos (com a aba visível) e sempre que a janela volta ao foco.
  useEffect(() => {
    if (carga !== 'ok') return;
    const tique = () => {
      if (document.visibilityState === 'visible') void sincronizar();
    };
    const id = window.setInterval(tique, INTERVALO_SINCRONIZACAO_MS);
    window.addEventListener('focus', tique);
    window.addEventListener('online', tique);
    document.addEventListener('visibilitychange', tique);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', tique);
      window.removeEventListener('online', tique);
      document.removeEventListener('visibilitychange', tique);
    };
  }, [carga, sincronizar]);

  // ---------- Gravação ----------

  /** Trata a falha de uma gravação: conflitos trazem a versão do servidor para a tela. */
  const falhou = useCallback(
    (e: unknown, padrao: string) => {
      if (e instanceof ErroApi) {
        if (e.semConexao) setConectado(false);
        if (e.status === 401) return; // a tela de entrada aparece sozinha
        if (e.status === 409) {
          const atual = e.resposta?.atual;
          if (ehVisita(atual)) aplicarVisitas((l) => mesclarVisitas(l, [atual]));
          const id = e.resposta?.id;
          if (e.codigo === 'EXCLUIDA' && typeof id === 'string') aplicarVisitas((l) => l.filter((v) => v.id !== id));
          // Depois de encerrada a gravação, busca o restante do que mudou.
          window.setTimeout(() => void sincronizar(), 0);
        }
      }
      avisarRef.current(mensagemDeErro(e, padrao), 'erro');
    },
    [aplicarVisitas, sincronizar],
  );

  const executar = useCallback(
    async <T,>(fn: () => Promise<T>, padrao: string): Promise<{ ok: true; valor: T } | { ok: false; erro: unknown }> => {
      geracaoRef.current++;
      try {
        const valor = await fn();
        setConectado(true);
        return { ok: true, valor };
      } catch (erro) {
        falhou(erro, padrao);
        return { ok: false, erro };
      } finally {
        geracaoRef.current++;
      }
    },
    [falhou],
  );

  /** Grava solicitações alteradas (todas ou nenhuma), cada uma conferida pela versão em que se baseou. */
  const gravarAlteradas = useCallback(
    async (alteradas: Visita[], padrao: string) => {
      const itens: ItemAlteracao[] = alteradas.map((v) => ({ visita: v, versao: v.versao ?? 0 }));
      const r = await executar(() => api<Visita[]>('PUT', '/api/visitas', { itens }), padrao);
      if (r.ok) aplicarVisitas((l) => mesclarVisitas(l, r.valor));
      return r.ok;
    },
    [executar, aplicarVisitas],
  );

  /** A solicitação como está agora na tela (ou aviso, se outra pessoa a excluiu). */
  const buscar = useCallback((id: string): Visita | null => {
    const v = visitasRef.current.find((x) => x.id === id) ?? null;
    if (!v) avisarRef.current('Esta solicitação não existe mais (pode ter sido excluída por outra pessoa).', 'erro');
    return v;
  }, []);

  const adicionarVisita = useCallback(
    async (dados: VisitaDados) => {
      const r = await executar(() => api<Visita>('POST', '/api/visitas', { dados }), 'Não foi possível cadastrar a solicitação.');
      if (r.ok) aplicarVisitas((l) => mesclarVisitas(l, [r.valor]));
      return r.ok;
    },
    [executar, aplicarVisitas],
  );

  const atualizarVisita = useCallback(
    async (id: string, dados: VisitaDados) => {
      const v = buscar(id);
      if (!v) return false;
      // Aplica os dados mantendo a situação anterior, para comStatus saber se houve transição.
      return gravarAlteradas([comStatus({ ...v, ...dados, status: v.status }, dados.status)], 'Não foi possível salvar a solicitação.');
    },
    [buscar, gravarAlteradas],
  );

  const removerVisita = useCallback(
    async (id: string) => {
      const v = buscar(id);
      if (!v) return false;
      const r = await executar(
        () => api<void>('DELETE', `/api/visitas/${encodeURIComponent(id)}?versao=${v.versao ?? 0}`),
        'Não foi possível excluir a solicitação.',
      );
      if (r.ok) aplicarVisitas((l) => l.filter((x) => x.id !== id));
      return r.ok;
    },
    [buscar, executar, aplicarVisitas],
  );

  /** Alterna entre Pendente e Em Rota. Visitado só é alcançado por regularizar(). */
  const alterarStatus = useCallback(
    async (ids: string[], status: Exclude<StatusVisita, 'VISITADO'>) => {
      const alvo = new Set(ids);
      const alteradas = visitasRef.current.filter((v) => alvo.has(v.id)).map((v) => comStatus(v, status));
      if (alteradas.length !== alvo.size) {
        avisarRef.current('Alguma das solicitações não existe mais (pode ter sido excluída por outra pessoa).', 'erro');
        return false;
      }
      return gravarAlteradas(alteradas, 'Não foi possível alterar a situação.');
    },
    [gravarAlteradas],
  );

  const regularizar = useCallback(
    async (id: string, dados: RegularizacaoDados) => {
      const v = buscar(id);
      if (!v) return false;
      return gravarAlteradas([regularizarVisita(v, dados, new Date().toISOString())], 'Não foi possível registrar a visita.');
    },
    [buscar, gravarAlteradas],
  );

  const registrarInsucesso = useCallback(
    async (id: string, dados: TentativaDados) => {
      const v = buscar(id);
      if (!v) return false;
      return gravarAlteradas([registrarTentativa(v, dados, new Date().toISOString())], 'Não foi possível registrar a tentativa.');
    },
    [buscar, gravarAlteradas],
  );

  /** Corrige uma tentativa registrada errada ou, com `dados` null, exclui. */
  const alterarInsucesso = useCallback(
    async (id: string, ref: RefTentativa, dados: TentativaDados | null) => {
      const v = buscar(id);
      if (!v) return false;
      const alterada = alterarTentativa(v, ref, dados, new Date().toISOString());
      if (!alterada) {
        avisarRef.current('Esta tentativa não existe mais (pode ter sido excluída por outra pessoa).', 'erro');
        return false;
      }
      return gravarAlteradas([alterada], `Não foi possível ${dados ? 'salvar' : 'excluir'} a tentativa.`);
    },
    [buscar, gravarAlteradas],
  );

  /**
   * Grava a lista de regiões (somente administrador). A tela muda na hora; as gravações vão
   * para o servidor uma de cada vez, e se uma falhar a tela volta ao que está no servidor.
   */
  const salvarRegioes = useCallback(
    (lista: Regiao[]): Promise<boolean> => {
      setRegioes(lista);
      regioesPendentes.current++;
      const epoca = epocaRegioes.current;
      const p = filaRegioes.current.then(async () => {
        if (epoca !== epocaRegioes.current) return false; // uma anterior falhou: esta foi descartada
        const r = await executar(
          () => api<RegioesServidor>('PUT', '/api/regioes', { lista, versao: regioesConfirmadas.current.versao }),
          'Não foi possível salvar as regiões.',
        );
        if (r.ok) {
          regioesConfirmadas.current = r.valor;
          return true;
        }
        epocaRegioes.current++;
        const atual = r.erro instanceof ErroApi ? r.erro.resposta?.atual : undefined;
        if (atual && 'lista' in atual) regioesConfirmadas.current = atual;
        return false;
      });
      filaRegioes.current = p.finally(() => {
        regioesPendentes.current--;
        if (regioesPendentes.current === 0) setRegioes(regioesConfirmadas.current.lista);
      });
      return p;
    },
    [executar],
  );

  /** Inclui um ou vários bairros numa região (qualquer perfil: cadastro da solicitação ou bairros do CECAD). */
  const incluirBairro = useCallback(
    async (regiaoId: string, bairro: string | string[]) => {
      const r = await executar(
        () =>
          api<RegioesServidor>(
            'POST',
            '/api/regioes/bairro',
            Array.isArray(bairro) ? { regiaoId, bairros: bairro } : { regiaoId, bairro },
          ),
        Array.isArray(bairro) ? 'Não foi possível incluir os bairros.' : 'Não foi possível incluir o bairro.',
      );
      if (r.ok) aplicarRegioes(r.valor);
      else {
        const atual = r.erro instanceof ErroApi ? r.erro.resposta?.atual : undefined;
        if (atual && 'lista' in atual) aplicarRegioes(atual);
      }
      return r.ok;
    },
    [executar, aplicarRegioes],
  );

  /** Entrevistador padrão: preferência pessoal de quem está usando o sistema. */
  const salvarEntrevistador = useCallback(
    async (e: Entrevistador) => {
      const r = await executar(
        () => api<Entrevistador>('PUT', '/api/eu/entrevistador', { entrevistador: e }),
        'Não foi possível salvar o entrevistador padrão.',
      );
      if (r.ok) {
        entrevistadorRef.current = r.valor;
        setEntrevistador(r.valor);
      }
      return r.ok;
    },
    [executar],
  );

  /** Salva as configurações: as gerais (só administrador) e o entrevistador pessoal, o que tiver mudado. */
  const salvarConfig = useCallback(
    async (c: Configuracao, podeAlterarGeral: boolean) => {
      const geral = configRef.current;
      if (
        podeAlterarGeral &&
        geral &&
        (c.tentativasParaComunicar !== geral.tentativasParaComunicar ||
          c.orgao !== geral.orgao ||
          c.enderecoPosto !== geral.enderecoPosto ||
          c.municipio !== geral.municipio ||
          c.pontosPorTentativa !== geral.pontosPorTentativa)
      ) {
        const r = await executar(
          () =>
            api<ConfigGeral>('PUT', '/api/config', {
              tentativasParaComunicar: c.tentativasParaComunicar,
              orgao: c.orgao,
              enderecoPosto: c.enderecoPosto,
              municipio: c.municipio,
              pontosPorTentativa: c.pontosPorTentativa,
              versao: geral.versao,
            }),
          'Não foi possível salvar as configurações.',
        );
        if (!r.ok) {
          const atual = r.erro instanceof ErroApi ? r.erro.resposta?.atual : undefined;
          if (atual && 'tentativasParaComunicar' in atual) aplicarConfig(atual);
          return false;
        }
        aplicarConfig(r.valor);
      }
      if (JSON.stringify(c.entrevistador) !== JSON.stringify(entrevistadorRef.current)) {
        return salvarEntrevistador(c.entrevistador);
      }
      return true;
    },
    [executar, aplicarConfig, salvarEntrevistador],
  );

  const config = useMemo<Configuracao>(
    () => ({
      tentativasParaComunicar: configGeral?.tentativasParaComunicar ?? CONFIG_PADRAO.tentativasParaComunicar,
      orgao: configGeral?.orgao ?? '',
      enderecoPosto: configGeral?.enderecoPosto ?? '',
      municipio: configGeral?.municipio ?? '',
      pontosPorTentativa: configGeral?.pontosPorTentativa ?? CONFIG_PADRAO.pontosPorTentativa,
      entrevistador,
    }),
    [configGeral, entrevistador],
  );

  return {
    carga,
    conectado,
    sincronizadoEm,
    visitas,
    regioes,
    config,
    versaoConfig: configGeral?.versao ?? 0,
    recarregar: carregar,
    sincronizar,
    adicionarVisita,
    atualizarVisita,
    removerVisita,
    alterarStatus,
    regularizar,
    registrarInsucesso,
    alterarInsucesso,
    salvarRegioes,
    incluirBairro,
    salvarConfig,
    salvarEntrevistador,
  };
}
