import { useCallback, useEffect, useState } from 'react';
import { criarRegioesExemplo, criarVisitasExemplo } from '../data/mocks';
import type { Regiao, RegularizacaoDados, StatusVisita, TentativaDados, Visita, VisitaDados } from '../types';
import { gerarId } from '../utils/id';
import { CHAVE_REGIOES, CHAVE_VISITAS, lerArmazenado, salvarArmazenado } from '../utils/storage';
import { comStatus, normalizarVisitas, registrarTentativa, regularizarVisita } from '../utils/visitas';

/**
 * Estado central da aplicação, persistido no localStorage do navegador.
 * Na primeira execução (ou após restaurar) carrega os dados de exemplo.
 */
export function useDados() {
  const [visitas, setVisitas] = useState<Visita[]>(() => {
    const salvas = lerArmazenado<Visita[]>(CHAVE_VISITAS);
    return salvas ? normalizarVisitas(salvas) : criarVisitasExemplo();
  });
  const [regioes, setRegioes] = useState<Regiao[]>(() => lerArmazenado<Regiao[]>(CHAVE_REGIOES) ?? criarRegioesExemplo());
  const [erroGravacao, setErroGravacao] = useState(false);

  useEffect(() => {
    const okVisitas = salvarArmazenado(CHAVE_VISITAS, visitas);
    const okRegioes = salvarArmazenado(CHAVE_REGIOES, regioes);
    setErroGravacao(!(okVisitas && okRegioes));
  }, [visitas, regioes]);

  const adicionarVisita = useCallback((dados: VisitaDados) => {
    const agora = new Date().toISOString();
    setVisitas((atual) => [...atual, { ...dados, id: gerarId(), criadoEm: agora, atualizadoEm: agora }]);
  }, []);

  const atualizarVisita = useCallback((id: string, dados: VisitaDados) => {
    const agora = new Date().toISOString();
    setVisitas((atual) =>
      atual.map((v) =>
        // Aplica os dados mantendo a situação anterior, para comStatus saber se houve transição.
        v.id === id ? { ...comStatus({ ...v, ...dados, status: v.status }, dados.status), atualizadoEm: agora } : v,
      ),
    );
  }, []);

  const removerVisita = useCallback((id: string) => {
    setVisitas((atual) => atual.filter((v) => v.id !== id));
  }, []);

  /** Alterna entre Pendente e Em Rota. Visitado só é alcançado por regularizar(). */
  const alterarStatus = useCallback((ids: string[], status: Exclude<StatusVisita, 'VISITADO'>) => {
    const alvo = new Set(ids);
    const agora = new Date().toISOString();
    setVisitas((atual) => atual.map((v) => (alvo.has(v.id) ? { ...comStatus(v, status), atualizadoEm: agora } : v)));
  }, []);

  const regularizar = useCallback((id: string, dados: RegularizacaoDados) => {
    const agora = new Date().toISOString();
    setVisitas((atual) => atual.map((v) => (v.id === id ? regularizarVisita(v, dados, agora) : v)));
  }, []);

  const registrarInsucesso = useCallback((id: string, dados: TentativaDados) => {
    const agora = new Date().toISOString();
    setVisitas((atual) => atual.map((v) => (v.id === id ? registrarTentativa(v, dados, agora) : v)));
  }, []);

  const restaurarExemplos = useCallback(() => {
    setVisitas(criarVisitasExemplo());
    setRegioes(criarRegioesExemplo());
  }, []);

  return {
    visitas,
    regioes,
    setRegioes,
    erroGravacao,
    adicionarVisita,
    atualizarVisita,
    removerVisita,
    alterarStatus,
    regularizar,
    registrarInsucesso,
    restaurarExemplos,
  };
}
