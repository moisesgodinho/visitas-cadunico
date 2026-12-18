import { DatabaseSync } from 'node:sqlite';

export type Banco = DatabaseSync;

/**
 * Estrutura do banco (SQLite, um único arquivo). Cada item é uma migração aplicada uma vez,
 * na ordem; a versão aplicada fica em PRAGMA user_version.
 */
const MIGRACOES: string[] = [
  `
  CREATE TABLE usuarios (
    id INTEGER PRIMARY KEY,
    login TEXT NOT NULL UNIQUE COLLATE NOCASE,
    nome TEXT NOT NULL,
    perfil TEXT NOT NULL CHECK (perfil IN ('ADMIN', 'TECNICO')),
    senha_hash TEXT NOT NULL,
    trocar_senha INTEGER NOT NULL DEFAULT 1,
    ativo INTEGER NOT NULL DEFAULT 1,
    entrevistador TEXT NOT NULL DEFAULT '{}',
    criado_em TEXT NOT NULL,
    ultimo_acesso TEXT
  );
  CREATE TABLE sessoes (
    token_hash TEXT PRIMARY KEY,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    criada_em TEXT NOT NULL,
    usada_em TEXT NOT NULL
  );
  CREATE INDEX sessoes_usuario ON sessoes(usuario_id);
  CREATE TABLE visitas (
    id TEXT PRIMARY KEY,
    cpf TEXT NOT NULL,
    status TEXT NOT NULL,
    dados TEXT NOT NULL,
    versao INTEGER NOT NULL,
    seq INTEGER NOT NULL,
    atualizado_em TEXT NOT NULL,
    atualizado_por INTEGER REFERENCES usuarios(id)
  );
  CREATE INDEX visitas_seq ON visitas(seq);
  CREATE INDEX visitas_cpf ON visitas(cpf);
  CREATE TABLE excluidos (
    tipo TEXT NOT NULL,
    id TEXT NOT NULL,
    seq INTEGER NOT NULL,
    PRIMARY KEY (tipo, id)
  );
  CREATE INDEX excluidos_seq ON excluidos(seq);
  CREATE TABLE documentos (
    chave TEXT PRIMARY KEY,
    valor TEXT NOT NULL,
    versao INTEGER NOT NULL DEFAULT 0,
    seq INTEGER NOT NULL DEFAULT 0
  );
  INSERT INTO documentos (chave, valor) VALUES
    ('regioes', '[]'),
    ('config', '{"tentativasParaComunicar":3,"orgao":"","enderecoPosto":""}');
  CREATE TABLE contador (nome TEXT PRIMARY KEY, valor INTEGER NOT NULL);
  INSERT INTO contador VALUES ('seq', 0);
  CREATE TABLE atividades (
    id INTEGER PRIMARY KEY,
    quando TEXT NOT NULL,
    usuario_id INTEGER,
    usuario_nome TEXT NOT NULL,
    acao TEXT NOT NULL,
    detalhe TEXT NOT NULL DEFAULT ''
  );
  CREATE INDEX atividades_quando ON atividades(quando);
  `,
  // Base do CECAD carregada pelo administrador, para pré-preencher solicitações pelo CPF (só o necessário).
  `
  CREATE TABLE cecad_familias (
    codigo TEXT PRIMARY KEY,
    dados TEXT NOT NULL
  );
  CREATE TABLE cecad_pessoas (
    cpf TEXT PRIMARY KEY,
    nome TEXT NOT NULL,
    codigo_familiar TEXT NOT NULL
  );
  CREATE TABLE cecad_situacao (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    referencia TEXT NOT NULL,
    carregada_em TEXT NOT NULL,
    carregada_por TEXT NOT NULL,
    familias INTEGER NOT NULL,
    pessoas INTEGER NOT NULL
  );
  `,
];

export function abrirBanco(arquivo: string): Banco {
  const db = new DatabaseSync(arquivo);
  if (arquivo !== ':memory:') db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA synchronous = NORMAL;');
  const { user_version: versao } = db.prepare('PRAGMA user_version').get() as { user_version: number };
  if (versao > MIGRACOES.length) {
    throw new Error('O banco de dados foi criado por uma versão mais nova do sistema. Atualize o sistema.');
  }
  for (let i = versao; i < MIGRACOES.length; i++) {
    transacao(db, () => {
      db.exec(MIGRACOES[i]);
      db.exec(`PRAGMA user_version = ${i + 1}`);
    });
  }
  return db;
}

/** Executa fn numa transação de escrita: tudo ou nada. */
export function transacao<T>(db: Banco, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/** Leitura consistente de várias tabelas (mesmo instante). */
export function leitura<T>(db: Banco, fn: () => T): T {
  db.exec('BEGIN');
  try {
    return fn();
  } finally {
    db.exec('COMMIT');
  }
}

/** Número de sequência para a sincronização: cresce a cada alteração gravada. */
export function proximoSeq(db: Banco): number {
  return (db.prepare("UPDATE contador SET valor = valor + 1 WHERE nome = 'seq' RETURNING valor").get() as { valor: number })
    .valor;
}

export function seqAtual(db: Banco): number {
  return (db.prepare("SELECT valor FROM contador WHERE nome = 'seq'").get() as { valor: number }).valor;
}
