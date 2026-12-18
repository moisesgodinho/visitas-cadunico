import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

/** Erro com status HTTP e mensagem pronta para a tela. */
export class ErroHttp extends Error {
  status: number;
  codigo?: string;
  extra?: Record<string, unknown>;
  constructor(status: number, mensagem: string, codigo?: string, extra?: Record<string, unknown>) {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
    this.extra = extra;
  }
}

export const LIMITE_CORPO = 1024 * 1024;
export const LIMITE_CORPO_BACKUP = 25 * 1024 * 1024;
/** Base do CECAD: cerca de 400 bytes por família e 100 por pessoa (100 mil pessoas ≈ 25 MB). */
export const LIMITE_CORPO_CECAD = 100 * 1024 * 1024;

/** Lê o corpo JSON da requisição, recusando corpos grandes ou de outro tipo. */
export async function lerJson(req: IncomingMessage, limite = LIMITE_CORPO): Promise<unknown> {
  const tipo = req.headers['content-type'] ?? '';
  if (!tipo.toLowerCase().startsWith('application/json')) throw new ErroHttp(415, 'Envie os dados em JSON.');
  const declarado = Number(req.headers['content-length'] ?? 0);
  if (declarado > limite) throw new ErroHttp(413, 'Os dados enviados são grandes demais.');
  const partes: Buffer[] = [];
  let total = 0;
  for await (const parte of req) {
    total += (parte as Buffer).length;
    if (total > limite) throw new ErroHttp(413, 'Os dados enviados são grandes demais.');
    partes.push(parte as Buffer);
  }
  try {
    return JSON.parse(Buffer.concat(partes).toString('utf8'));
  } catch {
    throw new ErroHttp(400, 'Dados inválidos.');
  }
}

export function enviarJson(res: ServerResponse, status: number, corpo: unknown) {
  const texto = JSON.stringify(corpo);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(texto),
    'Cache-Control': 'no-store',
  });
  res.end(texto);
}

export function semConteudo(res: ServerResponse) {
  res.writeHead(204, { 'Cache-Control': 'no-store' });
  res.end();
}

export function lerCookies(req: IncomingMessage): Record<string, string> {
  const saida: Record<string, string> = {};
  for (const parte of (req.headers.cookie ?? '').split(';')) {
    const i = parte.indexOf('=');
    if (i < 0) continue;
    const nome = parte.slice(0, i).trim();
    try {
      saida[nome] = decodeURIComponent(parte.slice(i + 1).trim());
    } catch {
      // cookie malformado: ignora
    }
  }
  return saida;
}

/** A conexão chegou por HTTPS (direto ou por um proxy da TI)? */
export function ehHttps(req: IncomingMessage): boolean {
  return (
    (req.socket as { encrypted?: boolean }).encrypted === true ||
    String(req.headers['x-forwarded-proto'] ?? '').toLowerCase() === 'https'
  );
}

export function montarCookie(req: IncomingMessage, nome: string, valor: string, maxAgeSeg: number): string {
  const partes = [`${nome}=${encodeURIComponent(valor)}`, 'Path=/', 'HttpOnly', 'SameSite=Strict', `Max-Age=${maxAgeSeg}`];
  if (ehHttps(req)) partes.push('Secure');
  return partes.join('; ');
}

/**
 * Cabeçalhos de segurança para todas as respostas. Os PDFs são abertos em nova aba a partir
 * de endereços blob:, por isso blob: é permitido para objetos e quadros.
 */
export function cabecalhosSeguranca(res: ServerResponse) {
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "object-src 'self' blob:",
      "frame-src 'self' blob:",
      "worker-src 'self' blob:",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; '),
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
}

const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
  '.webmanifest': 'application/manifest+json',
};

async function enviarArquivo(req: IncomingMessage, res: ServerResponse, caminho: string, imutavel: boolean) {
  const info = await stat(caminho);
  res.writeHead(200, {
    'Content-Type': TIPOS[extname(caminho).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': info.size,
    // Os arquivos de assets/ têm o hash no nome; o index.html sempre é conferido.
    'Cache-Control': imutavel ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  createReadStream(caminho).pipe(res);
}

/** Entrega os arquivos do site (pasta dist). Rotas desconhecidas recebem o index.html. */
export async function servirSite(req: IncomingMessage, res: ServerResponse, pasta: string, caminhoUrl: string) {
  const raiz = resolve(pasta);
  let relativo: string;
  try {
    relativo = decodeURIComponent(caminhoUrl);
  } catch {
    throw new ErroHttp(400, 'Endereço inválido.');
  }
  const alvo = resolve(join(raiz, relativo));
  if (alvo !== raiz && !alvo.startsWith(raiz + sep)) throw new ErroHttp(404, 'Não encontrado.');
  try {
    const info = await stat(alvo);
    if (info.isFile()) return await enviarArquivo(req, res, alvo, relativo.startsWith('/assets/'));
  } catch {
    // não existe: cai no index.html
  }
  if (relativo.startsWith('/assets/')) throw new ErroHttp(404, 'Não encontrado.');
  await enviarArquivo(req, res, join(raiz, 'index.html'), false);
}
