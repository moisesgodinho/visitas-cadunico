import { CABECALHO_API } from './tipos';
import type { ErroResposta } from './tipos';

/** Erro devolvido pelo servidor (ou falta de conexão, com status 0). */
export class ErroApi extends Error {
  readonly status: number;
  readonly codigo?: string;
  readonly resposta?: ErroResposta;

  constructor(status: number, mensagem: string, resposta?: ErroResposta) {
    super(mensagem);
    this.name = 'ErroApi';
    this.status = status;
    this.codigo = resposta?.codigo;
    this.resposta = resposta;
  }

  get semConexao() {
    return this.status === 0;
  }
}

let aoExpirarSessao: (() => void) | null = null;

/** Chamado quando o servidor responde que a sessão terminou (volta para a tela de entrada). */
export function definirAoExpirarSessao(fn: (() => void) | null) {
  aoExpirarSessao = fn;
}

type Metodo = 'GET' | 'POST' | 'PUT' | 'DELETE';

async function requisitar(metodo: Metodo, caminho: string, corpo?: unknown): Promise<Response> {
  const cabecalhos: Record<string, string> = { [CABECALHO_API]: '1' };
  if (corpo !== undefined) cabecalhos['Content-Type'] = 'application/json';
  let resp: Response;
  try {
    resp = await fetch(caminho, {
      method: metodo,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: cabecalhos,
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    });
  } catch {
    throw new ErroApi(0, 'Sem conexão com o servidor. Confira a rede e tente de novo.');
  }
  if (resp.ok) return resp;

  let erro: ErroResposta | undefined;
  try {
    erro = (await resp.json()) as ErroResposta;
  } catch {
    // resposta sem JSON (ex.: servidor desligado atrás de um proxy)
  }
  const mensagem =
    erro?.erro ??
    (resp.status >= 500 ? 'O servidor não conseguiu atender. Tente de novo em instantes.' : `Erro ${resp.status}.`);
  if (resp.status === 401 && erro?.codigo === 'SEM_SESSAO') aoExpirarSessao?.();
  throw new ErroApi(resp.status, mensagem, erro);
}

/** Chamada à API em /api, com o cabeçalho de proteção e resposta em JSON. */
export async function api<T>(metodo: Metodo, caminho: string, corpo?: unknown): Promise<T> {
  const resp = await requisitar(metodo, caminho, corpo);
  if (resp.status === 204) return undefined as T;
  return (await resp.json()) as T;
}

/** Baixa um arquivo da API (ex.: backup) usando a sessão atual. */
export async function baixarDaApi(caminho: string, nomePadrao: string): Promise<void> {
  const resp = await requisitar('GET', caminho);
  const disposicao = resp.headers.get('Content-Disposition') ?? '';
  const nome = /filename="([^"]+)"/.exec(disposicao)?.[1] ?? nomePadrao;
  const url = URL.createObjectURL(await resp.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Mensagem amigável para qualquer erro de chamada. */
export function mensagemDeErro(e: unknown, padrao = 'Não foi possível concluir a operação.'): string {
  if (e instanceof ErroApi) return e.message;
  console.error(e);
  return padrao;
}
