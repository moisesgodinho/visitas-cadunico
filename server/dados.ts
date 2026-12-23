import { randomUUID } from 'node:crypto';
import type { ConfigGeral, DadosIniciais, ItemAlteracao, RegioesServidor, Sincronizacao } from '../src/api/tipos';
import type { Regiao, Visita } from '../src/types';
import { ErroBackup, lerBackup, montarBackup } from '../src/utils/backup';
import { completarConfig, pontosPorTentativaValido } from '../src/utils/config';
import { ENTREVISTADOR_VAZIO } from '../src/utils/formularioCampo';
import { mesmoBairro } from '../src/utils/regioes';
import { campoInvalidoVisita, ehObjeto, regiaoInvalida } from '../src/utils/validacaoVisita';
import { normalizarVisitas } from '../src/utils/visitas';
import type { Banco } from './banco';
import { leitura, proximoSeq, seqAtual, transacao } from './banco';
import { ErroHttp } from './http';
import type { LinhaUsuario } from './usuarios';
import { registrarAtividade } from './usuarios';

/** Tamanho máximo de uma solicitação gravada (com todo o histórico de registros). */
const TAMANHO_MAXIMO_VISITA = 200_000;

interface LinhaVisita {
  id: string;
  dados: string;
  versao: number;
  autor: string | null;
}

const SELECT_VISITA = `SELECT v.id, v.dados, v.versao, u.nome AS autor
  FROM visitas v LEFT JOIN usuarios u ON u.id = v.atualizado_por`;

function paraVisita(l: LinhaVisita): Visita {
  return { ...(JSON.parse(l.dados) as Visita), versao: l.versao, ...(l.autor ? { atualizadoPor: l.autor } : {}) };
}

function buscarVisita(db: Banco, id: string): Visita | null {
  const l = db.prepare(`${SELECT_VISITA} WHERE v.id = ?`).get(id) as LinhaVisita | undefined;
  return l ? paraVisita(l) : null;
}

/** Tira os campos de controle e confere a estrutura antes de gravar. */
function prepararVisita(bruta: unknown): Visita {
  if (!ehObjeto(bruta)) throw new ErroHttp(400, 'Solicitação inválida.');
  const { versao: _v, atualizadoPor: _a, ...resto } = bruta as Record<string, unknown>;
  const campo = campoInvalidoVisita(resto);
  if (campo) throw new ErroHttp(400, `Solicitação inválida (campo "${campo}").`);
  const [v] = normalizarVisitas([resto as unknown as Visita]);
  // CPF vazio: pessoa que não tem CPF.
  if (!/^(\d{11})?$/.test(v.cpf)) throw new ErroHttp(400, 'Solicitação inválida (campo "cpf").');
  if (JSON.stringify(v).length > TAMANHO_MAXIMO_VISITA) throw new ErroHttp(413, 'Solicitação grande demais.');
  return v;
}

/** Uma família não pode ter duas solicitações abertas (Pendente ou Em Rota). */
function conferirCpfDuplicado(db: Banco, v: Visita) {
  // Sem CPF não há como saber se é a mesma pessoa.
  if (v.status === 'VISITADO' || !v.cpf) return;
  const outra = db
    .prepare("SELECT dados FROM visitas WHERE cpf = ? AND id <> ? AND status IN ('PENDENTE', 'EM_ROTA') LIMIT 1")
    .get(v.cpf, v.id) as { dados: string } | undefined;
  if (outra) {
    const nome = (JSON.parse(outra.dados) as Visita).nome;
    throw new ErroHttp(409, `Já existe solicitação aberta para este CPF (${nome}).`, 'CPF_DUPLICADO');
  }
}

function gravarVisita(db: Banco, v: Visita, versao: number, seq: number, autor: LinhaUsuario | null, nova: boolean) {
  const params = [v.cpf, v.status, JSON.stringify(v), versao, seq, v.atualizadoEm, autor?.id ?? null, v.id] as const;
  if (nova) {
    db.prepare(
      'INSERT INTO visitas (cpf, status, dados, versao, seq, atualizado_em, atualizado_por, id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    ).run(...params);
    db.prepare("DELETE FROM excluidos WHERE tipo = 'visita' AND id = ?").run(v.id);
  } else {
    db.prepare(
      'UPDATE visitas SET cpf = ?, status = ?, dados = ?, versao = ?, seq = ?, atualizado_em = ?, atualizado_por = ? WHERE id = ?',
    ).run(...params);
  }
}

/** Dados do CECAD de um CPF usados para atualizar a fila. */
export interface CecadDoCpf {
  codigoFamiliar: string;
  /** null: a família não veio nas planilhas (só PESSOA.xlsx). */
  familia: { ultimaAtualizacao: string; cep: string } | null;
}

/**
 * Depois de carregar a base do CECAD (na mesma transação): nas solicitações abertas (Pendente ou Em Rota) troca a
 * data da última atualização cadastral quando a do CECAD é mais recente (e não está no futuro) e completa código
 * familiar e CEP em branco. Cada solicitação alterada ganha versão nova, para chegar aos colegas na sincronização.
 */
export function atualizarFilaComCecad(
  db: Banco,
  autor: LinhaUsuario,
  doCpf: (cpf: string) => CecadDoCpf | null,
  hoje: string,
): number {
  const abertas = (
    db.prepare(`${SELECT_VISITA} WHERE v.status IN ('PENDENTE', 'EM_ROTA') ORDER BY v.rowid`).all() as unknown as LinhaVisita[]
  ).map(paraVisita);
  const agora = new Date().toISOString();
  let seq = 0;
  const contagem = { data: 0, codigo: 0, cep: 0, total: 0 };
  for (const { versao, atualizadoPor: _a, ...v } of abertas) {
    const c = v.cpf ? doCpf(v.cpf) : null;
    if (!c) continue;
    const mudancas: Partial<Visita> = {};
    const data = c.familia?.ultimaAtualizacao ?? '';
    if (data && data <= hoje && (!v.ultimaAtualizacao || data > v.ultimaAtualizacao)) {
      mudancas.ultimaAtualizacao = data;
      contagem.data++;
    }
    if (!v.codigoFamiliar && c.codigoFamiliar) {
      mudancas.codigoFamiliar = c.codigoFamiliar;
      contagem.codigo++;
    }
    if (!v.cep && c.familia?.cep) {
      mudancas.cep = c.familia.cep;
      contagem.cep++;
    }
    if (Object.keys(mudancas).length === 0) continue;
    seq ||= proximoSeq(db);
    gravarVisita(db, { ...v, ...mudancas, atualizadoEm: agora }, (versao ?? 0) + 1, seq, autor, false);
    contagem.total++;
  }
  if (contagem.total > 0) {
    const partes = [
      contagem.data && `${contagem.data} com a data da última atualização cadastral`,
      contagem.codigo && `${contagem.codigo} com código familiar`,
      contagem.cep && `${contagem.cep} com CEP`,
    ].filter(Boolean);
    registrarAtividade(db, autor, 'Atualizou a fila pela base do CECAD', `${contagem.total} solicitação(ões): ${partes.join(', ')}`);
  }
  return contagem.total;
}

/** Solicitações abertas cujo CPF não está na base do CECAD (as de inclusão/novo cadastro e as sem CPF não entram). */
export function abertasForaDoCecad(db: Banco): string[] {
  return (
    db
      .prepare(
        `SELECT v.id FROM visitas v
          WHERE v.status IN ('PENDENTE', 'EM_ROTA')
            AND COALESCE(json_extract(v.dados, '$.motivo'), '') <> 'INCLUSAO'
            AND v.cpf <> ''
            AND NOT EXISTS (SELECT 1 FROM cecad_pessoas p WHERE p.cpf = v.cpf)
          ORDER BY v.rowid`,
      )
      .all() as { id: string }[]
  ).map((l) => l.id);
}

/** O que mudou, para o registro de atividades. */
function descreverAlteracao(antes: Visita, depois: Visita): string {
  if (antes.status !== 'VISITADO' && depois.status === 'VISITADO') return 'Regularizou visita';
  const [havia, ha] = [antes.tentativas ?? [], depois.tentativas ?? []];
  if (ha.length > havia.length) return 'Registrou visita sem sucesso';
  if (ha.length < havia.length) return 'Excluiu tentativa sem sucesso';
  if (JSON.stringify(ha) !== JSON.stringify(havia)) return 'Corrigiu tentativa sem sucesso';
  if (antes.status === 'VISITADO' && depois.status !== 'VISITADO') return 'Voltou solicitação para a fila';
  if (antes.status === 'PENDENTE' && depois.status === 'EM_ROTA') return 'Colocou em rota';
  if (antes.status === 'EM_ROTA' && depois.status === 'PENDENTE') return 'Tirou da rota';
  return 'Editou solicitação';
}

export function criarVisita(db: Banco, autor: LinhaUsuario, dados: unknown): Visita {
  if (!ehObjeto(dados)) throw new ErroHttp(400, 'Solicitação inválida.');
  const agora = new Date().toISOString();
  const v = prepararVisita({ ...dados, id: randomUUID(), criadoEm: agora, atualizadoEm: agora });
  if (v.status !== 'PENDENTE') throw new ErroHttp(400, 'Novas solicitações entram como Pendente.');
  return transacao(db, () => {
    conferirCpfDuplicado(db, v);
    gravarVisita(db, v, 1, proximoSeq(db), autor, true);
    registrarAtividade(db, autor, 'Cadastrou solicitação', v.nome);
    return buscarVisita(db, v.id)!;
  });
}

/**
 * Grava alterações de uma ou mais solicitações, todas ou nenhuma. Cada item informa a versão
 * em que se baseou; se alguém gravou antes, responde 409 com o registro atual.
 */
export function atualizarVisitas(db: Banco, autor: LinhaUsuario, itens: unknown): Visita[] {
  if (!Array.isArray(itens) || itens.length === 0 || itens.length > 500) throw new ErroHttp(400, 'Alterações inválidas.');
  const agora = new Date().toISOString();
  return transacao(db, () => {
    const seq = proximoSeq(db);
    const gravadas: Visita[] = [];
    for (const item of itens as Partial<ItemAlteracao>[]) {
      if (!ehObjeto(item) || !ehObjeto(item.visita) || typeof item.versao !== 'number') {
        throw new ErroHttp(400, 'Alterações inválidas.');
      }
      const id = (item.visita as { id?: unknown }).id;
      const atual = typeof id === 'string' ? buscarVisita(db, id) : null;
      if (!atual) throw new ErroHttp(409, 'Esta solicitação foi excluída por outra pessoa.', 'EXCLUIDA', { id });
      if (atual.versao !== item.versao) {
        throw new ErroHttp(
          409,
          `A solicitação de ${atual.nome} foi alterada${atual.atualizadoPor ? ` por ${atual.atualizadoPor}` : ''} enquanto você trabalhava. Os dados foram recarregados: confira e repita a operação.`,
          'CONFLITO',
          { atual },
        );
      }
      const v = prepararVisita({ ...item.visita, id: atual.id, criadoEm: atual.criadoEm, atualizadoEm: agora });
      conferirCpfDuplicado(db, v);
      gravarVisita(db, v, atual.versao + 1, seq, autor, false);
      registrarAtividade(db, autor, descreverAlteracao(atual, v), v.nome);
      gravadas.push(buscarVisita(db, v.id)!);
    }
    return gravadas;
  });
}

export function excluirVisita(db: Banco, autor: LinhaUsuario, id: string, versao: number) {
  transacao(db, () => {
    const atual = buscarVisita(db, id);
    if (!atual) return; // já excluída
    if (atual.versao !== versao) {
      throw new ErroHttp(409, `A solicitação de ${atual.nome} foi alterada por outra pessoa. Confira antes de excluir.`, 'CONFLITO', {
        atual,
      });
    }
    const seq = proximoSeq(db);
    db.prepare('DELETE FROM visitas WHERE id = ?').run(id);
    db.prepare("INSERT OR REPLACE INTO excluidos (tipo, id, seq) VALUES ('visita', ?, ?)").run(id, seq);
    registrarAtividade(db, autor, 'Excluiu solicitação', atual.nome);
  });
}

// ---------- Regiões e configurações (documentos únicos) ----------

interface LinhaDocumento {
  valor: string;
  versao: number;
  seq: number;
}

function lerDocumento(db: Banco, chave: 'regioes' | 'config'): LinhaDocumento {
  return db.prepare('SELECT valor, versao, seq FROM documentos WHERE chave = ?').get(chave) as unknown as LinhaDocumento;
}

function gravarDocumento(db: Banco, chave: 'regioes' | 'config', valor: unknown, versao: number) {
  db.prepare('UPDATE documentos SET valor = ?, versao = ?, seq = ? WHERE chave = ?').run(
    JSON.stringify(valor),
    versao,
    proximoSeq(db),
    chave,
  );
}

export function lerRegioes(db: Banco): RegioesServidor {
  const d = lerDocumento(db, 'regioes');
  return { lista: JSON.parse(d.valor) as Regiao[], versao: d.versao };
}

export function lerConfig(db: Banco): ConfigGeral {
  const d = lerDocumento(db, 'config');
  const c = completarConfig(JSON.parse(d.valor));
  return {
    tentativasParaComunicar: c.tentativasParaComunicar,
    orgao: c.orgao,
    enderecoPosto: c.enderecoPosto,
    municipio: c.municipio,
    pontosPorTentativa: c.pontosPorTentativa,
    versao: d.versao,
  };
}

function limparRegioes(lista: unknown): Regiao[] {
  if (!Array.isArray(lista) || lista.length > 200) throw new ErroHttp(400, 'Regiões inválidas.');
  const ruim = regiaoInvalida(lista);
  if (ruim >= 0) throw new ErroHttp(400, `Região inválida (nº ${ruim + 1}).`);
  return (lista as Regiao[]).map((r) => ({
    id: r.id.slice(0, 80),
    nome: r.nome.trim().slice(0, 120),
    bairros: [...new Set(r.bairros.map((b) => b.trim().replace(/\s+/g, ' ')).filter(Boolean))].slice(0, 500),
  }));
}

function conflitoRegioes(db: Banco): never {
  throw new ErroHttp(409, 'As regiões foram alteradas por outra pessoa. Os dados foram recarregados: confira e repita.', 'CONFLITO', {
    atual: lerRegioes(db),
  });
}

export function salvarRegioes(db: Banco, autor: LinhaUsuario, corpo: { lista?: unknown; versao?: unknown }): RegioesServidor {
  const lista = limparRegioes(corpo.lista);
  return transacao(db, () => {
    const atual = lerRegioes(db);
    if (corpo.versao !== atual.versao) conflitoRegioes(db);
    gravarDocumento(db, 'regioes', lista, atual.versao + 1);
    registrarAtividade(db, autor, 'Alterou as regiões', `${lista.length} região(ões)`);
    return lerRegioes(db);
  });
}

const MAX_BAIRROS_DE_UMA_VEZ = 500;

/**
 * Inclui um bairro (`bairro`) ou vários (`bairros`, ex.: os da base do CECAD) numa região. Com vários, os que já
 * pertencem a alguma região são ignorados; só dá erro se nenhum puder ser incluído.
 */
export function incluirBairro(
  db: Banco,
  autor: LinhaUsuario,
  corpo: { regiaoId?: unknown; bairro?: unknown; bairros?: unknown },
): RegioesServidor {
  const varios = Array.isArray(corpo.bairros);
  const entrada = varios ? (corpo.bairros as unknown[]) : [corpo.bairro];
  if (typeof corpo.regiaoId !== 'string' || entrada.length === 0 || entrada.length > MAX_BAIRROS_DE_UMA_VEZ) {
    throw new ErroHttp(400, 'Dados inválidos.');
  }
  const nomes = entrada.map((b) => (typeof b === 'string' ? b.trim().replace(/\s+/g, ' ') : ''));
  if (nomes.some((b) => !b || b.length > 120)) throw new ErroHttp(400, 'Bairro inválido.');
  return transacao(db, () => {
    const atual = lerRegioes(db);
    const regiao = atual.lista.find((r) => r.id === corpo.regiaoId);
    if (!regiao) throw new ErroHttp(404, 'Região não encontrada.');
    const novos: string[] = [];
    for (const bairro of nomes) {
      const ja = atual.lista.find((r) => r.bairros.some((b) => mesmoBairro(b, bairro)));
      if (ja && !varios) throw new ErroHttp(409, `O bairro já pertence à ${ja.nome}.`, 'BAIRRO_EM_REGIAO', { atual });
      if (!ja && !novos.some((b) => mesmoBairro(b, bairro))) novos.push(bairro);
    }
    if (novos.length === 0) {
      throw new ErroHttp(409, 'Esses bairros já pertencem a regiões.', 'BAIRRO_EM_REGIAO', { atual });
    }
    const lista = atual.lista.map((r) =>
      r.id === regiao.id ? { ...r, bairros: [...r.bairros, ...novos].sort((a, b) => a.localeCompare(b, 'pt-BR')) } : r,
    );
    gravarDocumento(db, 'regioes', lista, atual.versao + 1);
    registrarAtividade(
      db,
      autor,
      novos.length === 1 ? 'Incluiu bairro em região' : 'Incluiu bairros em região',
      `${novos.length === 1 ? novos[0] : `${novos.length} bairros (${resumirLista([...novos].sort((a, b) => a.localeCompare(b, 'pt-BR')))})`} → ${regiao.nome}`,
    );
    return lerRegioes(db);
  });
}

/** "A, B, C e mais 7" para o registro de atividades. */
function resumirLista(nomes: string[], limite = 5): string {
  const mostrados = nomes.slice(0, limite).join(', ');
  return nomes.length > limite ? `${mostrados} e mais ${nomes.length - limite}` : mostrados;
}

export function salvarConfig(db: Banco, autor: LinhaUsuario, corpo: Record<string, unknown>): ConfigGeral {
  const t = corpo.tentativasParaComunicar;
  if (typeof t !== 'number' || !Number.isInteger(t) || t < 1 || t > 10) throw new ErroHttp(400, 'Número de tentativas inválido.');
  const orgao = typeof corpo.orgao === 'string' ? corpo.orgao.trim().slice(0, 120) : '';
  const enderecoPosto = typeof corpo.enderecoPosto === 'string' ? corpo.enderecoPosto.trim().slice(0, 300) : '';
  const municipio = typeof corpo.municipio === 'string' ? corpo.municipio.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
  const p = corpo.pontosPorTentativa;
  if (p !== undefined && !pontosPorTentativaValido(p)) throw new ErroHttp(400, 'Pontos por tentativa inválidos.');
  return transacao(db, () => {
    const atual = lerConfig(db);
    if (corpo.versao !== atual.versao) {
      throw new ErroHttp(409, 'As configurações foram alteradas por outra pessoa. Confira e salve de novo.', 'CONFLITO', { atual });
    }
    const pontosPorTentativa = p ?? atual.pontosPorTentativa;
    gravarDocumento(db, 'config', { tentativasParaComunicar: t, orgao, enderecoPosto, municipio, pontosPorTentativa }, atual.versao + 1);
    registrarAtividade(db, autor, 'Alterou as configurações');
    return lerConfig(db);
  });
}

// ---------- Leitura e sincronização ----------

export function dadosIniciais(db: Banco): DadosIniciais {
  return leitura(db, () => ({
    visitas: (db.prepare(`${SELECT_VISITA} ORDER BY v.rowid`).all() as unknown as LinhaVisita[]).map(paraVisita),
    regioes: lerRegioes(db),
    config: lerConfig(db),
    seq: seqAtual(db),
  }));
}

/** Tudo o que mudou depois de `desde` (outras pessoas e outras abas). */
export function sincronizar(db: Banco, desde: number): Sincronizacao {
  return leitura(db, () => {
    const s: Sincronizacao = {
      seq: seqAtual(db),
      visitas: (db.prepare(`${SELECT_VISITA} WHERE v.seq > ? ORDER BY v.seq`).all(desde) as unknown as LinhaVisita[]).map(paraVisita),
      excluidas: (db.prepare("SELECT id FROM excluidos WHERE tipo = 'visita' AND seq > ?").all(desde) as { id: string }[]).map(
        (l) => l.id,
      ),
    };
    if (lerDocumento(db, 'regioes').seq > desde) s.regioes = lerRegioes(db);
    if (lerDocumento(db, 'config').seq > desde) s.config = lerConfig(db);
    return s;
  });
}

// ---------- Backup em arquivo (mesmo formato do backup do navegador) ----------

export function exportarBackup(db: Banco, versaoApp: string) {
  const d = dadosIniciais(db);
  const visitas = d.visitas.map(({ versao: _v, atualizadoPor: _a, ...v }) => v);
  const { versao: _versao, ...geral } = d.config;
  return montarBackup(
    { visitas, regioes: d.regioes.lista, config: { ...geral, entrevistador: { ...ENTREVISTADOR_VAZIO } } },
    new Date(),
    versaoApp,
  );
}

/** Substitui todas as solicitações, regiões e configurações pelas do arquivo. */
export function importarBackup(db: Banco, autor: LinhaUsuario | null, conteudo: string, acao = 'Importou backup') {
  let lido;
  try {
    lido = lerBackup(conteudo);
  } catch (e) {
    if (e instanceof ErroBackup) throw new ErroHttp(400, e.message);
    throw e;
  }
  const visitas = lido.visitas.map((v) => prepararVisita(v));
  const regioes = limparRegioes(lido.regioes);
  return transacao(db, () => {
    const seq = proximoSeq(db);
    const novos = new Set(visitas.map((v) => v.id));
    for (const { id } of db.prepare('SELECT id FROM visitas').all() as { id: string }[]) {
      if (!novos.has(id)) db.prepare("INSERT OR REPLACE INTO excluidos (tipo, id, seq) VALUES ('visita', ?, ?)").run(id, seq);
    }
    // Versão nova para todas: abas abertas com dados antigos recebem conflito em vez de sobrescrever.
    const versoes = new Map(
      (db.prepare('SELECT id, versao FROM visitas').all() as { id: string; versao: number }[]).map((l) => [l.id, l.versao]),
    );
    db.prepare('DELETE FROM visitas').run();
    for (const v of visitas) gravarVisita(db, v, (versoes.get(v.id) ?? 0) + 1, seq, autor, true);
    gravarDocumento(db, 'regioes', regioes, lerRegioes(db).versao + 1);
    const c = lido.config;
    gravarDocumento(
      db,
      'config',
      {
        tentativasParaComunicar: c.tentativasParaComunicar,
        orgao: c.orgao,
        enderecoPosto: c.enderecoPosto,
        municipio: c.municipio,
        pontosPorTentativa: c.pontosPorTentativa,
      },
      lerConfig(db).versao + 1,
    );
    registrarAtividade(db, autor, acao, `${visitas.length} solicitação(ões), ${regioes.length} região(ões)`);
    return { visitas: visitas.length, regioes: regioes.length };
  });
}
