import { existsSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarRegioesExemplo, criarVisitasExemplo } from '../src/data/mocks';
import { CONFIG_PADRAO } from '../src/utils/config';
import { montarBackup } from '../src/utils/backup';
import { criarApp, enderecosNaRede } from './app';
import { agendarBackups } from './backupAutomatico';
import { abrirBanco } from './banco';
import { importarBackup } from './dados';
import { registrarEmArquivo } from './registro';
import { buscarPorLogin, criarUsuario, limparSessoesVencidas, redefinirSenha } from './usuarios';

declare const __APP_VERSION__: string;
const VERSAO = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : 'dev';

/** Raiz da instalação: a pasta acima de server/ (desenvolvimento) ou de dist-server/ (instalado). */
const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PASTA_DADOS = resolve(process.env.PASTA_DADOS ?? join(RAIZ, 'dados'));
const ARQUIVO_BANCO = join(PASTA_DADOS, 'visitas.db');
const PASTA_BACKUPS = join(PASTA_DADOS, 'backups');
/** Opção --porta N (ou variável PORTA); sai da lista de argumentos dos comandos. */
const argumentos = process.argv.slice(2);
const posPorta = argumentos.indexOf('--porta');
const portaArg = posPorta >= 0 ? argumentos.splice(posPorta, 2)[1] : undefined;
const PORTA = Number(portaArg ?? process.env.PORTA ?? 8080);
/** Opção --log ARQUIVO: mensagens do servidor num arquivo com tamanho limitado (início automático). */
const posLog = argumentos.indexOf('--log');
const ARQUIVO_LOG = posLog >= 0 ? argumentos.splice(posLog, 2)[1] : undefined;
const ENDERECO = process.env.ENDERECO ?? '0.0.0.0';

function abrir() {
  mkdirSync(PASTA_DADOS, { recursive: true });
  return abrirBanco(ARQUIVO_BANCO);
}

function ajuda() {
  console.log(`Visitas Domiciliares · CadÚnico ${VERSAO}

Uso:
  node servidor.mjs                          inicia o servidor (porta ${PORTA})
  node servidor.mjs criar-admin LOGIN "NOME"  cria um administrador com senha provisória
  node servidor.mjs redefinir-senha LOGIN     gera nova senha provisória (ex.: admin esqueceu a senha)
  node servidor.mjs carregar-exemplos         carrega dados de exemplo (somente para testes)

Opções: --porta N, --log ARQUIVO (mensagens num arquivo de até 5 MB; os 3 anteriores ficam como .1, .2 e .3)
Variáveis: PORTA (padrão 8080), PASTA_DADOS (padrão ${join(RAIZ, 'dados')})`);
}

async function principal() {
  const [versaoNode] = process.versions.node.split('.').map(Number);
  if (versaoNode < 22) {
    console.error(`Este sistema precisa do Node.js 22 ou mais novo (instalado: ${process.versions.node}). Instale a versão LTS em nodejs.org.`);
    process.exitCode = 1;
    return;
  }
  if (!Number.isInteger(PORTA) || PORTA < 1 || PORTA > 65535) {
    console.error('Porta inválida.');
    process.exitCode = 1;
    return;
  }
  const [comando, ...args] = argumentos;

  if (comando === 'ajuda' || comando === '--help' || comando === '-h') return ajuda();

  if (comando === 'criar-admin') {
    const [login, ...nome] = args;
    if (!login || nome.length === 0) {
      console.error('Informe o login e o nome. Ex.: node servidor.mjs criar-admin maria "Maria da Silva"');
      process.exitCode = 1;
      return;
    }
    const db = abrir();
    const { usuario, senhaProvisoria } = await criarUsuario(db, null, { login, nome: nome.join(' '), perfil: 'ADMIN' });
    console.log(`\nAdministrador criado: ${usuario.nome} (usuário: ${usuario.login})`);
    console.log(`Senha provisória: ${senhaProvisoria}`);
    console.log('No primeiro acesso, o sistema pede para trocar a senha.\n');
    db.close();
    return;
  }

  if (comando === 'redefinir-senha') {
    const db = abrir();
    const u = args[0] ? buscarPorLogin(db, args[0].toLowerCase()) : undefined;
    if (!u) {
      console.error('Usuário não encontrado. Ex.: node servidor.mjs redefinir-senha maria');
      process.exitCode = 1;
      db.close();
      return;
    }
    const senha = await redefinirSenha(db, null, u.id);
    console.log(`\nNova senha provisória de ${u.nome} (${u.login}): ${senha}\n`);
    db.close();
    return;
  }

  if (comando === 'carregar-exemplos') {
    const db = abrir();
    const existentes = (db.prepare('SELECT COUNT(*) AS n FROM visitas').get() as { n: number }).n;
    if (existentes > 0 && !args.includes('--forcar')) {
      console.error(`O banco já tem ${existentes} solicitação(ões). Use --forcar para substituir tudo pelos exemplos.`);
      process.exitCode = 1;
      db.close();
      return;
    }
    const arquivo = montarBackup(
      { visitas: criarVisitasExemplo(), regioes: criarRegioesExemplo(), config: CONFIG_PADRAO },
      new Date(),
      VERSAO,
    );
    const r = importarBackup(db, null, JSON.stringify(arquivo), 'Carregou dados de exemplo');
    console.log(`Dados de exemplo carregados: ${r.visitas} solicitações e ${r.regioes} regiões.`);
    db.close();
    return;
  }

  if (comando) {
    console.error(`Comando desconhecido: ${comando}\n`);
    ajuda();
    process.exitCode = 1;
    return;
  }

  // ---------- Servidor ----------
  if (ARQUIVO_LOG) registrarEmArquivo(resolve(ARQUIVO_LOG));
  const db = abrir();
  const pastaSite = join(RAIZ, 'dist');
  const temSite = existsSync(join(pastaSite, 'index.html'));
  const app = criarApp({
    banco: db,
    pastaSite: temSite ? pastaSite : null,
    pastaDados: PASTA_DADOS,
    pastaBackups: PASTA_BACKUPS,
    porta: PORTA,
    versaoApp: VERSAO,
  });
  const servidor = createServer(app);
  servidor.requestTimeout = 60_000;
  servidor.headersTimeout = 20_000;

  const temporizadores = [
    agendarBackups(db, PASTA_BACKUPS),
    setInterval(() => limparSessoesVencidas(db), 60 * 60 * 1000),
  ];

  servidor.on('error', (e: NodeJS.ErrnoException) => {
    if (e.code === 'EADDRINUSE') console.error(`A porta ${PORTA} já está em uso. Feche o outro programa ou defina PORTA.`);
    else console.error(e);
    process.exit(1);
  });

  servidor.listen(PORTA, ENDERECO, () => {
    const semUsuarios = (db.prepare('SELECT COUNT(*) AS n FROM usuarios').get() as { n: number }).n === 0;
    console.log(`\nVisitas Domiciliares · CadÚnico ${VERSAO}`);
    console.log(`Iniciado em ${new Date().toLocaleString('pt-BR')}`);
    console.log(`Dados em: ${PASTA_DADOS}`);
    if (!temSite) console.log('(site não encontrado em dist/: rode "npm run build" ou use o Vite em desenvolvimento)');
    console.log('\nA equipe pode abrir o sistema em:');
    for (const e of enderecosNaRede(PORTA)) console.log(`  ${e}`);
    if (semUsuarios) {
      console.log('\nNenhum usuário cadastrado. Crie o administrador com:');
      console.log('  node dist-server/servidor.mjs criar-admin SEU_LOGIN "Seu Nome"   (ou o arquivo criar-admin.bat)');
    }
    console.log('\nPara parar o servidor: Ctrl+C\n');
  });

  const parar = () => {
    console.log('\nEncerrando...');
    temporizadores.forEach(clearInterval);
    servidor.close(() => {
      db.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGINT', parar);
  process.on('SIGTERM', parar);
}

principal().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
