import { describe, expect, it } from 'vitest';
import { criarRegioesExemplo, criarVisitasExemplo } from '../data/mocks';
import type { TentativaSemSucesso, Visita } from '../types';
import { completarConfig } from './config';
import { completarCPF, formatarCPF, validarCPF } from './cpf';
import { brParaISO, diasDesde, isoParaBR, mascaraData } from './date';
import { encontrarRegiao, nomeDeBairro } from './regioes';
import { ordenarRoteiro } from './roteiro';
import { detalharScore, nivelPorScore, priorizar, priorizarFila } from './score';

const HOJE = new Date(2026, 11, 15); // 15/12/2026

function visita(parcial: Partial<Visita>): Visita {
  return {
    id: 'x',
    dataSolicitacao: '2026-12-15',
    nome: 'Fulano de Tal',
    cpf: '52998224725',
    telefones: [],
    prontuario: '',
    tipoCadastro: '',
    codigoFamiliar: '',
    cep: '',
    ultimaAtualizacao: '',
    dispensa: '',
    observacoes: '',
    tipoLogradouro: 'RUA',
    rua: 'A',
    numero: '1',
    complemento: '',
    bairro: 'Centro',
    referencia: '',
    motivo: 'INCLUSAO',
    condicoes: [],
    beneficio: '',
    statusBeneficio: 'SEM_BENEFICIO',
    status: 'PENDENTE',
    criadoEm: '',
    atualizadoEm: '',
    ...parcial,
  };
}

describe('CPF', () => {
  it('valida dígitos verificadores', () => {
    expect(validarCPF('529.982.247-25')).toBe(true);
    expect(validarCPF('529.982.247-24')).toBe(false);
    expect(validarCPF('111.111.111-11')).toBe(false);
    expect(validarCPF('123')).toBe(false);
  });

  it('aplica máscara progressiva', () => {
    expect(formatarCPF('5299')).toBe('529.9');
    expect(formatarCPF('52998224725999')).toBe('529.982.247-25');
  });

  it('gera CPFs válidos para os mocks', () => {
    expect(validarCPF(completarCPF('123456789'))).toBe(true);
    for (const v of criarVisitasExemplo(HOJE)) expect(validarCPF(v.cpf)).toBe(true);
  });

  it('mocks não têm CPFs repetidos', () => {
    const cpfs = criarVisitasExemplo(HOJE).map((v) => v.cpf);
    expect(new Set(cpfs).size).toBe(cpfs.length);
  });
});

describe('Datas', () => {
  it('converte entre DD/MM/AAAA e ISO', () => {
    expect(brParaISO('15/12/2026')).toBe('2026-12-15');
    expect(brParaISO('31/02/2026')).toBeNull();
    expect(brParaISO('1/2/2026')).toBeNull();
    expect(isoParaBR('2026-01-05')).toBe('05/01/2026');
    expect(mascaraData('15122026')).toBe('15/12/2026');
  });

  it('conta dias corridos sem valores negativos', () => {
    expect(diasDesde('2026-12-05', HOJE)).toBe(10);
    expect(diasDesde('2026-12-15', HOJE)).toBe(0);
    expect(diasDesde('2026-12-20', HOJE)).toBe(0);
    // Atravessa o fim do horário de verão/ano sem erro de arredondamento
    expect(diasDesde('2025-12-15', HOJE)).toBe(365);
  });
});

describe('Pontuação', () => {
  it('soma benefício + motivo + condições + dias de espera', () => {
    const d = detalharScore(
      visita({
        statusBeneficio: 'BLOQUEADO',
        motivo: 'DENUNCIA',
        condicoes: ['IDOSO', 'PCD'],
        dataSolicitacao: '2026-12-05',
      }),
      HOJE,
    );
    expect(d).toEqual({ beneficio: 50, motivo: 30, condicoes: 55, espera: 10, desatualizacao: 0, tentativas: 0, total: 145 });
  });

  it('urgência técnica sozinha já garante prioridade alta', () => {
    const v = priorizar(visita({ condicoes: ['URGENCIA_TECNICA'] }), [], HOJE);
    expect(v.score).toBe(5 + 10 + 100);
    expect(v.nivel).toBe('ALTA');
  });

  it('classifica nos limites corretos', () => {
    expect(nivelPorScore(80)).toBe('ALTA');
    expect(nivelPorScore(79)).toBe('MEDIA');
    expect(nivelPorScore(45)).toBe('MEDIA');
    expect(nivelPorScore(44)).toBe('BAIXA');
  });

  it('ordena por pontuação e mantém visitados no final', () => {
    const fila = priorizarFila(
      [
        visita({ id: 'baixa' }),
        visita({ id: 'visitada-alta', condicoes: ['URGENCIA_TECNICA'], status: 'VISITADO' }),
        visita({ id: 'alta', statusBeneficio: 'BLOQUEADO', motivo: 'DENUNCIA' }),
        visita({ id: 'em-rota', statusBeneficio: 'ATIVO', status: 'EM_ROTA' }),
      ],
      [],
      HOJE,
    );
    expect(fila.map((v) => v.id)).toEqual(['alta', 'em-rota', 'baixa', 'visitada-alta']);
  });

  const tentativa = (data: string): TentativaSemSucesso => ({
    data,
    motivo: 'DOMICILIO_NAO_LOCALIZADO',
    outroMotivo: '',
    observacoes: '',
    registradoEm: `${data}T10:00:00.000Z`,
  });

  it('tentativa sem sucesso desce a família na fila; contam até 3', () => {
    const base = { statusBeneficio: 'BLOQUEADO', motivo: 'DENUNCIA', dataSolicitacao: '2026-12-05' } as const;
    const sem = detalharScore(visita(base), HOJE);
    const duas = detalharScore(visita({ ...base, tentativas: [tentativa('2026-12-10'), tentativa('2026-12-12')] }), HOJE);
    expect(duas.tentativas).toBe(30);
    expect(duas.total).toBe(sem.total - 30);
    const cinco = visita({ ...base, tentativas: ['01', '02', '03', '04', '05'].map((d) => tentativa(`2026-12-${d}`)) });
    expect(detalharScore(cinco, HOJE).tentativas).toBe(45);
    // Pontos por tentativa ajustados em Configurações; 0 desliga o desconto.
    expect(detalharScore(cinco, HOJE, 10).tentativas).toBe(30);
    expect(detalharScore(cinco, HOJE, 0).total).toBe(sem.total);
  });

  it('a família que desceu volta a subir com os dias de espera', () => {
    const pedidos = [
      visita({ id: 'com-tentativa', dataSolicitacao: '2026-12-01', tentativas: [tentativa('2026-12-10')] }),
      visita({ id: 'mais-nova', dataSolicitacao: '2026-12-05' }),
    ];
    // Pedida 4 dias antes, mas a tentativa tirou 15 pontos: fica atrás.
    expect(priorizarFila(pedidos, [], HOJE).map((v) => v.id)).toEqual(['mais-nova', 'com-tentativa']);
    // Sem desconto, a mais antiga vem na frente.
    expect(priorizarFila(pedidos, [], HOJE, 0).map((v) => v.id)).toEqual(['com-tentativa', 'mais-nova']);
  });

  it('configuração salva antes da opção existir fica com 15 pontos por tentativa', () => {
    expect(completarConfig({ tentativasParaComunicar: 3 }).pontosPorTentativa).toBe(15);
    expect(completarConfig({ pontosPorTentativa: 0 }).pontosPorTentativa).toBe(0);
    expect(completarConfig({ pontosPorTentativa: 99 }).pontosPorTentativa).toBe(15);
    expect(completarConfig({ pontosPorTentativa: 2.5 }).pontosPorTentativa).toBe(15);
  });
});

describe('Regiões e roteiro', () => {
  const regioes = criarRegioesExemplo();

  it('encontra a região ignorando acentos e maiúsculas', () => {
    expect(encontrarRegiao('sao jose', regioes)?.id).toBe('reg-1');
    expect(encontrarRegiao('  SÍTIO  boa vista ', regioes)?.id).toBe('reg-3');
    expect(encontrarRegiao('Bairro Inexistente', regioes)).toBeNull();
  });

  it('nome de bairro no padrão do Cadastro Único: maiúsculas, sem acentos, espaços simples', () => {
    expect(nomeDeBairro('PARQUE DAS FLORES')).toBe('PARQUE DAS FLORES');
    expect(nomeDeBairro('  Vila  São José II ')).toBe('VILA SAO JOSE II');
    expect(nomeDeBairro('Jardim América')).toBe('JARDIM AMERICA');
  });

  it('ordena o roteiro: bairro de origem, depois bairro, rua e número', () => {
    const lista = [
      visita({ id: 'a', bairro: 'Vila Nova', rua: 'Rua B', numero: '10' }),
      visita({ id: 'b', bairro: 'Centro', rua: 'Rua Z', numero: '1' }),
      visita({ id: 'c', bairro: 'Vila Nova', rua: 'Rua B', numero: '9' }),
      visita({ id: 'd', bairro: 'São José', rua: 'Rua A', numero: '1' }),
    ].map((v) => priorizar(v, regioes, HOJE));
    expect(ordenarRoteiro(lista, 'Vila Nova').map((v) => v.id)).toEqual(['c', 'a', 'b', 'd']);
  });
});
