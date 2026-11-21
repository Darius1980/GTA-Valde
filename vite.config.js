import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
// version.json con la versión de src/novedades.js, para avisar en el juego de que hay una más nueva
const version = () => ({ name: 'version-json', generateBundle() { const v = readFileSync('src/novedades.js', 'utf8').match(/v: '([^']+)'/)[1]; this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ v }) }); } });
export default defineConfig({ base: './', define: { __BUILD__: JSON.stringify(Date.now().toString(36)) }, build: { chunkSizeWarningLimit: 1500 }, plugins: [version()] });
