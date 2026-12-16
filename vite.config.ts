import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version: string };

/** Porta do servidor (API) em desenvolvimento; o Vite repassa /api para ele. */
const PORTA_API_DEV = Number(process.env.PORTA_API ?? 3001);

export default defineConfig(({ isSsrBuild }) => ({
  // base: './' permite servir o build a partir de qualquer pasta.
  base: './',
  plugins: isSsrBuild ? [] : [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: isSsrBuild
    ? {
        // Servidor: um único arquivo, só com módulos do próprio Node (nada para instalar no Windows).
        outDir: 'dist-server',
        emptyOutDir: true,
        target: 'node22',
        minify: false,
        copyPublicDir: false,
        rollupOptions: { output: { entryFileNames: 'servidor.mjs', format: 'es' } },
      }
    : // O exceljs (~900 kB) já é carregado sob demanda, só ao exportar.
      { chunkSizeWarningLimit: 1000 },
  ssr: { noExternal: true, target: 'node' },
  server: {
    host: true,
    port: 5173,
    proxy: { '/api': { target: `http://localhost:${PORTA_API_DEV}`, changeOrigin: false } },
  },
  test: { environment: 'node' },
}));
