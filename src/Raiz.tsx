import { useCallback, useEffect, useState } from 'react';
import App from './App';
import { api, definirAoExpirarSessao, ErroApi } from './api/cliente';
import type { Eu } from './api/tipos';
import { Login, TelaEntrada, TrocarSenhaObrigatoria } from './components/Entrada';

type Estado =
  | { tipo: 'carregando' }
  | { tipo: 'sem-conexao' }
  | { tipo: 'entrar'; aviso?: string }
  | { tipo: 'logado'; eu: Eu };

/** Decide o que mostrar: entrada, troca da senha provisória ou o sistema. */
export default function Raiz() {
  const [estado, setEstado] = useState<Estado>({ tipo: 'carregando' });

  const conferirSessao = useCallback(async () => {
    setEstado({ tipo: 'carregando' });
    try {
      setEstado({ tipo: 'logado', eu: await api<Eu>('GET', '/api/eu') });
    } catch (e) {
      setEstado(e instanceof ErroApi && (e.status === 401 || e.status === 403) ? { tipo: 'entrar' } : { tipo: 'sem-conexao' });
    }
  }, []);

  useEffect(() => {
    void conferirSessao();
  }, [conferirSessao]);

  useEffect(() => {
    definirAoExpirarSessao(() =>
      setEstado((atual) =>
        atual.tipo === 'logado' ? { tipo: 'entrar', aviso: 'Sua sessão terminou. Entre novamente para continuar.' } : atual,
      ),
    );
    return () => definirAoExpirarSessao(null);
  }, []);

  const sair = useCallback(async () => {
    try {
      await api('POST', '/api/sair');
    } catch {
      // mesmo sem resposta, volta para a tela de entrada
    }
    setEstado({ tipo: 'entrar', aviso: 'Você saiu do sistema.' });
  }, []);

  const atualizarEu = useCallback((eu: Eu) => setEstado({ tipo: 'logado', eu }), []);

  switch (estado.tipo) {
    case 'carregando':
      return (
        <TelaEntrada titulo="Carregando...">
          <p className="texto-suave">Conectando ao servidor do sistema.</p>
        </TelaEntrada>
      );
    case 'sem-conexao':
      return (
        <TelaEntrada titulo="Sem conexão com o servidor">
          <p>
            Não foi possível falar com o servidor do sistema. Confira se o computador servidor do Cadastro Único está ligado e se
            você está na rede do Cadastro Único.
          </p>
          <button type="button" className="btn btn-primario" onClick={() => void conferirSessao()}>
            Tentar de novo
          </button>
        </TelaEntrada>
      );
    case 'entrar':
      return <Login aviso={estado.aviso} onEntrar={atualizarEu} />;
    case 'logado':
      if (estado.eu.trocarSenha) {
        return <TrocarSenhaObrigatoria eu={estado.eu} onTrocada={atualizarEu} onSair={() => void sair()} />;
      }
      // key: ao trocar de usuário, o sistema recomeça do zero (sem dados da sessão anterior em memória).
      return <App key={estado.eu.id} eu={estado.eu} onEuAtualizado={atualizarEu} onSair={sair} />;
  }
}
