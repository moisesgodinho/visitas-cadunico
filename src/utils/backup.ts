import type { Configuracao, Regiao, Visita } from '../types';
import { completarConfig } from './config';
import { dateParaISO, diasDesde } from './date';
import { campoInvalidoVisita, ehObjeto, ehTexto, regiaoInvalida } from './validacaoVisita';
import { normalizarVisitas } from './visitas';

/** Identifica o arquivo como backup deste sistema. */
export const FORMATO_BACKUP = 'visitas-cadunico-backup';
export const VERSAO_BACKUP = 1;
/** Arquivos maiores que isso certamente não são um backup válido (o localStorage tem ~5 MB). */
export const TAMANHO_MAXIMO_BACKUP = 20 * 1024 * 1024;

export interface ConteudoBackup {
  visitas: Visita[];
  regioes: Regiao[];
  config: Configuracao;
}

export interface ArquivoBackup {
  formato: typeof FORMATO_BACKUP;
  versao: number;
  /** Data e hora da geração (ISO). */
  geradoEm: string;
  versaoApp: string;
  totais: { visitas: number; regioes: number };
  dados: ConteudoBackup;
}

export interface BackupLido extends ConteudoBackup {
  geradoEm: string;
}

/** Erro com mensagem pronta para mostrar ao usuário. */
export class ErroBackup extends Error {}

export function montarBackup(conteudo: ConteudoBackup, agora: Date, versaoApp: string): ArquivoBackup {
  return {
    formato: FORMATO_BACKUP,
    versao: VERSAO_BACKUP,
    geradoEm: agora.toISOString(),
    versaoApp,
    totais: { visitas: conteudo.visitas.length, regioes: conteudo.regioes.length },
    dados: conteudo,
  };
}

/**
 * Ex.: backup-visitas-cadunico_2026-12-16_1430.json (hora local). O backup de segurança,
 * baixado antes de uma importação, leva "antes-de-importar" no nome.
 */
export function nomeArquivoBackup(agora: Date, seguranca = false): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const data = `${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())}`;
  const prefixo = seguranca ? 'backup-antes-de-importar' : 'backup-visitas-cadunico';
  return `${prefixo}_${data}_${p(agora.getHours())}${p(agora.getMinutes())}.json`;
}

/**
 * Lê e valida o conteúdo de um arquivo de backup. Lança ErroBackup com uma mensagem
 * explicando o problema; nada é alterado se o arquivo for inválido.
 */
export function lerBackup(texto: string): BackupLido {
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    throw new ErroBackup('O arquivo não é um backup válido (não foi possível ler o conteúdo).');
  }
  if (!ehObjeto(bruto) || bruto.formato !== FORMATO_BACKUP) {
    throw new ErroBackup('Este arquivo não é um backup do sistema de Visitas Domiciliares.');
  }
  if (typeof bruto.versao !== 'number' || bruto.versao > VERSAO_BACKUP) {
    throw new ErroBackup('Este backup foi gerado por uma versão mais nova do sistema. Atualize o sistema antes de importar.');
  }
  const dados = bruto.dados;
  if (!ehObjeto(dados) || !Array.isArray(dados.visitas) || !Array.isArray(dados.regioes)) {
    throw new ErroBackup('O backup está incompleto: faltam as solicitações ou as regiões.');
  }

  const ids = new Set<string>();
  dados.visitas.forEach((v, i) => {
    const campo = ehObjeto(v) ? campoInvalidoVisita(v) : 'registro';
    if (campo) throw new ErroBackup(`O backup tem uma solicitação inválida (nº ${i + 1}, campo "${campo}").`);
    const id = (v as { id: string }).id;
    if (ids.has(id)) throw new ErroBackup(`O backup tem solicitações repetidas (nº ${i + 1}).`);
    ids.add(id);
  });

  const ruim = regiaoInvalida(dados.regioes);
  if (ruim >= 0) throw new ErroBackup(`O backup tem uma região inválida (nº ${ruim + 1}).`);

  return {
    geradoEm: ehTexto(bruto.geradoEm) ? bruto.geradoEm : '',
    // Backups de versões anteriores podem não ter os campos mais novos.
    visitas: normalizarVisitas(dados.visitas as Visita[]),
    regioes: dados.regioes as Regiao[],
    config: completarConfig(ehObjeto(dados.config) ? (dados.config as Partial<Configuracao>) : null),
  };
}

/** Baixa o backup como arquivo .json. */
export function baixarBackup(arquivo: ArquivoBackup, nome: string) {
  const blob = new Blob([JSON.stringify(arquivo, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A partir de quantos dias sem backup o lembrete fica em destaque. */
export const DIAS_LEMBRETE_BACKUP = 7;

/** Dias desde o último backup (null = nunca feito). */
export function diasDesdeBackup(ultimo: string | null, hoje: Date = new Date()): number | null {
  if (!ultimo) return null;
  const d = new Date(ultimo);
  if (Number.isNaN(d.getTime())) return null;
  return diasDesde(dateParaISO(d), hoje);
}

export function backupAtrasado(ultimo: string | null, hoje: Date = new Date()): boolean {
  const dias = diasDesdeBackup(ultimo, hoje);
  return dias === null || dias >= DIAS_LEMBRETE_BACKUP;
}

/** Ex.: "nunca", "hoje às 14:30", "ontem", "há 9 dias". */
export function descreverUltimoBackup(ultimo: string | null, hoje: Date = new Date()): string {
  const dias = diasDesdeBackup(ultimo, hoje);
  if (dias === null) return 'nunca';
  if (dias === 0) {
    const hora = new Date(ultimo!).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return `hoje às ${hora}`;
  }
  if (dias === 1) return 'ontem';
  return `há ${dias} dias`;
}
