import { useId, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { api, mensagemDeErro } from '../api/cliente';
import { problemaNovaSenha, REGRAS_SENHA } from '../api/senha';
import type { Eu } from '../api/tipos';
import { Icone } from './Icone';

/** Moldura das telas antes de entrar no sistema (entrada, troca de senha, sem conexão). */
export function TelaEntrada({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="tela-entrada">
      <header className="topo">
        <div className="topo-marca">
          <span className="topo-logo" aria-hidden>
            <Icone nome="casa" tamanho={26} />
          </span>
          <div className="topo-titulo">
            <h1>VISITAS DOMICILIARES</h1>
            <p>Gestão da fila e roteirização de visitas do Cadastro Único</p>
          </div>
        </div>
      </header>
      <main className="entrada-corpo">
        <section className="cartao-entrada" aria-labelledby="titulo-entrada">
          <h2 id="titulo-entrada">{titulo}</h2>
          {children}
        </section>
      </main>
      <footer className="rodape-app">
        <span>Uso interno · Rede do Cadastro Único · Versão {__APP_VERSION__}</span>
        <strong>Visitas Domiciliares · Cadastro Único</strong>
      </footer>
    </div>
  );
}

export function Login({ onEntrar, aviso }: { onEntrar: (eu: Eu) => void; aviso?: string }) {
  const [login, setLogin] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function entrar(ev: FormEvent) {
    ev.preventDefault();
    if (!login.trim() || !senha) {
      setErro('Informe usuário e senha.');
      return;
    }
    setEnviando(true);
    setErro('');
    try {
      onEntrar(await api<Eu>('POST', '/api/entrar', { login: login.trim(), senha }));
    } catch (e) {
      setErro(mensagemDeErro(e));
      setSenha('');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <TelaEntrada titulo="Entrar no sistema">
      {aviso && !erro && (
        <p className="entrada-aviso" role="status">
          {aviso}
        </p>
      )}
      <form className="form-entrada" onSubmit={entrar} noValidate>
        <label className="campo">
          <span>Usuário</span>
          <input
            value={login}
            onChange={(e) => setLogin(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            maxLength={100}
          />
        </label>
        <label className="campo">
          <span>Senha</span>
          <input
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            autoComplete="current-password"
            maxLength={200}
          />
        </label>
        {erro && (
          <p className="msg-erro" role="alert">
            {erro}
          </p>
        )}
        <button type="submit" className="btn btn-primario" disabled={enviando}>
          <Icone nome="cadeado" tamanho={16} />
          {enviando ? 'Entrando...' : 'Entrar'}
        </button>
      </form>
      <p className="texto-suave entrada-dica">
        Não tem acesso ou esqueceu a senha? Fale com o administrador do sistema no Cadastro Único.
      </p>
    </TelaEntrada>
  );
}

interface PropsTrocar {
  eu: Eu;
  /** Senha provisória: a troca é obrigatória antes de usar o sistema. */
  obrigatoria: boolean;
  onTrocada: (eu: Eu) => void;
  onCancelar: () => void;
}

/** Formulário de troca da própria senha (usado na primeira entrada e no menu "Alterar senha"). */
export function FormTrocarSenha({ eu, obrigatoria, onTrocada, onCancelar }: PropsTrocar) {
  const id = useId();
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [confirma, setConfirma] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function trocar(ev: FormEvent) {
    ev.preventDefault();
    const problema =
      !atual
        ? `Informe a senha ${obrigatoria ? 'provisória' : 'atual'}.`
        : problemaNovaSenha(nova, eu.login) ??
          (nova !== confirma ? 'A confirmação não é igual à nova senha.' : nova === atual ? 'A nova senha precisa ser diferente da atual.' : null);
    if (problema) {
      setErro(problema);
      return;
    }
    setEnviando(true);
    setErro('');
    try {
      onTrocada(await api<Eu>('POST', '/api/eu/senha', { senhaAtual: atual, novaSenha: nova }));
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className="form-entrada" onSubmit={trocar} noValidate>
      {/* Ajuda o gerenciador de senhas do navegador a associar a senha nova ao usuário certo. */}
      <input type="text" hidden readOnly value={eu.login} autoComplete="username" />
      <label className="campo">
        <span>{obrigatoria ? 'Senha provisória' : 'Senha atual'}</span>
        <input
          type="password"
          value={atual}
          onChange={(e) => setAtual(e.target.value)}
          autoComplete="current-password"
          autoFocus
          maxLength={200}
        />
      </label>
      <div className="campo">
        <label htmlFor={`${id}-nova`}>Nova senha</label>
        <input
          id={`${id}-nova`}
          type="password"
          value={nova}
          onChange={(e) => setNova(e.target.value)}
          autoComplete="new-password"
          maxLength={200}
          aria-describedby={`${id}-regras`}
        />
        <small id={`${id}-regras`} className="dica-campo">
          {REGRAS_SENHA}
        </small>
      </div>
      <label className="campo">
        <span>Confirme a nova senha</span>
        <input
          type="password"
          value={confirma}
          onChange={(e) => setConfirma(e.target.value)}
          autoComplete="new-password"
          maxLength={200}
        />
      </label>
      {erro && (
        <p className="msg-erro" role="alert">
          {erro}
        </p>
      )}
      <div className="acoes-entrada">
        <button type="button" className="btn" onClick={onCancelar} disabled={enviando}>
          {obrigatoria ? 'Sair' : 'Cancelar'}
        </button>
        <button type="submit" className="btn btn-primario" disabled={enviando}>
          <Icone nome="check" tamanho={16} />
          {enviando ? 'Salvando...' : 'Salvar nova senha'}
        </button>
      </div>
    </form>
  );
}

export function TrocarSenhaObrigatoria({ eu, onTrocada, onSair }: { eu: Eu; onTrocada: (eu: Eu) => void; onSair: () => void }) {
  return (
    <TelaEntrada titulo="Crie a sua senha">
      <p className="entrada-aviso">
        Olá, <strong>{eu.nome}</strong>. Você entrou com uma senha provisória. Crie uma senha pessoal para continuar: ela
        é só sua, não a compartilhe com colegas.
      </p>
      <FormTrocarSenha eu={eu} obrigatoria onTrocada={onTrocada} onCancelar={onSair} />
    </TelaEntrada>
  );
}
