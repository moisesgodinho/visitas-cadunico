import type { Entrevistador, Regiao, Visita, VisitaDados } from '../types';
import type { FamiliaCecad, PessoaCecad } from '../utils/cecad';

/** Tipos trocados entre o navegador e o servidor (API em /api). */

export type Perfil = 'ADMIN' | 'TECNICO';

export const LABEL_PERFIL: Record<Perfil, string> = {
  ADMIN: 'Administrador(a)',
  TECNICO: 'Técnico(a)',
};

/** Usuário da sessão atual. */
export interface Eu {
  id: number;
  login: string;
  nome: string;
  perfil: Perfil;
  /** Senha provisória: precisa trocar antes de usar o sistema. */
  trocarSenha: boolean;
  /** Entrevistador padrão (item 7 do Formulário de Campo) desta pessoa. */
  entrevistador: Entrevistador;
}

/** Configurações compartilhadas por toda a equipe (só o administrador altera). */
export interface ConfigGeral {
  tentativasParaComunicar: number;
  orgao: string;
  enderecoPosto: string;
  /** Município/UF do item 1.7 do Formulário de Campo. */
  municipio: string;
  pontosPorTentativa: number;
  versao: number;
}

export interface RegioesServidor {
  lista: Regiao[];
  versao: number;
}

export interface DadosIniciais {
  visitas: Visita[];
  regioes: RegioesServidor;
  config: ConfigGeral;
  /** Marca de sincronização: pedir mudanças posteriores a ela. */
  seq: number;
}

export interface Sincronizacao {
  seq: number;
  visitas: Visita[];
  /** Ids de solicitações excluídas. */
  excluidas: string[];
  regioes?: RegioesServidor;
  config?: ConfigGeral;
}

export interface NovaVisita {
  dados: VisitaDados;
}

/** Alteração de uma solicitação: o registro completo e a versão em que ela se baseou. */
export interface ItemAlteracao {
  visita: Visita;
  versao: number;
}

export interface UsuarioAdmin {
  id: number;
  login: string;
  nome: string;
  perfil: Perfil;
  ativo: boolean;
  trocarSenha: boolean;
  criadoEm: string;
  ultimoAcesso: string | null;
}

export interface UsuarioCriado {
  usuario: UsuarioAdmin;
  /** Senha provisória (mostrada uma única vez ao administrador). */
  senhaProvisoria: string;
}

export interface Atividade {
  id: number;
  quando: string;
  usuario: string;
  acao: string;
  detalhe: string;
}

export interface InfoServidor {
  /** Endereços pelos quais a equipe pode abrir o sistema na rede. */
  enderecos: string[];
  backupsAutomaticos: { nome: string; tamanho: number; criadoEm: string }[];
  pastaDados: string;
}

/** Base do CECAD guardada no servidor (null se nenhuma foi carregada). */
export interface SituacaoCecad {
  /** Data de referência da extração (AAAA-MM-DD) ou ''. */
  referencia: string;
  carregadaEm: string;
  carregadaPor: string;
  familias: number;
  pessoas: number;
}

/** Consulta de um CPF na base do CECAD. */
export interface ConsultaCecad {
  /** null: nenhuma base carregada. */
  situacao: SituacaoCecad | null;
  pessoa: PessoaCecad | null;
  familia: FamiliaCecad | null;
}

/** Resposta da carga da base: a situação nova e quantas solicitações abertas foram atualizadas com ela. */
export interface CargaCecad extends SituacaoCecad {
  filaAtualizada: number;
}

/** Cruzamento da fila com a base do CECAD. */
export interface FilaNoCecad {
  /** null: nenhuma base carregada. */
  situacao: SituacaoCecad | null;
  /** Ids das solicitações abertas cujo CPF não está na base (fora as de inclusão/novo cadastro). */
  foraDaBase: string[];
}

/** Bairro (localidade) das famílias da base do CECAD, com quantas famílias moram nele. */
export interface BairroCecad {
  /** Grafia mais usada nas planilhas (em geral em maiúsculas, sem acento). */
  nome: string;
  familias: number;
}

export interface BairrosCecad {
  /** null: nenhuma base carregada. */
  situacao: SituacaoCecad | null;
  bairros: BairroCecad[];
  /** Famílias com o bairro em branco nas planilhas. */
  semBairro: number;
}

/** Corpo das respostas de erro. */
export interface ErroResposta {
  erro: string;
  codigo?: string;
  /** Em conflitos (409): o registro como está no servidor. */
  atual?: Visita | RegioesServidor | ConfigGeral;
  /** Em EXCLUIDA (409): o id da solicitação que não existe mais. */
  id?: string;
}

/** Cabeçalho exigido em toda requisição que altera dados (proteção contra CSRF). */
export const CABECALHO_API = 'x-visitas';
