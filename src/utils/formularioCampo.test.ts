import { describe, expect, it } from 'vitest';
import { LABEL_MOTIVO, PONTOS_MOTIVO } from '../constants';
import type { FormularioCampo } from '../types';
import { mesesDesde } from './date';
import {
  alternarEncaminhamento,
  descreverEncaminhamentos,
  ENTREVISTADOR_VAZIO,
  sugerirFormulario,
  validarFormulario,
} from './formularioCampo';
import { detalharScore } from './score';

const HOJE = new Date(2026, 11, 15); // 15/12/2026

const VALIDO: FormularioCampo = {
  motivosDomicilio: ['UNIPESSOAL'],
  outroMotivoDomicilio: '',
  encaminhamentos: ['NENHUM'],
  outroEncaminhamento: '',
  entrevistador: {
    nome: 'Ana Souza',
    cpf: '529.982.247-25',
    unidade: 'CRAS Centro',
    telefone: '(31) 3245-0000',
    email: 'ana@exemplo.gov.br',
  },
};

describe('Formulário de Campo: itens 2, 6 e 7', () => {
  it('aceita um formulário completo', () => {
    expect(validarFormulario(VALIDO)).toEqual({});
  });

  it('exige ao menos um motivo, um encaminhamento e o "qual" de Outro', () => {
    const e = validarFormulario({ ...VALIDO, motivosDomicilio: [], encaminhamentos: ['OUTRO'] });
    expect(e.motivos).toBeTruthy();
    expect(e.outroEncaminhamento).toBeTruthy();
    expect(validarFormulario({ ...VALIDO, encaminhamentos: [] }).encaminhamentos).toBeTruthy();
    expect(validarFormulario({ ...VALIDO, motivosDomicilio: ['OUTRO'] }).outroMotivo).toBeTruthy();
  });

  it('valida todos os dados do entrevistador', () => {
    const e = validarFormulario({ ...VALIDO, entrevistador: { ...ENTREVISTADOR_VAZIO, cpf: '111.111.111-11', email: 'x@' } });
    expect(Object.keys(e).sort()).toEqual(['cpf', 'email', 'nome', 'telefone', 'unidade']);
  });

  it('"Nenhum" é exclusivo nos encaminhamentos', () => {
    expect(alternarEncaminhamento(['POSTO', 'DOCUMENTACAO'], 'NENHUM')).toEqual(['NENHUM']);
    expect(alternarEncaminhamento(['NENHUM'], 'POSTO')).toEqual(['POSTO']);
    expect(alternarEncaminhamento(['POSTO', 'DOCUMENTACAO'], 'POSTO')).toEqual(['DOCUMENTACAO']);
    expect(descreverEncaminhamentos({ ...VALIDO, encaminhamentos: ['OUTRO'], outroEncaminhamento: 'CREAS' })).toBe('Outro: CREAS');
  });

  it('sugere o item 2 a partir do motivo e das condições da solicitação', () => {
    expect(sugerirFormulario({ motivo: 'AVERIGUACAO_UNIPESSOAL', condicoes: [] }, ENTREVISTADOR_VAZIO).motivosDomicilio).toEqual([
      'UNIPESSOAL',
    ]);
    expect(sugerirFormulario({ motivo: 'AVERIGUACAO_CADASTRAL', condicoes: [] }, ENTREVISTADOR_VAZIO).motivosDomicilio).toEqual([
      'QUALIFICACAO',
    ]);
    expect(sugerirFormulario({ motivo: 'DENUNCIA', condicoes: ['BAIXA_LOCOMOCAO'] }, ENTREVISTADOR_VAZIO).motivosDomicilio).toEqual([
      'IRREGULARIDADE',
      'LOCOMOCAO',
    ]);
    const outro = sugerirFormulario({ motivo: 'INCLUSAO', condicoes: [] }, VALIDO.entrevistador);
    expect(outro.motivosDomicilio).toEqual(['OUTRO']);
    expect(outro.outroMotivoDomicilio).not.toBe('');
    expect(outro.entrevistador).toEqual(VALIDO.entrevistador);
    expect(outro.entrevistador).not.toBe(VALIDO.entrevistador);
  });

  it('Unipessoal e Averiguação Cadastral são motivos separados; o que já estava registrado fica como Unipessoal', () => {
    // Código gravado nas solicitações de quando o motivo era "Averiguação Cadastral (Unipessoal)".
    expect(LABEL_MOTIVO.AVERIGUACAO_UNIPESSOAL).toBe('Unipessoal');
    expect(LABEL_MOTIVO.AVERIGUACAO_CADASTRAL).toBe('Averiguação Cadastral');
    // A prioridade de ninguém muda com a separação.
    expect(PONTOS_MOTIVO.AVERIGUACAO_UNIPESSOAL).toBe(25);
    expect(PONTOS_MOTIVO.AVERIGUACAO_CADASTRAL).toBe(25);
  });

  it('motivo Exclusão de Pessoa com Renda (CNIS): 20 pontos e item 2.5 com o nome do motivo', () => {
    expect(PONTOS_MOTIVO.EXCLUSAO_RENDA_CNIS).toBe(20);
    const cnis = sugerirFormulario({ motivo: 'EXCLUSAO_RENDA_CNIS', condicoes: [] }, ENTREVISTADOR_VAZIO);
    expect(cnis.motivosDomicilio).toEqual(['OUTRO']);
    expect(cnis.outroMotivoDomicilio).toBe('Exclusão de Pessoa com Renda (CNIS)');
  });
});

describe('Desatualização cadastral', () => {
  it('conta meses completos', () => {
    expect(mesesDesde('2026-11-15', HOJE)).toBe(1);
    expect(mesesDesde('2026-11-16', HOJE)).toBe(0);
    expect(mesesDesde('2024-12-15', HOJE)).toBe(24);
    expect(mesesDesde('2027-01-01', HOJE)).toBe(0);
  });

  it('soma 1 ponto por mês, até 48', () => {
    const base = { dataSolicitacao: '2026-12-15', motivo: 'INCLUSAO' as const, statusBeneficio: 'SEM_BENEFICIO' as const, condicoes: [] };
    expect(detalharScore(base, HOJE).desatualizacao).toBe(0);
    expect(detalharScore({ ...base, ultimaAtualizacao: '' }, HOJE).desatualizacao).toBe(0);
    const d = detalharScore({ ...base, ultimaAtualizacao: '2024-12-15' }, HOJE);
    expect(d.desatualizacao).toBe(24);
    expect(d.total).toBe(d.beneficio + d.motivo + d.condicoes + d.espera + 24);
    expect(detalharScore({ ...base, ultimaAtualizacao: '2018-01-01' }, HOJE).desatualizacao).toBe(48);
  });
});
