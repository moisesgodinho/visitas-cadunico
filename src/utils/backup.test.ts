import { describe, expect, it } from 'vitest';
import { criarRegioesExemplo, criarVisitasExemplo } from '../data/mocks';
import type { Visita } from '../types';
import {
  backupAtrasado,
  descreverUltimoBackup,
  ErroBackup,
  FORMATO_BACKUP,
  lerBackup,
  montarBackup,
  nomeArquivoBackup,
} from './backup';
import { CONFIG_PADRAO } from './config';

const AGORA = new Date(2026, 11, 16, 9, 5);
const conteudo = () => ({
  visitas: criarVisitasExemplo(AGORA),
  regioes: criarRegioesExemplo(),
  config: { ...CONFIG_PADRAO, tentativasParaComunicar: 4, orgao: 'Prefeitura' },
});
const texto = (x: unknown) => JSON.stringify(x);

describe('Backup', () => {
  it('ida e volta preserva solicitações, regiões e configurações', () => {
    const c = conteudo();
    const arquivo = montarBackup(c, AGORA, '1.0.0');
    expect(arquivo).toMatchObject({ formato: FORMATO_BACKUP, versao: 1, versaoApp: '1.0.0' });
    expect(arquivo.totais).toEqual({ visitas: c.visitas.length, regioes: c.regioes.length });
    const lido = lerBackup(texto(arquivo));
    expect(lido.visitas).toEqual(c.visitas);
    expect(lido.regioes).toEqual(c.regioes);
    expect(lido.config).toEqual(c.config);
    expect(lido.geradoEm).toBe(AGORA.toISOString());
  });

  it('nome do arquivo com data e hora', () => {
    expect(nomeArquivoBackup(AGORA)).toBe('backup-visitas-cadunico_2026-12-16_0905.json');
    expect(nomeArquivoBackup(AGORA, true)).toBe('backup-antes-de-importar_2026-12-16_0905.json');
  });

  it('completa campos ausentes de backups antigos', () => {
    const c = conteudo();
    const antiga = { ...c.visitas[0] } as Partial<Visita>;
    delete antiga.telefones;
    delete antiga.dispensa;
    const arquivo = montarBackup(c, AGORA, '1.0.0');
    const bruto = { ...arquivo, dados: { visitas: [antiga], regioes: [], config: { tentativasParaComunicar: 99 } } };
    const lido = lerBackup(texto(bruto));
    expect(lido.visitas[0].telefones).toEqual([]);
    expect(lido.visitas[0].dispensa).toBe('');
    // Configuração fora do intervalo volta ao padrão.
    expect(lido.config).toEqual(CONFIG_PADRAO);
  });

  it('recusa arquivos que não são backup ou estão corrompidos', () => {
    const arquivo = montarBackup(conteudo(), AGORA, '1.0.0');
    const erro = (t: string) => {
      let pego: unknown = null;
      try {
        lerBackup(t);
      } catch (e) {
        pego = e;
      }
      expect(pego).toBeInstanceOf(ErroBackup);
      return (pego as Error).message;
    };
    expect(erro('não é json')).toMatch(/não é um backup válido/);
    expect(erro(texto({ visitas: [] }))).toMatch(/não é um backup do sistema/);
    expect(erro(texto({ ...arquivo, versao: 2 }))).toMatch(/versão mais nova/);
    expect(erro(texto({ ...arquivo, dados: { visitas: [] } }))).toMatch(/incompleto/);

    const visitas = arquivo.dados.visitas;
    expect(erro(texto({ ...arquivo, dados: { ...arquivo.dados, visitas: [visitas[0], { ...visitas[1], cpf: 1 }] } }))).toMatch(
      /nº 2, campo "cpf"/,
    );
    expect(erro(texto({ ...arquivo, dados: { ...arquivo.dados, visitas: [visitas[0], { ...visitas[1], status: 'X' }] } }))).toMatch(
      /campo "status"/,
    );
    expect(erro(texto({ ...arquivo, dados: { ...arquivo.dados, visitas: [visitas[0], visitas[0]] } }))).toMatch(/repetidas/);
    expect(erro(texto({ ...arquivo, dados: { ...arquivo.dados, regioes: [{ id: 'a', nome: 'A' }] } }))).toMatch(/região inválida/);
  });

  it('lembrete a partir de 7 dias sem backup', () => {
    const hoje = new Date(2026, 11, 16, 15, 0);
    expect(backupAtrasado(null, hoje)).toBe(true);
    expect(descreverUltimoBackup(null, hoje)).toBe('nunca');
    expect(backupAtrasado(new Date(2026, 11, 10, 9).toISOString(), hoje)).toBe(false);
    expect(backupAtrasado(new Date(2026, 11, 9, 9).toISOString(), hoje)).toBe(true);
    expect(descreverUltimoBackup(new Date(2026, 11, 15, 9).toISOString(), hoje)).toBe('ontem');
    expect(descreverUltimoBackup(new Date(2026, 11, 6, 9).toISOString(), hoje)).toBe('há 10 dias');
    expect(descreverUltimoBackup(new Date(2026, 11, 16, 8, 30).toISOString(), hoje)).toBe('hoje às 08:30');
  });
});
