import { LABEL_ENCAMINHAMENTO, LABEL_MOTIVO, LABEL_MOTIVO_DOMICILIO } from '../constants';
import type { Entrevistador, FormularioCampo, MotivoCadastroDomicilio, Visita } from '../types';
import { LIMITE_OUTRO_MOTIVO } from '../types';
import { formatarCPF, somenteDigitos, validarCPF } from './cpf';
import { formatarTelefone, validarTelefone } from './telefone';

export const ENTREVISTADOR_VAZIO: Entrevistador = { nome: '', cpf: '', unidade: '', telefone: '', email: '' };

/**
 * Sugestão do item 2 (motivo de cadastro em domicílio) a partir do motivo e das condições da solicitação.
 * O técnico pode ajustar antes de salvar.
 */
export function sugerirFormulario(v: Pick<Visita, 'motivo' | 'condicoes'>, entrevistador: Entrevistador): FormularioCampo {
  const motivos = new Set<MotivoCadastroDomicilio>();
  if (v.motivo === 'AVERIGUACAO_UNIPESSOAL') {
    motivos.add('UNIPESSOAL');
    motivos.add('QUALIFICACAO');
  }
  if (v.motivo === 'REVISAO_CADASTRAL') motivos.add('QUALIFICACAO');
  if (v.motivo === 'DENUNCIA') motivos.add('IRREGULARIDADE');
  if (v.condicoes.includes('BAIXA_LOCOMOCAO')) motivos.add('LOCOMOCAO');
  const usarOutro = motivos.size === 0;
  if (usarOutro) motivos.add('OUTRO');
  return {
    motivosDomicilio: [...motivos],
    outroMotivoDomicilio: usarOutro ? LABEL_MOTIVO[v.motivo].slice(0, LIMITE_OUTRO_MOTIVO) : '',
    encaminhamentos: [],
    outroEncaminhamento: '',
    entrevistador: { ...entrevistador },
  };
}

export type ErrosFormulario = Partial<
  Record<'motivos' | 'outroMotivo' | 'encaminhamentos' | 'outroEncaminhamento' | keyof Entrevistador, string>
>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Regras de preenchimento do Anexo II: itens 2, 6 e 7 obrigatórios. */
export function validarFormulario(f: FormularioCampo): ErrosFormulario {
  const e: ErrosFormulario = {};
  if (f.motivosDomicilio.length === 0) e.motivos = 'Marque ao menos uma opção.';
  else if (f.motivosDomicilio.includes('OUTRO') && !f.outroMotivoDomicilio.trim()) e.outroMotivo = 'Informe qual(is).';
  if (f.encaminhamentos.length === 0) e.encaminhamentos = 'Marque ao menos uma opção (ou "Nenhum").';
  else if (f.encaminhamentos.includes('OUTRO') && !f.outroEncaminhamento.trim())
    e.outroEncaminhamento = 'Informe qual(is).';
  return { ...e, ...validarEntrevistador(f.entrevistador) };
}

/** Item 7: todos os campos são obrigatórios. */
export function validarEntrevistador(r: Entrevistador): Partial<Record<keyof Entrevistador, string>> {
  const e: Partial<Record<keyof Entrevistador, string>> = {};
  if (!r.nome.trim()) e.nome = 'Informe o nome.';
  if (!validarCPF(r.cpf)) e.cpf = 'CPF inválido.';
  if (!r.unidade.trim()) e.unidade = 'Informe a unidade referenciada.';
  if (!validarTelefone(r.telefone)) e.telefone = 'Informe DDD + número.';
  if (!EMAIL.test(r.email.trim())) e.email = 'E-mail inválido.';
  return e;
}

/** Normaliza textos e descarta campos "qual" que não se aplicam. */
export function limparFormulario(f: FormularioCampo): FormularioCampo {
  return {
    motivosDomicilio: f.motivosDomicilio,
    outroMotivoDomicilio: f.motivosDomicilio.includes('OUTRO') ? f.outroMotivoDomicilio.trim() : '',
    encaminhamentos: f.encaminhamentos,
    outroEncaminhamento: f.encaminhamentos.includes('OUTRO') ? f.outroEncaminhamento.trim() : '',
    entrevistador: {
      nome: f.entrevistador.nome.trim().replace(/\s+/g, ' '),
      cpf: somenteDigitos(f.entrevistador.cpf),
      unidade: f.entrevistador.unidade.trim(),
      telefone: somenteDigitos(f.entrevistador.telefone),
      email: f.entrevistador.email.trim(),
    },
  };
}

/** Marca/desmarca um encaminhamento: "Nenhum" (6.6) exclui as demais opções e vice-versa. */
export function alternarEncaminhamento(atual: FormularioCampo['encaminhamentos'], e: FormularioCampo['encaminhamentos'][number]) {
  if (atual.includes(e)) return atual.filter((x) => x !== e);
  if (e === 'NENHUM') return ['NENHUM' as const];
  return [...atual.filter((x) => x !== 'NENHUM'), e];
}

export function descreverMotivosDomicilio(f: FormularioCampo | undefined): string {
  if (!f) return '';
  return f.motivosDomicilio
    .map((m) => (m === 'OUTRO' && f.outroMotivoDomicilio ? `Outro: ${f.outroMotivoDomicilio}` : LABEL_MOTIVO_DOMICILIO[m].replace(/^[\d.]+ /, '')))
    .join('; ');
}

export function descreverEncaminhamentos(f: FormularioCampo | undefined): string {
  if (!f) return '';
  return f.encaminhamentos
    .map((e) => (e === 'OUTRO' && f.outroEncaminhamento ? `Outro: ${f.outroEncaminhamento}` : LABEL_ENCAMINHAMENTO[e].replace(/^[\d.]+ /, '')))
    .join('; ');
}

export function descreverEntrevistador(r: Entrevistador | undefined): string {
  if (!r?.nome) return '';
  return [r.nome, r.cpf && `CPF ${formatarCPF(r.cpf)}`, r.unidade, r.telefone && formatarTelefone(r.telefone), r.email]
    .filter(Boolean)
    .join(' · ');
}
