import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
export { problemaNovaSenha, TAMANHO_MINIMO_SENHA } from '../src/api/senha';

/** Senhas guardadas com scrypt (sal aleatório). Formato: scrypt$N$r$p$sal$hash (base64). */
const N = 16384;
const R = 8;
const P = 1;
const TAMANHO = 64;

function derivar(senha: string, sal: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  return new Promise((ok, falha) =>
    scrypt(senha.normalize('NFC'), sal, TAMANHO, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (erro, chave) =>
      erro ? falha(erro) : ok(chave),
    ),
  );
}

export async function gerarHash(senha: string): Promise<string> {
  const sal = randomBytes(16);
  const chave = await derivar(senha, sal, N, R, P);
  return `scrypt$${N}$${R}$${P}$${sal.toString('base64')}$${chave.toString('base64')}`;
}

export async function conferirSenha(senha: string, hash: string): Promise<boolean> {
  const partes = hash.split('$');
  if (partes.length !== 6 || partes[0] !== 'scrypt') return false;
  const [, n, r, p, sal, esperado] = partes;
  const esperadoBuf = Buffer.from(esperado, 'base64');
  const chave = await derivar(senha, Buffer.from(sal, 'base64'), Number(n), Number(r), Number(p));
  return chave.length === esperadoBuf.length && timingSafeEqual(chave, esperadoBuf);
}

/** Hash usado quando o login não existe, para a resposta levar o mesmo tempo. */
let hashFalso: Promise<string> | null = null;
export function obterHashFalso(): Promise<string> {
  hashFalso ??= gerarHash(randomBytes(16).toString('hex'));
  return hashFalso;
}

/** Sem caracteres que se confundem ao ditar ou ler (0/O, 1/l/I). */
const ALFABETO = 'abcdefghijkmnpqrstuvwxyz23456789';

/** Senha provisória legível, ex.: "k7mp-x3qa-9tbe". */
export function gerarSenhaProvisoria(): string {
  const grupo = () => Array.from({ length: 4 }, () => ALFABETO[randomInt(ALFABETO.length)]).join('');
  return `${grupo()}-${grupo()}-${grupo()}`;
}

/** Token de sessão (vai no cookie); no banco fica só o hash dele. */
export function gerarToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Bloqueio temporário após erros de senha seguidos, por endereço + usuário
 * e por endereço (contra quem testa vários usuários).
 */
export class LimiteTentativas {
  private falhas = new Map<string, { quantidade: number; desde: number; bloqueadoAte: number }>();

  constructor(
    private readonly maximo: number,
    private readonly janelaMs: number,
    private readonly bloqueioMs: number,
  ) {}

  /** Milissegundos que ainda faltam de bloqueio (0 = liberado). */
  bloqueado(chave: string, agora = Date.now()): number {
    const f = this.falhas.get(chave);
    return f && f.bloqueadoAte > agora ? f.bloqueadoAte - agora : 0;
  }

  registrarFalha(chave: string, agora = Date.now()) {
    let f = this.falhas.get(chave);
    if (!f || agora - f.desde > this.janelaMs) f = { quantidade: 0, desde: agora, bloqueadoAte: 0 };
    f.quantidade++;
    if (f.quantidade >= this.maximo) {
      f.bloqueadoAte = agora + this.bloqueioMs;
      f.quantidade = 0;
      f.desde = agora;
    }
    this.falhas.set(chave, f);
    if (this.falhas.size > 10_000) this.limparAntigas(agora);
  }

  limpar(chave: string) {
    this.falhas.delete(chave);
  }

  private limparAntigas(agora: number) {
    for (const [k, f] of this.falhas) if (f.bloqueadoAte < agora && agora - f.desde > this.janelaMs) this.falhas.delete(k);
  }
}
