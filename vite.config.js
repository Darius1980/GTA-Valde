import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { splitOld } from './tools/oldtiles.mjs';
// version.json con la versión de src/novedades.js, para avisar en el juego de que hay una más nueva
const version = () => ({ name: 'version-json', generateBundle() { const v = readFileSync('src/novedades.js', 'utf8').match(/v: '([^']+)'/)[1]; this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ v }) }); } });
// (3.3.60) teselas de casas y encinas del cuadrado viejo (tools/oldtiles.mjs): al publicar van a dist, y con «vite» se sirven igual
const oldTiles = () => {
  let cache = null; const get = () => cache || (cache = splitOld('public/world/valde/outer.json'));
  return { name: 'old-tiles',
    configureServer(server) { server.middlewares.use((req, res, next) => { const m = (req.url || '').match(/\/world\/valde\/outer_o\/([\w.-]+\.json)/); if (!m) return next(); const f = get().get(m[1]); if (!f) { res.statusCode = 404; return res.end(); } res.setHeader('Content-Type', 'application/json'); res.end(f); }); },
    generateBundle() { for (const [k, v] of get()) this.emitFile({ type: 'asset', fileName: 'world/valde/outer_o/' + k, source: v }); } };
};
export default defineConfig({ base: './', define: { __BUILD__: JSON.stringify(Date.now().toString(36)) }, build: { chunkSizeWarningLimit: 1500, rollupOptions: { input: { main: 'index.html', nuevo: 'nuevo/index.html' } } }, plugins: [version(), oldTiles()] });
