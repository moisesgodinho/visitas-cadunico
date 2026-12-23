import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { DadosIniciais, Eu, Sincronizacao, UsuarioCriado } from '../src/api/tipos';
import { criarVisitasExemplo } from '../src/data/mocks';
import type { Visita, VisitaDados } from '../src/types';
import { criarApp } from './app';
import { abrirBanco } from './banco';
import type { Banco } from './banco';
import { criarUsuario } from './usuarios';

let servidor: Server;
let base = '';
let db: Banco;
let senhaAdmin = '';

/** Cliente HTTP com cookie de sessão, como um navegador. */
class Cliente {
  cookie = '';
  async req(metodo: string, caminho: string, corpo?: unknown, extra: Record<string, string> = {}) {
    const headers: Record<string, string> = { 'x-visitas': '1', ...extra };
    if (this.cookie) headers.cookie = this.cookie;
    if (corpo !== undefined) headers['content-type'] = 'application/json';
    const r = await fetch(base + caminho, { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    const sc = r.headers.get('set-cookie');
    if (sc) this.cookie = sc.split(';')[0];
    const texto = await r.text();
    return { status: r.status, corpo: texto ? JSON.parse(texto) : null, headers: r.headers };
  }
  async entrar(login: string, senha: string) {
    return this.req('POST', '/api/entrar', { login, senha });
  }
}

async function contaPronta(login: string, provisoria: string, nova: string) {
  const c = new Cliente();
  expect((await c.entrar(login, provisoria)).status).toBe(200);
  expect((await c.req('POST', '/api/eu/senha', { senhaAtual: provisoria, novaSenha: nova })).status).toBe(200);
  return c;
}

const exemplo = criarVisitasExemplo(new Date(2026, 11, 15)).find((v) => v.status === 'PENDENTE')!;
function dadosNova(cpf = exemplo.cpf): VisitaDados {
  const { id: _i, criadoEm: _c, atualizadoEm: _a, tentativas: _t, ...d } = exemplo;
  return { ...d, cpf, status: 'PENDENTE' };
}

beforeAll(async () => {
  const pasta = mkdtempSync(join(tmpdir(), 'visitas-teste-'));
  const site = join(pasta, 'site');
  mkdirSync(site, { recursive: true });
  writeFileSync(join(site, 'index.html'), '<!doctype html><title>Visitas</title>');
  writeFileSync(join(pasta, 'segredo.txt'), 'não deveria sair');
  db = abrirBanco(':memory:');
  senhaAdmin = (await criarUsuario(db, null, { login: 'admin', nome: 'Admin Teste', perfil: 'ADMIN' })).senhaProvisoria;
  servidor = createServer(
    criarApp({ banco: db, pastaSite: site, pastaDados: pasta, pastaBackups: join(pasta, 'backups'), porta: 0, versaoApp: 'teste' }),
  );
  await new Promise<void>((ok) => servidor.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
});

afterAll(() => {
  servidor.close();
  db.close();
});

describe('Servidor: acesso', () => {
  let admin: Cliente;

  it('exige login, recusa senha errada e obriga a trocar a senha provisória', async () => {
    const anon = new Cliente();
    expect((await anon.req('GET', '/api/dados')).status).toBe(401);
    expect((await anon.entrar('admin', 'errada')).status).toBe(401);

    admin = new Cliente();
    const r = await admin.entrar('ADMIN', senhaAdmin);
    expect(r.status).toBe(200);
    expect((r.corpo as Eu).trocarSenha).toBe(true);
    expect(r.headers.get('set-cookie')).toMatch(/HttpOnly; SameSite=Strict/);
    expect((await admin.req('GET', '/api/dados')).corpo.codigo).toBe('TROCAR_SENHA');

    const fraca = await admin.req('POST', '/api/eu/senha', { senhaAtual: senhaAdmin, novaSenha: '12345678' });
    expect(fraca.status).toBe(400);
    const ok = await admin.req('POST', '/api/eu/senha', { senhaAtual: senhaAdmin, novaSenha: 'Senha-nova-2026' });
    expect(ok.status).toBe(200);
    expect((await admin.req('GET', '/api/dados')).status).toBe(200);
  });

  it('recusa alterações sem o cabeçalho do sistema ou de outra origem (CSRF)', async () => {
    const semCabecalho = await fetch(base + '/api/visitas', {
      method: 'POST',
      headers: { cookie: admin.cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ dados: dadosNova() }),
    });
    expect(semCabecalho.status).toBe(403);
    const outraOrigem = await admin.req('POST', '/api/visitas', { dados: dadosNova() }, { origin: 'https://site-malicioso.com' });
    expect(outraOrigem.status).toBe(403);
  });

  it('técnico não acessa a administração; conta desativada perde a sessão', async () => {
    const criado = (await admin.req('POST', '/api/usuarios', { login: 'ana.souza', nome: 'Ana Souza', perfil: 'TECNICO' }))
      .corpo as UsuarioCriado;
    expect(criado.senhaProvisoria).toMatch(/^[a-z2-9]{4}-[a-z2-9]{4}-[a-z2-9]{4}$/);
    expect((await admin.req('POST', '/api/usuarios', { login: 'Ana.Souza', nome: 'Outra', perfil: 'TECNICO' })).status).toBe(409);

    const tec = await contaPronta('ana.souza', criado.senhaProvisoria, 'Ana-senha-123');
    expect((await tec.req('GET', '/api/usuarios')).status).toBe(403);
    expect((await tec.req('PUT', '/api/config', { tentativasParaComunicar: 4, versao: 0 })).status).toBe(403);
    expect((await tec.req('GET', '/api/dados')).status).toBe(200);

    expect((await admin.req('PUT', `/api/usuarios/${criado.usuario.id}`, { ativo: false })).status).toBe(200);
    expect((await tec.req('GET', '/api/dados')).status).toBe(401);
    expect((await new Cliente().entrar('ana.souza', 'Ana-senha-123')).status).toBe(401);
  });

  it('admin não pode se desativar nem deixar o sistema sem administrador', async () => {
    const eu = (await admin.req('GET', '/api/eu')).corpo as Eu;
    expect((await admin.req('PUT', `/api/usuarios/${eu.id}`, { ativo: false })).status).toBe(400);
    expect((await admin.req('PUT', `/api/usuarios/${eu.id}`, { perfil: 'TECNICO' })).status).toBe(400);
  });

  it('admin salva o município/UF do Formulário de Campo (vale para todos e vai no backup)', async () => {
    const atual = (await admin.req('GET', '/api/config')).corpo;
    const r = await admin.req('PUT', '/api/config', { ...atual, municipio: '  Belo   Horizonte/MG ' });
    expect(r.status).toBe(200);
    expect(r.corpo.municipio).toBe('Belo Horizonte/MG');
    const backup = await (await fetch(base + '/api/backup', { headers: { cookie: admin.cookie } })).json();
    expect(backup.dados.config.municipio).toBe('Belo Horizonte/MG');
  });

  it('admin ajusta os pontos descontados por tentativa sem sucesso', async () => {
    const atual = (await admin.req('GET', '/api/config')).corpo;
    expect(atual.pontosPorTentativa).toBe(15);
    expect((await admin.req('PUT', '/api/config', { ...atual, pontosPorTentativa: 99 })).status).toBe(400);
    const r = await admin.req('PUT', '/api/config', { ...atual, pontosPorTentativa: 20 });
    expect(r.status).toBe(200);
    expect(r.corpo.pontosPorTentativa).toBe(20);
    // Quem não manda o campo (versão anterior do site) não apaga o valor.
    const { pontosPorTentativa: _p, ...semCampo } = r.corpo;
    const r2 = await admin.req('PUT', '/api/config', semCampo);
    expect(r2.corpo.pontosPorTentativa).toBe(20);
  });

  it('bloqueia após 5 senhas erradas seguidas', async () => {
    const admin = new Cliente();
    await admin.entrar('admin', 'Senha-nova-2026');
    const alvo = (await admin.req('POST', '/api/usuarios', { login: 'alvo', nome: 'Conta Alvo', perfil: 'TECNICO' }))
      .corpo as UsuarioCriado;
    const c = new Cliente();
    for (let i = 0; i < 5; i++) expect((await c.entrar('alvo', 'chute-errado')).status).toBe(401);
    // Mesmo com a senha certa, fica bloqueado por alguns minutos.
    expect((await c.entrar('alvo', alvo.senhaProvisoria)).status).toBe(429);
  });

  it('não entrega arquivos fora da pasta do site', async () => {
    const r = await fetch(base + '/..%2Fsegredo.txt');
    expect(await r.text()).not.toContain('não deveria sair');
    const qualquer = await fetch(base + '/fila/qualquer');
    expect(await qualquer.text()).toContain('<title>Visitas</title>');
    expect(qualquer.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
  });
});

describe('Servidor: solicitações compartilhadas', () => {
  let a: Cliente;
  let b: Cliente;

  beforeAll(async () => {
    const admin = new Cliente();
    await admin.entrar('admin', 'Senha-nova-2026');
    const t1 = (await admin.req('POST', '/api/usuarios', { login: 'tec1', nome: 'Técnico Um', perfil: 'TECNICO' })).corpo as UsuarioCriado;
    const t2 = (await admin.req('POST', '/api/usuarios', { login: 'tec2', nome: 'Técnico Dois', perfil: 'TECNICO' })).corpo as UsuarioCriado;
    a = await contaPronta('tec1', t1.senhaProvisoria, 'Tecnico-um-1');
    b = await contaPronta('tec2', t2.senhaProvisoria, 'Tecnico-dois-2');
  });

  it('cria, impede CPF duplicado, detecta edição simultânea e sincroniza', async () => {
    const inicio = ((await b.req('GET', '/api/dados')).corpo as DadosIniciais).seq;

    const criada = await a.req('POST', '/api/visitas', { dados: dadosNova() });
    expect(criada.status).toBe(201);
    const v = criada.corpo as Visita;
    expect(v.versao).toBe(1);
    expect(v.atualizadoPor).toBe('Técnico Um');
    expect((await b.req('POST', '/api/visitas', { dados: dadosNova() })).corpo.codigo).toBe('CPF_DUPLICADO');

    // B vê a nova solicitação ao sincronizar.
    const s1 = (await b.req('GET', `/api/sincronizar?desde=${inicio}`)).corpo as Sincronizacao;
    expect(s1.visitas.map((x) => x.id)).toContain(v.id);

    // A coloca em rota; B, com a versão antiga, tenta editar e recebe conflito.
    const emRota = await a.req('PUT', '/api/visitas', { itens: [{ visita: { ...v, status: 'EM_ROTA' }, versao: 1 }] });
    expect(emRota.status).toBe(200);
    const conflito = await b.req('PUT', '/api/visitas', { itens: [{ visita: { ...v, referencia: 'x' }, versao: 1 }] });
    expect(conflito.status).toBe(409);
    expect(conflito.corpo.codigo).toBe('CONFLITO');
    expect(conflito.corpo.atual.status).toBe('EM_ROTA');
    expect(conflito.corpo.erro).toContain('Técnico Um');

    // Dados inválidos são recusados.
    expect((await a.req('PUT', '/api/visitas', { itens: [{ visita: { ...v, status: 'X' }, versao: 2 }] })).status).toBe(400);

    // Exclusão aparece na sincronização de B.
    const seqAntes = ((await b.req('GET', `/api/sincronizar?desde=0`)).corpo as Sincronizacao).seq;
    expect((await a.req('DELETE', `/api/visitas/${v.id}?versao=2`)).status).toBe(204);
    const s2 = (await b.req('GET', `/api/sincronizar?desde=${seqAntes}`)).corpo as Sincronizacao;
    expect(s2.excluidas).toEqual([v.id]);
  });

  it('tentativas: registrar, corrigir e excluir ficam no registro de atividades', async () => {
    const admin = new Cliente();
    await admin.entrar('admin', 'Senha-nova-2026');
    let v = (await a.req('POST', '/api/visitas', { dados: { ...dadosNova(''), nome: 'PESSOA DAS TENTATIVAS' } })).corpo as Visita;
    const tentativa = {
      data: '2026-12-10',
      motivo: 'RUF_RECUSOU',
      outroMotivo: '',
      observacoes: '',
      registradoEm: '2026-12-10T12:00:00.000Z',
    };
    const gravar = async (mudancas: object) => {
      const r = await a.req('PUT', '/api/visitas', { itens: [{ visita: { ...v, ...mudancas }, versao: v.versao }] });
      expect(r.status).toBe(200);
      v = r.corpo[0];
    };
    await gravar({ tentativas: [tentativa] });
    await gravar({ referencia: 'PERTO DA PRACA' }); // edição comum: não conta como correção da tentativa
    await gravar({ tentativas: [{ ...tentativa, data: '2026-12-09' }] });
    expect(v.tentativas?.[0].data).toBe('2026-12-09');
    await gravar({ tentativas: [] });
    expect(v.tentativas).toEqual([]);
    expect(v.status).toBe('PENDENTE');
    const atividades = (await admin.req('GET', '/api/atividades')).corpo as { acao: string; detalhe: string }[];
    expect(atividades.filter((x) => x.detalhe === 'PESSOA DAS TENTATIVAS').map((x) => x.acao)).toEqual([
      'Excluiu tentativa sem sucesso',
      'Corrigiu tentativa sem sucesso',
      'Editou solicitação',
      'Registrou visita sem sucesso',
      'Cadastrou solicitação',
    ]);
    await a.req('DELETE', `/api/visitas/${v.id}?versao=${v.versao}`);
  });

  it('técnico inclui bairro em região; admin faz backup e restaura', async () => {
    const admin = new Cliente();
    await admin.entrar('admin', 'Senha-nova-2026');
    const reg = await admin.req('PUT', '/api/regioes', { lista: [{ id: 'r1', nome: 'Região 1', bairros: ['Centro'] }], versao: 0 });
    expect(reg.status).toBe(200);
    expect((await a.req('PUT', '/api/regioes', { lista: [], versao: 1 })).status).toBe(403);
    const inc = await a.req('POST', '/api/regioes/bairro', { regiaoId: 'r1', bairro: 'Vila Nova' });
    expect(inc.corpo.lista[0].bairros).toEqual(['Centro', 'Vila Nova']);
    expect((await a.req('POST', '/api/regioes/bairro', { regiaoId: 'r1', bairro: 'vila nova' })).status).toBe(409);

    await a.req('POST', '/api/visitas', { dados: dadosNova('52998224725') });
    const r = await fetch(base + '/api/backup', { headers: { cookie: admin.cookie } });
    expect(r.headers.get('content-disposition')).toMatch(/attachment; filename="backup-visitas-cadunico_/);
    const arquivo = await r.json();
    expect(arquivo.dados.visitas).toHaveLength(1);

    await a.req('POST', '/api/visitas', { dados: dadosNova('15350946056') });
    expect(((await a.req('GET', '/api/dados')).corpo as DadosIniciais).visitas).toHaveLength(2);
    const imp = await admin.req('POST', '/api/backup', arquivo);
    expect(imp.corpo).toEqual({ visitas: 1, regioes: 1 });
    expect(((await a.req('GET', '/api/dados')).corpo as DadosIniciais).visitas).toHaveLength(1);

    const atividades = (await admin.req('GET', '/api/atividades')).corpo as { acao: string }[];
    expect(atividades.map((x) => x.acao)).toEqual(expect.arrayContaining(['Importou backup', 'Cadastrou solicitação', 'Entrou no sistema']));
  });

  it('base do CECAD: só o admin carrega; o técnico consulta CPF a CPF; fora do backup', async () => {
    const admin = new Cliente();
    await admin.entrar('admin', 'Senha-nova-2026');
    const familia = {
      codigoFamiliar: '00123456789',
      tipoLogradouro: 'RUA',
      rua: 'DAS FLORES',
      numero: '120',
      complemento: 'CASA 2',
      bairro: 'CENTRO',
      referencia: '',
      cep: '01234567',
      telefones: [{ numero: '31999998888', recado: false }],
      ultimaAtualizacao: '2024-05-10',
      bolsaFamilia: true,
      rural: false,
      temPcd: true,
      nascimentoMaisVelho: '1950-03-01',
    };
    const dadosBase = {
      referencia: '2026-07-31',
      familias: [familia],
      pessoas: [{ cpf: '11144477735', nome: 'MARIA DA BASE', codigoFamiliar: '00123456789' }],
    };

    expect((await a.req('GET', '/api/cecad')).corpo).toBeNull();
    expect((await a.req('GET', '/api/cecad/11144477735')).corpo).toEqual({ situacao: null, pessoa: null, familia: null });
    expect((await a.req('PUT', '/api/cecad', dadosBase)).status).toBe(403);
    const invalida = await admin.req('PUT', '/api/cecad', { ...dadosBase, pessoas: [{ ...dadosBase.pessoas[0], cpf: '11144477700' }] });
    expect(invalida.status).toBe(400);

    const carregada = await admin.req('PUT', '/api/cecad', { ...dadosBase, familias: [{ ...familia, extra: 'não guardar' }] });
    expect(carregada.status).toBe(200);
    expect(carregada.corpo).toMatchObject({ referencia: '2026-07-31', familias: 1, pessoas: 1, carregadaPor: 'Admin Teste' });

    const achou = (await a.req('GET', '/api/cecad/11144477735')).corpo;
    expect(achou.pessoa).toEqual(dadosBase.pessoas[0]);
    expect(achou.familia).toEqual(familia);
    const naoAchou = (await a.req('GET', '/api/cecad/52998224725')).corpo;
    expect(naoAchou.pessoa).toBeNull();
    expect(naoAchou.situacao.pessoas).toBe(1);

    const backup = await (await fetch(base + '/api/backup', { headers: { cookie: admin.cookie } })).text();
    expect(backup).not.toContain('MARIA DA BASE');

    expect((await a.req('DELETE', '/api/cecad')).status).toBe(403);
    expect((await admin.req('DELETE', '/api/cecad')).status).toBe(204);
    expect((await a.req('GET', '/api/cecad/11144477735')).corpo.situacao).toBeNull();
    const atividades = (await admin.req('GET', '/api/atividades')).corpo as { acao: string; detalhe: string }[];
    expect(atividades.find((x) => x.acao === 'Carregou a base do CECAD')?.detalhe).toBe(
      '1 pessoa(s), 1 família(s), referência 31/07/2026',
    );
    expect(atividades.map((x) => x.acao)).toContain('Removeu a base do CECAD');
  });

  it('bairros da base do CECAD (sem dados pessoais) e inclusão de vários bairros numa região', async () => {
    const admin = new Cliente();
    await admin.entrar('admin', 'Senha-nova-2026');
    const familia = (codigo: string, bairro: string) => ({
      codigoFamiliar: codigo,
      rua: 'RUA A',
      numero: '1',
      complemento: '',
      bairro,
      referencia: '',
      cep: '',
      telefones: [],
      ultimaAtualizacao: '',
      bolsaFamilia: false,
      rural: false,
      temPcd: false,
      nascimentoMaisVelho: '',
    });
    const base = {
      referencia: '',
      familias: [familia('00000000001', 'SAO JOSE'), familia('00000000002', 'São José'), familia('00000000003', '')],
      pessoas: [
        { cpf: '11144477735', nome: 'PESSOA UM', codigoFamiliar: '00000000001' },
        { cpf: '52998224725', nome: 'PESSOA DOIS', codigoFamiliar: '00000000002' },
        { cpf: '15350946056', nome: 'PESSOA TRES', codigoFamiliar: '00000000003' },
      ],
    };
    expect((await a.req('GET', '/api/cecad/bairros')).corpo).toEqual({ situacao: null, bairros: [], semBairro: 0 });
    expect((await a.req('GET', '/api/cecad/ruas')).corpo).toEqual([]);
    expect((await admin.req('PUT', '/api/cecad', base)).status).toBe(200);
    const r = (await a.req('GET', '/api/cecad/bairros')).corpo;
    expect(r.bairros).toEqual([{ nome: 'São José', familias: 2 }]);
    expect(r.semBairro).toBe(1);
    expect(JSON.stringify(r)).not.toContain('PESSOA');

    // Vários de uma vez (técnico pode): os que já estão em região e as repetições são ignorados.
    const antes = ((await a.req('GET', '/api/dados')).corpo as DadosIniciais).regioes.lista[0];
    const varios = await a.req('POST', '/api/regioes/bairro', {
      regiaoId: antes.id,
      bairros: ['Sao Jose', antes.bairros[0].toUpperCase(), 'Bela Vista', 'SAO JOSE'],
    });
    expect(varios.status).toBe(200);
    expect(varios.corpo.lista[0].bairros).toEqual([...antes.bairros, 'Bela Vista', 'Sao Jose'].sort((x, y) => x.localeCompare(y, 'pt-BR')));
    const repetidos = await a.req('POST', '/api/regioes/bairro', { regiaoId: antes.id, bairros: ['bela vista'] });
    expect(repetidos.status).toBe(409);
    expect((await a.req('POST', '/api/regioes/bairro', { regiaoId: antes.id, bairros: [] })).status).toBe(400);
    const atividades = (await admin.req('GET', '/api/atividades')).corpo as { acao: string; detalhe: string }[];
    expect(atividades.find((x) => x.acao === 'Incluiu bairros em região')?.detalhe).toBe(
      `2 bairros (Bela Vista, Sao Jose) → ${antes.nome}`,
    );
    await admin.req('DELETE', '/api/cecad');
  });

  it('ruas da base do CECAD: só rua, bairro e CEP, sem nada das famílias', async () => {
    const admin = new Cliente();
    await admin.entrar('admin', 'Senha-nova-2026');
    const familia = (codigo: string, endereco: { tipoLogradouro?: string; rua: string; cep: string }) => ({
      codigoFamiliar: codigo,
      numero: '987',
      complemento: 'FUNDOS',
      bairro: 'CENTRO',
      referencia: 'PERTO DA PRACA',
      telefones: [],
      ultimaAtualizacao: '',
      bolsaFamilia: false,
      rural: false,
      temPcd: false,
      nascimentoMaisVelho: '',
      ...endereco,
    });
    const base = {
      referencia: '',
      familias: [
        familia('00000000001', { tipoLogradouro: 'RUA', rua: 'DAS FLORES', cep: '30110000' }),
        // Base carregada antes do campo de tipo.
        familia('00000000002', { rua: 'RUA DAS FLORES', cep: '30110000' }),
        familia('00000000003', { tipoLogradouro: 'AVENIDA', rua: 'BRASIL', cep: '' }),
      ],
      pessoas: [{ cpf: '11144477735', nome: 'PESSOA UM', codigoFamiliar: '00000000001' }],
    };
    expect((await admin.req('PUT', '/api/cecad', base)).status).toBe(200);
    expect((await a.req('GET', '/api/cecad/ruas')).corpo).toEqual([
      { tipoLogradouro: 'RUA', rua: 'DAS FLORES', bairro: 'CENTRO', cep: '30110000', total: 2 },
      { tipoLogradouro: 'AVENIDA', rua: 'BRASIL', bairro: 'CENTRO', cep: '', total: 1 },
    ]);
    expect((await new Cliente().req('GET', '/api/cecad/ruas')).status).toBe(401);
    await admin.req('DELETE', '/api/cecad');
  });

  it('carga do CECAD atualiza a fila e aponta quem está fora da base', async () => {
    const admin = new Cliente();
    await admin.entrar('admin', 'Senha-nova-2026');
    const criar = async (cpf: string, extra: Partial<VisitaDados>) => {
      const r = await a.req('POST', '/api/visitas', { dados: { ...dadosNova(cpf), codigoFamiliar: '', cep: '', ...extra } });
      expect(r.status).toBe(201);
      return r.corpo as Visita;
    };
    const desatualizada = await criar('38172645007', { ultimaAtualizacao: '2023-01-10', dataSolicitacao: '2025-03-01' });
    const emDia = await criar('47281930550', { ultimaAtualizacao: '2025-09-01', codigoFamiliar: '99999999999' });
    const futura = await criar('56392017461', { ultimaAtualizacao: '2024-01-01', cep: '30111000' });
    const fora = await criar('65403182780', { motivo: 'REVISAO_CADASTRAL' });
    const inclusao = await criar('74516293846', { motivo: 'INCLUSAO' });
    // Duas pessoas sem CPF: não são tomadas como a mesma solicitação.
    const semCpf1 = await criar('', { motivo: 'REVISAO_CADASTRAL', nome: 'PESSOA SEM CPF UM' });
    const semCpf2 = await criar('', { motivo: 'REVISAO_CADASTRAL', nome: 'PESSOA SEM CPF DOIS' });

    const familia = (codigo: string, ultimaAtualizacao: string, cep: string) => ({
      codigoFamiliar: codigo,
      rua: 'RUA A',
      numero: '1',
      complemento: '',
      bairro: 'CENTRO',
      referencia: '',
      cep,
      telefones: [],
      ultimaAtualizacao,
      bolsaFamilia: false,
      rural: false,
      temPcd: false,
      nascimentoMaisVelho: '',
    });
    const baseCecad = {
      referencia: '2025-10-31',
      familias: [
        familia('00000000011', '2025-06-10', '30140000'),
        familia('00000000022', '2025-02-01', '30150000'),
        familia('00000000033', '2999-01-01', ''),
      ],
      pessoas: [
        { cpf: '38172645007', nome: 'PESSOA A', codigoFamiliar: '00000000011' },
        { cpf: '47281930550', nome: 'PESSOA B', codigoFamiliar: '00000000022' },
        { cpf: '56392017461', nome: 'PESSOA C', codigoFamiliar: '00000000033' },
      ],
    };
    const carga = await admin.req('PUT', '/api/cecad', baseCecad);
    expect(carga.status).toBe(200);
    // A: data mais nova, código e CEP; B: só o CEP (data e código já estavam); C: só o código (data no futuro não vale).
    expect(carga.corpo.filaAtualizada).toBe(3);

    const lista = ((await a.req('GET', '/api/dados')).corpo as DadosIniciais).visitas;
    const ver = (id: string) => lista.find((v) => v.id === id)!;
    expect(ver(desatualizada.id)).toMatchObject({
      ultimaAtualizacao: '2025-06-10',
      codigoFamiliar: '00000000011',
      cep: '30140000',
      versao: desatualizada.versao! + 1,
      atualizadoPor: 'Admin Teste',
    });
    expect(ver(emDia.id)).toMatchObject({ ultimaAtualizacao: '2025-09-01', codigoFamiliar: '99999999999', cep: '30150000' });
    expect(ver(futura.id)).toMatchObject({ ultimaAtualizacao: '2024-01-01', codigoFamiliar: '00000000033', cep: '30111000' });
    expect(ver(fora.id).versao).toBe(fora.versao);

    const cruzamento = (await a.req('GET', '/api/cecad/fila')).corpo;
    expect(cruzamento.situacao.referencia).toBe('2025-10-31');
    expect(cruzamento.foraDaBase).toContain(fora.id);
    expect(cruzamento.foraDaBase).not.toContain(inclusao.id);
    expect(cruzamento.foraDaBase).not.toContain(desatualizada.id);
    // Sem CPF não dá para procurar na base: não aparece como fora dela.
    expect(cruzamento.foraDaBase).not.toContain(semCpf1.id);
    expect(cruzamento.foraDaBase).not.toContain(semCpf2.id);
    expect(JSON.stringify(cruzamento)).not.toContain('PESSOA');

    const atividades = (await admin.req('GET', '/api/atividades')).corpo as { acao: string; detalhe: string }[];
    expect(atividades.find((x) => x.acao === 'Atualizou a fila pela base do CECAD')?.detalhe).toBe(
      '3 solicitação(ões): 1 com a data da última atualização cadastral, 2 com código familiar, 2 com CEP',
    );

    // Carregar de novo a mesma base não muda nada.
    expect((await admin.req('PUT', '/api/cecad', baseCecad)).corpo.filaAtualizada).toBe(0);
    await admin.req('DELETE', '/api/cecad');
    expect((await a.req('GET', '/api/cecad/fila')).corpo).toEqual({ situacao: null, foraDaBase: [] });
    for (const v of [desatualizada, emDia, futura, fora, inclusao, semCpf1, semCpf2]) await a.req('DELETE', `/api/visitas/${v.id}`);
  });
});
