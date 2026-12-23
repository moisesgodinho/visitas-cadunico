import { describe, expect, it } from 'vitest';
import { agruparRuas, cepDaRua } from './ruas';

const RUAS = agruparRuas([
  { tipoLogradouro: 'RUA', rua: 'DAS FLORES', bairro: 'CENTRO', cep: '30110000', total: 5 },
  // Mesma rua com outra grafia (solicitação antiga, tipo junto do nome) e um CEP digitado errado.
  { rua: 'Rua das  Flores', bairro: 'Centro', cep: '30110999' },
  { tipoLogradouro: 'RUA', rua: 'DAS FLORES', bairro: 'VILA NOVA', cep: '30220000' },
  { tipoLogradouro: 'AVENIDA', rua: 'BRASIL', bairro: 'CENTRO', cep: '30130000' },
  { tipoLogradouro: 'RUA', rua: 'BRASIL', bairro: 'CENTRO', cep: '30140000' },
  { tipoLogradouro: 'RUA', rua: 'DIVIDIDA', bairro: 'CENTRO', cep: '30150001' },
  { tipoLogradouro: 'RUA', rua: 'DIVIDIDA', bairro: 'CENTRO', cep: '30150002' },
  { tipoLogradouro: 'RUA', rua: 'NOVA', bairro: 'CENTRO', cep: '' },
  { tipoLogradouro: '', rua: '', bairro: 'CENTRO', cep: '30160000' },
]);
const cep = (tipoLogradouro: string, rua: string, bairro = '') => cepDaRua(RUAS, { tipoLogradouro, rua, bairro });

describe('Ruas conhecidas', () => {
  it('junta grafias da mesma rua por bairro, com o CEP mais usado, das mais usadas para as menos', () => {
    expect(RUAS[0]).toEqual({ tipoLogradouro: 'RUA', rua: 'DAS FLORES', bairro: 'CENTRO', cep: '30110000', total: 6 });
    expect(RUAS.filter((r) => r.rua === 'DAS FLORES').map((r) => r.bairro)).toEqual(['CENTRO', 'VILA NOVA']);
    expect(RUAS.some((r) => !r.rua)).toBe(false);
  });

  it('CEP pela rua: usa o tipo e o bairro para distinguir ruas de mesmo nome', () => {
    expect(cep('RUA', 'DAS FLORES', 'CENTRO')).toBe('30110000');
    expect(cep('RUA', 'das flores', 'Vila Nova')).toBe('30220000');
    expect(cep('AVENIDA', 'BRASIL')).toBe('30130000');
    expect(cep('', 'RUA BRASIL')).toBe('30140000');
  });

  it('na dúvida, não preenche: CEPs diferentes, bairro em que a rua nunca apareceu, rua desconhecida', () => {
    expect(cep('RUA', 'DAS FLORES')).toBe('');
    expect(cep('', 'BRASIL')).toBe('');
    expect(cep('RUA', 'DAS FLORES', 'SANTA LUZIA')).toBe('');
    expect(cep('RUA', 'DIVIDIDA', 'CENTRO')).toBe('');
    expect(cep('RUA', 'NOVA', 'CENTRO')).toBe('');
    expect(cep('RUA', 'QUE NAO EXISTE')).toBe('');
    expect(cep('RUA', '')).toBe('');
  });
});
