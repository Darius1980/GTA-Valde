// (3.3.60, Darío: «cargar solo lo de alrededor del jugador») las casas y encinas del cuadrado viejo (±22 km) van también
// en teselas de 2 km (world/valde/outer_o/<i>_<j>.json, como las de fuera en outer_t/): el juego las tiene de outer.json
// al cargar, y luego suelta las lejanas y las vuelve a pedir de aquí al acercarse. Las hace vite (vite.config.js) de
// public/world/valde/outer.json al publicar, así que siempre van con el outer.json de esa versión.
import { readFileSync } from 'node:fs';
export function splitOld(path, TILE = 2000) {
  const d = JSON.parse(readFileSync(path, 'utf8')), m = new Map(); let nb = 0, nt = 0;
  const t = (x, z) => { const k = `${Math.floor(x / TILE)}_${Math.floor(z / TILE)}.json`; let o = m.get(k); if (!o) m.set(k, o = { b: [], trees: [] }); return o; };
  for (const g of d.groups || []) for (const b of g.b || []) { t(b.p[0][0], b.p[0][1]).b.push(b); nb++; }
  for (const tr of d.trees || []) { t(tr[0], tr[1]).trees.push(tr); nt++; }
  const out = new Map([...m].map(([k, o]) => [k, JSON.stringify(o)]));
  out.set('index.json', JSON.stringify({ nb, nt, n: m.size })); // el juego comprueba que son de su outer.json antes de soltar nada
  return out;
}
