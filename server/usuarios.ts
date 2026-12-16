import type { Atividade, Eu, Perfil, UsuarioAdmin, UsuarioCriado } from '../src/api/tipos';
import type { Entrevistador } from '../src/types';
import { ENTREVISTADOR_VAZIO } from '../src/utils/formularioCampo';
import type { Banco } from './banco';
import { transacao } from './banco';
import { ErroHttp } from './http';
import { gerarHash, gerarSenhaProvisoria, gerarToken, hashToken, problemaNovaSenha, conferirSenha } from './seguranca';

export interface LinhaUsuario {
  id: number;
  login: string;
  nome: string;
  perfil: Perfil;
  senha_hash: string;
  trocar_senha: number;
  ativo: number;
  entrevistador: string;
  criado_em: string;
  ultimo_acesso: string | null;
}

/** Sessão expira após 12 h sem uso e, em qualquer caso, após 7 dias. */
export const SESSAO_OCIOSA_MS = 12 * 60 * 60 * 1000;
export const SESSAO_MAXIMA_MS = 7 * 24 * 60 * 60 * 1000;
const ATUALIZAR_USO_MS = 5 * 60 * 1000;

const agoraIso = () => new Date().toISOString();

function lerEntrevistador(json: string): Entrevistador {
  try {
    const e = JSON.parse(json) as Partial<Entrevistador>;
    return { ...ENTREVISTADOR_VAZIO, ...e };
  } catch {
    return { ...ENTREVISTADOR_VAZIO };
  }
}

export function paraEu(u: LinhaUsuario): Eu {
  return {
    id: u.id,
    login: u.login,
    nome: u.nome,
    perfil: u.perfil,
    trocarSenha: u.trocar_senha === 1,
    entrevistador: lerEntrevistador(u.entrevistador),
  };
}

function paraAdmin(u: LinhaUsuario): UsuarioAdmin {
  return {
    id: u.id,
    login: u.login,
    nome: u.nome,
    perfil: u.perfil,
    ativo: u.ativo === 1,
    trocarSenha: u.trocar_senha === 1,
    criadoEm: u.criado_em,
    ultimoAcesso: u.ultimo_acesso,
  };
}

export function buscarPorLogin(db: Banco, login: string): LinhaUsuario | undefined {
  return db.prepare('SELECT * FROM usuarios WHERE login = ?').get(login) as LinhaUsuario | undefined;
}

function buscarPorId(db: Banco, id: number): LinhaUsuario {
  const u = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(id) as LinhaUsuario | undefined;
  if (!u) throw new ErroHttp(404, 'Usuário não encontrado.');
  return u;
}

export function registrarAtividade(db: Banco, usuario: LinhaUsuario | null, acao: string, detalhe = '') {
  db.prepare('INSERT INTO atividades (quando, usuario_id, usuario_nome, acao, detalhe) VALUES (?, ?, ?, ?, ?)').run(
    agoraIso(),
    usuario?.id ?? null,
    usuario?.nome ?? 'Sistema',
    acao,
    detalhe.slice(0, 300),
  );
}

export function listarAtividades(db: Banco, limite = 300): Atividade[] {
  const linhas = db
    .prepare('SELECT id, quando, usuario_nome, acao, detalhe FROM atividades ORDER BY id DESC LIMIT ?')
    .all(Math.min(Math.max(1, limite), 1000)) as { id: number; quando: string; usuario_nome: string; acao: string; detalhe: string }[];
  return linhas.map((l) => ({ id: l.id, quando: l.quando, usuario: l.usuario_nome, acao: l.acao, detalhe: l.detalhe }));
}

// ---------- Sessões ----------

export function criarSessao(db: Banco, usuarioId: number): string {
  const token = gerarToken();
  const agora = agoraIso();
  db.prepare('INSERT INTO sessoes (token_hash, usuario_id, criada_em, usada_em) VALUES (?, ?, ?, ?)').run(
    hashToken(token),
    usuarioId,
    agora,
    agora,
  );
  db.prepare('UPDATE usuarios SET ultimo_acesso = ? WHERE id = ?').run(agora, usuarioId);
  return token;
}

/** Usuário dono do token, se a sessão for válida e a conta estiver ativa. */
export function lerSessao(db: Banco, token: string | undefined): LinhaUsuario | null {
  if (!token || token.length > 200) return null;
  const h = hashToken(token);
  const s = db.prepare('SELECT usuario_id, criada_em, usada_em FROM sessoes WHERE token_hash = ?').get(h) as
    | { usuario_id: number; criada_em: string; usada_em: string }
    | undefined;
  if (!s) return null;
  const agora = Date.now();
  if (agora - Date.parse(s.usada_em) > SESSAO_OCIOSA_MS || agora - Date.parse(s.criada_em) > SESSAO_MAXIMA_MS) {
    db.prepare('DELETE FROM sessoes WHERE token_hash = ?').run(h);
    return null;
  }
  const u = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(s.usuario_id) as LinhaUsuario | undefined;
  if (!u || u.ativo !== 1) return null;
  if (agora - Date.parse(s.usada_em) > ATUALIZAR_USO_MS) {
    const iso = new Date(agora).toISOString();
    db.prepare('UPDATE sessoes SET usada_em = ? WHERE token_hash = ?').run(iso, h);
    db.prepare('UPDATE usuarios SET ultimo_acesso = ? WHERE id = ?').run(iso, u.id);
  }
  return u;
}

export function encerrarSessao(db: Banco, token: string) {
  db.prepare('DELETE FROM sessoes WHERE token_hash = ?').run(hashToken(token));
}

function encerrarSessoesDoUsuario(db: Banco, usuarioId: number, excetoToken?: string) {
  if (excetoToken) {
    db.prepare('DELETE FROM sessoes WHERE usuario_id = ? AND token_hash <> ?').run(usuarioId, hashToken(excetoToken));
  } else {
    db.prepare('DELETE FROM sessoes WHERE usuario_id = ?').run(usuarioId);
  }
}

export function limparSessoesVencidas(db: Banco) {
  const ociosa = new Date(Date.now() - SESSAO_OCIOSA_MS).toISOString();
  const maxima = new Date(Date.now() - SESSAO_MAXIMA_MS).toISOString();
  db.prepare('DELETE FROM sessoes WHERE usada_em < ? OR criada_em < ?').run(ociosa, maxima);
}

// ---------- Administração de usuários ----------

const LOGIN_VALIDO = /^[a-z0-9][a-z0-9._-]{2,39}$/;

function texto(valor: unknown, campo: string, min: number, max: number): string {
  if (typeof valor !== 'string') throw new ErroHttp(400, `Informe ${campo}.`);
  const limpo = valor.trim().replace(/\s+/g, ' ');
  if (limpo.length < min) throw new ErroHttp(400, `Informe ${campo}.`);
  if (limpo.length > max) throw new ErroHttp(400, `${campo[0].toUpperCase()}${campo.slice(1)} é longo demais.`);
  return limpo;
}

function perfilValido(valor: unknown): Perfil {
  if (valor !== 'ADMIN' && valor !== 'TECNICO') throw new ErroHttp(400, 'Perfil inválido.');
  return valor;
}

export function listarUsuarios(db: Banco): UsuarioAdmin[] {
  return (db.prepare('SELECT * FROM usuarios ORDER BY ativo DESC, nome COLLATE NOCASE').all() as unknown as LinhaUsuario[]).map(
    paraAdmin,
  );
}

/** Cria uma conta com senha provisória (a pessoa troca no primeiro acesso). */
export async function criarUsuario(
  db: Banco,
  autor: LinhaUsuario | null,
  dados: { login?: unknown; nome?: unknown; perfil?: unknown },
): Promise<UsuarioCriado> {
  const login = texto(dados.login, 'o nome de usuário', 3, 40).toLowerCase();
  if (!LOGIN_VALIDO.test(login)) {
    throw new ErroHttp(400, 'Nome de usuário: use de 3 a 40 letras minúsculas, números, ponto, hífen ou sublinhado, sem espaços ou acentos.');
  }
  const nome = texto(dados.nome, 'o nome completo', 3, 120);
  const perfil = perfilValido(dados.perfil);
  if (buscarPorLogin(db, login)) throw new ErroHttp(409, 'Já existe um usuário com esse nome de usuário.', 'LOGIN_EXISTE');
  const senhaProvisoria = gerarSenhaProvisoria();
  const hash = await gerarHash(senhaProvisoria);
  const id = transacao(db, () => {
    const r = db
      .prepare('INSERT INTO usuarios (login, nome, perfil, senha_hash, trocar_senha, criado_em) VALUES (?, ?, ?, ?, 1, ?)')
      .run(login, nome, perfil, hash, agoraIso());
    registrarAtividade(db, autor, 'Criou usuário', `${nome} (${login})`);
    return Number(r.lastInsertRowid);
  });
  return { usuario: paraAdmin(buscarPorId(db, id)), senhaProvisoria };
}

function contarAdminsAtivos(db: Banco): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM usuarios WHERE perfil = 'ADMIN' AND ativo = 1").get() as { n: number }).n;
}

export function alterarUsuario(
  db: Banco,
  autor: LinhaUsuario,
  id: number,
  dados: { nome?: unknown; perfil?: unknown; ativo?: unknown },
): UsuarioAdmin {
  return transacao(db, () => {
    const u = buscarPorId(db, id);
    const nome = dados.nome === undefined ? u.nome : texto(dados.nome, 'o nome completo', 3, 120);
    const perfil = dados.perfil === undefined ? u.perfil : perfilValido(dados.perfil);
    if (dados.ativo !== undefined && typeof dados.ativo !== 'boolean') throw new ErroHttp(400, 'Situação inválida.');
    const ativo = dados.ativo === undefined ? u.ativo === 1 : (dados.ativo as boolean);
    if (u.id === autor.id && (perfil !== u.perfil || !ativo)) {
      throw new ErroHttp(400, 'Você não pode desativar a sua própria conta nem mudar o seu próprio perfil.');
    }
    const deixaDeSerAdmin = u.perfil === 'ADMIN' && u.ativo === 1 && (perfil !== 'ADMIN' || !ativo);
    if (deixaDeSerAdmin && contarAdminsAtivos(db) <= 1) {
      throw new ErroHttp(400, 'É preciso ter pelo menos um administrador ativo.');
    }
    db.prepare('UPDATE usuarios SET nome = ?, perfil = ?, ativo = ? WHERE id = ?').run(nome, perfil, ativo ? 1 : 0, id);
    if (!ativo) encerrarSessoesDoUsuario(db, id);
    const mudancas = [
      nome !== u.nome ? 'nome' : '',
      perfil !== u.perfil ? `perfil ${perfil === 'ADMIN' ? 'administrador' : 'técnico'}` : '',
      ativo !== (u.ativo === 1) ? (ativo ? 'reativado' : 'desativado') : '',
    ].filter(Boolean);
    if (mudancas.length) registrarAtividade(db, autor, 'Alterou usuário', `${nome} (${u.login}): ${mudancas.join(', ')}`);
    return paraAdmin(buscarPorId(db, id));
  });
}

/** Gera nova senha provisória e encerra as sessões abertas da pessoa. */
export async function redefinirSenha(db: Banco, autor: LinhaUsuario | null, id: number): Promise<string> {
  const u = buscarPorId(db, id);
  const senha = gerarSenhaProvisoria();
  const hash = await gerarHash(senha);
  transacao(db, () => {
    db.prepare('UPDATE usuarios SET senha_hash = ?, trocar_senha = 1 WHERE id = ?').run(hash, id);
    encerrarSessoesDoUsuario(db, id);
    registrarAtividade(db, autor, 'Redefiniu a senha', `${u.nome} (${u.login})`);
  });
  return senha;
}

// ---------- A própria conta ----------

export async function trocarSenha(
  db: Banco,
  u: LinhaUsuario,
  tokenAtual: string,
  dados: { senhaAtual?: unknown; novaSenha?: unknown },
) {
  if (typeof dados.senhaAtual !== 'string' || typeof dados.novaSenha !== 'string') throw new ErroHttp(400, 'Informe as senhas.');
  if (!(await conferirSenha(dados.senhaAtual, u.senha_hash))) {
    throw new ErroHttp(400, 'A senha atual está incorreta.', 'SENHA_ATUAL');
  }
  const problema = problemaNovaSenha(dados.novaSenha, u.login);
  if (problema) throw new ErroHttp(400, problema);
  if (dados.novaSenha === dados.senhaAtual) throw new ErroHttp(400, 'A nova senha precisa ser diferente da atual.');
  const hash = await gerarHash(dados.novaSenha);
  transacao(db, () => {
    db.prepare('UPDATE usuarios SET senha_hash = ?, trocar_senha = 0 WHERE id = ?').run(hash, u.id);
    encerrarSessoesDoUsuario(db, u.id, tokenAtual);
    registrarAtividade(db, u, 'Trocou a própria senha');
  });
}

export function salvarEntrevistador(db: Banco, u: LinhaUsuario, valor: unknown): Entrevistador {
  if (typeof valor !== 'object' || valor === null) throw new ErroHttp(400, 'Dados do entrevistador inválidos.');
  const v = valor as Record<string, unknown>;
  const campo = (k: keyof Entrevistador) => {
    const x = v[k];
    if (x === undefined) return '';
    if (typeof x !== 'string' || x.length > 200) throw new ErroHttp(400, 'Dados do entrevistador inválidos.');
    return x.trim();
  };
  const e: Entrevistador = {
    nome: campo('nome'),
    cpf: campo('cpf').replace(/\D/g, '').slice(0, 11),
    unidade: campo('unidade'),
    telefone: campo('telefone').replace(/\D/g, '').slice(0, 11),
    email: campo('email'),
  };
  db.prepare('UPDATE usuarios SET entrevistador = ? WHERE id = ?').run(JSON.stringify(e), u.id);
  return e;
}
