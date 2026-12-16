// Monta a pasta para instalar o servidor num computador Windows do CRAS:
// pacote/visitas-cadunico/ com o site (dist), o servidor (dist-server) e os arquivos .bat.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const destino = join(raiz, 'pacote', 'visitas-cadunico');
const versao = JSON.parse(readFileSync(join(raiz, 'package.json'), 'utf-8')).version;

for (const p of ['dist/index.html', 'dist-server/servidor.mjs']) {
  if (!existsSync(join(raiz, p))) {
    console.error(`Falta ${p}: rode "npm run build" antes.`);
    process.exit(1);
  }
}

// Recria tudo, menos uma eventual pasta "dados" de testes (nunca vai no pacote).
rmSync(destino, { recursive: true, force: true });
mkdirSync(join(destino, 'dist-server'), { recursive: true });
cpSync(join(raiz, 'dist'), join(destino, 'dist'), { recursive: true });
cpSync(join(raiz, 'dist-server', 'servidor.mjs'), join(destino, 'dist-server', 'servidor.mjs'));

// Arquivos do Windows com quebra de linha CRLF (o cmd.exe exige em alguns casos).
const pastaWindows = join(raiz, 'scripts', 'windows');
for (const nome of readdirSync(pastaWindows)) {
  const texto = readFileSync(join(pastaWindows, nome), 'utf-8').replace(/\r?\n/g, '\r\n');
  writeFileSync(join(destino, nome), nome === 'LEIA-ME.txt' ? texto.replace('=====', `Versao ${versao}\r\n=====`) : texto);
}

console.log(`Pacote da versão ${versao} pronto em: ${destino}`);
console.log('Copie a pasta "visitas-cadunico" para o computador servidor (ex.: C:\\VisitasCadUnico) e siga o LEIA-ME.txt.');
