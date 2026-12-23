import type { BairrosCecad, CargaCecad, ConsultaCecad, FilaNoCecad, SituacaoCecad } from '../src/api/tipos';
import type { FamiliaCecad } from '../src/utils/cecad';
import { ErroBaseCecad, validarBaseCecad } from '../src/utils/cecad';
import { hojeISO, isoParaBR } from '../src/utils/date';
import { normalizarBairro } from '../src/utils/regioes';
import type { EnderecoUsado, RuaConhecida } from '../src/utils/ruas';
import { agruparRuas } from '../src/utils/ruas';
import type { Banco } from './banco';
import { transacao } from './banco';
import type { CecadDoCpf } from './dados';
import { abertasForaDoCecad, atualizarFilaComCecad } from './dados';
import { ErroHttp } from './http';
import type { LinhaUsuario } from './usuarios';
import { registrarAtividade } from './usuarios';

/**
 * Base do CECAD para pré-preencher solicitações pelo CPF. Fica no banco do servidor (dentro da rede do
 * Cadastro Único) e só é consultada CPF a CPF: a lista inteira não é entregue a ninguém. Não entra no backup em
 * arquivo (pode ser carregada de novo a partir do CECAD a qualquer momento).
 */

interface LinhaSituacao {
  referencia: string;
  carregada_em: string;
  carregada_por: string;
  familias: number;
  pessoas: number;
}

export function lerSituacaoCecad(db: Banco): SituacaoCecad | null {
  const l = db.prepare('SELECT * FROM cecad_situacao WHERE id = 1').get() as LinhaSituacao | undefined;
  if (!l) return null;
  return {
    referencia: l.referencia,
    carregadaEm: l.carregada_em,
    carregadaPor: l.carregada_por,
    familias: l.familias,
    pessoas: l.pessoas,
  };
}

/**
 * Substitui a base inteira pela enviada e, na mesma transação, atualiza as solicitações abertas com ela (data da
 * última atualização cadastral, código familiar e CEP).
 */
export function carregarCecad(db: Banco, autor: LinhaUsuario, corpo: unknown): CargaCecad {
  let base;
  try {
    base = validarBaseCecad(corpo);
  } catch (e) {
    if (e instanceof ErroBaseCecad) throw new ErroHttp(400, e.message);
    throw e;
  }
  return transacao(db, () => {
    db.exec('DELETE FROM cecad_pessoas; DELETE FROM cecad_familias; DELETE FROM cecad_situacao;');
    const familia = db.prepare('INSERT OR REPLACE INTO cecad_familias (codigo, dados) VALUES (?, ?)');
    for (const f of base.familias) familia.run(f.codigoFamiliar, JSON.stringify(f));
    const pessoa = db.prepare('INSERT OR REPLACE INTO cecad_pessoas (cpf, nome, codigo_familiar) VALUES (?, ?, ?)');
    for (const p of base.pessoas) pessoa.run(p.cpf, p.nome, p.codigoFamiliar);
    const familias = (db.prepare('SELECT COUNT(*) AS n FROM cecad_familias').get() as { n: number }).n;
    const pessoas = (db.prepare('SELECT COUNT(*) AS n FROM cecad_pessoas').get() as { n: number }).n;
    db.prepare(
      'INSERT INTO cecad_situacao (id, referencia, carregada_em, carregada_por, familias, pessoas) VALUES (1, ?, ?, ?, ?, ?)',
    ).run(base.referencia, new Date().toISOString(), autor.nome, familias, pessoas);
    const ref = base.referencia ? `, referência ${isoParaBR(base.referencia)}` : '';
    registrarAtividade(db, autor, 'Carregou a base do CECAD', `${pessoas.toLocaleString('pt-BR')} pessoa(s), ${familias.toLocaleString('pt-BR')} família(s)${ref}`);
    const consulta = db.prepare(
      'SELECT p.codigo_familiar, f.dados FROM cecad_pessoas p LEFT JOIN cecad_familias f ON f.codigo = p.codigo_familiar WHERE p.cpf = ?',
    );
    const doCpf = (cpf: string): CecadDoCpf | null => {
      const l = consulta.get(cpf) as { codigo_familiar: string; dados: string | null } | undefined;
      if (!l) return null;
      const f = l.dados ? (JSON.parse(l.dados) as FamiliaCecad) : null;
      return { codigoFamiliar: l.codigo_familiar, familia: f && { ultimaAtualizacao: f.ultimaAtualizacao, cep: f.cep } };
    };
    const filaAtualizada = atualizarFilaComCecad(db, autor, doCpf, hojeISO());
    return { ...lerSituacaoCecad(db)!, filaAtualizada };
  });
}

export function removerCecad(db: Banco, autor: LinhaUsuario) {
  transacao(db, () => {
    const havia = lerSituacaoCecad(db) !== null;
    db.exec('DELETE FROM cecad_pessoas; DELETE FROM cecad_familias; DELETE FROM cecad_situacao;');
    if (havia) registrarAtividade(db, autor, 'Removeu a base do CECAD');
  });
}

/**
 * Bairros das famílias da base, para o agrupamento em regiões. Grafias que só diferem em acento, maiúsculas ou espaços
 * ("SAO JOSE" e "São José") contam como um bairro só, com o nome mais usado.
 */
export function listarBairrosCecad(db: Banco): BairrosCecad {
  const situacao = lerSituacaoCecad(db);
  if (!situacao) return { situacao, bairros: [], semBairro: 0 };
  const linhas = db
    .prepare("SELECT json_extract(dados, '$.bairro') AS bairro, COUNT(*) AS total FROM cecad_familias GROUP BY 1")
    .all() as { bairro: string | null; total: number }[];
  const grupos = new Map<string, { grafias: Map<string, number>; familias: number }>();
  let semBairro = 0;
  for (const l of linhas) {
    const nome = (l.bairro ?? '').trim().replace(/\s+/g, ' ');
    const chave = normalizarBairro(nome);
    if (!chave) {
      semBairro += l.total;
      continue;
    }
    const g = grupos.get(chave) ?? { grafias: new Map<string, number>(), familias: 0 };
    g.grafias.set(nome, (g.grafias.get(nome) ?? 0) + l.total);
    g.familias += l.total;
    grupos.set(chave, g);
  }
  const bairros = [...grupos.values()].map((g) => ({
    // A grafia mais usada; no empate, a mais completa (com minúsculas e acentos).
    nome: [...g.grafias].sort((a, b) => b[1] - a[1] || riqueza(b[0]) - riqueza(a[0]) || a[0].localeCompare(b[0], 'pt-BR'))[0][0],
    familias: g.familias,
  }));
  bairros.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  return { situacao, bairros, semBairro };
}

/** Quanto a grafia informa além de letras maiúsculas sem acento. */
function riqueza(nome: string): number {
  return (nome !== nome.toUpperCase() ? 2 : 0) + (nome !== nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '') ? 1 : 0);
}

/**
 * Ruas da base com bairro e CEP, para sugerir no endereço da solicitação. Vão só os nomes das ruas: nada de número,
 * complemento, pessoas ou famílias.
 */
export function listarRuasCecad(db: Banco): RuaConhecida[] {
  const linhas = db
    .prepare(
      `SELECT json_extract(dados, '$.tipoLogradouro') AS tipoLogradouro, json_extract(dados, '$.rua') AS rua,
              json_extract(dados, '$.bairro') AS bairro, json_extract(dados, '$.cep') AS cep, COUNT(*) AS total
         FROM cecad_familias GROUP BY 1, 2, 3, 4`,
    )
    .all() as unknown as EnderecoUsado[];
  return agruparRuas(linhas);
}

/** Solicitações abertas cujo CPF não está na base (para o aviso na fila). Só ids: nada além do que a fila já tem. */
export function filaNoCecad(db: Banco): FilaNoCecad {
  const situacao = lerSituacaoCecad(db);
  return { situacao, foraDaBase: situacao ? abertasForaDoCecad(db) : [] };
}

export function consultarCecad(db: Banco, cpf: string): ConsultaCecad {
  const situacao = lerSituacaoCecad(db);
  const l = situacao
    ? (db.prepare('SELECT cpf, nome, codigo_familiar FROM cecad_pessoas WHERE cpf = ?').get(cpf) as
        | { cpf: string; nome: string; codigo_familiar: string }
        | undefined)
    : undefined;
  if (!l) return { situacao, pessoa: null, familia: null };
  const f = db.prepare('SELECT dados FROM cecad_familias WHERE codigo = ?').get(l.codigo_familiar) as
    | { dados: string }
    | undefined;
  return {
    situacao,
    pessoa: { cpf: l.cpf, nome: l.nome, codigoFamiliar: l.codigo_familiar },
    familia: f ? (JSON.parse(f.dados) as FamiliaCecad) : null,
  };
}
