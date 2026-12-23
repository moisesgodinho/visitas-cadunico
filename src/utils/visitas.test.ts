import { describe, expect, it } from 'vitest';
import { criarVisitasExemplo } from '../data/mocks';
import { LIMITE_OBSERVACOES, LIMITE_TEXTO_CAMPO } from '../types';
import type { FormularioCampo, Visita } from '../types';
import { criarBusca } from './filtros';
import { mesesComRegistros, nomeDoMes, resumirMes } from './resumoMensal';
import { descreverTelefones, formatarTelefone, validarTelefone } from './telefone';
import { campoInvalidoVisita } from './validacaoVisita';
import { alterarTentativa, comStatus, descreverTentativa, normalizarVisitas, posicaoTentativa, registrarTentativa, regularizarVisita } from './visitas';

const base = criarVisitasExemplo(new Date(2026, 11, 15)).find((v) => v.status === 'PENDENTE')!;
const AGORA = '2026-12-15T13:00:00.000Z';
const FORM: FormularioCampo = {
  motivosDomicilio: ['QUALIFICACAO'],
  outroMotivoDomicilio: 'ignorado',
  encaminhamentos: ['POSTO'],
  outroEncaminhamento: '',
  entrevistador: { nome: ' Ana  Souza ', cpf: '529.982.247-25', unidade: 'CRAS Centro', telefone: '(31) 3245-0000', email: 'ana@exemplo.gov.br' },
};
const FORM_LIMPO: FormularioCampo = {
  ...FORM,
  outroMotivoDomicilio: '',
  entrevistador: { nome: 'Ana Souza', cpf: '52998224725', unidade: 'CRAS Centro', telefone: '3132450000', email: 'ana@exemplo.gov.br' },
};

describe('Regularização (Formulário de Campo)', () => {
  it('marca como Visitado com data e itens 4 e 5', () => {
    const v = regularizarVisita(base, { dataVisita: '2026-12-14', informacoes: '  Casa simples. ', conclusoes: 'Ok', formulario: FORM }, AGORA);
    expect(v.status).toBe('VISITADO');
    expect(v.regularizacao).toEqual({
      dataVisita: '2026-12-14',
      informacoes: 'Casa simples.',
      conclusoes: 'Ok',
      indicioIrregularidade: false,
      formulario: FORM_LIMPO,
      registradoEm: AGORA,
    });
  });

  it('guarda o registro no histórico quando volta para a fila', () => {
    const visitada = regularizarVisita(base, { dataVisita: '2026-12-14', informacoes: 'a', conclusoes: 'b', formulario: FORM }, AGORA);
    const reaberta = comStatus(visitada, 'PENDENTE');
    expect(reaberta.status).toBe('PENDENTE');
    expect(reaberta.regularizacao).toBeUndefined();
    expect(reaberta.regularizacoesAnteriores).toHaveLength(1);

    const nova = regularizarVisita(reaberta, { dataVisita: '2026-12-15', informacoes: 'c', conclusoes: 'd', formulario: FORM }, AGORA);
    expect(comStatus(nova, 'EM_ROTA').regularizacoesAnteriores).toHaveLength(2);
  });

  it('Pendente ↔ Em Rota não mexe no histórico', () => {
    expect(comStatus(base, 'EM_ROTA')).toEqual({ ...base, status: 'EM_ROTA' });
  });

  it('converte visitados gravados pela versão anterior (visitadoEm)', () => {
    const antiga = { ...base, status: 'VISITADO' as const, visitadoEm: '2026-12-10T15:00:00.000Z' };
    const [v] = normalizarVisitas([antiga as Visita & { visitadoEm: string }]);
    expect(v).not.toHaveProperty('visitadoEm');
    expect(v.regularizacao).toMatchObject({ dataVisita: '2026-12-10', informacoes: '', conclusoes: '' });
  });

  it('textos dos dados de exemplo respeitam o limite de 350 caracteres', () => {
    for (const v of criarVisitasExemplo()) {
      if (!v.regularizacao) continue;
      expect(v.regularizacao.informacoes.length).toBeLessThanOrEqual(LIMITE_TEXTO_CAMPO);
      expect(v.regularizacao.conclusoes.length).toBeLessThanOrEqual(LIMITE_TEXTO_CAMPO);
    }
  });
});

describe('Visita sem sucesso (item 3.2 do Formulário de Campo)', () => {
  const emRota = comStatus({ ...base, tentativas: undefined }, 'EM_ROTA');

  it('registra a tentativa e devolve a visita em rota para Pendente', () => {
    const v = registrarTentativa(
      emRota,
      {
        data: '2026-12-14',
        motivo: 'RUF_NAO_LOCALIZADO',
        outroMotivo: 'ignorado',
        observacoes: ' Ninguém em casa. ',
        comunicacaoOficial: true,
        formulario: FORM,
      },
      AGORA,
    );
    expect(v.status).toBe('PENDENTE');
    expect(v.tentativas).toEqual([
      {
        data: '2026-12-14',
        motivo: 'RUF_NAO_LOCALIZADO',
        outroMotivo: '',
        observacoes: 'Ninguém em casa.',
        comunicacaoOficial: true,
        registradoEm: AGORA,
        formulario: FORM_LIMPO,
      },
    ]);
  });

  it('acumula as tentativas e descreve o "Outro(s) motivo(s)"', () => {
    const t1 = registrarTentativa(emRota, { data: '2026-12-10', motivo: 'RUF_RECUSOU', outroMotivo: '', observacoes: '', comunicacaoOficial: true, formulario: FORM }, AGORA);
    const t2 = registrarTentativa(t1, { data: '2026-12-14', motivo: 'OUTRO', outroMotivo: ' Cão bravo ', observacoes: '', formulario: FORM }, AGORA);
    expect(t2.tentativas).toHaveLength(2);
    expect(descreverTentativa(t2.tentativas![1])).toBe('Outro: Cão bravo');
    expect(descreverTentativa(t2.tentativas![0])).not.toMatch(/^Outro/);
    // A Comunicação Oficial só se aplica ao RUF não localizado.
    expect(t1.tentativas![0]).not.toHaveProperty('comunicacaoOficial');
  });

  it('corrige e exclui uma tentativa sem mexer nas outras nem na situação da solicitação', () => {
    const nova = (data: string) => ({ data, motivo: 'RUF_RECUSOU' as const, outroMotivo: '', observacoes: '', formulario: FORM });
    const t1 = registrarTentativa(emRota, nova('2026-12-10'), '2026-12-10T12:00:00.000Z');
    const duas = comStatus(registrarTentativa(t1, nova('2026-12-14'), '2026-12-14T12:00:00.000Z'), 'EM_ROTA');

    const primeira = { indice: 0, registradoEm: '2026-12-10T12:00:00.000Z' };
    const corrigida = alterarTentativa(
      duas,
      primeira,
      { ...nova('2026-12-11'), motivo: 'RUF_NAO_LOCALIZADO', comunicacaoOficial: true },
      AGORA,
    )!;
    expect(corrigida.status).toBe('EM_ROTA');
    expect(corrigida.tentativas![0]).toMatchObject({
      data: '2026-12-11',
      motivo: 'RUF_NAO_LOCALIZADO',
      comunicacaoOficial: true,
      registradoEm: '2026-12-10T12:00:00.000Z',
    });
    expect(corrigida.tentativas![1]).toEqual(duas.tentativas![1]);

    const excluida = alterarTentativa(duas, primeira, null, AGORA)!;
    expect(excluida.status).toBe('EM_ROTA');
    expect(excluida.tentativas).toEqual([duas.tentativas![1]]);
    // Já excluída por outra pessoa.
    expect(alterarTentativa(excluida, primeira, null, AGORA)).toBeNull();
    // Um colega excluiu a primeira enquanto a segunda estava aberta: a segunda mudou de posição, mas é encontrada.
    expect(posicaoTentativa(excluida, { indice: 1, registradoEm: '2026-12-14T12:00:00.000Z' })).toBe(0);
  });

  it('tentativas com a mesma data/hora de registro (dados importados) são distinguidas pela posição', () => {
    const tres = criarVisitasExemplo(new Date(2026, 11, 15)).find((v) => v.tentativas?.length === 3)!;
    const ref = { indice: 2, registradoEm: tres.tentativas![2].registradoEm };
    expect(tres.tentativas![0].registradoEm).toBe(ref.registradoEm);
    expect(alterarTentativa(tres, ref, null, AGORA)!.tentativas).toEqual(tres.tentativas!.slice(0, 2));
  });

  it('tentativas dos dados de exemplo são posteriores à solicitação e não futuras', () => {
    const hoje = '2026-12-15';
    const comTentativas = criarVisitasExemplo(new Date(2026, 11, 15)).filter((v) => v.tentativas?.length);
    expect(comTentativas.length).toBeGreaterThan(0);
    for (const v of comTentativas) {
      for (const t of v.tentativas!) {
        expect(t.data >= v.dataSolicitacao && t.data <= hoje).toBe(true);
      }
    }
  });
});

describe('Telefones e prontuário', () => {
  it('aplica a máscara de fixo e de celular', () => {
    expect(formatarTelefone('31')).toBe('(31');
    expect(formatarTelefone('3132451180')).toBe('(31) 3245-1180');
    expect(formatarTelefone('31988127745')).toBe('(31) 98812-7745');
    expect(formatarTelefone('(31) 98812-77459999')).toBe('(31) 98812-7745');
  });

  it('exige DDD + número', () => {
    expect(validarTelefone('(31) 3245-1180')).toBe(true);
    expect(validarTelefone('(31) 98812-7745')).toBe(true);
    expect(validarTelefone('98812-7745')).toBe(false);
  });

  it('descreve os telefones marcando os de recado', () => {
    expect(
      descreverTelefones([
        { numero: '31988127745', recado: false },
        { numero: '3132451180', recado: true },
      ]),
    ).toBe('(31) 98812-7745; (31) 3245-1180 (recado)');
  });

  it('dados gravados antes dos campos novos ficam com telefones e prontuário vazios', () => {
    const { telefones: _t, prontuario: _p, ...antiga } = criarVisitasExemplo()[0];
    const [v] = normalizarVisitas([antiga]);
    expect(v.telefones).toEqual([]);
    expect(v.prontuario).toBe('');
  });

  it('tipo de cadastro: vazio em dados antigos; valor desconhecido é descartado; campo validado', () => {
    const { tipoCadastro: _t, ...antiga } = criarVisitasExemplo()[0];
    const [semCampo, transferencia, estranho] = normalizarVisitas([
      antiga,
      { ...antiga, tipoCadastro: 'TRANSFERENCIA' },
      { ...antiga, tipoCadastro: 'OUTRO' as never },
    ]);
    expect([semCampo.tipoCadastro, transferencia.tipoCadastro, estranho.tipoCadastro]).toEqual(['', 'TRANSFERENCIA', '']);
    const bruta = antiga as unknown as Record<string, unknown>;
    expect(campoInvalidoVisita({ ...bruta, tipoCadastro: 'NOVO' })).toBeNull();
    expect(campoInvalidoVisita({ ...bruta, tipoCadastro: '' })).toBeNull();
    expect(campoInvalidoVisita(bruta)).toBeNull();
    expect(campoInvalidoVisita({ ...bruta, tipoCadastro: 'OUTRO' })).toBe('tipoCadastro');
  });

  it('CPF vazio é aceito (pessoa sem CPF); CPF incompleto, não', () => {
    const bruta = criarVisitasExemplo()[0] as unknown as Record<string, unknown>;
    expect(campoInvalidoVisita({ ...bruta, cpf: '' })).toBeNull();
    expect(campoInvalidoVisita({ ...bruta, cpf: '123' })).toBe('cpf');
    expect(campoInvalidoVisita({ ...bruta, cpf: undefined })).toBe('cpf');
  });

  it('observações: vazias em dados antigos; texto longo demais é recusado pelo servidor', () => {
    const { observacoes: _o, ...antiga } = criarVisitasExemplo()[0];
    const [semCampo, comTexto] = normalizarVisitas([antiga, { ...antiga, observacoes: 'Vai solicitar BPC' }]);
    expect([semCampo.observacoes, comTexto.observacoes]).toEqual(['', 'Vai solicitar BPC']);
    const bruta = antiga as unknown as Record<string, unknown>;
    expect(campoInvalidoVisita({ ...bruta, observacoes: 'x'.repeat(LIMITE_OBSERVACOES) })).toBeNull();
    expect(campoInvalidoVisita({ ...bruta, observacoes: 'x'.repeat(LIMITE_OBSERVACOES + 1) })).toBe('observacoes');
    expect(campoInvalidoVisita({ ...bruta, observacoes: 12 })).toBe('observacoes');
  });

  it('código familiar e CEP: vazios em dados antigos; valores fora do formato são descartados', () => {
    const { codigoFamiliar: _c, cep: _e, ...antiga } = criarVisitasExemplo()[0];
    const [semCampos] = normalizarVisitas([antiga]);
    expect([semCampos.codigoFamiliar, semCampos.cep]).toEqual(['', '']);
    const [ok, ruim] = normalizarVisitas([
      { ...antiga, codigoFamiliar: '00123456789', cep: '01234-567' },
      { ...antiga, codigoFamiliar: '123', cep: 'abc' },
    ]);
    expect([ok.codigoFamiliar, ok.cep]).toEqual(['00123456789', '01234567']);
    expect([ruim.codigoFamiliar, ruim.cep]).toEqual(['', '']);
  });

  it('a busca encontra por telefone e por prontuário', () => {
    const v = criarVisitasExemplo()[0];
    expect(criarBusca('(31) 98812')(v)).toBe(true);
    expect(criarBusca(v.prontuario)(v)).toBe(true);
    expect(criarBusca('(31) 00000')(v)).toBe(false);
  });
});

describe('Resumo mensal das visitas', () => {
  it('conta realizadas, não realizadas por motivo, comunicações e indícios do mês', () => {
    const v1 = regularizarVisita(
      registrarTentativa(
        { ...base, tentativas: undefined },
        { data: '2026-11-28', motivo: 'RUF_NAO_LOCALIZADO', outroMotivo: '', observacoes: '', comunicacaoOficial: true, formulario: FORM },
        AGORA,
      ),
      { dataVisita: '2026-12-03', informacoes: 'a', conclusoes: 'b', indicioIrregularidade: true, formulario: FORM },
      AGORA,
    );
    const v2 = registrarTentativa(
      registrarTentativa(
        { ...base, id: 'outra', tentativas: undefined },
        { data: '2026-12-02', motivo: 'RUF_RECUSOU', outroMotivo: '', observacoes: '', formulario: FORM },
        AGORA,
      ),
      { data: '2026-12-09', motivo: 'RUF_NAO_LOCALIZADO', outroMotivo: '', observacoes: '', comunicacaoOficial: true, formulario: FORM },
      AGORA,
    );
    // A visita reaberta mantém o registro anterior, que continua contando no mês em que aconteceu.
    const reaberta = comStatus(v1, 'PENDENTE');

    const dez = resumirMes([reaberta, v2], '2026-12');
    expect(dez.realizadas).toBe(1);
    expect(dez.indicios).toBe(1);
    expect(dez.naoRealizadas).toBe(2);
    expect(dez.comunicacoesOficiais).toBe(1);
    expect(dez.porMotivo).toEqual([
      { motivo: 'RUF_NAO_LOCALIZADO', quantidade: 1 },
      { motivo: 'RUF_RECUSOU', quantidade: 1 },
    ]);
    expect(resumirMes([reaberta, v2], '2026-11')).toMatchObject({ realizadas: 0, naoRealizadas: 1, comunicacoesOficiais: 1 });
    expect(mesesComRegistros([reaberta, v2], '2027-01')).toEqual(['2027-01', '2026-12', '2026-11']);
    expect(nomeDoMes('2026-03')).toBe('Março/2026');
  });
});
