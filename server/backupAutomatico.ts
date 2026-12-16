import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import type { Banco } from './banco';

/** Cópias diárias do banco na pasta dados/backups, guardando as mais recentes. */
export const BACKUPS_GUARDADOS = 30;
const PREFIXO = 'visitas_';

function dataLocal(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Faz a cópia do dia, se ainda não existir. Retorna o caminho criado (ou null). */
export function fazerBackupDiario(db: Banco, pasta: string, guardar = BACKUPS_GUARDADOS, hoje = new Date()): string | null {
  mkdirSync(pasta, { recursive: true });
  const arquivo = join(pasta, `${PREFIXO}${dataLocal(hoje)}.db`);
  if (existsSync(arquivo)) return null;
  // VACUUM INTO gera uma cópia consistente mesmo com o sistema em uso.
  db.exec(`VACUUM INTO '${arquivo.replace(/'/g, "''")}'`);
  const antigos = listarBackups(pasta).slice(guardar);
  for (const b of antigos) unlinkSync(join(pasta, b.nome));
  return arquivo;
}

export function listarBackups(pasta: string): { nome: string; tamanho: number; criadoEm: string }[] {
  if (!existsSync(pasta)) return [];
  return readdirSync(pasta)
    .filter((n) => n.startsWith(PREFIXO) && n.endsWith('.db'))
    .map((nome) => {
      const s = statSync(join(pasta, nome));
      return { nome, tamanho: s.size, criadoEm: s.mtime.toISOString() };
    })
    .sort((a, b) => b.nome.localeCompare(a.nome));
}

/** Confere a cada hora (o computador pode ter ficado desligado à meia-noite). */
export function agendarBackups(db: Banco, pasta: string): NodeJS.Timeout {
  const rodar = () => {
    try {
      const criado = fazerBackupDiario(db, pasta);
      if (criado) console.log(`[${new Date().toLocaleString('pt-BR')}] Backup automático criado: ${criado}`);
    } catch (e) {
      console.error('Falha no backup automático:', e);
    }
  };
  rodar();
  return setInterval(rodar, 60 * 60 * 1000);
}
