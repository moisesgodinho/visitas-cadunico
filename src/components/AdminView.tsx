import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent, ReactNode } from 'react';
import { api, baixarDaApi, mensagemDeErro } from '../api/cliente';
import type { Atividade, Eu, InfoServidor, Perfil, UsuarioAdmin, UsuarioCriado } from '../api/tipos';
import { LABEL_PERFIL } from '../api/tipos';
import { ErroBackup, lerBackup, TAMANHO_MAXIMO_BACKUP } from '../utils/backup';
import { dataHoraBR } from '../utils/date';
import { digitado } from '../utils/texto';
import { BaseCecad } from './BaseCecad';
import { Confirmacao } from './Confirmacao';
import { Icone } from './Icone';
import { Modal } from './Modal';
import { Select } from './Select';

type Avisar = (msg: string, tipo?: 'ok' | 'erro') => void;

interface Props {
  eu: Eu;
  avisar: Avisar;
  /** Após importar um backup: recarrega os dados da tela. */
  onDadosSubstituidos: () => void;
}

const OPCOES_PERFIL = (Object.keys(LABEL_PERFIL) as Perfil[]).map((p) => ({ value: p, label: LABEL_PERFIL[p] }));
const ATIVIDADES_POR_PAGINA = 50;

function quando(iso: string | null): string {
  return iso ? dataHoraBR(new Date(iso)) : 'Nunca';
}

function tamanhoLegivel(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

/** Pergunta de confirmação dentro da página (no lugar do window.confirm do navegador). */
interface Pergunta {
  titulo: string;
  texto: ReactNode;
  textoConfirmar: string;
  textoAguarde?: string;
  perigo?: boolean;
  acao: () => Promise<unknown>;
}

interface SenhaMostrada {
  titulo: string;
  nome: string;
  login: string;
  senha: string;
}

/** Administração: contas da equipe, endereço do sistema na rede, backups e registro de atividades. */
export function AdminView({ eu, avisar, onDadosSubstituidos }: Props) {
  const [usuarios, setUsuarios] = useState<UsuarioAdmin[] | null>(null);
  const [info, setInfo] = useState<InfoServidor | null>(null);
  const [atividades, setAtividades] = useState<Atividade[] | null>(null);
  const [mostrarAtividades, setMostrarAtividades] = useState(ATIVIDADES_POR_PAGINA);
  const [senha, setSenha] = useState<SenhaMostrada | null>(null);
  const [criando, setCriando] = useState(false);
  const [pergunta, setPergunta] = useState<Pergunta | null>(null);
  const [renomeando, setRenomeando] = useState<UsuarioAdmin | null>(null);
  const entradaBackup = useRef<HTMLInputElement>(null);

  const carregar = useCallback(async () => {
    try {
      const [u, i, a] = await Promise.all([
        api<UsuarioAdmin[]>('GET', '/api/usuarios'),
        api<InfoServidor>('GET', '/api/servidor'),
        api<Atividade[]>('GET', '/api/atividades?limite=500'),
      ]);
      setUsuarios(u);
      setInfo(i);
      setAtividades(a);
    } catch (e) {
      avisar(mensagemDeErro(e, 'Não foi possível carregar a administração.'), 'erro');
    }
  }, [avisar]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function alterar(u: UsuarioAdmin, mudanca: Partial<Pick<UsuarioAdmin, 'nome' | 'perfil' | 'ativo'>>, msg: string) {
    try {
      const novo = await api<UsuarioAdmin>('PUT', `/api/usuarios/${u.id}`, mudanca);
      setUsuarios((l) => l?.map((x) => (x.id === u.id ? novo : x)) ?? null);
      avisar(msg);
      void carregar();
    } catch (e) {
      avisar(mensagemDeErro(e), 'erro');
    }
  }

  function trocarPerfil(u: UsuarioAdmin, perfil: string) {
    if (perfil === u.perfil || !(perfil in LABEL_PERFIL)) return;
    const p = perfil as Perfil;
    setPergunta({
      titulo: 'Mudar o perfil?',
      texto: (
        <>
          <p>
            Mudar <strong>{u.nome}</strong> para <strong>{LABEL_PERFIL[p]}</strong>?
          </p>
          {p === 'ADMIN' && (
            <p className="confirmacao-detalhes">Administradores gerenciam contas, regiões, configurações e backups.</p>
          )}
        </>
      ),
      textoConfirmar: 'Mudar perfil',
      acao: () => alterar(u, { perfil: p }, `${u.nome} agora é ${LABEL_PERFIL[p]}.`),
    });
  }

  function alternarAtivo(u: UsuarioAdmin) {
    setPergunta(
      u.ativo
        ? {
            titulo: 'Desativar a conta?',
            texto: (
              <>
                <p>
                  Desativar a conta de <strong>{u.nome}</strong>?
                </p>
                <p className="confirmacao-detalhes">
                  A pessoa sai do sistema na hora e não consegue mais entrar. O histórico dos registros dela é mantido.
                </p>
              </>
            ),
            textoConfirmar: 'Desativar',
            perigo: true,
            acao: () => alterar(u, { ativo: false }, `Conta de ${u.nome} desativada.`),
          }
        : {
            titulo: 'Reativar a conta?',
            texto: (
              <p>
                Reativar a conta de <strong>{u.nome}</strong>? A pessoa volta a entrar com a senha que já tinha.
              </p>
            ),
            textoConfirmar: 'Reativar',
            acao: () => alterar(u, { ativo: true }, `Conta de ${u.nome} reativada.`),
          },
    );
  }

  function redefinir(u: UsuarioAdmin) {
    setPergunta({
      titulo: 'Gerar nova senha provisória?',
      texto: (
        <>
          <p>
            Gerar uma nova senha provisória para <strong>{u.nome}</strong>?
          </p>
          <p className="confirmacao-detalhes">
            A senha atual deixa de funcionar e a pessoa sai do sistema em todos os computadores.
          </p>
        </>
      ),
      textoConfirmar: 'Gerar nova senha',
      textoAguarde: 'Gerando...',
      perigo: true,
      acao: async () => {
        try {
          const r = await api<{ senhaProvisoria: string }>('POST', `/api/usuarios/${u.id}/senha`);
          setSenha({ titulo: 'Nova senha provisória', nome: u.nome, login: u.login, senha: r.senhaProvisoria });
          void carregar();
        } catch (e) {
          avisar(mensagemDeErro(e), 'erro');
        }
      },
    });
  }

  async function baixarBackup() {
    try {
      await baixarDaApi('/api/backup', 'backup-visitas-cadunico.json');
      avisar('Backup baixado. O arquivo tem dados pessoais: guarde em local seguro.');
      return true;
    } catch (e) {
      avisar(mensagemDeErro(e, 'Não foi possível baixar o backup.'), 'erro');
      return false;
    }
  }

  async function importarBackup(ev: ChangeEvent<HTMLInputElement>) {
    const arquivo = ev.target.files?.[0];
    ev.target.value = ''; // permite escolher o mesmo arquivo de novo
    if (!arquivo) return;
    if (arquivo.size > TAMANHO_MAXIMO_BACKUP) {
      avisar('Arquivo grande demais para ser um backup deste sistema.', 'erro');
      return;
    }
    try {
      const texto = await arquivo.text();
      const lido = lerBackup(texto);
      const de = lido.geradoEm ? ` de ${dataHoraBR(new Date(lido.geradoEm))}` : '';
      setPergunta({
        titulo: `Importar o backup${de}?`,
        texto: (
          <>
            <p>
              O arquivo tem {lido.visitas.length} solicitação(ões) e {lido.regioes.length} região(ões).
            </p>
            <p>
              <strong>Todas</strong> as solicitações, regiões e configurações do servidor serão{' '}
              <strong>substituídas</strong>, para toda a equipe.
            </p>
            <p className="confirmacao-detalhes">Antes de importar, um backup dos dados atuais é baixado por segurança.</p>
          </>
        ),
        textoConfirmar: 'Importar',
        textoAguarde: 'Importando...',
        perigo: true,
        acao: async () => {
          if (!(await baixarBackup())) return;
          try {
            const r = await api<{ visitas: number; regioes: number }>('POST', '/api/backup', JSON.parse(texto));
            avisar(`Backup importado: ${r.visitas} solicitação(ões) e ${r.regioes} região(ões).`);
            onDadosSubstituidos();
            void carregar();
          } catch (e) {
            avisar(mensagemDeErro(e, 'Não foi possível importar o backup.'), 'erro');
          }
        },
      });
    } catch (e) {
      avisar(e instanceof ErroBackup ? e.message : mensagemDeErro(e, 'Não foi possível importar o backup.'), 'erro');
    }
  }

  async function copiar(texto: string, msg: string) {
    try {
      await navigator.clipboard.writeText(texto);
      avisar(msg);
    } catch {
      avisar('Não foi possível copiar. Selecione o texto e copie manualmente.', 'erro');
    }
  }

  const ativos = usuarios?.filter((u) => u.ativo).length ?? 0;

  return (
    <div className="admin">
      <section className="painel-admin">
        <header className="painel-admin-topo">
          <div>
            <h3>
              <Icone nome="pessoas" /> Usuários
            </h3>
            <p className="texto-suave">
              {usuarios ? `${ativos} conta(s) ativa(s) de ${usuarios.length}.` : 'Carregando...'} Cada pessoa da equipe
              tem a sua conta: não compartilhe senhas.
            </p>
          </div>
          <button type="button" className="btn btn-primario" onClick={() => setCriando(true)}>
            <Icone nome="mais" tamanho={16} /> Novo usuário
          </button>
        </header>
        <dl className="legenda-perfis">
          <div>
            <dt>{LABEL_PERFIL.TECNICO}</dt>
            <dd>Cadastra, edita, roteiriza e registra visitas; inclui bairros em regiões; ajusta o próprio entrevistador padrão.</dd>
          </div>
          <div>
            <dt>{LABEL_PERFIL.ADMIN}</dt>
            <dd>Tudo do técnico e também gerencia contas, regiões, configurações gerais e backups.</dd>
          </div>
        </dl>
        {usuarios && (
          <div className="tabela-container">
            <table className="tabela tabela-usuarios">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>Usuário</th>
                  <th>Perfil</th>
                  <th>Situação</th>
                  <th>Último acesso</th>
                  <th aria-label="Ações" />
                </tr>
              </thead>
              <tbody>
                {usuarios.map((u) => {
                  const souEu = u.id === eu.id;
                  return (
                    <tr key={u.id} className={u.ativo ? '' : 'usuario-inativo'}>
                      <td>
                        <strong>{u.nome}</strong>
                        {souEu && <span className="chip chip-voce">você</span>}
                      </td>
                      <td className="celula-login">{u.login}</td>
                      <td className="celula-perfil">
                        {souEu ? (
                          LABEL_PERFIL[u.perfil]
                        ) : (
                          <Select
                            compacto
                            value={u.perfil}
                            opcoes={OPCOES_PERFIL}
                            onChange={(p) => trocarPerfil(u, p)}
                            aria-label={`Perfil de ${u.nome}`}
                          />
                        )}
                      </td>
                      <td>
                        {!u.ativo ? (
                          <span className="pill pill-inativo">Desativada</span>
                        ) : u.trocarSenha ? (
                          <span className="pill pill-provisoria" title="Ainda não entrou para criar a própria senha">
                            Senha provisória
                          </span>
                        ) : (
                          <span className="pill pill-ativo">Ativa</span>
                        )}
                      </td>
                      <td className="texto-suave">{quando(u.ultimoAcesso)}</td>
                      <td>
                        <div className="acoes-usuario">
                          <button type="button" className="btn btn-pequeno" onClick={() => setRenomeando(u)}>
                            Editar nome
                          </button>
                          {!souEu && (
                            <>
                              <button type="button" className="btn btn-pequeno" onClick={() => redefinir(u)} disabled={!u.ativo}>
                                <Icone nome="cadeado" tamanho={14} /> Nova senha
                              </button>
                              <button
                                type="button"
                                className={`btn btn-pequeno${u.ativo ? ' btn-perigo' : ''}`}
                                onClick={() => alternarAtivo(u)}
                              >
                                {u.ativo ? 'Desativar' : 'Reativar'}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="painel-admin">
        <h3>
          <Icone nome="rota" /> Acesso pela rede do Cadastro Único
        </h3>
        <p>
          A equipe abre o sistema no navegador, em qualquer computador ligado à rede do Cadastro Único, por um destes endereços
          (o primeiro usa o nome do computador servidor e continua valendo se o IP mudar):
        </p>
        {info ? (
          <ul className="lista-enderecos">
            {info.enderecos.map((e) => (
              <li key={e}>
                <code>{e}</code>
                <button type="button" className="btn-copiar" onClick={() => void copiar(e, 'Endereço copiado.')} title="Copiar">
                  <Icone nome="copiar" tamanho={16} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="texto-suave">Carregando...</p>
        )}
        <div className="botoes-backup">
          <a className="btn btn-pequeno" href="/api/atalho" download>
            <Icone nome="download" tamanho={16} /> Baixar atalho para a área de trabalho
          </a>
        </div>
        <p className="dica-campo">
          O atalho abre o sistema com um clique. Copie o arquivo para a área de trabalho de cada computador da equipe. Por
          segurança, o sistema funciona somente dentro da rede do Cadastro Único: os dados das famílias não ficam expostos na
          internet.
        </p>
      </section>

      <section className="painel-admin">
        <h3>
          <Icone nome="download" /> Backup
        </h3>
        <p>
          O servidor faz <strong>uma cópia automática por dia</strong> do banco de dados e guarda as 30 mais recentes
          {info && (
            <>
              {' '}
              na pasta <code>{info.pastaDados}</code>
            </>
          )}
          . Copie essa pasta de tempos em tempos para outro lugar (pen drive ou pasta da rede): se o disco do servidor
          estragar, as cópias de lá se perdem junto.
        </p>
        {info && info.backupsAutomaticos.length > 0 ? (
          <p className="status-backup">
            Última cópia automática: <strong>{quando(info.backupsAutomaticos[0].criadoEm)}</strong> (
            {tamanhoLegivel(info.backupsAutomaticos[0].tamanho)}) · {info.backupsAutomaticos.length} cópia(s) guardada(s)
          </p>
        ) : (
          info && <p className="status-backup atrasado">Ainda não há cópia automática (a primeira é feita ao ligar o servidor).</p>
        )}
        <div className="botoes-backup">
          <button type="button" className="btn btn-pequeno btn-primario" onClick={() => void baixarBackup()}>
            <Icone nome="download" tamanho={16} /> Baixar backup agora
          </button>
          <button type="button" className="btn btn-pequeno" onClick={() => entradaBackup.current?.click()}>
            <Icone nome="upload" tamanho={16} /> Importar backup
          </button>
        </div>
        <p className="dica-campo">
          O backup em arquivo serve também para trazer os dados de um navegador da versão antiga (botão "Baixar backup
          deles"). Importar substitui tudo o que está no servidor. O arquivo tem dados pessoais (CPF, endereço, telefone):
          não envie por e-mail ou aplicativos de mensagem.
        </p>
        <input
          ref={entradaBackup}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => void importarBackup(e)}
          aria-label="Arquivo de backup"
        />
      </section>

      <BaseCecad avisar={avisar} onAlterada={() => void carregar()} onFilaAtualizada={onDadosSubstituidos} />

      <section className="painel-admin">
        <header className="painel-admin-topo">
          <h3>
            <Icone nome="relogio" /> Atividades recentes
          </h3>
          <button type="button" className="btn btn-pequeno" onClick={() => void carregar()}>
            <Icone nome="restaurar" tamanho={14} /> Atualizar
          </button>
        </header>
        {atividades && atividades.length === 0 && <p className="texto-suave">Nenhuma atividade registrada.</p>}
        {atividades && atividades.length > 0 && (
          <>
            <div className="tabela-container">
              <table className="tabela tabela-atividades">
                <thead>
                  <tr>
                    <th>Quando</th>
                    <th>Quem</th>
                    <th>O quê</th>
                    <th>Detalhe</th>
                  </tr>
                </thead>
                <tbody>
                  {atividades.slice(0, mostrarAtividades).map((a) => (
                    <tr key={a.id}>
                      <td className="texto-suave">{quando(a.quando)}</td>
                      <td>{a.usuario}</td>
                      <td>{a.acao}</td>
                      <td>{a.detalhe}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {atividades.length > mostrarAtividades && (
              <button
                type="button"
                className="btn btn-pequeno mostrar-mais"
                onClick={() => setMostrarAtividades((n) => n + ATIVIDADES_POR_PAGINA)}
              >
                Mostrar mais
              </button>
            )}
          </>
        )}
      </section>

      {pergunta && (
        <Confirmacao
          titulo={pergunta.titulo}
          textoConfirmar={pergunta.textoConfirmar}
          textoAguarde={pergunta.textoAguarde}
          perigo={pergunta.perigo}
          onConfirmar={async () => {
            await pergunta.acao();
            setPergunta(null);
          }}
          onCancelar={() => setPergunta(null)}
        >
          {pergunta.texto}
        </Confirmacao>
      )}

      {renomeando && (
        <EditarNome
          usuario={renomeando}
          onFechar={() => setRenomeando(null)}
          onSalvar={async (nome) => {
            await alterar(renomeando, { nome }, 'Nome atualizado.');
            setRenomeando(null);
          }}
        />
      )}

      {criando && (
        <NovoUsuario
          avisar={avisar}
          onFechar={() => setCriando(false)}
          onCriado={(r) => {
            setCriando(false);
            setSenha({ titulo: 'Usuário criado', nome: r.usuario.nome, login: r.usuario.login, senha: r.senhaProvisoria });
            void carregar();
          }}
        />
      )}

      {senha && (
        <Modal
          titulo={senha.titulo}
          onFechar={() => setSenha(null)}
          rodape={
            <button type="button" className="btn btn-primario" onClick={() => setSenha(null)}>
              Já anotei
            </button>
          }
        >
          <p>
            Entregue estes dados pessoalmente a <strong>{senha.nome}</strong>. A senha provisória{' '}
            <strong>não será mostrada de novo</strong>; no primeiro acesso, a pessoa cria a própria senha.
          </p>
          <dl className="caixa-senha">
            <div>
              <dt>Usuário</dt>
              <dd>
                <code>{senha.login}</code>
              </dd>
            </div>
            <div>
              <dt>Senha provisória</dt>
              <dd>
                <code>{senha.senha}</code>
                <button
                  type="button"
                  className="btn-copiar"
                  onClick={() => void copiar(senha.senha, 'Senha copiada.')}
                  title="Copiar senha"
                >
                  <Icone nome="copiar" tamanho={16} />
                </button>
              </dd>
            </div>
            {info && (
              <div>
                <dt>Endereço</dt>
                <dd>
                  <code>{info.enderecos[0]}</code>
                </dd>
              </div>
            )}
          </dl>
        </Modal>
      )}
    </div>
  );
}

/** Nome completo de uma conta (no lugar do window.prompt do navegador). */
function EditarNome({
  usuario,
  onFechar,
  onSalvar,
}: {
  usuario: UsuarioAdmin;
  onFechar: () => void;
  onSalvar: (nome: string) => Promise<void>;
}) {
  const [nome, setNome] = useState(usuario.nome);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  async function salvar(ev: FormEvent) {
    ev.preventDefault();
    const limpo = nome.trim().replace(/\s+/g, ' ');
    if (limpo.length < 3) return setErro('Informe o nome completo.');
    if (limpo === usuario.nome) return onFechar();
    setSalvando(true);
    try {
      await onSalvar(limpo);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Modal titulo="Editar nome" subtitulo={`Usuário: ${usuario.login}`} largura="pequena" onFechar={onFechar}>
      <form className="form-visita form-novo-usuario" onSubmit={salvar} noValidate>
        <label className="campo">
          <span>Nome completo *</span>
          <input value={nome} autoFocus maxLength={120} onChange={(e) => setNome(digitado(e))} />
        </label>
        {erro && (
          <p className="msg-erro" role="alert">
            {erro}
          </p>
        )}
        <div className="acoes-entrada">
          <button type="button" className="btn" onClick={onFechar} disabled={salvando}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primario" disabled={salvando}>
            <Icone nome="check" tamanho={16} /> {salvando ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function NovoUsuario({
  avisar,
  onFechar,
  onCriado,
}: {
  avisar: Avisar;
  onFechar: () => void;
  onCriado: (r: UsuarioCriado) => void;
}) {
  const [nome, setNome] = useState('');
  const [login, setLogin] = useState('');
  const [perfil, setPerfil] = useState<Perfil>('TECNICO');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  /** Sugere o usuário a partir do nome: "Maria da Silva" vira "maria.silva". */
  function sugerirLogin(n: string): string {
    const partes = n
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z\s]/g, '')
      .split(/\s+/)
      .filter((p) => p && !['da', 'de', 'do', 'das', 'dos', 'e'].includes(p));
    if (partes.length === 0) return '';
    return (partes.length > 1 ? `${partes[0]}.${partes[partes.length - 1]}` : partes[0]).slice(0, 40);
  }

  const [loginEditado, setLoginEditado] = useState(false);

  async function criar(ev: FormEvent) {
    ev.preventDefault();
    if (nome.trim().length < 3) return setErro('Informe o nome completo.');
    if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(login)) {
      return setErro('Usuário: de 3 a 40 caracteres, só letras minúsculas sem acento, números, ponto, hífen ou sublinhado.');
    }
    setEnviando(true);
    setErro('');
    try {
      const r = await api<UsuarioCriado>('POST', '/api/usuarios', { nome: nome.trim(), login, perfil });
      avisar(`Conta de ${r.usuario.nome} criada.`);
      onCriado(r);
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Modal
      titulo="Novo usuário"
      subtitulo="O sistema gera uma senha provisória, que a pessoa troca no primeiro acesso."
      onFechar={onFechar}
    >
      <form className="form-visita form-novo-usuario" onSubmit={criar} noValidate>
        <label className="campo">
          <span>Nome completo *</span>
          <input
            value={nome}
            autoFocus
            maxLength={120}
            onChange={(e) => {
              const novo = digitado(e);
              setNome(novo);
              if (!loginEditado) setLogin(sugerirLogin(novo));
            }}
          />
        </label>
        <label className="campo">
          <span>Usuário (para entrar) *</span>
          <input
            value={login}
            maxLength={40}
            autoCapitalize="none"
            spellCheck={false}
            onChange={(e) => {
              setLoginEditado(true);
              setLogin(e.target.value.toLowerCase().replace(/\s/g, ''));
            }}
          />
        </label>
        <div className="campo">
          <span>Perfil *</span>
          <Select value={perfil} opcoes={OPCOES_PERFIL} onChange={(p) => setPerfil(p as Perfil)} aria-label="Perfil" />
        </div>
        {erro && (
          <p className="msg-erro" role="alert">
            {erro}
          </p>
        )}
        <div className="acoes-entrada">
          <button type="button" className="btn" onClick={onFechar}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primario" disabled={enviando}>
            <Icone nome="check" tamanho={16} /> {enviando ? 'Criando...' : 'Criar usuário'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
