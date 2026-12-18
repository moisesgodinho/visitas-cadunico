import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ArquivoRotativo } from './registro';

describe('Registro do servidor com tamanho limitado', () => {
  let pasta = '';
  afterEach(() => {
    if (pasta) rmSync(pasta, { recursive: true, force: true });
  });

  it('ao passar do limite, guarda os anteriores como .1, .2, .3 e descarta o mais antigo', () => {
    pasta = mkdtempSync(join(tmpdir(), 'registro-'));
    const caminho = join(pasta, 'servidor.log');
    // Arquivo grande deixado pela versão antiga (que nunca limpava).
    writeFileSync(caminho, 'x'.repeat(150));
    const arquivo = new ArquivoRotativo(caminho, 110, 3);
    for (let i = 1; i <= 9; i++) arquivo.escrever(`mensagem ${i} ${'.'.repeat(40)}\n`);
    arquivo.fechar();

    const ler = (sufixo: string) => readFileSync(caminho + sufixo, 'utf8');
    expect(ler('')).toMatch(/^mensagem 9 /);
    expect(ler('.1')).toMatch(/^mensagem 7 [^]*mensagem 8 /);
    expect(ler('.2')).toMatch(/^mensagem 5 [^]*mensagem 6 /);
    expect(ler('.3')).toMatch(/^mensagem 3 [^]*mensagem 4 /);
    expect(existsSync(caminho + '.4')).toBe(false);
    for (const s of ['', '.1', '.2', '.3']) expect(ler(s).length).toBeLessThanOrEqual(110);
  });

  it('uma mensagem maior que o limite não fica presa: vai sozinha para um arquivo', () => {
    pasta = mkdtempSync(join(tmpdir(), 'registro-'));
    const caminho = join(pasta, 'servidor.log');
    const arquivo = new ArquivoRotativo(caminho, 10, 1);
    arquivo.escrever('curta\n');
    arquivo.escrever('uma mensagem bem maior que o limite\n');
    arquivo.escrever('outra\n');
    arquivo.fechar();
    expect(readFileSync(caminho, 'utf8')).toBe('outra\n');
    expect(readFileSync(caminho + '.1', 'utf8')).toBe('uma mensagem bem maior que o limite\n');
  });
});
