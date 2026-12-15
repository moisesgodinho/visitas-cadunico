import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version: string };

// base: './' permite servir o build a partir de qualquer pasta do servidor da intranet.
export default defineConfig({
  base: './',
  plugins: [react()],
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  // O exceljs (~900 kB) já é carregado sob demanda, só ao exportar.
  build: { chunkSizeWarningLimit: 1000 },
  server: { host: true, port: 5173 },
  test: { environment: 'node' },
});
