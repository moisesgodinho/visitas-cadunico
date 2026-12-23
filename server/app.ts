import type { IncomingMessage, ServerResponse } from 'node:http';
import { hostname, networkInterfaces } from 'node:os';
import type { InfoServidor } from '../src/api/tipos';
import { CABECALHO_API } from '../src/api/tipos';
import { listarBackups } from './backupAutomatico';
import type { Banco } from './banco';
import {
  carregarCecad,
  consultarCecad,
  filaNoCecad,
  lerSituacaoCecad,
  listarBairrosCecad,
  listarRuasCecad,
  removerCecad,
} from './cecad';
import {
  atualizarVisitas,
  criarVisita,
  dadosIniciais,
  excluirVisita,
  exportarBackup,
  importarBackup,
  incluirBairro,
  lerConfig,
  salvarConfig,
  salvarRegioes,
  sincronizar,
} from './dados';
import {
  cabecalhosSeguranca,
  enviarJson,
  ErroHttp,
  lerCookies,
  lerJson,
  LIMITE_CORPO_BACKUP,
  LIMITE_CORPO_CECAD,
  montarCookie,
  semConteudo,
  servirSite,
} from './http';
import { conferirSenha, LimiteTentativas, obterHashFalso } from './seguranca';
import type { LinhaUsuario } from './usuarios';
import {
  alterarUsuario,
  buscarPorLogin,
  criarSessao,
  criarUsuario,
  encerrarSessao,
  lerSessao,
  listarAtividades,
  listarUsuarios,
  paraEu,
  redefinirSenha,
  registrarAtividade,
  salvarEntrevistador,
  SESSAO_MAXIMA_MS,
  trocarSenha,
} from './usuarios';

export const COOKIE_SESSAO = 'visitas_sessao';

export interface OpcoesApp {
  banco: Banco;
  /** Pasta com o site compilado (dist); null em desenvolvimento (o Vite entrega o site). */
  pastaSite: string | null;
  pastaDados: string;
  pastaBackups: string;
  porta: number;
  versaoApp: string;
}

interface Contexto {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  params: string[];
  usuario: LinhaUsuario;
  token: string;
}

type Manipulador = (c: Contexto) => Promise<void> | void;

interface Rota {
  metodo: string;
  padrao: RegExp;
  acesso: 'logado' | 'admin';
  /** Permitida mesmo com senha provisória pendente de troca. */
  semTrocarSenha?: boolean;
  fn: Manipulador;
}

/** Endereços pelos quais o sistema pode ser aberto na rede local. */
export function enderecosNaRede(porta: number): string[] {
  const ips = Object.values(networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i!.address);
  return [`http://${hostname()}:${porta}/`, ...ips.map((ip) => `http://${ip}:${porta}/`)];
}

export function criarApp(op: OpcoesApp) {
  const db = op.banco;
  // 5 erros seguidos bloqueiam por 5 min (por endereço e usuário); 20 por endereço bloqueiam por 15 min.
  const limitePorUsuario = new LimiteTentativas(5, 15 * 60 * 1000, 5 * 60 * 1000);
  const limitePorEndereco = new LimiteTentativas(20, 15 * 60 * 1000, 15 * 60 * 1000);

  const rotas: Rota[] = [];
  const rota = (metodo: string, caminho: string, acesso: Rota['acesso'], fn: Manipulador, semTrocarSenha = false) =>
    rotas.push({ metodo, padrao: new RegExp(`^${caminho}$`), acesso, fn, semTrocarSenha });

  // ---------- A própria conta ----------
  rota('GET', '/api/eu', 'logado', ({ res, usuario }) => enviarJson(res, 200, paraEu(usuario)), true);
  rota(
    'POST',
    '/api/eu/senha',
    'logado',
    async ({ req, res, usuario, token }) => {
      await trocarSenha(db, usuario, token, (await lerJson(req)) as Record<string, unknown>);
      enviarJson(res, 200, paraEu(buscarPorLogin(db, usuario.login)!));
    },
    true,
  );
  rota('PUT', '/api/eu/entrevistador', 'logado', async ({ req, res, usuario }) => {
    const corpo = (await lerJson(req)) as { entrevistador?: unknown };
    enviarJson(res, 200, salvarEntrevistador(db, usuario, corpo?.entrevistador));
  });
  rota(
    'POST',
    '/api/sair',
    'logado',
    ({ req, res, token, usuario }) => {
      encerrarSessao(db, token);
      registrarAtividade(db, usuario, 'Saiu do sistema');
      res.setHeader('Set-Cookie', montarCookie(req, COOKIE_SESSAO, '', 0));
      semConteudo(res);
    },
    true,
  );

  // ---------- Dados da fila ----------
  rota('GET', '/api/dados', 'logado', ({ res }) => enviarJson(res, 200, dadosIniciais(db)));
  rota('GET', '/api/sincronizar', 'logado', ({ res, url }) => {
    const desde = Number(url.searchParams.get('desde'));
    if (!Number.isInteger(desde) || desde < 0) throw new ErroHttp(400, 'Parâmetro inválido.');
    enviarJson(res, 200, sincronizar(db, desde));
  });
  rota('POST', '/api/visitas', 'logado', async ({ req, res, usuario }) => {
    const corpo = (await lerJson(req)) as { dados?: unknown };
    enviarJson(res, 201, criarVisita(db, usuario, corpo?.dados));
  });
  rota('PUT', '/api/visitas', 'logado', async ({ req, res, usuario }) => {
    const corpo = (await lerJson(req)) as { itens?: unknown };
    enviarJson(res, 200, atualizarVisitas(db, usuario, corpo?.itens));
  });
  rota('DELETE', '/api/visitas/([\\w-]{1,80})', 'logado', ({ res, url, params, usuario }) => {
    const versao = Number(url.searchParams.get('versao'));
    if (!Number.isInteger(versao)) throw new ErroHttp(400, 'Parâmetro inválido.');
    excluirVisita(db, usuario, params[0], versao);
    semConteudo(res);
  });
  rota('POST', '/api/regioes/bairro', 'logado', async ({ req, res, usuario }) => {
    enviarJson(res, 200, incluirBairro(db, usuario, (await lerJson(req)) as Record<string, unknown>));
  });
  rota('PUT', '/api/regioes', 'admin', async ({ req, res, usuario }) => {
    enviarJson(res, 200, salvarRegioes(db, usuario, (await lerJson(req)) as Record<string, unknown>));
  });
  rota('PUT', '/api/config', 'admin', async ({ req, res, usuario }) => {
    enviarJson(res, 200, salvarConfig(db, usuario, (await lerJson(req)) as Record<string, unknown>));
  });
  rota('GET', '/api/config', 'logado', ({ res }) => enviarJson(res, 200, lerConfig(db)));

  // ---------- Base do CECAD (pré-preenchimento pelo CPF) ----------
  rota('GET', '/api/cecad', 'logado', ({ res }) => enviarJson(res, 200, lerSituacaoCecad(db)));
  rota('GET', '/api/cecad/bairros', 'logado', ({ res }) => enviarJson(res, 200, listarBairrosCecad(db)));
  rota('GET', '/api/cecad/ruas', 'logado', ({ res }) => enviarJson(res, 200, listarRuasCecad(db)));
  rota('GET', '/api/cecad/fila', 'logado', ({ res }) => enviarJson(res, 200, filaNoCecad(db)));
  rota('GET', '/api/cecad/(\\d{11})', 'logado', ({ res, params }) => enviarJson(res, 200, consultarCecad(db, params[0])));
  rota('PUT', '/api/cecad', 'admin', async ({ req, res, usuario }) => {
    enviarJson(res, 200, carregarCecad(db, usuario, await lerJson(req, LIMITE_CORPO_CECAD)));
  });
  rota('DELETE', '/api/cecad', 'admin', ({ res, usuario }) => {
    removerCecad(db, usuario);
    semConteudo(res);
  });

  // ---------- Administração ----------
  rota('GET', '/api/usuarios', 'admin', ({ res }) => enviarJson(res, 200, listarUsuarios(db)));
  rota('POST', '/api/usuarios', 'admin', async ({ req, res, usuario }) => {
    enviarJson(res, 201, await criarUsuario(db, usuario, (await lerJson(req)) as Record<string, unknown>));
  });
  rota('PUT', '/api/usuarios/(\\d{1,9})', 'admin', async ({ req, res, params, usuario }) => {
    enviarJson(res, 200, alterarUsuario(db, usuario, Number(params[0]), (await lerJson(req)) as Record<string, unknown>));
  });
  rota('POST', '/api/usuarios/(\\d{1,9})/senha', 'admin', async ({ res, params, usuario }) => {
    enviarJson(res, 200, { senhaProvisoria: await redefinirSenha(db, usuario, Number(params[0])) });
  });
  rota('GET', '/api/atividades', 'admin', ({ res, url }) =>
    enviarJson(res, 200, listarAtividades(db, Number(url.searchParams.get('limite')) || 300)),
  );
  rota('GET', '/api/servidor', 'admin', ({ res }) => {
    const info: InfoServidor = {
      enderecos: enderecosNaRede(op.porta),
      backupsAutomaticos: listarBackups(op.pastaBackups),
      pastaDados: op.pastaDados,
    };
    enviarJson(res, 200, info);
  });
  rota('GET', '/api/backup', 'admin', ({ res, usuario }) => {
    const texto = JSON.stringify(exportarBackup(db, op.versaoApp), null, 2);
    registrarAtividade(db, usuario, 'Baixou backup');
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    const nome = `backup-visitas-cadunico_${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}.json`;
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${nome}"`,
      'Cache-Control': 'no-store',
    });
    res.end(texto);
  });
  rota('POST', '/api/backup', 'admin', async ({ req, res, usuario }) => {
    const corpo = await lerJson(req, LIMITE_CORPO_BACKUP);
    enviarJson(res, 200, importarBackup(db, usuario, JSON.stringify(corpo)));
  });
  // Atalho de área de trabalho (.url) que abre o sistema neste servidor.
  rota('GET', '/api/atalho', 'logado', ({ res }) => {
    const texto = `[InternetShortcut]\r\nURL=http://${hostname()}:${op.porta}/\r\n`;
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': 'attachment; filename="Visitas CadUnico.url"',
      'Cache-Control': 'no-store',
    });
    res.end(texto);
  });

  async function entrar(req: IncomingMessage, res: ServerResponse) {
    const corpo = (await lerJson(req)) as { login?: unknown; senha?: unknown };
    if (typeof corpo?.login !== 'string' || typeof corpo.senha !== 'string' || corpo.login.length > 100 || corpo.senha.length > 200) {
      throw new ErroHttp(400, 'Informe usuário e senha.');
    }
    const login = corpo.login.trim().toLowerCase();
    const endereco = req.socket.remoteAddress ?? '?';
    const chave = `${endereco}|${login}`;
    const espera = Math.max(limitePorUsuario.bloqueado(chave), limitePorEndereco.bloqueado(endereco));
    if (espera > 0) {
      throw new ErroHttp(429, `Muitas tentativas sem sucesso. Aguarde ${Math.ceil(espera / 60000)} minuto(s) e tente de novo.`);
    }
    const u = buscarPorLogin(db, login);
    // Mesmo sem usuário, confere um hash para a resposta levar o mesmo tempo.
    const ok = await conferirSenha(corpo.senha, u?.senha_hash ?? (await obterHashFalso()));
    if (!u || !ok || u.ativo !== 1) {
      limitePorUsuario.registrarFalha(chave);
      limitePorEndereco.registrarFalha(endereco);
      throw new ErroHttp(401, 'Usuário ou senha incorretos (ou conta desativada).', 'LOGIN_INVALIDO');
    }
    limitePorUsuario.limpar(chave);
    const token = criarSessao(db, u.id);
    registrarAtividade(db, u, 'Entrou no sistema');
    res.setHeader('Set-Cookie', montarCookie(req, COOKIE_SESSAO, token, Math.floor(SESSAO_MAXIMA_MS / 1000)));
    enviarJson(res, 200, paraEu(u));
  }

  async function tratar(req: IncomingMessage, res: ServerResponse) {
    cabecalhosSeguranca(res);
    const url = new URL(req.url ?? '/', 'http://servidor');
    const metodo = req.method ?? 'GET';

    if (!url.pathname.startsWith('/api/')) {
      if (metodo !== 'GET' && metodo !== 'HEAD') throw new ErroHttp(405, 'Método não permitido.');
      if (!op.pastaSite) throw new ErroHttp(404, 'Não encontrado.');
      return servirSite(req, res, op.pastaSite, url.pathname);
    }

    // Proteção contra CSRF: alterações exigem o cabeçalho próprio do sistema e a mesma origem.
    if (metodo !== 'GET' && metodo !== 'HEAD') {
      if (req.headers[CABECALHO_API] !== '1') throw new ErroHttp(403, 'Requisição recusada.');
      const origem = req.headers.origin;
      if (origem && origem !== 'null') {
        let host = '';
        try {
          host = new URL(origem).host;
        } catch {
          // origem inválida
        }
        if (host !== req.headers.host) throw new ErroHttp(403, 'Requisição recusada.');
      }
    }

    if (url.pathname === '/api/entrar' && metodo === 'POST') return entrar(req, res);

    const encontrada = rotas.find((r) => r.metodo === metodo && r.padrao.test(url.pathname));
    if (!encontrada) throw new ErroHttp(404, 'Não encontrado.');

    const token = lerCookies(req)[COOKIE_SESSAO];
    const usuario = lerSessao(db, token);
    if (!usuario || !token) throw new ErroHttp(401, 'Sua sessão terminou. Entre novamente.', 'SEM_SESSAO');
    if (usuario.trocar_senha === 1 && !encontrada.semTrocarSenha) {
      throw new ErroHttp(403, 'Troque a senha provisória antes de continuar.', 'TROCAR_SENHA');
    }
    if (encontrada.acesso === 'admin' && usuario.perfil !== 'ADMIN') {
      throw new ErroHttp(403, 'Somente administradores podem fazer isso.', 'SEM_PERMISSAO');
    }
    const params = url.pathname.match(encontrada.padrao)!.slice(1);
    await encontrada.fn({ req, res, url, params, usuario, token });
  }

  return async function (req: IncomingMessage, res: ServerResponse) {
    try {
      await tratar(req, res);
    } catch (e) {
      if (res.headersSent) {
        res.destroy();
        return;
      }
      if (e instanceof ErroHttp) {
        enviarJson(res, e.status, { erro: e.message, codigo: e.codigo, ...e.extra });
      } else {
        console.error(`[${new Date().toLocaleString('pt-BR')}] Erro em ${req.method} ${req.url?.split('?')[0]}:`, e);
        enviarJson(res, 500, { erro: 'Erro interno no servidor. Tente de novo; se continuar, avise o administrador.' });
      }
    }
  };
}
