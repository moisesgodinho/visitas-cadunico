import { closeSync, existsSync, fstatSync, openSync, renameSync, rmSync, writeSync } from 'node:fs';
import { format } from 'node:util';

/** Tamanho de cada arquivo de mensagens do servidor. */
export const LIMITE_REGISTRO = 5 * 1024 * 1024;
/** Arquivos antigos guardados (servidor.log.1 a .3): no máximo ~20 MB no total. */
export const REGISTROS_ANTIGOS = 3;

/**
 * Arquivo que não cresce sem limite: ao passar do tamanho, o atual vira ".1" (o ".1" vira ".2" e assim por diante,
 * descartando o mais antigo) e começa um arquivo novo.
 */
export class ArquivoRotativo {
  private fd = -1;
  private tamanho = 0;

  constructor(
    private readonly caminho: string,
    private readonly limite = LIMITE_REGISTRO,
    private readonly antigos = REGISTROS_ANTIGOS,
  ) {
    this.abrir();
  }

  escrever(texto: string) {
    const bytes = Buffer.from(texto, 'utf8');
    if (this.tamanho > 0 && this.tamanho + bytes.length > this.limite) this.girar();
    writeSync(this.fd, bytes);
    this.tamanho += bytes.length;
  }

  fechar() {
    if (this.fd >= 0) closeSync(this.fd);
    this.fd = -1;
  }

  private abrir() {
    this.fd = openSync(this.caminho, 'a');
    this.tamanho = fstatSync(this.fd).size;
  }

  private girar() {
    this.fechar();
    rmSync(`${this.caminho}.${this.antigos}`, { force: true });
    for (let i = this.antigos - 1; i >= 1; i--) {
      if (existsSync(`${this.caminho}.${i}`)) renameSync(`${this.caminho}.${i}`, `${this.caminho}.${i + 1}`);
    }
    renameSync(this.caminho, `${this.caminho}.1`);
    this.abrir();
  }
}

/**
 * Passa as mensagens do console (log, info, warn, error) para um arquivo rotativo. Usado pelo início automático
 * (servico.bat), que antes acrescentava tudo a um único arquivo que crescia para sempre.
 */
export function registrarEmArquivo(caminho: string, limite = LIMITE_REGISTRO, antigos = REGISTROS_ANTIGOS): ArquivoRotativo {
  const arquivo = new ArquivoRotativo(caminho, limite, antigos);
  const gravar = (...args: unknown[]) => {
    try {
      arquivo.escrever(`${format(...args)}\r\n`);
    } catch {
      // Sem disco ou sem permissão: perder uma mensagem é melhor do que derrubar o servidor.
    }
  };
  console.log = gravar;
  console.info = gravar;
  console.warn = gravar;
  console.error = gravar;
  return arquivo;
}
