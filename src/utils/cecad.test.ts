import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import type { FamiliaCecad } from './cecad';
import { ErroBaseCecad, lerPlanilhasCecad, mesReferencia, preencherComCecad, validarBaseCecad } from './cecad';
import { ErroPlanilha, linhasXlsx } from './leitorXlsx';

/** Planilha como as extraídas do CECAD: cabeçalho com espaço antes do nome e números no lugar de textos. */
async function planilha(nome: string, cabecalho: string[], linhas: unknown[][], aba = 'tudo'): Promise<File> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(aba);
  ws.addRow(cabecalho.map((c, i) => (i === 0 ? c : ` ${c}`)));
  for (const l of linhas) ws.addRow(l);
  const buf = await wb.xlsx.writeBuffer();
  return new File([new Uint8Array(buf as ArrayBuffer)], nome);
}

const COLUNAS_FAMILIA = [
  'd.cd_ibge',
  'd.cod_familiar_fam',
  'd.dat_atual_fam',
  'd.nom_localidade_fam',
  'd.nom_tip_logradouro_fam',
  'd.nom_titulo_logradouro_fam',
  'd.nom_logradouro_fam',
  'd.num_logradouro_fam',
  'd.des_complemento_fam',
  'd.des_complemento_adic_fam',
  'd.num_cep_logradouro_fam',
  'd.txt_referencia_local_fam',
  'd.marc_pbf',
  'd.cod_local_domic_fam',
  'd.num_ddd_contato_1_fam',
  'd.num_tel_contato_1_fam',
  'd.ic_tipo_contato_1_fam',
  'd.num_tel_contato_2_fam',
  'd.num_ddd_contato_2_fam',
  'd.ic_tipo_contato_2_fam',
  'd.ref_cad',
];
const COLUNAS_PESSOA = [
  'p.cod_familiar_fam',
  'p.nom_pessoa',
  'p.num_cpf_pessoa',
  'p.dta_nasc_pessoa',
  'p.cod_deficiencia_memb',
  'p.marc_pbf',
  'p.ref_cad',
];
const dia = (iso: string) => new Date(`${iso}T00:00:00Z`);
const REF = dia('2026-07-31');

// Família 123456789 (código 00123456789): urbana, com Bolsa Família, dois telefones (o segundo de recado).
const FAMILIA_1 = [
  3106200, 123456789, dia('2024-05-10'), 'PARQUE DAS FLORES', 'RUA', null, 'DAS  HORTENSIAS', 210, 'CASA 2', 'FUNDOS',
  1234567, 'PERTO DA PADARIA', 1, 1, 31, 999998888, 'L', 32104455, 31, 'O', REF,
];
// Família 987654321: rural, sem Bolsa Família, telefone "não tem".
const FAMILIA_2 = [
  3106200, 987654321, dia('2025-01-20'), 'POVOADO LAGOA', 'ESTRADA', null, 'DA LAGOA', 'SN', null, null,
  35700000, null, 0, 2, null, null, 'N', null, null, 'N', REF,
];
// CPFs válidos; 11144477735 vira número 11144477735, e 01234567890 perde o zero (1234567890).
const PESSOAS = [
  [123456789, 'MARIA APARECIDA DOS SANTOS', 1234567890, dia('1990-02-01'), 2, 1, REF],
  [123456789, 'JOSE DOS SANTOS', null, dia('1958-06-15'), 1, 1, REF], // sem CPF: conta para idoso e PcD
  [987654321, 'JOAO DA LAGOA', 11144477735, dia('1980-10-10'), 2, 0, REF],
  [987654321, 'CPF INVALIDO', 11144477700, dia('1985-01-01'), 2, 0, REF],
  [555555555, 'SEM FAMILIA NA PLANILHA', 52998224725, dia('2000-01-01'), 2, 0, REF],
];

describe('Leitura de .xlsx linha a linha', () => {
  it('lê textos, números, datas (série do Excel) e células vazias como o exceljs gravou', async () => {
    const arquivo = await planilha('t.xlsx', ['a', 'b', 'c', 'd'], [
      ['texto & <especial>', 12345678901, null, dia('2026-07-31')],
      [null, 'só no meio', true],
    ]);
    const linhas = [];
    for await (const l of linhasXlsx(arquivo)) linhas.push(l);
    expect(linhas).toEqual([
      ['a', ' b', ' c', ' d'],
      ['texto & <especial>', 12345678901, null, 46234],
      [null, 'só no meio', true],
    ]);
  });

  it('recusa arquivo que não é .xlsx', async () => {
    const falso = new File(['nome;cpf\nfulano;123'], 'x.xlsx');
    await expect(async () => {
      for await (const _ of linhasXlsx(falso)) void _;
    }).rejects.toThrow(ErroPlanilha);
  });
});

describe('Base do CECAD a partir das planilhas', () => {
  const COLUNAS_TUDO = [...COLUNAS_FAMILIA, ...COLUNAS_PESSOA];
  const tudo = () =>
    planilha('TUDO.xlsx', COLUNAS_TUDO, [
      [...FAMILIA_1, ...PESSOAS[0]],
      [...FAMILIA_1, ...PESSOAS[1]],
      [...FAMILIA_2, ...PESSOAS[2]],
      [...FAMILIA_2, ...PESSOAS[3]],
    ]);

  it('TUDO.xlsx: repõe os zeros, junta endereço e telefones e marca idoso/PcD pela família inteira', async () => {
    const { base, linhas, semFamilia } = await lerPlanilhasCecad([await tudo()]);
    expect(linhas).toBe(4);
    expect(semFamilia).toBe(0);
    expect(base.referencia).toBe('2026-07-31');
    expect(base.pessoas).toEqual([
      { cpf: '01234567890', nome: 'MARIA APARECIDA DOS SANTOS', codigoFamiliar: '00123456789' },
      { cpf: '11144477735', nome: 'JOAO DA LAGOA', codigoFamiliar: '00987654321' },
    ]);
    const [f1, f2] = base.familias;
    expect(f1).toEqual<FamiliaCecad>({
      codigoFamiliar: '00123456789',
      tipoLogradouro: 'RUA',
      rua: 'DAS HORTENSIAS',
      numero: '210',
      complemento: 'CASA 2, FUNDOS',
      bairro: 'PARQUE DAS FLORES',
      referencia: 'PERTO DA PADARIA',
      cep: '01234567',
      telefones: [
        { numero: '31999998888', recado: false },
        { numero: '3132104455', recado: true },
      ],
      ultimaAtualizacao: '2024-05-10',
      bolsaFamilia: true,
      rural: false,
      temPcd: true,
      nascimentoMaisVelho: '1958-06-15',
    });
    expect(f2).toMatchObject({ tipoLogradouro: 'ESTRADA', rua: 'DA LAGOA', numero: 'SN', cep: '35700000', telefones: [], rural: true, temPcd: false });
  });

  it('PESSOA.xlsx + FAMILIA.xlsx dá o mesmo resultado; só PESSOA.xlsx avisa quem ficou sem família', async () => {
    const pessoa = await planilha('PESSOA.xlsx', COLUNAS_PESSOA, PESSOAS, 'pessoa');
    const familia = await planilha('FAMILIA.xlsx', COLUNAS_FAMILIA, [FAMILIA_1, FAMILIA_2], 'familia');
    const separadas = await lerPlanilhasCecad([pessoa, familia]);
    const juntas = await lerPlanilhasCecad([await tudo()]);
    expect(separadas.base.familias).toEqual(juntas.base.familias);
    expect(separadas.base.pessoas).toHaveLength(3);
    expect(separadas.semFamilia).toBe(1); // a pessoa da família 555555555

    const soPessoa = await lerPlanilhasCecad([await planilha('PESSOA.xlsx', COLUNAS_PESSOA, PESSOAS, 'pessoa')]);
    expect(soPessoa.base.familias).toEqual([]);
    expect(soPessoa.semFamilia).toBe(3);
  });

  it('recusa planilha que não é do CECAD, arquivo que não é .xlsx e planilha sem CPF', async () => {
    const outra = await planilha('outra.xlsx', ['nome', 'cpf'], [['Fulano', 52998224725]]);
    await expect(lerPlanilhasCecad([outra])).rejects.toThrow(/não parece uma extração do CECAD/);
    await expect(lerPlanilhasCecad([new File(['a;b'], 'pessoa.csv')])).rejects.toThrow(/não é uma planilha .xlsx/);
    const familia = await planilha('FAMILIA.xlsx', COLUNAS_FAMILIA, [FAMILIA_1], 'familia');
    await expect(lerPlanilhasCecad([familia])).rejects.toThrow(/Nenhuma pessoa com CPF/);
  });
});

describe('Base do CECAD no servidor e no formulário', () => {
  const familia: FamiliaCecad = {
    codigoFamiliar: '00123456789',
    tipoLogradouro: 'RUA',
    rua: 'A',
    numero: '1',
    complemento: '',
    bairro: 'CENTRO',
    referencia: '',
    cep: '01234567',
    telefones: [{ numero: '31999998888', recado: false }],
    ultimaAtualizacao: '2024-05-10',
    bolsaFamilia: true,
    rural: true,
    temPcd: false,
    nascimentoMaisVelho: '1966-12-16',
  };
  const pessoa = { cpf: '11144477735', nome: 'MARIA', codigoFamiliar: '00123456789' };

  it('valida o que chega ao servidor e descarta campos desconhecidos', () => {
    const ok = validarBaseCecad({ referencia: '', familias: [{ ...familia, renda: 900 }], pessoas: [{ ...pessoa, nis: '1' }] });
    expect(ok.familias[0]).toEqual(familia);
    expect(ok.pessoas[0]).toEqual(pessoa);
    expect(() => validarBaseCecad({ referencia: '', familias: [], pessoas: [] })).toThrow(ErroBaseCecad);
    expect(() =>
      validarBaseCecad({ referencia: '', familias: [{ ...familia, telefones: [{ numero: '123', recado: false }] }], pessoas: [pessoa] }),
    ).toThrow(/telefones/);
    expect(() => validarBaseCecad({ referencia: '', familias: [], pessoas: [{ ...pessoa, cpf: '11144477700' }] })).toThrow(/pessoa 1/);
  });

  it('pessoa idosa a partir dos 60 anos completos na data da consulta; PcD, zona rural e Bolsa Família', () => {
    const vespera = preencherComCecad(pessoa, familia, new Date(2026, 11, 15));
    expect(vespera.condicoes).toEqual(['ZONA_RURAL']);
    const aniversario = preencherComCecad(pessoa, { ...familia, temPcd: true }, new Date(2026, 11, 16));
    expect(aniversario.condicoes).toEqual(['IDOSO', 'PCD', 'ZONA_RURAL']);
    expect(aniversario).toMatchObject({ nome: 'MARIA', codigoFamiliar: '00123456789', beneficio: 'Bolsa Família', cep: '01234567' });
    // Sem a família (só PESSOA.xlsx): nome e código familiar.
    expect(preencherComCecad(pessoa, null, new Date(2026, 11, 16))).toMatchObject({ nome: 'MARIA', rua: '', condicoes: [] });
    // Data de atualização no futuro (relógio errado) fica de fora.
    expect(preencherComCecad(pessoa, { ...familia, ultimaAtualizacao: '2027-01-01' }, new Date(2026, 11, 16)).ultimaAtualizacao).toBe('');
    expect(mesReferencia('2026-07-31')).toBe('07/2026');
  });

  it('tipo de logradouro: separado na base nova; na base carregada antes, sai do começo do nome', () => {
    const hoje = new Date(2026, 11, 16);
    expect(preencherComCecad(pessoa, familia, hoje)).toMatchObject({ tipoLogradouro: 'RUA', rua: 'A' });
    const { tipoLogradouro: _t, ...antiga } = familia;
    expect(preencherComCecad(pessoa, { ...antiga, rua: 'TRAVESSA DAS FLORES' }, hoje)).toMatchObject({
      tipoLogradouro: 'TRAVESSA',
      rua: 'DAS FLORES',
    });
    // Base antiga enviada de novo ao servidor: fica com o tipo vazio.
    const base = validarBaseCecad({ referencia: '', familias: [{ ...antiga, rua: 'RUA A' }], pessoas: [pessoa] });
    expect(base.familias[0]).toMatchObject({ tipoLogradouro: '', rua: 'RUA A' });
  });
});
