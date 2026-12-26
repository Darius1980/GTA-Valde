// Construye el mundo 3D a partir de public/world/world.json (generado por tools/build_world.py).
import * as THREE from 'three';
import { translucir } from './translucido.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BoxGrid, SegGrid, bbox, PackedMap } from './spatial.js';
import { reflejo } from './reflejos.js';
import { causticas } from './causticas.js';

export const OUT_C = 32, OUT_FAR = 11000; // trozos de la malla lejana (outer.js)
export class Terrain {
  constructor(meta, heights) {
    this.n = meta.n; this.cell = meta.cell; this.ox = meta.origin[0]; this.oz = meta.origin[1]; this.h = heights;
  }
  // entorno lejano (radio de 10 km): rejilla gruesa cuyas líneas caen justo en el borde de esta
  setOuter(meta, h) { this.o = { n: meta.nx || meta.n, nz: meta.nz || meta.n, cell: meta.cell, ox: meta.origin[0], oz: meta.origin[1], h }; this.E = -this.ox; }
  outerHeight(x, z) {
    const o = this.o, n = o.n, h = o.h;
    const fx = Math.max(0, Math.min(n - 1.0001, (x - o.ox) / o.cell)), fz = Math.max(0, Math.min(o.nz - 1.0001, (z - o.oz) / o.cell));
    let i = Math.floor(fx), j = Math.floor(fz);
    // (3.1.1) los trozos lejanos (outerStep) se dibujan con un punto de cada dos: el suelo sigue esos mismos triángulos
    // de 80 m; antes se tomaba la rejilla de 40 m y en los lomos el coche iba hasta metros por debajo de la malla
    const s = this.outerStep(i, j); if (s > 1) { const ci = i - (i % OUT_C), cj = j - (j % OUT_C); i = ci + Math.floor((i - ci) / s) * s; j = cj + Math.floor((j - cj) / s) * s; }
    const u = (fx - i) / s, v = (fz - j) / s;
    const a = h[j * n + i], b = h[j * n + i + s], c = h[(j + s) * n + i], d = h[(j + s) * n + i + s];
    // mismos triángulos que la malla (diagonal b-c): el coche y las carreteras pisan justo el suelo dibujado
    return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  // paso de la malla lejana en el trozo de OUT_C x OUT_C celdas que contiene la celda (i, j): 2 más allá de 11 km
  outerStep(i, j) {
    return 1; // (3.3.20, reportes de Darío en Puebla de Sanabria: «desniveles muy grandes») toda la malla de fuera a 40 m: los trozos se
    // hacen solo cerca del jugador (3.3), así que ya no hace falta dibujar a 80 m lo de más allá de 11 km; con celdas de 80 m, las
    // calles de un pueblo en cuesta quedaban en muros o zanjas
  }
  // tableros de los puentes: el suelo transitable pasa por encima del cauce
  addDeck(ax, az, bx, bz, ya, yb, hw) {
    const s = { ax, az, bx, bz, ya, yb, hw }, C = 32; this.decks = this.decks || new Map();
    for (let i = Math.floor((Math.min(ax, bx) - hw) / C); i <= Math.floor((Math.max(ax, bx) + hw) / C); i++)
      for (let j = Math.floor((Math.min(az, bz) - hw) / C); j <= Math.floor((Math.max(az, bz) + hw) / C); j++) {
        const k = i * 100003 + j; if (!this.decks.has(k)) this.decks.set(k, []); this.decks.get(k).push(s);
      }
  }
  // (3.3.16) túneles del tren: el suelo de dentro (balasto) para quien va por dentro, aunque encima esté el monte
  addTunnel(ax, az, bx, bz, ya, yb, hw, top, tw = 0) { // tw: vía doble, a ±tw del eje
    const s = { ax, az, bx, bz, ya, yb, hw, top, tw }, C = 32; this.tuns = this.tuns || new Map();
    for (let i = Math.floor((Math.min(ax, bx) - hw) / C); i <= Math.floor((Math.max(ax, bx) + hw) / C); i++)
      for (let j = Math.floor((Math.min(az, bz) - hw) / C); j <= Math.floor((Math.max(az, bz) + hw) / C); j++) {
        const k = i * 100003 + j; if (!this.tuns.has(k)) this.tuns.set(k, []); this.tuns.get(k).push(s);
      }
  }
  // el túnel en el que está quien va a la altura yRef (null si no): { y suelo, top bóveda, lat (lado), nx, nz (normal), hw }
  tunnelAt(x, z, yRef) {
    if (!this.tuns) return null; const list = this.tuns.get(Math.floor(x / 32) * 100003 + Math.floor(z / 32)); if (!list) return null;
    let best = null, bd = Infinity;
    for (const s of list) {
      const dx = s.bx - s.ax, dz = s.bz - s.az, L = Math.hypot(dx, dz) || 1, tr = ((x - s.ax) * dx + (z - s.az) * dz) / (L * L); if (tr < -0.03 || tr > 1.03) continue; const t = Math.max(0, Math.min(1, tr));
      const nx = -dz / L, nz = dx / L, lat = (x - s.ax) * nx + (z - s.az) * nz; if (Math.abs(lat) > s.hw) continue;
      const y = s.ya + (s.yb - s.ya) * t; if (yRef < y - 2.2 || yRef > y + s.top - 0.8) continue;
      if (Math.abs(lat) < bd) { bd = Math.abs(lat); best = { y: y - Math.min(0.55, Math.max(0, Math.abs(Math.abs(lat) - s.tw) - 1.7) * 0.53), top: y + s.top, lat, nx, nz, hw: s.hw }; } // fuera del balasto, la solera
    }
    return best;
  }
  // (3.3.16) parches de 2 m en las bocas de los túneles (trinchera, muro y monte encima): mandan sobre la rejilla de 40 m
  addPatch(f) { const C = 1000; (this.pt = this.pt || new Map());
    for (let i = Math.floor(f.x0 / C); i <= Math.floor(f.x1 / C); i++) for (let j = Math.floor(f.z0 / C); j <= Math.floor(f.z1 / C); j++) { const k = i * 100003 + j; if (!this.pt.has(k)) this.pt.set(k, []); this.pt.get(k).push(f); } }
  patchAt(x, z) { const l = this.pt?.get(Math.floor(x / 1000) * 100003 + Math.floor(z / 1000)); if (l) for (const f of l) if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1) return f; return null; }
  // yRef: altura a la que está quien pregunta; si va muy por debajo del tablero (pasa bajo el puente), el tablero no cuenta
  height(x, z, yRef = Infinity) {
    if (this.tuns && yRef !== Infinity) { const tn = this.tunnelAt(x, z, yRef); if (tn) return tn.y; } // dentro del túnel: su suelo, no el monte
    const g = this.ground(x, z); if (!this.decks) return g;
    const list = this.decks.get(Math.floor(x / 32) * 100003 + Math.floor(z / 32)); if (!list) return g;
    // un punto pasado el final de un tramo (t recortado) no cuenta si otro tramo lo cubre de verdad: si no, en una
    // rampa el tramo siguiente (más alto) gana con su altura de arranque y la subida sale a escalones
    let best = g, edge = -Infinity, inside = false;
    for (const s of list) {
      const dx = s.bx - s.ax, dz = s.bz - s.az, L = dx * dx + dz * dz || 1, tr = ((x - s.ax) * dx + (z - s.az) * dz) / L, t = Math.max(0, Math.min(1, tr));
      if (Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) < s.hw) { const y = s.ya + (s.yb - s.ya) * t; if (yRef < y - 2.2) continue;
        if (Math.abs(t - tr) * Math.sqrt(L) < 0.3) { best = Math.max(best, y); inside = true; } else edge = Math.max(edge, y); } // (1.43) 30 cm de margen: justo en la junta de dos tramos el redondeo los dejaba fuera de los dos y mandaba la vía de debajo
    }
    return inside ? best : Math.max(best, edge);
  }
  // suelo: con las carreteras niveladas (levelRoads), la calzada va a la altura de su eje, sin peralte
  // (3.3.57) manzanas sin casas rodeadas de calles (plazas, triángulos de los cruces) rellenas a la altura de las calles
  addBlock(b) { const C = 64; (this.blk = this.blk || new Map());
    for (let i = Math.floor(b.x0 / C); i <= Math.floor((b.x0 + b.nx * b.cell) / C); i++) for (let j = Math.floor(b.z0 / C); j <= Math.floor((b.z0 + b.nz * b.cell) / C); j++) { const k = i * 100003 + j; if (!this.blk.has(k)) this.blk.set(k, []); this.blk.get(k).push(b); } }
  blockY(x, z) {
    const l = this.blk?.get(Math.floor(x / 64) * 100003 + Math.floor(z / 64)); if (!l) return null;
    for (const b of l) { const fx = (x - b.x0) / b.cell, fz = (z - b.z0) / b.cell, i = Math.floor(fx), j = Math.floor(fz); if (i < 0 || j < 0 || i >= b.nx - 1 || j >= b.nz - 1) continue;
      const n = b.nx, Y = b.y, a = Y[j * n + i], c = Y[j * n + i + 1], d = Y[(j + 1) * n + i], e = Y[(j + 1) * n + i + 1]; if (!(a === a && c === c && d === d && e === e)) continue;
      const u = fx - i, v = fz - j; return u + v <= 1 ? a + (c - a) * u + (d - a) * v : e + (d - e) * (1 - u) + (c - e) * (1 - v); }
    return null;
  }
  ground(x, z) {
    let g = this.meshGround(x, z); if (this.blk) { const b = this.blockY(x, z); if (b !== null && b > g) g = b; } if (!this.rl) return g;
    // (1.43) fuera del pueblo, en ladera: la malla de 8 m no puede subir a menos de una celda de la calzada (si no, sus
    // triángulos asomaban por encima del asfalto: «el monte invade la carretera»). Queda un arcén a nivel y luego el desmonte
    const m = Math.max(Math.abs(x), Math.abs(z));
    if (this.o && m > 500 && m < this.E) {
      const list = this.rl.get(Math.floor(x / RL_C) * 100003 + Math.floor(z / RL_C));
      const S = this.SG;
      if (list) for (const q of list) {
        const ax = S[q], az = S[q + 1], dx = S[q + 2] - ax, dz = S[q + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        const e = Math.hypot(x - ax - dx * t, z - az - dz * t) - S[q + 6]; if (e <= 0 || e > SHOULDER + CUT) continue;
        g = Math.min(g, S[q + 4] + (S[q + 5] - S[q + 4]) * t + 0.04 * e + Math.max(0, e - CUT) * 1.5);
      }
    }
    const r = this.roadAt(x, z); if (!r) return g;
    if (r.d <= r.hw) return r.y;
    const k = (r.d - r.hw) / SHOULDER, s = k * k * (3 - 2 * k); return r.y + (g - r.y) * s;
  }
  // la carretera nivelada más cercana: { y (altura de su eje), d (distancia al eje), hw }
  roadAt(x, z) {
    const list = this.rl.get(Math.floor(x / RL_C) * 100003 + Math.floor(z / RL_C)); if (!list) return null;
    let best = null, bd = Infinity; const S = this.SG;
    for (const q of list) {
      const ax = S[q], az = S[q + 1], dx = S[q + 2] - ax, dz = S[q + 3] - az, hw = S[q + 6], t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d > hw + SHOULDER) continue;
      const e = d - hw; if (e < bd) { bd = e; best = { y: S[q + 4] + (S[q + 5] - S[q + 4]) * t, d, hw }; }
    }
    return best;
  }
  // el relieve tal como se dibuja (rejillas), sin las carreteras
  meshGround(x, z) {
    if (!this.o) return this.innerHeight(x, z);
    if (this.pt) { const f = this.patchAt(x, z); if (f) { // (3.3.16) boca de túnel: los mismos triángulos que su malla
      const fx = Math.min(f.nx - 1.0001, (x - f.x0) / f.cell), fz = Math.min(f.nz - 1.0001, (z - f.z0) / f.cell), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, h = f.h, n = f.nx;
      const a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
      return u + v <= 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v); } }
    const m = Math.max(Math.abs(x), Math.abs(z)), E = this.E;
    if (m <= E - 150) return this.innerHeight(x, z);
    const ho = this.outerHeight(x, z); if (m >= E) return ho;
    const t = (m - (E - 150)) / 150, k = t * t * (3 - 2 * t), hi = this.innerHeight(x, z);
    return hi + (ho - hi) * k;
  }
  // rejilla fina (1-2 m) donde Darío dibujó desniveles: la de 8 m no da para un talud
  // (1.41) una rejilla por grupo de desniveles: antes era una sola caja que los abarcaba todos (2 x 3 km, 1,5 millones de vértices)
  setFine(x0, z0, x1, z1, cell) {
    const nx = Math.round((x1 - x0) / cell) + 1, nz = Math.round((z1 - z0) / cell) + 1, h = new Float32Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = this.innerHeight(x0 + i * cell, z0 + j * cell);
    const f = { x0, z0, x1, z1, nx, nz, cell, h }; (this.fs = this.fs || []).push(f); return f;
  }
  fAt(x, z) { if (this.fs) for (const f of this.fs) if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1) return f; return null; }
  innerHeight(x, z) {
    const f = this.fAt(x, z);
    if (f && x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1) {
      const fx = (x - f.x0) / f.cell, fz = (z - f.z0) / f.cell, i = Math.min(f.nx - 2, Math.floor(fx)), j = Math.min(f.nz - 2, Math.floor(fz)), u = fx - i, v = fz - j, h = f.h, n = f.nx;
      return (h[j * n + i] * (1 - u) + h[j * n + i + 1] * u) * (1 - v) + (h[(j + 1) * n + i] * (1 - u) + h[(j + 1) * n + i + 1] * u) * v;
    }
    const fx = (x - this.ox) / this.cell, fz = (z - this.oz) / this.cell;
    const i = Math.max(0, Math.min(this.n - 2, Math.floor(fx))), j = Math.max(0, Math.min(this.n - 2, Math.floor(fz)));
    const u = Math.max(0, Math.min(1, fx - i)), v = Math.max(0, Math.min(1, fz - j)), n = this.n, h = this.h;
    const a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
  }
}

// ---------- carreteras sin peralte ----------
// La calzada de cada carretera (asfaltada; no caminos ni pistas) queda horizontal de lado a lado, a la altura de su eje.
// Donde la rejilla del relieve (8 m cerca, 40 m lejos) asoma por encima de la calzada se rebaja lo justo (como mucho
// 1,5 m), y Terrain.ground devuelve la altura de la calzada encima de ella; los arcenes (buildRoads) tapan el escalón.
const SHOULDER = 4.5, CUT = 8.5, RL_C = 20, NO_LEVEL = new Set(['path', 'track', 'footway', 'steps', 'cycleway', 'bridleway', 'pedestrian']);
const BIG_LEVEL = new Set(['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary']);
// (3.3.43, Darío en el puente de San Francisco de Puebla: «esa rampa, que sea moderada y no semejante muro») si al
// extremo de un puente llega un tramo corto que sube a pico (la calle de arriba 10 m más alta a 12 m), el extremo del
// tablero se sube para que la cuesta quede como mucho al 12 % (como mucho 8 m); el tablero sube suave de orilla a orilla
function bridgeEndLift(terrain, roadSets) {
  const key = (p) => `${Math.round(p[0])},${Math.round(p[1])}`, ends = new Map();
  for (const roads of roadSets) for (const r of roads) if (!r.bridge && r.p.length > 1) for (const p of [r.p[0], r.p[r.p.length - 1]]) { const k = key(p); if (!ends.has(k)) ends.set(k, []); ends.get(k).push(r); }
  for (const roads of roadSets) for (const r of roads) {
    if (!r.bridge || r.presa || r.alto !== undefined || r.p.length < 2) continue;
    for (const e of [0, 1]) {
      const E = e ? r.p[r.p.length - 1] : r.p[0], hE = terrain.ground(E[0], E[1]); let need = 0;
      for (const q of ends.get(key(E)) || []) {
        const Q = key(q.p[0]) === key(E) ? q.p : [...q.p].reverse(); let d = 0;
        for (let i = 1; i < Q.length && d < 40; i++) { d += Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]); need = Math.max(need, terrain.ground(Q[i][0], Q[i][1]) - hE - 0.12 * d); }
      }
      if (need > 0.5) (r.endY || (r.endY = [null, null]))[e] = hE + Math.min(8, need);
    }
  }
}
export function levelRoads(terrain, roadSets) {
  bridgeEndLift(terrain, roadSets);
  const segs = [], add = (s, q) => {
    const R = s.hw + SHOULDER + (Math.max(Math.abs(s.ax), Math.abs(s.az)) < (terrain.E ?? Infinity) + 60 ? CUT : 0); // CUT: el arcén a nivel de las laderas (ground), que solo cuenta dentro del pueblo (3.3: fuera, menos celdas)
    for (let i = Math.floor((Math.min(s.ax, s.bx) - R) / RL_C); i <= Math.floor((Math.max(s.ax, s.bx) + R) / RL_C); i++)
      for (let j = Math.floor((Math.min(s.az, s.bz) - R) / RL_C); j <= Math.floor((Math.max(s.az, s.bz) + R) / RL_C); j++) {
        const k = i * 100003 + j; let l = map.get(k); if (!l) map.set(k, l = []); l.push(q);
      }
  };
  const map = new Map();
  // perfil de cada carretera: el terreno alisado a lo largo (unos 15 m de radio, más en las de fuera, de malla basta), sin
  // resaltos. Los extremos se quedan fijos para que casen en los cruces: primero al terreno y luego a la carretera a la que llegan
  // alisado que rellena: en cada pasada la carretera no baja del suelo (no se cava) y como mucho sube 1,5 m (terraplén suave
  // donde el terreno tiene un hoyo o un escalón); los arcenes tapan ese relleno hasta el terreno de al lado
  // (3.3.14, Darío: «la carretera manda y el terreno se adapta») fuera de los pueblos la rasante puede ir hasta `cut` metros
  // por debajo del relieve (desmonte): se alisa más y luego se rebaja el terreno a su altura (más abajo)
  // (3.3.53, Darío: «las subidas y bajadas van como a escalones») el alisado era por puntos (1-2-1), no por metros: con
  // puntos cada 20 m (más allá de 22 km) eran ~6 pasadas y en las curvas (arcos con puntos cada 1-2 m) casi nada, así que la
  // rasante copiaba las facetas de 40 m del relieve y cambiaba de pendiente a golpes (un tercio de los tramos >2 %).
  // Ahora es por distancia a lo largo de la vía (núcleo triangular de radio R según la clase, 4 pasadas ≈ campana), con
  // los extremos reflejados (la pendiente sigue hasta el cruce) y un último alisado a media R después de los límites
  const RADIO = { motorway: 150, motorway_link: 60, trunk: 120, trunk_link: 50, primary: 100, primary_link: 45, secondary: 85, secondary_link: 40, tertiary: 65, tertiary_link: 35, unclassified: 45, service: 25, residential: 28, living_street: 18 };
  const smoothS = (A, S, R) => { const n = A.length, B = new Float64Array(n), a = A[0], b = A[n - 1], L = S[n - 1];
    for (let i = 0; i < n; i++) { let sw = 0, sv = 0;
      for (let j = i; j >= 0 && S[i] - S[j] < R; j--) { const w = 1 - (S[i] - S[j]) / R; sw += w; sv += w * A[j]; }
      for (let j = i + 1; j < n && S[j] - S[i] < R; j++) { const w = 1 - (S[j] - S[i]) / R; sw += w; sv += w * A[j]; }
      for (let j = 1; j < n && S[i] + S[j] < R; j++) { const w = 1 - (S[i] + S[j]) / R; sw += w; sv += w * (2 * a - A[j]); } // reflejo en el inicio
      for (let j = n - 2; j >= 0 && 2 * L - S[i] - S[j] < R; j--) { const w = 1 - (2 * L - S[i] - S[j]) / R; sw += w; sv += w * (2 * b - A[j]); } // y en el final
      B[i] = sv / sw; }
    B[0] = a; B[n - 1] = b; return B; };
  const SM = (Y, S, a, b, R, cut = 0.03, fill = 1.5) => { let A = Float64Array.from(Y); A[0] = a; A[A.length - 1] = b; const n = A.length;
    const lim = (A, up) => { for (let i = 1; i < n - 1; i++) A[i] = Math.max(Y[i] - cut, up ? Math.min(Y[i] + fill, A[i]) : A[i]); };
    for (let it = 0; it < 4; it++) { A = smoothS(A, S, R); lim(A, true); }
    A = smoothS(A, S, R * 0.5); lim(A, true); // sin quedar enterrada (el desmonte tiene tope) ni en terraplén de más (3.3.57: sin tope arriba, en Mombuey las calles quedaban hasta 1,5 m por encima del suelo)
    return Array.from(A); };
  const list = [];
  for (const roads of roadSets) for (const r of roads) {
    if (r.bridge || NO_LEVEL.has(r.k) || r.p.length < 2) continue;
    const m0 = Math.max(Math.abs(r.p[0][0]), Math.abs(r.p[0][1])); if (m0 > 22000 && !BIG_LEVEL.has(r.k)) continue; // (3.3) más allá de 22 km solo las carreteras grandes (memoria); las calles siguen el relieve
    const ring = m0 > 10500, P = densify(r.p, m0 > 22000 ? 20 : ring ? 10 : 4), /* (3.3) más allá de 22 km, cada 20 m */ Y = P.map(([x, z]) => terrain.meshGround(x, z)), far = Math.max(Math.abs(P[0][0]), Math.abs(P[0][1])) > (terrain.E ?? Infinity) - 150; /* (2.10) en el anillo de 10 a 22 km, el relieve es de 40 m: puntos cada 10 m (memoria) */
    // Y: el suelo en el eje, pero nunca por debajo del de los bordes (sin peralte, la calzada no se mete bajo tierra por el lado alto)
    // (3.3.58, Darío: «la carretera tiene que ir al ras del terreno») fuera de Valde, hasta 0,3 m por debajo del borde alto: el
    // terreno de ese lado se rebaja (más abajo) en vez de subir toda la carretera y dejar el lado bajo colgando
    const inV0 = (m0 < 600 && !BIG_LEVEL.has(r.k)) || terrain.fAt(P[0][0], P[0][1]), eg = inV0 ? 0.05 : BIG_LEVEL.has(r.k) ? 0.3 : 0.15;
    for (let i = 0; i < P.length; i++) { const j = Math.min(i, P.length - 2), dx = P[j + 1][0] - P[j][0], dz = P[j + 1][1] - P[j][1], l = Math.hypot(dx, dz) || 1, nx = -dz / l * r.w / 2, nz = dx / l * r.w / 2;
      Y[i] = Math.max(Y[i], terrain.meshGround(P[i][0] + nx, P[i][1] + nz) - eg, terrain.meshGround(P[i][0] - nx, P[i][1] - nz) - eg); }
    // (3.3.20, reportes de Darío en Puebla de Sanabria: «los desniveles son muy grandes») el alisado era de 60 pasadas
    // también con puntos cada 20 m (un suavizado de ~110 m): en las cuestas dejaba terraplenes de 1,5 m y desmontes que
    // hundían el terreno. Ahora ~35 m sea cual sea la separación de los puntos, y menos relleno y desmonte fuera del pueblo
    const sp = m0 > 22000 ? 20 : ring ? 10 : 4, inV = inV0; // (3.3.58) la N-631 y demás carreteras que pasan por Valde ya no van como calle de pueblo (con 1,5 m de terraplén)
    const S = new Float64Array(P.length); for (let i = 1; i < P.length; i++) S[i] = S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    const R = inV ? 15 : Math.max(2 * sp, RADIO[r.k] ?? 30), cut = inV ? 0.03 : BIG_LEVEL.has(r.k) ? 1.6 : 0.35, fill = inV ? 1.5 : BIG_LEVEL.has(r.k) ? 0.55 : 0.35;
    list.push({ r, P, Y, S, R, cut, fill, inV, Ys: SM(Y, S, Y[0], Y[Y.length - 1], R, cut, fill) });
  }
  { // los extremos que llegan a otra carretera toman su altura (alisada)
    const C = 12, hash = new Map(), key = (x, z) => Math.floor(x / C) * 100003 + Math.floor(z / C);
    list.forEach((L, li) => L.P.forEach((p, i) => { const k = key(p[0], p[1]); if (!hash.has(k)) hash.set(k, []); hash.get(k).push([li, i]); }));
    const at = (li, x, z, hw) => { let best = null, bd = hw + 1.5; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [lj, j] of hash.get(key(x + a * C, z + b * C)) || []) { if (lj === li) continue; const q = list[lj].P[j], d = Math.hypot(q[0] - x, q[1] - z); if (d < bd) { bd = d; best = list[lj].Ys[j]; } } return best; };
    const bEnd = new Map(); for (const roads of roadSets) for (const r of roads) if (r.endY) r.endY.forEach((y, e) => { if (y !== null) { const p = e ? r.p[r.p.length - 1] : r.p[0]; bEnd.set(`${Math.round(p[0])},${Math.round(p[1])}`, y); } });
    const ends = list.map((L, li) => [L.P[0], L.P[L.P.length - 1]].map(p => at(li, p[0], p[1], L.r.w / 2) ?? bEnd.get(`${Math.round(p[0])},${Math.round(p[1])}`) ?? null));
    list.forEach((L, li) => { const [a, b] = ends[li]; if (a !== null || b !== null) L.Ys = SM(L.Y, L.S, a ?? L.Y[0], b ?? L.Y[L.Y.length - 1], L.R, L.cut, L.fill); });
    // (3.3.89, Darío en Mombuey: «en los cruces con desnivel aparecen parches de una carretera encima de la otra») la calle
    // que llega a otra más ancha empieza en el eje de esa otra y ya subía (o bajaba) por encima de su calzada: una cuña gris
    // sobre la carretera principal. Ahora va a la altura de la otra mientras pisa su calzada (más 1 m) y desde ahí sube
    const hwAt = (li, x, z) => { let best = 0, bd = Infinity; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [lj, j] of hash.get(key(x + a * C, z + b * C)) || []) { if (lj === li) continue; const q = list[lj].P[j], d = Math.hypot(q[0] - x, q[1] - z); if (d < bd) { bd = d; best = list[lj].r.w / 2; } } return best; };
    list.forEach((L, li) => { const n = L.P.length, Ltot = L.S[n - 1];
      ends[li].forEach((y, e) => { if (y === null) return; const E = e ? L.P[n - 1] : L.P[0], hw = hwAt(li, E[0], E[1]); if (hw <= L.r.w / 2) return;
        const flat = Math.min(hw + 1, Ltot * 0.4), blend = Math.min(8, Ltot * 0.3);
        for (let i = 0; i < n; i++) { const d = e ? Ltot - L.S[i] : L.S[i]; if (d >= flat + blend) continue; const t = d <= flat ? 1 : 1 - (d - flat) / blend; L.Ys[i] = y + (L.Ys[i] - y) * (1 - t * t * (3 - 2 * t)); } }); });
  }
  // (3.3.62, Darío en la N-630 cerca de Montamarta: «puente mal hecho, la carretera debe ir más baja») donde la carretera
  // pasa bajo un puente del tren (railUnderpasses deja el cruce en r.railUnder: x, z, altura de la vía, seno del ángulo)
  // baja lo justo para tener 4,8 m de gálibo bajo el tablero, en todo el tramo en que van una encima de otra (en un cruce
  // casi paralelo son decenas de metros), y vuelve a su rasante al 5 %
  for (const L of list) { if (!L.r.railUnder) continue; const { P, S, Ys } = L;
    for (const [cx, cz, ry, sn] of L.r.railUnder) {
      let sc = 0, bd = Infinity; for (let i = 0; i < P.length - 1; i++) { const ax = P[i][0], az = P[i][1], dx = P[i + 1][0] - ax, dz = P[i + 1][1] - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / l2)), d = Math.hypot(ax + dx * t - cx, az + dz * t - cz); if (d < bd) { bd = d; sc = S[i] + t * Math.sqrt(l2); } }
      if (bd > 6) continue; const cap = ry - 3.2 - 4.8, half = Math.min(150, (3.5 + L.r.w / 2 + 1.5) / Math.max(0.05, sn));
      for (let i = 1; i < P.length - 1; i++) { const e = Math.abs(S[i] - sc) - half; Ys[i] = Math.min(Ys[i], cap + Math.max(0, e) * 0.05); }
    }
  }
  // (3.3.72, Darío en el Puente de la Estrella: «puente mal, reparar») la carretera que llega a un puente iba como una
  // montaña rusa: subía 4 m en la curva (un cerro junto a la orilla), bajaba a la orilla (rebajada por el embalse) y
  // volvía a subir 4,5 m en los últimos 8 m hasta el extremo del puente. Ahora, en los últimos 150 m, va en una rampa
  // lisa hasta el puente (hasta 4,5 m de desmonte o terraplén) cuando el perfil se aparta de ella más de 1,5 m
  { const bE = new Set(); for (const roads of roadSets) for (const r of roads) if (r.bridge && r.p.length > 1) for (const p of [r.p[0], r.p[r.p.length - 1]]) bE.add(`${Math.round(p[0])},${Math.round(p[1])}`);
    for (const L of list) { if (!BIG_LEVEL.has(L.r.k) || L.inV) continue; const { P, S, Y, Ys } = L, n = P.length;
      for (const e of [0, 1]) { const E = e ? P[n - 1] : P[0]; if (!bE.has(`${Math.round(E[0])},${Math.round(E[1])}`)) continue;
        const Ltot = S[n - 1], W = Math.min(150, Ltot * (bE.has(`${Math.round((e ? P[0] : P[n - 1])[0])},${Math.round((e ? P[0] : P[n - 1])[1])}`) ? 0.5 : 1)); if (W < 30) continue;
        const d = (i) => e ? Ltot - S[i] : S[i]; let i0 = 0, bd = Infinity; for (let i = 0; i < n; i++) { const g = Math.abs(d(i) - W); if (g < bd) { bd = g; i0 = i; } }
        const y0 = Ys[i0], yE = e ? Ys[n - 1] : Ys[0], T = (i) => { const t = 1 - d(i) / W, k = t * t * (3 - 2 * t); return y0 + (yE - y0) * k; };
        let dev = 0; for (let i = 0; i < n; i++) if (d(i) < W) dev = Math.max(dev, Math.abs(Ys[i] - T(i))); if (dev < 1.5) continue;
        for (let i = 1; i < n - 1; i++) if (d(i) < W) Ys[i] = Math.max(Y[i] - 4.5, Math.min(Y[i] + 4.5, T(i)));
        L.deep = true; } } }
  for (const { r, P, Ys } of list) { const F = new Float32Array(P.length * 2); P.forEach((p, i) => { F[i * 2] = p[0]; F[i * 2 + 1] = p[1]; }); r.lv = { F, n: P.length, Ys: Float32Array.from(Ys) }; } // perfil propio: la calzada se dibuja con él, plana de lado a lado (3.3.10: en arrays con tipo, ~30 MB menos)
  for (const { r, P, Ys, inV, deep } of list) for (let i = 0; i < P.length - 1; i++) segs.push({ ax: P[i][0], az: P[i][1], bx: P[i + 1][0], bz: P[i + 1][1], ya: Ys[i], yb: Ys[i + 1], hw: r.w / 2, up: inV ? 0 : BIG_LEVEL.has(r.k) ? 1.3 : 0.8, cap: BIG_LEVEL.has(r.k) ? 5 : r.k === 'unclassified' || r.k === 'track' ? 1 : 0.5 , deep: !!r.railUnder || !!deep }); // (3.3.57, Darío en Mombuey: «socavones, desniveles imposibles») las calles de los pueblos de fuera (inV solo es Valde y las rejillas finas) vuelven a 0,5 m: con 1 m cada celda de 40 m bajaba hasta la calle más baja que la cruza y las demás quedaban en terraplén
  // rejillas que se rebajan (las cuatro esquinas de la celda, así baja todo lo de dentro)
  const grids = [{ h: terrain.h, n: terrain.n, cell: terrain.cell, ox: terrain.ox, oz: terrain.oz }];
  for (const f of terrain.fs || []) grids.push({ h: f.h, n: f.nx, nz: f.nz, cell: f.cell, ox: f.x0, oz: f.z0, fine: f });
  if (terrain.o) grids.push({ h: terrain.o.h, n: terrain.o.n, nz: terrain.o.nz, cell: terrain.o.cell, ox: terrain.o.ox, oz: terrain.o.oz, outer: true });
  const E = terrain.E ?? Infinity;
  const lower = (G, x, z, e) => {
    const n = G.n, nz = G.nz || n, i = Math.floor((x - G.ox) / G.cell), j = Math.floor((z - G.oz) / G.cell);
    if (i < 0 || j < 0 || i >= n - 1 || j >= nz - 1) return;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = (j + b) * n + i + a; G.h[k] -= e; }
  };
  // (3.3.58, Darío: «la mayoría de carreteras están elevadas… arcenes con caídas irreales; tiene que ir al ras») donde la
  // rasante alisada pasa por encima del suelo, el terreno SUBE hasta ella (relleno), antes solo bajaba: cada esquina de la
  // celda de 8 m (alrededor de Valde; la de 40 m no: subirla tapaba otras calles) va a la altura de la calzada en su punto más cercano menos la caída de un talud 1:3 desde 1,5 m fuera del borde,
  // como mucho `up` m por encima del original. Luego se rebaja como antes (lo que suba de más para otra calle vuelve a bajar)
  const raised = new Map(); // h0 por rejilla+vértice: el tope cuenta desde el relieve original
  const raiseAt = (G, x, z, s, gk) => {
    const n = G.n, nz = G.nz || n; let i = Math.floor((x - G.ox) / G.cell), j = Math.floor((z - G.oz) / G.cell); if (i < 0 || j < 0 || i >= n - 1 || j >= nz - 1) return;
    const dx = s.bx - s.ax, dz = s.bz - s.az, L2 = dx * dx + dz * dz || 1;
    for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const k = (j + b) * n + i + a, cx = G.ox + (i + a) * G.cell, cz = G.oz + (j + b) * G.cell;
      const t = Math.max(0, Math.min(1, ((cx - s.ax) * dx + (cz - s.az) * dz) / L2)), d = Math.hypot(cx - s.ax - dx * t, cz - s.az - dz * t), y = s.ya + (s.yb - s.ya) * t - 0.1 - Math.max(0, d - s.hw - 1.5) / 3;
      const key = gk + k; let h0 = raised.get(key); if (h0 === undefined) raised.set(key, h0 = G.h[k]);
      if (y > G.h[k]) G.h[k] = Math.min(y, h0 + s.up); }
  };
  for (const s of segs) { if (!s.up) continue;
    const L = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1, nx = -(s.bz - s.az) / L, nz = (s.bx - s.ax) / L, nt = Math.max(1, Math.ceil(L / 4));
    for (let q = 0; q <= nt; q++) for (const o of [-1.3, -0.65, 0, 0.65, 1.3]) {
      const t = q / nt, x = s.ax + (s.bx - s.ax) * t + nx * s.hw * o, z = s.az + (s.bz - s.az) * t + nz * s.hw * o, y = s.ya + (s.yb - s.ya) * t;
      if (terrain.meshGround(x, z) > y - 0.2) continue;
      const m = Math.max(Math.abs(x), Math.abs(z)), inF = terrain.fAt(x, z);
      if (m <= E && m > 900 && !inF) raiseAt(grids[0], x, z, s, 'i');
    }
  }
  for (let pass = 0; pass < 2; pass++) for (const s of segs) {
    const L = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1, nx = -(s.bz - s.az) / L, nz = (s.bx - s.ax) / L;
    for (const t of [0, 0.25, 0.5, 0.75]) for (const o of [-1.4, -1.2, -1, -0.5, 0, 0.5, 1, 1.2, 1.4]) {
      const x = s.ax + (s.bx - s.ax) * t + nx * s.hw * o, z = s.az + (s.bz - s.az) * t + nz * s.hw * o, y = s.ya + (s.yb - s.ya) * t - 0.06;
      const e = terrain.meshGround(x, z) - y; if (e <= 0.005) continue;
      const m = Math.max(Math.abs(x), Math.abs(z)), inF = terrain.fAt(x, z);
      // (1.43) fuera del pueblo, en ladera, la malla de 8 m asomaba por encima de la calzada (el monte «invadía» la carretera):
      // ahí se rebaja lo que haga falta (desmonte). Cerca del borde del mapa la malla se funde con la de fuera: se compensa
      const tb = (m - (E - 150)) / 150, kb = tb <= 0 ? 0 : tb >= 1 ? 1 : tb * tb * (3 - 2 * tb);
      const d = m > 500 ? Math.min((e + 0.03) / Math.max(0.1, 1 - kb), 4) : Math.min(e + 0.02, 0.3);
      for (const G of grids) {
        if (G.outer || (G.fine ? inF !== G.fine : m > E || inF)) continue; // la malla de 40 m no se rebaja: haría zanjas anchas
        lower(G, x, z, G.fine ? Math.min(e + 0.02, 0.3) : d);
      }
    }
  }
  // (3.3.14) la malla de fuera (40 m, 80 m más allá de 11 km) también se rebaja donde asoma por encima de la calzada. Antes
  // no se tocaba y la rasante se tomaba cada 10-20 m: entre dos puntos, un lomo de la malla tapaba la carretera hasta 2,6 m
  // («carreteras soterradas»). El relieve es plano en cada triángulo, así que basta mirar donde la calzada (eje y bordes)
  // corta las líneas de la malla: ahí está lo más alto. Se bajan las cuatro esquinas de la celda (zanja ancha pero suave)
  if (terrain.o) {
    const o = terrain.o, oc = o.cell, ts = new Float64Array(64);
    const lowerO = (x, z, e, y, cap) => {
      const n = o.n, fx = (x - o.ox) / oc, fz = (z - o.oz) / oc; let i = Math.floor(fx), j = Math.floor(fz);
      if (i < 0 || j < 0 || i >= n - 1 || j >= o.nz - 1) return;
      const s = terrain.outerStep(i, j); if (s > 1) { const ci = i - (i % OUT_C), cj = j - (j % OUT_C); i = ci + Math.floor((i - ci) / s) * s; j = cj + Math.floor((j - cj) / s) * s; }
      if (i + s >= n || j + s >= o.nz) return;
      // (3.3.18, Patxi: «en una curva no hay suelo») cada esquina baja solo hasta la calzada (y como mucho 4 m), nunca la
      // misma cantidad todas: las esquinas que ya estaban por debajo, ladera abajo, se hundían y dejaban una zanja bajo la calle
      // (3.3.25, Darío en Cernadilla: «las calles parecen un skatepark») y entre todas las calles, como mucho 1,5 m por debajo
      // del relieve original (carreteras; 0,5 m las calles de pueblo): una celda de 40 m en cuesta la cruzan calles a alturas distintas y cada una la bajaba a la suya,
      // así que quedaba al nivel de la más baja y las demás iban en terraplenes de hasta 6 m
      // (3.3.58, Darío: «la carretera tiene que ir al ras; socavones en los laterales») antes las tres o cuatro esquinas bajaban
      // hasta la calzada aunque estuvieran a 40 m: una zanja de 80 m de ancho y la carretera quedaba alta respecto a ella. Ahora
      // solo baja el triángulo que pisa el punto, cada esquina según su peso (la cercana casi todo, la lejana casi nada)
      const u = fx - i, v = fz - j, T = u + v <= 1 ? [[j * n + i, 1 - u - v], [j * n + i + s, u], [(j + s) * n + i, v]] : [[(j + s) * n + i + s, u + v - 1], [(j + s) * n + i, 1 - u], [j * n + i + s, 1 - v]];
      let den = 0; for (const t of T) { let h0 = orig.get(t[0]); if (h0 === undefined) orig.set(t[0], h0 = o.h[t[0]]); t[2] = h0; t[3] = t[1] * Math.max(0, o.h[t[0]] - (y - 0.09)); den += t[1] * t[3]; }
      if (den < 1e-9) return; const c = (e + 0.02) / den;
      for (const [k, w, h0, a] of T) if (a > 0) o.h[k] = Math.max(Math.min(o.h[k], h0 - cap), o.h[k] - Math.min(c * a, o.h[k] - (y - 0.09)));
    };
    const orig = new Map();
    const again = new Uint8Array(segs.length); // segunda pasada solo donde se rebajó algo (lo de al lado pudo cambiar)
    for (let pass = 0; pass < 8; pass++) for (let si = 0; si < segs.length; si++) {
      const s = segs[si]; if (pass && !again[si]) continue; if (pass >= 3 && !s.deep) continue; // (3.3.62) bajo los puentes del tren, más pasadas (hasta 2-3 m de desmonte)
      const m = Math.min(Math.max(Math.abs(s.ax), Math.abs(s.az)), Math.max(Math.abs(s.bx), Math.abs(s.bz))); if (m < E + 2) continue;
      const L = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1, nx = -(s.bz - s.az) / L, nz = (s.bx - s.ax) / L;
      for (const off of [-1.15, 0, 1.15]) {
        const ax = s.ax + nx * s.hw * off, az = s.az + nz * s.hw * off, dx = s.bx - s.ax, dz = s.bz - s.az;
        // parámetros t donde la línea corta x = cte, z = cte y la diagonal (i + j = cte) de la rejilla de 40 m
        let k = 0; ts[k++] = 0; ts[k++] = 1;
        const cross = (u0, du) => { if (Math.abs(du) < 1e-9) return; const a = Math.min(u0, u0 + du), b = Math.max(u0, u0 + du); for (let g = Math.ceil(a); g <= b && k < 62; g++) ts[k++] = (g - u0) / du; };
        const u0 = (ax - o.ox) / oc, v0 = (az - o.oz) / oc, du = dx / oc, dv = dz / oc;
        cross(u0, du); cross(v0, dv); cross(u0 + v0, du + dv);
        for (let q = 0; q < k; q++) {
          const t = ts[q], x = ax + dx * t, z = az + dz * t, y = s.ya + (s.yb - s.ya) * t - 0.07;
          const e = terrain.outerHeight(x, z) - y; if (e > 0.005) { lowerO(x + dx * 1e-4, z + dz * 1e-4, e, y, s.cap ?? 1.5); again[si] = 1; if (si) again[si - 1] = 1; if (si + 1 < segs.length) again[si + 1] = 1; }
        }
      }
    }
  }
  // (3.3.20) en las bocas de los túneles del tren (parches de 2 m con el monte encima, 3.3.16) la carretera que pasa por
  // encima quedaba enterrada hasta 2 m: el parche también se rebaja hasta la calzada
  if (terrain.pt) for (const s of segs) {
    const L = Math.hypot(s.bx - s.ax, s.bz - s.az) || 1, n = Math.ceil(L), nx = -(s.bz - s.az) / L, nz = (s.bx - s.ax) / L;
    if (!terrain.patchAt(s.ax, s.az) && !terrain.patchAt(s.bx, s.bz) && !terrain.patchAt((s.ax + s.bx) / 2, (s.az + s.bz) / 2)) continue;
    for (let k = 0; k <= n; k++) for (const off of [-1.2, -0.6, 0, 0.6, 1.2]) {
      const t = k / n, x = s.ax + (s.bx - s.ax) * t + nx * s.hw * off, z = s.az + (s.bz - s.az) * t + nz * s.hw * off, f = terrain.patchAt(x, z); if (!f) continue;
      const y = s.ya + (s.yb - s.ya) * t - 0.09, i = Math.min(f.nx - 2, Math.floor((x - f.x0) / f.cell)), j = Math.min(f.nz - 2, Math.floor((z - f.z0) / f.cell));
      if (i < 0 || j < 0) continue;
      for (const q of [j * f.nx + i, j * f.nx + i + 1, (j + 1) * f.nx + i, (j + 1) * f.nx + i + 1]) f.h[q] = Math.min(f.h[q], y);
    }
  }
  // (3.3) los tramos van en un Float32Array (7 números cada uno: ax, az, bx, bz, ya, yb, hw) y las celdas con sus índices:
  // con el mapa grande, un objeto por tramo eran ~80 MB
  const SG = new Float32Array(segs.length * 7);
  segs.forEach((s, q) => { SG.set([s.ax, s.az, s.bx, s.bz, s.ya, s.yb, s.hw], q * 7); add(s, q * 7); });
  terrain.rl = new PackedMap(map); terrain.SG = SG; // (3.3.10) en arrays con tipo: ~35 MB menos
}

// Rejilla espacial de segmentos para colisiones 2D (planta)
export class Colliders {
  constructor(cell = 8) { this.cell = cell; this.map = new Map(); }
  key(i, j) { return i * 100003 + j; }
  // y0: si se da, el muro solo existe por encima de esa altura (pretil de un puente: por debajo se pasa)
  // top: altura de arriba de un muro bajo o una roca; por encima se pasa (saltando)
  addSegment(ax, az, bx, bz, kind = 'wall', y0, top) {
    const seg = { ax, az, bx, bz, kind }; if (y0 !== undefined) seg.y0 = y0; if (top !== undefined) seg.top = top;
    const c = this.cell;
    const i0 = Math.floor(Math.min(ax, bx) / c), i1 = Math.floor(Math.max(ax, bx) / c);
    const j0 = Math.floor(Math.min(az, bz) / c), j1 = Math.floor(Math.max(az, bz) / c);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const k = this.key(i, j); if (!this.map.has(k)) this.map.set(k, []); this.map.get(k).push(seg);
      this.rec?.push([this.map, k, seg]);
    }
  }
  // (3.3.47) quita los segmentos de un tipo cerca de un punto (el árbol talado en tu finca deja de chocar)
  removeNear(x, z, r, kind) {
    const c = this.cell;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) {
      const k = this.key(i, j), l = this.map.get(k); if (!l) continue;
      const f = l.filter(s => s.kind !== kind || Math.hypot((s.ax + s.bx) / 2 - x, (s.az + s.bz) / 2 - z) > r);
      if (f.length !== l.length) { if (f.length) this.map.set(k, f); else this.map.delete(k); }
    }
  }
  // las teselas lejanas apuntan lo que añaden para poder quitarlo al liberarlas
  record(on) { const r = this.rec; this.rec = on ? [] : null; return r; }
  removeRecorded(list) {
    const set = new Set(list.map(r => r[2])), done = new Set();
    for (const [m, k] of list) {
      if (done.has(m.get(k))) continue; const l = m.get(k); if (!l) continue;
      const f = l.filter(x => !set.has(x)); done.add(f); if (f.length) m.set(k, f); else m.delete(k);
    }
  }
  // planta de un edificio, para saber si un punto ha quedado dentro (los muros son solo segmentos finos)
  addArea(pts) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const a = { pts, x0, x1, z0, z1 }, c = this.cell; this.areas = this.areas || new Map();
    for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) for (let j = Math.floor(z0 / c); j <= Math.floor(z1 / c); j++) {
      const k = this.key(i, j); if (!this.areas.has(k)) this.areas.set(k, []); this.areas.get(k).push(a);
      this.rec?.push([this.areas, k, a]);
    }
    return a;
  }
  inside(x, z) {
    const list = this.areas?.get(this.key(Math.floor(x / this.cell), Math.floor(z / this.cell))); if (!list) return null;
    for (const a of list) {
      if (x < a.x0 || x > a.x1 || z < a.z0 || z > a.z1) continue;
      let o = false; const P = a.pts;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        const [xi, zi] = P[i], [xj, zj] = P[j];
        if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) o = !o;
      }
      if (o) return a;
    }
    return null;
  }
  // si (pos) está dentro de un edificio, lo saca por la pared más cercana, a r de ella; devuelve la normal hacia fuera
  expel(pos, r, depth = 0) {
    const a = this.inside(pos.x, pos.z); if (!a) return null;
    const P = a.pts; let best = null, bd = Infinity;
    for (let i = 0; i < P.length; i++) {
      const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1e-9;
      const t = Math.max(0, Math.min(1, ((pos.x - ax) * dx + (pos.z - az) * dz) / L)), qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(pos.x - qx, pos.z - qz);
      if (d < bd) { bd = d; best = { qx, qz }; }
    }
    let nx = best.qx - pos.x, nz = best.qz - pos.z; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    pos.x = best.qx + nx * (r + 0.05); pos.z = best.qz + nz * (r + 0.05);
    if (depth < 3 && this.inside(pos.x, pos.z)) return this.expel(pos, r, depth + 1); // salió a otro edificio pegado
    return { x: nx, z: nz };
  }
  addPolygon(pts, kind) { for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; this.addSegment(a[0], a[1], b[0], b[1], kind); } }
  // Primera intersección del segmento a→b con edificios (fracción 0..1), para que la cámara no atraviese paredes
  raycast(ax, az, bx, bz, kind = 'building') {
    const c = this.cell; let best = 1; const seen = new Set();
    const i0 = Math.floor(Math.min(ax, bx) / c), i1 = Math.floor(Math.max(ax, bx) / c), j0 = Math.floor(Math.min(az, bz) / c), j1 = Math.floor(Math.max(az, bz) / c);
    const rx = bx - ax, rz = bz - az;
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const list = this.map.get(this.key(i, j)); if (!list) continue;
      for (const s of list) {
        if ((kind && s.kind !== kind) || seen.has(s)) continue; seen.add(s);
        const sx = s.bx - s.ax, sz = s.bz - s.az, den = rx * sz - rz * sx; if (Math.abs(den) < 1e-9) continue;
        const t = ((s.ax - ax) * sz - (s.az - az) * sx) / den, u = ((s.ax - ax) * rz - (s.az - az) * rx) / den;
        if (t > 0 && t < best && u >= 0 && u <= 1) best = t;
      }
    }
    return best;
  }
  // Punto más cercano de una pared de edificio a (x, z), con la normal que apunta hacia (x, z)
  // (1.88) muro o pila de puente a la altura y: respeta por dónde empieza (y0, por debajo del tablero se pasa) y dónde
  // acaba (top). Los muros sin altura propia solo cuentan cerca del suelo (agl < 2,5 m), como antes
  wallAt(x, z, y, r, agl) {
    const c = this.cell;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) {
      for (const s of this.map.get(this.key(i, j)) || []) {
        if (s.kind !== 'wall' || (s.y0 !== undefined && y < s.y0) || (s.top !== undefined ? y >= s.top : agl >= 2.5)) continue;
        const dx = s.bx - s.ax, dz = s.bz - s.az, L = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / L));
        if (Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) < r) return true;
      }
    }
    return false;
  }
  nearest(x, z, maxD, kind = 'building') {
    const c = this.cell; let best = null, bd = maxD;
    for (let i = Math.floor((x - maxD) / c); i <= Math.floor((x + maxD) / c); i++) for (let j = Math.floor((z - maxD) / c); j <= Math.floor((z + maxD) / c); j++) {
      for (const s of this.map.get(this.key(i, j)) || []) {
        if (s.kind !== kind) continue;
        const dx = s.bx - s.ax, dz = s.bz - s.az, L = dx * dx + dz * dz || 1e-9;
        const t = Math.max(0.15, Math.min(0.85, ((x - s.ax) * dx + (z - s.az) * dz) / L)), qx = s.ax + dx * t, qz = s.az + dz * t, d = Math.hypot(x - qx, z - qz);
        if (d < bd && d > 0.05) { bd = d; best = { x: qx, z: qz, nx: (x - qx) / d, nz: (z - qz) / d }; }
      }
    }
    return best;
  }
  // Empuja un círculo fuera de los segmentos cercanos. Devuelve la normal acumulada (o null).
  // lo más alto de los muros bajos y rocas que hay en un radio (para saltarlos); null si no hay ninguno
  lowTop(x, z, r) {
    const c = this.cell; let best = null;
    for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) {
      for (const s of this.map.get(this.key(i, j)) || []) {
        if (s.top === undefined) continue;
        const dx = s.bx - s.ax, dz = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz || 1e-9)));
        if (Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) < r && (best === null || s.top > best)) best = s.top;
      }
    }
    return best;
  }
  resolve(pos, r) {
    const c = this.cell, seen = new Set(); let hit = null;
    for (let it = 0; it < 3; it++) {
      const i0 = Math.floor((pos.x - r) / c), i1 = Math.floor((pos.x + r) / c), j0 = Math.floor((pos.z - r) / c), j1 = Math.floor((pos.z + r) / c);
      let moved = false; seen.clear();
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const list = this.map.get(this.key(i, j)); if (!list) continue;
        for (const s of list) {
          if (seen.has(s)) continue; seen.add(s);
          if (s.y0 !== undefined && pos.y < s.y0) continue; // por debajo del puente
          if (s.top !== undefined && pos.y > s.top - 0.12) continue; // saltando por encima del muro bajo o la roca
          const dx = s.bx - s.ax, dz = s.bz - s.az, L = dx * dx + dz * dz || 1e-9;
          let t = ((pos.x - s.ax) * dx + (pos.z - s.az) * dz) / L; t = Math.max(0, Math.min(1, t));
          const qx = s.ax + dx * t, qz = s.az + dz * t; let nx = pos.x - qx, nz = pos.z - qz;
          const d = Math.hypot(nx, nz);
          if (d < r) {
            if (d < 1e-6) { nx = -dz; nz = dx; } const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
            pos.x += nx * (r - d); pos.z += nz * (r - d); moved = true;
            hit = hit || { x: 0, z: 0 }; hit.x += nx; hit.z += nz;
          }
        }
      }
      if (!moved) break;
    }
    if (hit) { const l = Math.hypot(hit.x, hit.z) || 1; hit.x /= l; hit.z /= l; }
    return hit;
  }
}

// Materiales que se encienden de noche (los controla daynight.js)
export const night = { windows: [], lamps: [] };
function litWindows(mat, emap) {
  mat.emissive = new THREE.Color(0xffffff); mat.emissiveMap = emap; mat.emissiveIntensity = 0;
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLitPos;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvLitPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    // cada ventana (celda de 2 m x 3 m) se enciende o no según un hash de su posición
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLitPos;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec3 cell = floor(vec3(vLitPos.x / 2.0, vLitPos.y / 3.0, vLitPos.z / 2.0));
        totalEmissiveRadiance *= step(0.62, fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453)); }`);
  };
  mat.customProgramCacheKey = () => 'litwindows';
  // (3.3.77) los cristales de las ventanas reflejan el cielo; la pared sigue mate
  if (emap?.userData.rough) { mat.roughnessMap = emap.userData.rough; reflejo(mat); }
  night.windows.push(mat); return mat;
}

// ---------- utilidades de geometría ----------
function signedArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; }

// Rectángulo orientado mínimo (por aristas)
function obb(pts) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.5) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
    let mnu = Infinity, mxu = -Infinity, mnv = Infinity, mxv = -Infinity;
    for (const p of pts) { const u = p[0] * ux + p[1] * uz, v = -p[0] * uz + p[1] * ux; mnu = Math.min(mnu, u); mxu = Math.max(mxu, u); mnv = Math.min(mnv, v); mxv = Math.max(mxv, v); }
    const area = (mxu - mnu) * (mxv - mnv);
    if (!best || area < best.area) best = { area, ux, uz, mnu, mxu, mnv, mxv };
  }
  return best;
}

// Recorta un polígono por un semiplano (n·p <= c)
function clipHalf(pts, nx, nz, c) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const da = a[0] * nx + a[1] * nz - c, db = b[0] * nx + b[1] * nz - c;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}

export class GeoBuilder {
  constructor() { this.pos = []; this.uv = []; this.idx = []; this.col = []; this.tint = [1, 1, 1]; }
  quad(a, b, c, d, uva, uvb, uvc, uvd) { // a,b,c,d en sentido antihorario visto desde fuera
    const o = this.pos.length / 3; this.pos.push(...a, ...b, ...c, ...d); this.uv.push(...uva, ...uvb, ...uvc, ...uvd);
    for (let i = 0; i < 4; i++) this.col.push(...this.tint);
    this.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  tri(a, b, c, uva, uvb, uvc) { const o = this.pos.length / 3; this.pos.push(...a, ...b, ...c); this.uv.push(...uva, ...uvb, ...uvc); for (let i = 0; i < 3; i++) this.col.push(...this.tint); this.idx.push(o, o + 1, o + 2); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx); g.computeVertexNormals(); return g;
  }
}

// ---------- edificios ----------
// style 'rural': piedra y teja (Valde). style 'urban': bloques revocados con lonjas en planta baja (Beraun).
export function buildBuildings(data, terrain, tex, colliders) {
  const urban = data.style === 'urban';
  const facade = new GeoBuilder(), plaster = new GeoBuilder(), facadeGround = new GeoBuilder(), plasterGround = new GeoBuilder(), stone = new GeoBuilder(), roof = new GeoBuilder(), eaves = new GeoBuilder(), flat = new GeoBuilder();
  const urbanB = (tex.urban || []).map(() => new GeoBuilder()), groundB = (tex.urbanGround || []).map(() => new GeoBuilder());
  const ashlar = new GeoBuilder(), brick = new GeoBuilder(); let church = null; const chimneys = [];
  const STY = {}; for (const k of ['Adobe', 'Brick', 'Block']) STY[k] = [new GeoBuilder(), new GeoBuilder()]; // (2.7) estilo marcado en el plano: [arriba, planta baja]
  const STY_OF = { adobe: 'Adobe', ladrillo: 'Brick', bloque: 'Block' };
  // (3.2.57, Darío: «casas con varias puertas: la puerta a pie de calle y solo una, el resto ventanas») cada planta baja tiene
  // su gemela sin puerta; la de la puerta solo se pone en 8 m del muro que da a la calle, con la puerta en medio
  const WIN = new Map([[facadeGround, 'facadeGroundW'], [plasterGround, 'facadePlasterGroundW'], [STY.Adobe[1], 'facadeAdobeGroundW'], [STY.Brick[1], 'facadeBrickGroundW'], [STY.Block[1], 'facadeBlockGroundW']].map(([g, n]) => [g, { b: new GeoBuilder(), n }]));
  const RS = []; for (const r of data.roads || []) if (r.k !== 'path' && r.k !== 'track') for (let i = 0; i < r.p.length - 1; i++) RS.push([r.p[i], r.p[i + 1]]);
  const RH = new Map(); for (const sg of RS) { const k = Math.floor((sg[0][0] + sg[1][0]) / 80) + ',' + Math.floor((sg[0][1] + sg[1][1]) / 80); let a = RH.get(k); if (!a) RH.set(k, a = []); a.push(sg); }
  const frontOf = (pts, cx, cz) => { // el muro más cercano a la calle (o el más largo si no hay calles)
    let best = null, bd = 30; const i0 = Math.floor(cx / 40), j0 = Math.floor(cz / 40);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const [a, b] of RH.get(i + ',' + j) || []) {
      const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((cx - a[0]) * dx + (cz - a[1]) * dz) / (dx * dx + dz * dz || 1))), x = a[0] + dx * t, z = a[1] + dz * t, d = Math.hypot(x - cx, z - cz);
      if (d < bd) { bd = d; best = [x, z]; } }
    let fi = -1, fd = Infinity;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], c = pts[(i + 1) % pts.length], ex = c[0] - a[0], ez = c[1] - a[1], L = Math.hypot(ex, ez); if (L < 2) continue;
      if (!best) { if (-L < fd) { fd = -L; fi = i; } continue; }
      const t = Math.max(0, Math.min(1, ((best[0] - a[0]) * ex + (best[1] - a[1]) * ez) / (L * L))), d = Math.hypot(a[0] + ex * t - best[0], a[1] + ez * t - best[1]); if (d < fd) { fd = d; fi = i; } }
    return fi;
  };
  let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // (3.3.8, Darío: «las estaciones parecen cárceles») las marquesinas de los andenes (cn, tools/clear_rail.py) no son un
  // edificio cerrado: tejadillo en V sobre una fila de pilares blancos, con su viga y el canto pintado
  const canTop = new GeoBuilder(), canBot = new GeoBuilder(), canPost = new GeoBuilder();
  const canopy = (pts) => {
    const ob = obb(pts); if (!ob) return;
    const { ux, uz } = ob, P = (u, v, y) => [u * ux - v * uz, y, u * uz + v * ux];
    const vm = (ob.mnv + ob.mxv) / 2; let base = Infinity;
    for (let u = ob.mnu; u <= ob.mxu + 0.1; u += 6) { const q = P(u, vm, 0); base = Math.min(base, terrain.height(q[0], q[2])); }
    const H = base + 4.6, rise = 0.45, eps = 0.12, L = ob.mxu - ob.mnu;
    for (const [v0, v1] of [[ob.mnv, vm], [vm, ob.mxv]]) { // dos faldones que bajan hacia la viga del centro
      const y0 = v0 === vm ? H : H + rise, y1 = v1 === vm ? H : H + rise;
      canTop.quad(P(ob.mnu, v0, y0 + eps), P(ob.mnu, v1, y1 + eps), P(ob.mxu, v1, y1 + eps), P(ob.mxu, v0, y0 + eps), [0, 0], [1, 0], [1, L / 4], [0, L / 4]);
      canBot.quad(P(ob.mxu, v0, y0), P(ob.mxu, v1, y1), P(ob.mnu, v1, y1), P(ob.mnu, v0, y0), [0, 0], [1, 0], [1, L / 4], [0, L / 4]);
    }
    for (const v of [ob.mnv, ob.mxv]) { // canto
      canPost.quad(P(ob.mnu, v, H + rise - 0.25), P(ob.mxu, v, H + rise - 0.25), P(ob.mxu, v, H + rise + eps + 0.05), P(ob.mnu, v, H + rise + eps + 0.05), [0, 0], [1, 0], [1, 1], [0, 1]);
    }
    const box = (u, v, w, d, ya, yb) => { // pilar o viga: caja de w (a lo largo) por d (a lo ancho)
      const c = [[u - w, v - d], [u + w, v - d], [u + w, v + d], [u - w, v + d]];
      for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4]; canPost.quad(P(a[0], a[1], ya), P(b[0], b[1], ya), P(b[0], b[1], yb), P(a[0], a[1], yb), [0, 0], [1, 0], [1, 1], [0, 1]); }
    };
    box((ob.mnu + ob.mxu) / 2, vm, L / 2, 0.18, H - 0.45, H); // viga
    const n = Math.max(2, Math.round(L / 9));
    for (let i = 0; i <= n; i++) { const u = ob.mnu + 1 + (L - 2) * i / n, q = P(u, vm, 0), g = terrain.height(q[0], q[2]); box(u, vm, 0.14, 0.14, g - 0.3, H - 0.4); colliders?.addSegment?.(q[0] - 0.2, q[2], q[0] + 0.2, q[2], 'wall'); }
  };
  for (const b of data.buildings) {
    if (b.cn) { canopy(b.p); continue; }
    let pts = b.p.slice(); if (signedArea(pts) > 0) pts.reverse(); // orden que deja la normal de los muros hacia fuera
    if (pts.length < 3) continue;
    const area = colliders ? colliders.addArea(pts) : null;
    let base = Infinity, top = -Infinity;
    for (const p of pts) { const h = terrain.height(p[0], p[1]); base = Math.min(base, h); top = Math.max(top, h); }
    const floors = Math.max(1, b.f || 1);
    const floorH = urban ? 2.85 : 2.9;
    const isChurch = data.church && b.id === data.church && Math.abs(signedArea(pts)) > 100;
    let eave = isChurch ? top + 5.6 : b.eave != null ? Math.max(b.eave, top + 2.4) : top + (b.use === 'agr' ? 3.2 + 0.6 * rnd() : floors * floorH + (urban ? 1.2 : 0.3));
    const y0 = base - 0.6;
    const ob = obb(pts); if (!ob) continue;
    const width = ob.mxv - ob.mnv, length = ob.mxu - ob.mnu;
    let rx = ob.ux, rz = ob.uz, mid = (ob.mnv + ob.mxv) / 2, half = width / 2;
    if (width > length) { rx = -ob.uz; rz = ob.ux; mid = -(ob.mnu + ob.mxu) / 2; half = length / 2; } // la normal (-rz, rx) es -u
    const nx = -rz, nz = rx;
    const isFlat = b.flat === true;
    let slope = 0.32;
    if (b.top != null && !isFlat) slope = THREE.MathUtils.clamp((b.top - eave) / Math.max(1, half), 0.12, 0.42);
    const roofY = isFlat ? () => eave : (x, z) => eave + slope * (half - Math.abs(x * nx + z * nz - mid));
    if (area) area.roofY = (x, z) => Math.max(eave, roofY(x, z)) + 0.3; // altura del tejado (el dron se posa encima, no lo atraviesa)
    // materiales de este edificio
    let wallB, gB = null, tileW = 4, tileH = 3;
    if (isChurch) wallB = ashlar;
    else if (urban && b.use !== 'agr') {
      const k = Math.floor(rnd() * urbanB.length); wallB = urbanB[k]; tileW = 3; tileH = floorH;
      if (b.use !== 'ind' && floors >= 3) gB = groundB[Math.floor(rnd() * groundB.length)];
    } else if (b.use === 'agr') wallB = stone;
    else { const k = rnd() < 0.35 ? 1 : 0; wallB = k ? plaster : facade; gB = k ? (floors > 1 && rnd() < 0.7 ? facadeGround : plasterGround) : facadeGround; } // revocadas arriba y de piedra abajo, como en la calle del Río
    if (!isChurch && !urban) { if (b.style === 'piedra') { wallB = facade; gB = facadeGround; } else if (STY_OF[b.style]) [wallB, gB] = STY[STY_OF[b.style]]; } // (2.7) el estilo que marcó Darío
    const t = 0.82 + rnd() * 0.25;
    for (const gb of [facade, plaster, facadeGround, plasterGround, stone, ashlar, ...urbanB, ...groundB, ...Object.values(STY).flat()]) gb.tint = [t, t * (0.97 + rnd() * 0.05), t * (0.95 + rnd() * 0.05)];
    for (const [g0, w] of WIN) w.b.tint = g0.tint;
    if (isChurch) ashlar.tint = [1, 1, 1];
    const age = rnd(); roof.tint = [0.75 + 0.3 * (1 - age), 0.72 + 0.25 * (1 - age) + 0.08 * age, 0.7 + 0.2 * age];
    const gH = urban ? 3.6 : 3.0, gTop = top + gH; // planta baja
    const u0 = rnd(); // la puerta cae en un sitio distinto en cada casa
    const cornice = rnd() < 0.5; let ccx = 0, ccz = 0; for (const p of pts) { ccx += p[0] / pts.length; ccz += p[1] / pts.length; }
    const parapet = isFlat ? 0.9 : 0;
    const front = !urban && gB ? frontOf(pts, ccx, ccz) : -1;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], c = pts[(i + 1) % pts.length];
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 0.05) continue;
      const nTiles = wallB === stone ? L / tileW : Math.max(1, Math.round(L / tileW));
      const uScale = nTiles / L;
      const da = a[0] * nx + a[1] * nz - mid, dc = c[0] * nx + c[1] * nz - mid;
      const segs = [[a, 0], [c, L]];
      if (!isFlat && da * dc < 0) { const tt = da / (da - dc); segs.splice(1, 0, [[a[0] + (c[0] - a[0]) * tt, a[1] + (c[1] - a[1]) * tt], L * tt]); }
      for (let s = 0; s < segs.length - 1; s++) {
        const [p, lp] = segs[s], [q, lq] = segs[s + 1];
        const wTop = eave + parapet;
        if (!urban && gB) {
          // casa de pueblo: las plantas se cuentan desde el alero hacia abajo (la de abajo con puerta);
          // donde la calle baja en cuesta, queda un zócalo de mampostería sin ventanas
          const rows = Math.max(1, Math.min(floors, Math.floor((wTop - top + 0.4) / tileH)));
          const rBot = wTop - rows * tileH;
          if (rBot > y0) stone.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], rBot, q[1]], [p[0], rBot, p[1]],
            [lp / 4, 0], [lq / 4, 0], [lq / 4, (rBot - y0) / 3], [lp / 4, (rBot - y0) / 3]);
          { // planta baja: la puerta solo en el muro de la calle, centrada y una vez; lo demás, ventanas
            const W2 = WIN.get(gB)?.b || gB, dA = i === front ? Math.max(0, L / 2 - 4) : 0, dB = i === front ? Math.min(L, L / 2 + 4) : 0, uo = i === front ? 0.19 - (L / 2) / 8 : u0;
            const part = (B, l0, l1) => { if (l1 - l0 < 0.01) return; const f0 = (l0 - lp) / (lq - lp), f1 = (l1 - lp) / (lq - lp), A = [p[0] + (q[0] - p[0]) * f0, p[1] + (q[1] - p[1]) * f0], C = [p[0] + (q[0] - p[0]) * f1, p[1] + (q[1] - p[1]) * f1];
              B.quad([A[0], rBot, A[1]], [C[0], rBot, C[1]], [C[0], rBot + tileH, C[1]], [A[0], rBot + tileH, A[1]], [uo + l0 / 8, 0], [uo + l1 / 8, 0], [uo + l1 / 8, 1], [uo + l0 / 8, 1]); };
            const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2, high = i === front && rBot > terrain.height(mx, mz) + 0.8; // en alto (cuesta): sin puerta colgada
            const a0 = Math.max(lp, dA), a1 = high ? -1 : Math.min(lq, dB);
            if (a1 > a0) { part(W2, lp, a0); part(gB, a0, a1); part(W2, a1, lq); } else part(W2, lp, lq);
          }
          if (rows > 1) wallB.quad([p[0], rBot + tileH, p[1]], [q[0], rBot + tileH, q[1]], [q[0], wTop, q[1]], [p[0], wTop, p[1]],
            [lp * uScale, 0], [lq * uScale, 0], [lq * uScale, rows - 1], [lp * uScale, rows - 1]);
          // cornisa de ladrillo bajo el alero (en la mitad de las casas), un pelín salida del muro
          if (cornice) {
          const ex = q[0] - p[0], ez = q[1] - p[1], el = Math.hypot(ex, ez) || 1; let ox = ez / el, oz = -ex / el;
          if ((p[0] - ccx) * ox + (p[1] - ccz) * oz < 0) { ox = -ox; oz = -oz; }
          const o = 0.04, P0 = [p[0] + ox * o, p[1] + oz * o], Q0 = [q[0] + ox * o, q[1] + oz * o];
          brick.quad([P0[0], wTop - 0.36, P0[1]], [Q0[0], wTop - 0.36, Q0[1]], [Q0[0], wTop, Q0[1]], [P0[0], wTop, P0[1]], [lp / 2, 0], [lq / 2, 0], [lq / 2, 0.75], [lp / 2, 0.75]);
          }
        } else if (gB && gTop < wTop - (urban ? 2 : 0.4)) {
          // planta baja con su textura; encima, las plantas de viviendas alineadas desde arriba
          const gu = (urban ? Math.max(1, Math.round(L / 4)) : nTiles) / L;
          const gBot = gTop - gH;
          gB.quad([p[0], gBot, p[1]], [q[0], gBot, q[1]], [q[0], gTop, q[1]], [p[0], gTop, p[1]],
            [lp * gu, 0], [lq * gu, 0], [lq * gu, 1], [lp * gu, 1]);
          if (gBot > y0) // zócalo liso donde la calle baja en pendiente
            gB.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], gBot, q[1]], [p[0], gBot, p[1]], [0.01, 0.9], [0.06, 0.9], [0.06, 0.95], [0.01, 0.95]);
          const v0 = (gTop - wTop) / tileH;
          wallB.quad([p[0], gTop, p[1]], [q[0], gTop, q[1]], [q[0], wTop, q[1]], [p[0], wTop, p[1]],
            [lp * uScale, v0], [lq * uScale, v0], [lq * uScale, 0], [lp * uScale, 0]);
        } else {
          const vTop = (wTop - y0) / tileH;
          wallB.quad([p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], wTop, q[1]], [p[0], wTop, p[1]],
            [lp * uScale, 0], [lq * uScale, 0], [lq * uScale, vTop], [lp * uScale, vTop]);
        }
        if (isFlat) { // cara interior del peto
          flat.quad([q[0], eave, q[1]], [p[0], eave, p[1]], [p[0], wTop, p[1]], [q[0], wTop, q[1]], [0, 0], [L / 3, 0], [L / 3, 0.3], [0, 0.3]);
          flat.quad([p[0], wTop, p[1]], [q[0], wTop, q[1]], [q[0], wTop, q[1]], [p[0], wTop, p[1]], [0, 0], [0, 0], [0, 0], [0, 0]);
          continue;
        }
        const hp = roofY(p[0], p[1]), hq = roofY(q[0], q[1]);
        const gable = urban || isChurch || (b.style && b.style !== 'piedra') ? wallB : stone;
        if (hp - eave > 0.05 || hq - eave > 0.05) {
          if (urban && !isChurch) gable.quad([p[0], eave, p[1]], [q[0], eave, q[1]], [q[0], hq, q[1]], [p[0], hp, p[1]],
            [0.02, 0.02], [0.03, 0.02], [0.03, 0.03], [0.02, 0.03]); // revoco liso (esquina sin ventana)
          else gable.quad([p[0], eave, p[1]], [q[0], eave, q[1]], [q[0], hq, q[1]], [p[0], hp, p[1]],
            [lp / 4, 0], [lq / 4, 0], [lq / 4, (hq - eave) / 3], [lp / 4, (hp - eave) / 3]);
        }
      }
      colliders.addSegment(a[0], a[1], c[0], c[1], 'building');
    }
    if (isFlat) {
      const shape = pts.map(p => new THREE.Vector2(p[0], p[1]));
      for (const tr of THREE.ShapeUtils.triangulateShape(shape, [])) {
        const V = tr.map(k => [pts[k][0], eave + 0.05, pts[k][1]]), U = tr.map(k => [pts[k][0] / 3, pts[k][1] / 3]);
        const ux = V[1][0] - V[0][0], uz = V[1][2] - V[0][2], wx = V[2][0] - V[0][0], wz = V[2][2] - V[0][2];
        if (uz * wx - ux * wz < 0) flat.tri(V[0], V[2], V[1], U[0], U[2], U[1]); else flat.tri(V[0], V[1], V[2], U[0], U[1], U[2]);
      }
      continue;
    }
    if (isChurch) church = { pts, base, top, y0, eave, slope, half, mid, rx, rz, nx, nz };
    const ov = 0.35;
    const grown = offsetPolygon(pts, ov);
    for (const side of [1, -1]) {
      const half_ = clipHalf(grown, side * nx, side * nz, side * mid);
      if (half_.length < 3) continue;
      const shape = half_.map(p => new THREE.Vector2(p[0], p[1]));
      const tris = THREE.ShapeUtils.triangulateShape(shape, []);
      for (const tr of tris) {
        const P = tr.map(k => half_[k]);
        const V = P.map(p => [p[0], roofY(p[0], p[1]) + 0.05, p[1]]);
        const U = P.map(p => [(p[0] * rx + p[1] * rz) / 2.2, (p[0] * nx + p[1] * nz) / 2.2]);
        const ux = V[1][0] - V[0][0], uz = V[1][2] - V[0][2], wx = V[2][0] - V[0][0], wz = V[2][2] - V[0][2];
        if (uz * wx - ux * wz < 0) roof.tri(V[0], V[2], V[1], U[0], U[2], U[1]); else roof.tri(V[0], V[1], V[2], U[0], U[1], U[2]);
      }
    }
    if (!urban && !isChurch && b.use === 'res' && rnd() < 0.75) { // chimenea encalada con sombrerete, a un lado de la cumbrera
      const along = (rnd() - 0.5) * length * 0.6, side = (rnd() - 0.5) * half * 0.8;
      const hx = ccx + rx * along + nx * side, hz = ccz + rz * along + nz * side;
      chimneys.push([hx, roofY(hx, hz), hz, rnd() < 0.6]);
    }
    for (let i = 0; i < grown.length; i++) {
      const a = grown[i], c = grown[(i + 1) % grown.length];
      const ha = roofY(a[0], a[1]) + 0.05, hc = roofY(c[0], c[1]) + 0.05;
      eaves.quad([a[0], ha - 0.18, a[1]], [c[0], hc - 0.18, c[1]], [c[0], hc, c[1]], [a[0], ha, a[1]], [0, 0], [1, 0], [1, 1], [0, 1]);
    }
  }
  const group = new THREE.Group();
  const add = (gb, mat) => { if (!gb.pos.length) return; const m = new THREE.Mesh(gb.build(), mat); m.castShadow = m.receiveShadow = true; group.add(m); };
  add(facade, litWindows(new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.facade, roughness: 0.92 }), tex.facadeNight));
  add(plaster, litWindows(new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.facadePlaster, roughness: 0.95 }), tex.facadePlasterNight));
  add(stone, new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.stone, roughness: 0.95 }));
  add(ashlar, new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.churchStone, roughness: 0.95 }));
  add(facadeGround, litWindows(new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.facadeGround, roughness: 0.92 }), tex.facadeGroundNight));
  add(plasterGround, litWindows(new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.facadePlasterGround, roughness: 0.95 }), tex.facadePlasterGroundNight));
  for (const [g0, w] of WIN) if (tex[w.n]) add(w.b, litWindows(new THREE.MeshStandardMaterial({ vertexColors: true, map: tex[w.n], roughness: 0.93 }), tex[w.n + 'Night']));
  for (const [k, [u, gr]] of Object.entries(STY)) { if (tex['facade' + k]) { add(u, litWindows(new THREE.MeshStandardMaterial({ vertexColors: true, map: tex['facade' + k], roughness: 0.93 }), tex['facade' + k + 'Night'])); add(gr, litWindows(new THREE.MeshStandardMaterial({ vertexColors: true, map: tex['facade' + k + 'Ground'], roughness: 0.93 }), tex['facade' + k + 'GroundNight'])); } }
  if (church) group.add(buildChurchDetails(church, terrain, tex, colliders));
  urbanB.forEach((gb, k) => add(gb, new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.urban[k], roughness: 0.9 })));
  groundB.forEach((gb, k) => add(gb, new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.urbanGround[k], roughness: 0.85 })));
  add(flat, new THREE.MeshStandardMaterial({ map: tex.flatRoof, roughness: 1, vertexColors: true }));
  add(canTop, reflejo(new THREE.MeshStandardMaterial({ color: 0x8e979e, metalness: 0.5, roughness: 0.45, side: THREE.DoubleSide }), 'metal'));
  add(canBot, new THREE.MeshStandardMaterial({ color: 0xd9d2c4, roughness: 0.7, side: THREE.DoubleSide }));
  add(canPost, reflejo(new THREE.MeshStandardMaterial({ color: 0xf1efe8, metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide }), 'metal'));
  add(roof, new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.roof, roughness: 0.8, side: THREE.DoubleSide }));
  add(eaves, new THREE.MeshStandardMaterial({ color: 0x5a2c1c, roughness: 0.9, side: THREE.DoubleSide }));
  add(brick, new THREE.MeshStandardMaterial({ map: tex.brick, roughness: 0.9 }));
  if (chimneys.length) group.add(roofExtras(chimneys));
  return group;
}
// chimeneas blancas con sombrerete y antenas de televisión en los tejados
function roofExtras(list) {
  const g = new THREE.Group(), M = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), q = new THREE.Quaternion();
  const stack = new THREE.BoxGeometry(0.55, 1.4, 0.55); stack.translate(0, 0.55, 0);
  const cap = new THREE.BoxGeometry(0.75, 0.08, 0.75); cap.translate(0, 1.55, 0);
  const pipe = new THREE.CylinderGeometry(0.08, 0.08, 0.5, 6); pipe.translate(0, 1.6, 0);
  const white = new THREE.InstancedMesh(stack, new THREE.MeshStandardMaterial({ color: 0xeeeae2, roughness: 0.9 }), list.length);
  const caps = new THREE.InstancedMesh(mergeGeometries([cap, pipe]), reflejo(new THREE.MeshStandardMaterial({ color: 0x9a9da0, metalness: 0.6, roughness: 0.4 }), 'metal'), list.length);
  const ants = list.filter(c => c[3]);
  const mast = new THREE.CylinderGeometry(0.025, 0.025, 2.6, 4); mast.translate(0.9, 1.3, 0);
  const boom = new THREE.BoxGeometry(0.03, 0.03, 1.2); boom.translate(0.9, 2.4, 0);
  const els = [0, 1, 2, 3].map(k => { const e = new THREE.BoxGeometry(0.5 - k * 0.07, 0.02, 0.02); e.translate(0.9, 2.42, -0.5 + k * 0.33); return e; });
  const ant = new THREE.InstancedMesh(mergeGeometries([mast, boom, ...els]), reflejo(new THREE.MeshStandardMaterial({ color: 0x777b80, metalness: 0.7, roughness: 0.4 }), 'metal'), ants.length);
  list.forEach(([x, y, z], i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (x * 7 + z * 3) % 6.28); M.compose(new THREE.Vector3(x, y - 0.2, z), q, one); white.setMatrixAt(i, M); caps.setMatrixAt(i, M); });
  ants.forEach(([x, y, z], i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (x * 5 + z) % 6.28); M.compose(new THREE.Vector3(x, y - 0.2, z), q, one); ant.setMatrixAt(i, M); });
  white.castShadow = true; g.add(white, caps, ant); return g;
}

// Espadaña (campanario de muro típico de Zamora), portada y campanas
function buildChurchDetails(c, terrain, tex, colliders) {
  const group = new THREE.Group();
  const stoneTex = tex.churchStone.clone(); stoneTex.needsUpdate = true; stoneTex.repeat.set(0.25, 1 / 3);
  const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.95, color: 0xeeeae2 });
  const graniteTex = tex.ashlar.clone(); graniteTex.needsUpdate = true; graniteTex.repeat.set(0.5, 1);
  const granite = new THREE.MeshStandardMaterial({ map: graniteTex, roughness: 0.9, color: 0xc8c4bc });
  // extremos del eje largo: la espadaña va en el hastial de poniente (x menor)
  let mn = Infinity, mx = -Infinity;
  for (const p of c.pts) { const u = p[0] * c.rx + p[1] * c.rz; mn = Math.min(mn, u); mx = Math.max(mx, u); }
  const west = c.rx > 0 ? mn : mx, dirOut = c.rx > 0 ? -1 : 1; // hacia fuera del templo
  const cx = c.rx * west + c.nx * c.mid, cz = c.rz * west + c.nz * c.mid;
  const ridge = c.eave + c.slope * c.half, H = ridge + 6.2 - c.y0, W = 4.4, T = 1.0;
  const yb = ridge - c.y0 + 0.5, yTop = yb + 2.3; // vanos de las campanas y arranque del remate apuntado
  const sh = new THREE.Shape();
  sh.moveTo(-W / 2 - 0.5, 0); sh.lineTo(W / 2 + 0.5, 0); sh.lineTo(W / 2 + 0.5, yb - 2.2); sh.lineTo(W / 2, yb - 1.4); // contrafuerte que se estrecha
  sh.lineTo(W / 2, yTop); sh.quadraticCurveTo(W / 2 - 0.2, H - 1.2, 0.08, H); sh.lineTo(-0.08, H); sh.quadraticCurveTo(-W / 2 + 0.2, H - 1.2, -W / 2, yTop);
  sh.lineTo(-W / 2, yb - 1.4); sh.lineTo(-W / 2 - 0.5, yb - 2.2); sh.closePath();
  const arch = (x, y, w, h) => { const a = new THREE.Path(); a.moveTo(x - w / 2, y); a.lineTo(x + w / 2, y); a.lineTo(x + w / 2, y + h - w / 2); a.absarc(x, y + h - w / 2, w / 2, 0, Math.PI, false); a.closePath(); return a; };
  const bells = [[-1.0, yb, 1.05, 2.0], [1.0, yb, 1.05, 2.0]];
  for (const b of bells) sh.holes.push(arch(...b));
  const g = new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false, curveSegments: 8 });
  g.translate(0, 0, -T / 2);
  const esp = new THREE.Mesh(g, stoneMat); esp.castShadow = esp.receiveShadow = true;
  // el plano del muro es perpendicular a la cumbrera
  esp.position.set(cx + c.rx * dirOut * (T / 2 - 0.2), c.y0, cz + c.rz * dirOut * (T / 2 - 0.2));
  esp.rotation.y = Math.atan2(c.rx, c.rz);
  group.add(esp);
  group.userData.bellTower = { x: cx, z: cz, bells: null };
  // campanas de bronce
  const bellG = new THREE.LatheGeometry([[0, 0.62], [0.12, 0.6], [0.2, 0.5], [0.24, 0.25], [0.34, 0.02], [0.36, 0], [0, 0.04]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
  const bronze = reflejo(new THREE.MeshStandardMaterial({ color: 0x6b5330, metalness: 0.8, roughness: 0.35 }), 'metal');
  const swing = [];
  for (const [bx, by, bw, bh] of bells) {
    const pivot = new THREE.Group(); pivot.position.set(bx, by + bh - bw / 2, 0); esp.add(pivot); swing.push(pivot);
    const m = new THREE.Mesh(bellG, bronze); m.scale.setScalar(bw * 0.85);
    m.position.set(0, -0.62 * bw * 0.85, 0); pivot.add(m);
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.12, 0.14), new THREE.MeshStandardMaterial({ color: 0x3a2a1a })); yoke.position.set(bx, by + bh - bw / 2 + 0.06, 0); esp.add(yoke);
  }
  group.userData.bellTower.bells = swing;
  const ledge = new THREE.Mesh(new THREE.BoxGeometry(W + 0.3, 0.18, T + 0.25), granite); ledge.position.set(0, yb - 0.09, 0); esp.add(ledge);
  // poyo de granito al pie de los muros y pórtico con pilares de ladrillo y rejas en la fachada sur
  const P = c.pts, n = P.length; let best = null;
  for (let i = 0; i < n; i++) {
    const a = P[i], b = P[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) continue;
    let ox = -(b[1] - a[1]) / L, oz = (b[0] - a[0]) / L; // normal hacia fuera
    let cx0 = 0, cz0 = 0; for (const p of P) { cx0 += p[0] / n; cz0 += p[1] / n; }
    if (((a[0] + b[0]) / 2 - cx0) * ox + ((a[1] + b[1]) / 2 - cz0) * oz < 0) { ox = -ox; oz = -oz; }
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, ya = terrain.height(mx, mz);
    const pt = tex.ashlar.clone(); pt.needsUpdate = true; pt.repeat.set(L / 2, 0.3);
    const poyo = new THREE.Mesh(new THREE.BoxGeometry(L, 0.6, 0.5), new THREE.MeshStandardMaterial({ map: pt, roughness: 0.9, color: 0xb8b4ac }));
    poyo.position.set(mx + ox * 0.25, ya + 0.1, mz + oz * 0.25); poyo.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]) - Math.PI / 2; poyo.castShadow = true; group.add(poyo);
    if (oz > 0.85 && L > 4 && (!best || mz > best.mz)) best = { a, b, L, ox, oz, mz };
  }
  if (best) {
    const { a, b, L, ox, oz } = best, rot = Math.atan2(b[0] - a[0], b[1] - a[1]) - Math.PI / 2;
    const bt = tex.brick.clone(); bt.needsUpdate = true; bt.repeat.set(0.25, 6);
    const brickMat = new THREE.MeshStandardMaterial({ map: bt, roughness: 0.9 }), dark = new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 1 }), bars = reflejo(new THREE.MeshStandardMaterial({ color: 0x1c1c1c, metalness: 0.5, roughness: 0.5 }), 'metal');
    const k = 4, yb0 = Math.min(terrain.height(a[0], a[1]), terrain.height(b[0], b[1]));
    const beam = new THREE.Mesh(new THREE.BoxGeometry(L, 0.25, 0.3), new THREE.MeshStandardMaterial({ color: 0x6a4428, roughness: 0.9 }));
    beam.position.set((a[0] + b[0]) / 2 + ox * 0.2, yb0 + 3.1, (a[1] + b[1]) / 2 + oz * 0.2); beam.rotation.y = rot; group.add(beam);
    for (let i = 0; i < k; i++) {
      const t = (i + 0.5) / k, x = a[0] + (b[0] - a[0]) * t + ox * 0.2, z = a[1] + (b[1] - a[1]) * t + oz * 0.2;
      if (i < k - 1) { const tp = (i + 1) / k, px = a[0] + (b[0] - a[0]) * tp + ox * 0.2, pz = a[1] + (b[1] - a[1]) * tp + oz * 0.2;
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.0, 0.45), brickMat); pil.position.set(px, yb0 + 1.5, pz); pil.rotation.y = rot; pil.castShadow = true; group.add(pil); }
      // reja de barrotes con su puerta de chapa abajo
      const w = L / k - 0.5, gr = new THREE.Group(); gr.position.set(x, yb0 + 0.6, z); gr.rotation.y = rot; group.add(gr);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(L / k - 0.45, 2.4), dark); back.position.set(0, 0.9, -0.12); gr.add(back);
      for (let j = 0; j <= w / 0.14; j++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.025, 2.2, 0.025), bars); bar.position.set(-w / 2 + j * 0.14, 1.1, 0); gr.add(bar); }
      for (const yy of [0.05, 1.0, 2.2]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.04), bars); rail.position.set(0, yy, 0); gr.add(rail); }
    }
  }
  // cruz de forja en lo alto
  const iron = reflejo(new THREE.MeshStandardMaterial({ color: 0x1e1e1e, metalness: 0.7, roughness: 0.5 }), 'metal');
  const cv = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.08), iron); cv.position.set(0, H + 0.55, 0); esp.add(cv);
  const ch = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.08, 0.08), iron); ch.position.set(0, H + 0.75, 0); esp.add(ch);
  // (la iglesia de Valde no tiene puerta en el hastial de la espadaña: se entra por el pórtico del sur)
  return group;
}

// Bancos de la plaza (madera sobre patas de hierro). data.plaza.benches = [[x, z, rumbo°], ...]: rumbo = hacia dónde mira quien se sienta
export function buildPlaza(data, terrain, colliders) {
  const group = new THREE.Group(), P = data.plaza; if (!P) return group;
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a5232, roughness: 0.85 }), iron = reflejo(new THREE.MeshStandardMaterial({ color: 0x232323, metalness: 0.6, roughness: 0.5 }), 'metal');
  for (const [x, z, deg] of P.benches || []) {
    const a = THREE.MathUtils.degToRad(deg), bench = new THREE.Group();
    bench.position.set(x, terrain.height(x, z), z); bench.rotation.y = Math.atan2(Math.sin(a), -Math.cos(a)); // 0° = norte
    bench.scale.setScalar(data.personScale || 1); // a la medida de la gente del juego (que va a escala), si no se hunden en el asiento
    for (let k = 0; k < 3; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.04, 0.12), wood); s.position.set(0, 0.45, 0.16 - k * 0.15); s.castShadow = true; bench.add(s); }
    for (let k = 0; k < 2; k++) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.11, 0.035), wood); s.position.set(0, 0.62 + k * 0.16, -0.2); s.rotation.x = -0.15; s.castShadow = true; bench.add(s); }
    for (const sx of [-0.75, 0.75]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.45, 0.45), iron); leg.position.set(sx, 0.22, 0); bench.add(leg);
      const back = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.45, 0.05), iron); back.position.set(sx, 0.68, -0.21); bench.add(back);
    }
    group.add(bench);
    const fx = Math.sin(a), fz = -Math.cos(a), rx = -fz, rz = fx; // frente y lado (en planta)
    colliders.addSegment(x - rx * 0.9, z - rz * 0.9, x + rx * 0.9, z + rz * 0.9, 'wall');
  }
  return group;
}

function offsetPolygon(pts, d) {
  // desplaza cada arista hacia fuera (polígono antihorario en x,z => fuera es a la derecha)
  const n = pts.length, out = [];
  const sgn = signedArea(pts) > 0 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n];
    const e1 = norm([p1[0] - p0[0], p1[1] - p0[1]]), e2 = norm([p2[0] - p1[0], p2[1] - p1[1]]);
    const n1 = [e1[1] * sgn, -e1[0] * sgn], n2 = [e2[1] * sgn, -e2[0] * sgn];
    let bx = n1[0] + n2[0], bz = n1[1] + n2[1]; const bl = Math.hypot(bx, bz) || 1; bx /= bl; bz /= bl;
    const cos = Math.max(0.35, bx * n1[0] + bz * n1[1]);
    out.push([p1[0] + bx * d / cos, p1[1] + bz * d / cos]);
  }
  return out;
}
function norm(v) { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; }

// ---------- carreteras y calles: cintas sobre el terreno ----------
// altura del perfil propio de la carretera en (x, z) (proyección sobre su eje); null si no tiene
function profileY(r, x, z) {
  const L = r.lv; if (!L) return null; const F = L.F, n = L.n; let best = null, bd = Infinity, i0 = 0, i1 = n - 1;
  if (L.cur !== undefined) { i0 = Math.max(0, L.cur - 30); i1 = Math.min(n - 1, L.cur + 30); }
  for (let pass = 0; pass < 2 && bd > 25; pass++) {
    for (let i = i0; i < i1; i++) { const ax = F[i * 2], az = F[i * 2 + 1], dx = F[i * 2 + 2] - ax, dz = F[i * 2 + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2;
      if (d < bd) { bd = d; best = L.Ys[i] + (L.Ys[i + 1] - L.Ys[i]) * t; L.cur = i; } }
    i0 = 0; i1 = n - 1;
  }
  return best;
}
// (3.3.14, Darío: «carreteras completas, que no se soterren») la calzada se acerca a la cámara un poquito en profundidad
// (sin moverse en pantalla), más cuanto más lejos: a 1 km, ~1,5 m. Con la precisión del búfer de profundidad, a lo lejos
// el relieve y el asfalto, a centímetros uno del otro, se peleaban y la carretera se veía a trozos, como enterrada
export function roadBias(mat, k = 0.0015) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      gl_Position = projectionMatrix * vec4(mvPosition.xyz * ${(1 - k).toFixed(5)}, 1.0);`);
  };
  const key = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (key ? key() : '') + 'rb' + k;
  return mat;
}
// (3.3.43, Darío en la rotonda de la Plaza de la Fuente Vieja de Puebla: «esto está muy roto») las rotondas pequeñas (un
// anillo de vías de un solo sentido de menos de 160 m) llevan una isleta a la altura de la calzada, con su bordillo: antes
// el centro quedaba hundido y los taludes de la calzada caían dentro como un embudo. Fuera se buscan con todas las vías
// (outer.js) antes de trocearlas por teselas
export function findIslands(roads) {
  const ow = roads.filter(r => r.ow && !r.bridge && r.s === 'asphalt' && r.p.length >= 2), K = (p) => `${Math.round(p[0])},${Math.round(p[1])}`, from = new Map();
  const plen = (P) => P.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - P[i][0], q[1] - P[i][1]), 0);
  ow.forEach(r => { const k = K(r.p[0]); if (!from.has(k)) from.set(k, []); from.get(k).push(r); });
  const used = new Set(), out = [];
  const find = (start, chain, len) => {
    const last = chain[chain.length - 1], k = K(last.p[last.p.length - 1]);
    if (k === start && chain.length > 1) return chain;
    if (chain.length >= 6 || len > 160) return null;
    for (const q of from.get(k) || []) { if (chain.includes(q) || used.has(q)) continue; const l = plen(q.p); if (len + l > 160) continue; const c = find(start, [...chain, q], len + l); if (c) return c; }
    return null;
  };
  for (const r0 of ow) {
    if (used.has(r0)) continue; const ring = find(K(r0.p[0]), [r0], plen(r0.p)); if (!ring) continue;
    const pts = ring.flatMap(r => r.p.slice(0, -1)); if (pts.length < 3) continue;
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    const dists = pts.map(p => Math.hypot(p[0] - cx, p[1] - cz)), hw = Math.min(...ring.map(r => r.w)) / 2, Rin = Math.min(...dists) - hw - 0.2;
    if (Rin < 1.2 || Rin > 25 || Math.max(...dists) > Math.min(...dists) * 1.7) continue; // no es una rotonda (calle en anillo, manzana)
    ring.forEach(r => used.add(r)); out.push({ cx, cz, Rin, ring });
  }
  return out;
}
// (3.3.57, Darío en la Plaza de la Iglesia de Mombuey: «rotondas huecas, desniveles imposibles») las manzanas pequeñas sin
// casas que quedan encerradas entre calles (plazas, triángulos de los cruces, isletas que no son de un solo sentido) se
// hundían: las calles van niveladas y la malla de 40 m de dentro queda hasta 1,5 m por debajo, con taludes por todos los
// lados, como un hoyo. Ahora se buscan (rejilla de 2 m por trozos de 200 m: lo que no es calzada y no toca el borde de la
// ventana) y, si de verdad quedan por debajo, se rellenan con una superficie que casa con la altura de las calles de alrededor
export function findBlocks(roads, terrain, blocked, houses = []) {
  const C = 200, M = 40, cell = 2, segs = [], ch = new Map(), hch = new Map();
  for (const P of houses) { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const [x, z] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } if ((x1 - x0) * (z1 - z0) > 40000) continue;
    const h = { P, x0, z0, x1, z1 }; for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) { const k = i * 100003 + j; if (!hch.has(k)) hch.set(k, []); hch.get(k).push(h); } }
  const inP = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const xi = P[i][0], zi = P[i][1], xj = P[j][0], zj = P[j][1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
  for (const r of roads) { const L = r.lv; if (!L || r.bridge) continue; const hw = r.w / 2;
    for (let i = 0; i < L.n - 1; i++) { const s = { ax: L.F[2 * i], az: L.F[2 * i + 1], bx: L.F[2 * i + 2], bz: L.F[2 * i + 3], ya: L.Ys[i], yb: L.Ys[i + 1], hw, big: r.k === 'motorway' || r.k === 'trunk', r };
      segs.push(s); const k = Math.floor((s.ax + s.bx) / 2 / C) * 100003 + Math.floor((s.az + s.bz) / 2 / C); if (!ch.has(k)) ch.set(k, []); ch.get(k).push(s); } }
  const out = [], W = Math.round((C + 2 * M) / cell), N = W * W, bld = new Uint8Array(N), road = new Uint8Array(N), ry = new Float32Array(N), rd = new Float32Array(N), comp = new Int32Array(N), stack = new Int32Array(N);
  for (const [k, list] of ch) {
    { const rs = new Set(); let self = false; for (const s of list) if (!s.big) { rs.add(s.r); } if (rs.size < 3 && !(rs.size && [...rs].some(r => r.p.length > 3 && Math.hypot(r.p[0][0] - r.p[r.p.length - 1][0], r.p[0][1] - r.p[r.p.length - 1][1]) < 1))) continue; } // una manzana necesita al menos tres calles (o una que vuelve sobre sí)
    const ci = Math.round(k / 100003), cj = k - ci * 100003, x0 = ci * C - M, z0 = cj * C - M;
    road.fill(0); rd.fill(1e9); comp.fill(0);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of ch.get((ci + a) * 100003 + cj + b) || []) {
      const R = s.hw + 0.6, i0 = Math.max(0, Math.floor((Math.min(s.ax, s.bx) - R - x0) / cell)), i1 = Math.min(W - 1, Math.ceil((Math.max(s.ax, s.bx) + R - x0) / cell)), j0 = Math.max(0, Math.floor((Math.min(s.az, s.bz) - R - z0) / cell)), j1 = Math.min(W - 1, Math.ceil((Math.max(s.az, s.bz) + R - z0) / cell));
      const dx = s.bx - s.ax, dz = s.bz - s.az, L2 = dx * dx + dz * dz || 1;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = x0 + i * cell, z = z0 + j * cell, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / L2)), d = Math.hypot(x - s.ax - dx * t, z - s.az - dz * t);
        if (d < R) { const q = j * W + i; road[q] = 1; if (d < rd[q]) { rd[q] = d; ry[q] = s.ya + (s.yb - s.ya) * t; } } }
    }
    bld.fill(0); const hs = new Set(); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const h of hch.get((ci + a) * 100003 + cj + b) || []) hs.add(h);
    for (const h of hs) { const i0 = Math.max(0, Math.floor((h.x0 - x0) / cell)), i1 = Math.min(W - 1, Math.ceil((h.x1 - x0) / cell)), j0 = Math.max(0, Math.floor((h.z0 - z0) / cell)), j1 = Math.min(W - 1, Math.ceil((h.z1 - z0) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = j * W + i; if (!bld[q] && (inP(h.P, x0 + i * cell, z0 + j * cell) || inP(h.P, x0 + i * cell + 1, z0 + j * cell + 1))) bld[q] = 1; } }
    let id = 0;
    for (let q0 = 0; q0 < N; q0++) {
      if (road[q0] || comp[q0]) continue; id++; let sp = 0, cnt = 0, edge = false, sx = 0, sz = 0; const cells = []; stack[sp++] = q0; comp[q0] = id;
      while (sp) { const q = stack[--sp], i = q % W, j = (q - i) / W; if (cnt < 700) cells.push(q); cnt++; sx += i; sz += j; if (i === 0 || j === 0 || i === W - 1 || j === W - 1) edge = true;
        if (i + 1 < W && !road[q + 1] && !comp[q + 1]) { comp[q + 1] = id; stack[sp++] = q + 1; } if (i > 0 && !road[q - 1] && !comp[q - 1]) { comp[q - 1] = id; stack[sp++] = q - 1; }
        if (j + 1 < W && !road[q + W] && !comp[q + W]) { comp[q + W] = id; stack[sp++] = q + W; } if (j > 0 && !road[q - W] && !comp[q - W]) { comp[q - W] = id; stack[sp++] = q - W; } }
      const mx = x0 + sx / cnt * cell, mz = z0 + sz / cnt * cell;
      if (edge || cnt < 5 || cnt * cell * cell > 2500) continue; if (mx < ci * C || mx >= ci * C + C || mz < cj * C || mz >= cj * C + C) continue; // cada manzana, en su trozo
      // borde: las celdas de calzada que tocan la manzana, con la altura de su calle
      const bnd = new Map(); let bi0 = W, bi1 = 0, bj0 = W, bj1 = 0;
      for (const q of cells) { const i = q % W, j = (q - i) / W; bi0 = Math.min(bi0, i); bi1 = Math.max(bi1, i); bj0 = Math.min(bj0, j); bj1 = Math.max(bj1, j);
        for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const a = i + u, b = j + v; if (a < 0 || b < 0 || a >= W || b >= W) continue; const n = b * W + a; if (road[n]) bnd.set(n, ry[n]); } }
      if (bnd.size < 4) continue;
      let skip = blocked(mx, mz, true); if (!skip) for (const q of cells) if (bld[q]) { skip = true; break; } if (skip) continue;
      const B = [...bnd].map(([n, y]) => [n % W, Math.floor(n / W), y]), step = Math.max(1, Math.floor(B.length / 48)), BS = B.filter((_, i) => i % step === 0);
      const fill = (i, j) => { let sw = 0, sv = 0; for (const [a, b, y] of BS) { const w = 1 / ((a - i) ** 2 + (b - j) ** 2 + 0.25) ** 1.5; sw += w; sv += w * y; } return sv / sw; };
      let dif = 0; const fy = cells.map(q => { const i = q % W, j = (q - i) / W, y = fill(i, j), g = terrain.meshGround(x0 + i * cell, z0 + j * cell); dif += y - g; return Math.max(y - 0.03, g); });
      if (dif / cnt < 0.3) continue; // no está hundida: se deja el relieve
      bi0 = Math.max(0, bi0 - 1); bj0 = Math.max(0, bj0 - 1); bi1 = Math.min(W - 1, bi1 + 1); bj1 = Math.min(W - 1, bj1 + 1);
      const nx = bi1 - bi0 + 1, nz = bj1 - bj0 + 1, Y = new Float32Array(nx * nz).fill(NaN);
      cells.forEach((q, c) => { const i = q % W, j = (q - i) / W; Y[(j - bj0) * nx + i - bi0] = fy[c]; });
      for (const [a, b, y] of B) if (a >= bi0 && a <= bi1 && b >= bj0 && b <= bj1) Y[(b - bj0) * nx + a - bi0] = y - 0.03; // hasta el borde de la calzada, a su altura
      out.push({ x0: x0 + bi0 * cell, z0: z0 + bj0 * cell, nx, nz, cell, y: Y });
    }
  }
  return out;
}
export function buildRoads(data, terrain, tex, colliders) {
  const byMat = { asphalt: new GeoBuilder(), concrete: new GeoBuilder(), dirt: new GeoBuilder(), sidewalk: new GeoBuilder() };
  const urban = data.style === 'urban', lamps = []; let lampsExtra = [];
  const STREET = new Set(['residential', 'tertiary', 'secondary', 'primary', 'unclassified', 'living_street', 'tertiary_link', 'secondary_link']);
  // aceras de baldosa a ambos lados de las calles (solo en ciudad)
  if (urban) for (const r of data.roads) {
    if (!STREET.has(r.k) || r.bridge) continue;
    const P = densify(r.p, 2.5), hw = r.w / 2 + 2.3; let dist = 0;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], na = sideNormal(P, i), nb = sideNormal(P, i + 1), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const y = (p) => terrain.height(p[0], p[1], terrain.ground(p[0], p[1])) + 0.05;
      const pa = [a[0] + na[0] * hw, a[1] + na[1] * hw], qa = [a[0] - na[0] * hw, a[1] - na[1] * hw];
      const pb = [b[0] + nb[0] * hw, b[1] + nb[1] * hw], qb = [b[0] - nb[0] * hw, b[1] - nb[1] * hw];
      byMat.sidewalk.quad([qa[0], y(qa), qa[1]], [pa[0], y(pa), pa[1]], [pb[0], y(pb), pb[1]], [qb[0], y(qb), qb[1]],
        [0, dist / 2], [hw, dist / 2], [hw, (dist + L) / 2], [0, (dist + L) / 2]);
      // farolas cada ~28 m, alternando lados
      if (Math.floor((dist + L) / 28) > Math.floor(dist / 28)) {
        const side = Math.floor(dist / 28) % 2 ? 1 : -1, o = r.w / 2 + 1.2;
        lamps.push([a[0] + na[0] * o * side, a[1] + na[1] * o * side, Math.atan2(-na[0] * side, -na[1] * side)]);
      }
      dist += L;
    }
  }
  // pueblo: faroles colgados de las fachadas, casi todos en el centro (alrededor de la plaza)
  if (!urban && colliders) {
    const [cx, cz] = data.plaza?.start || data.spawn;
    for (const r of data.roads) {
      if (!STREET.has(r.k) || r.k === 'trunk') continue;
      const P = densify(r.p, 2.5); let dist = 0, next = 0;
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dc = Math.hypot(a[0] - cx, a[1] - cz);
        if (dist >= next && dc < 320) {
          const w = colliders.nearest(a[0], a[1], r.w / 2 + 4);
          if (w && !lamps.some(l => Math.hypot(l[0] - w.x, l[1] - w.z) < (dc < 140 ? 22 : 60))) {
            lamps.push([w.x + w.nx * 0.03, w.z + w.nz * 0.03, Math.atan2(w.nx, w.nz)]); next = dist + (dc < 140 ? 30 : 75);
          }
        }
        dist += L;
      }
    }
  }
  const step = data.step || 2.5, lift = data.lift ?? 0.08;
  // arcenes: de la calzada nivelada al terreno de al lado (tapan el escalón donde el terreno se rebajó o queda más bajo)
  // arcenes: de la calzada nivelada al terreno de al lado. Una franja estrecha de tierra junto al asfalto y luego un talud suave
  // pintado con el mismo material del terreno (la foto y el suelo del sitio), así se funde con lo de alrededor
  let blend = null;
  // ¿cae (x, z) sobre la calzada de otra carretera? Ahí no se pinta arcén: la calzada manda
  const onRoad = (x, z) => { const l = terrain.rl?.get(Math.floor(x / RL_C) * 100003 + Math.floor(z / RL_C)); if (!l) return false;
    const S = terrain.SG; for (const q of l) { const ax = S[q], az = S[q + 1], dx = S[q + 2] - ax, dz = S[q + 3] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < S[q + 6] - 0.1) return true; } return false; };
  // el talud que cae fuera del terreno del pueblo (calles que siguen por la comarca) va aparte: con el material del pueblo
  // la foto se salía de sus límites y se estiraba en rayas (main.js le pone luego el material del terreno de fuera)
  let blendOut = null; const outside = (q) => { const E = terrain.E ?? Infinity, cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, cz = (q[0][2] + q[1][2] + q[2][2] + q[3][2]) / 4; return Math.max(Math.abs(cx), Math.abs(cz)) > E - 4; };
  if (terrain.rl) { byMat.shoulder = new GeoBuilder(); if (data.groundMat) { blend = new GeoBuilder(); blendOut = new GeoBuilder(); } for (const r of data.roads) {
    if (r.bridge || NO_LEVEL.has(r.k)) continue;
    const P = densify(r.p, step), hw = r.w / 2, G = 0.7;
    const up = (gb, v, uv) => { const [a, b, c] = v, ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); if (ny < 0) { v = [...v].reverse(); uv = [...uv].reverse(); } gb.quad(...v, ...uv); };
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], na = sideNormal(P, i), nb = sideNormal(P, i + 1);
      for (const sd of [1, -1]) {
        const e = (p, n, o) => [p[0] + n[0] * o * sd, p[1] + n[1] * o * sd];
        const yi = (p) => terrain.ground(p[0], p[1]) + lift * 0.9, yg = (p) => terrain.ground(p[0], p[1]) + 0.03;
        if (!blend) { // sin material de terreno: la franja de tierra hasta el suelo, como antes
          const ia = e(a, na, hw), ib = e(b, nb, hw), oa = e(a, na, hw + SHOULDER), ob = e(b, nb, hw + SHOULDER), yo = (p) => terrain.meshGround(p[0], p[1]) + 0.03;
          up(byMat.shoulder, [[ia[0], yi(ia), ia[1]], [oa[0], yo(oa), oa[1]], [ob[0], yo(ob), ob[1]], [ib[0], yi(ib), ib[1]]], [[0, 0], [0.4, 0], [0.4, 1], [0, 1]]);
          continue;
        }
        const ia = e(a, na, hw), ib = e(b, nb, hw), ga = e(a, na, hw + G), gbb = e(b, nb, hw + G);
        const ra = profileY(r, a[0], a[1]), rb = profileY(r, b[0], b[1]), yr = (p) => ((p === ia ? ra : rb) ?? terrain.ground(p[0], p[1])) + lift * 0.9; // pegado al borde de la calzada
        { // (3.3.18, reporte de Patxi en San Pedro de las Herrerías: «en una curva no hay suelo, se ve un vacío») donde la calzada
          // va por encima del relieve, un faldón de tierra cae desde su borde hasta el suelo: en los cruces no hay arcén (la
          // otra calle manda) y por debajo del borde se veía el hueco
          const ma = terrain.meshGround(ia[0], ia[1]) - 0.08, mb = terrain.meshGround(ib[0], ib[1]) - 0.08, ta = yr(ia) - 0.02, tb = yr(ib) - 0.02;
          if (ta - ma > 0.15 || tb - mb > 0.15) { // en talud (pie hacia fuera, hasta 3 m), no en pared
            // (3.3.20, reporte de Darío en Puebla: carreteras «muy altas», como en un muro) el pie del talud se busca hacia fuera,
            // a 1:1,5, hasta donde toca el terreno (como mucho 18 m); antes salía 3 m como mucho y en ladera quedaba una pared
            const foot = (c, n, t) => { for (let d = 1; d <= 24; d += 1) { const P = e(c, n, hw + d); if (onRoad(P[0], P[1]) || terrain.meshGround(P[0], P[1]) - 0.08 >= t - d / 3) return hw + d; } return hw + 24; }; // sin tapar otra calle de al lado
            const fa = e(a, na, foot(a, na, ta)), fb = e(b, nb, foot(b, nb, tb));
            const q = [[ia[0], ta, ia[1]], [fa[0], Math.min(terrain.meshGround(fa[0], fa[1]) - 0.08, ta), fa[1]], [fb[0], Math.min(terrain.meshGround(fb[0], fb[1]) - 0.08, tb), fb[1]], [ib[0], tb, ib[1]]]; const B = outside(q) ? blendOut : blend, uv = [[0, 0], [0, 1], [1, 1], [1, 0]]; B.quad(...q, ...uv); B.quad(...[...q].reverse(), ...[...uv].reverse()); } // las dos caras (se ve desde los dos lados)
        }
        if (onRoad(ga[0], ga[1]) || onRoad(gbb[0], gbb[1])) continue; // en el cruce con otra calle
        up(byMat.shoulder, [[ia[0], yr(ia), ia[1]], [ga[0], yg(ga) + 0.02, ga[1]], [gbb[0], yg(gbb) + 0.02, gbb[1]], [ib[0], yr(ib), ib[1]]], [[0, 0], [0.2, 0], [0.2, 1], [0, 1]]);
        const N = 4; // talud en 4 tiras: sigue la curva suave de terrain.ground hasta el terreno de verdad
        for (let k = 0; k < N; k++) {
          const o0 = hw + G + (SHOULDER - G) * k / N, o1 = hw + G + (SHOULDER - G) * (k + 1) / N;
          const A0 = e(a, na, o0), B0 = e(b, nb, o0), A1 = e(a, na, o1), B1 = e(b, nb, o1);
          if (onRoad(A1[0], A1[1]) || onRoad(B1[0], B1[1])) break;
          const yb = (p, kk) => kk === N ? terrain.meshGround(p[0], p[1]) + 0.02 : yg(p);
          const q = [[A0[0], yb(A0, k), A0[1]], [A1[0], yb(A1, k + 1), A1[1]], [B1[0], yb(B1, k + 1), B1[1]], [B0[0], yb(B0, k), B0[1]]];
          up(outside(q) ? blendOut : blend, q, [[0, 0], [1, 0], [1, 1], [0, 1]]);
        }
      }
    }
  } }
  for (const r of data.roads) {
    const gb = byMat[r.s] || byMat.asphalt; const hw = r.w / 2;
    const P = densify(r.deckP || r.p, step); let dist = 0;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1];
      const na = sideNormal(P, i), nb = sideNormal(P, i + 1);
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const pa = [a[0] + na[0] * hw, a[1] + na[1] * hw], qa = [a[0] - na[0] * hw, a[1] - na[1] * hw];
      const pb = [b[0] + nb[0] * hw, b[1] + nb[1] * hw], qb = [b[0] - nb[0] * hw, b[1] - nb[1] * hw];
      const y = (p) => (r.bridge ? terrain.height(p[0], p[1]) : terrain.height(p[0], p[1], terrain.ground(p[0], p[1]))) + lift; // la calle que pasa por debajo no sube al tablero
      const us = r.w / 4, pya = !r.bridge && profileY(r, a[0], a[1]), pyb = !r.bridge && profileY(r, b[0], b[1]); // con perfil propio: llana de lado a lado
      // (3.2.44, Darío: «asfalto continuo, no parches») coordenadas de textura del mundo, como los círculos de los cruces y
      // codos: los trozos de calzada, de una calle y de las que se cruzan, casan sin costuras
      const wu = (p) => [p[0] / 4, p[1] / 4];
      if (pya !== null && pya !== false && pyb !== null && pyb !== false) gb.quad([qa[0], pya + lift, qa[1]], [pa[0], pya + lift, pa[1]], [pb[0], pyb + lift, pb[1]], [qb[0], pyb + lift, qb[1]],
        wu(qa), wu(pa), wu(pb), wu(qb));
      else gb.quad([qa[0], y(qa), qa[1]], [pa[0], y(pa), pa[1]], [pb[0], y(pb), pb[1]], [qb[0], y(qb), qb[1]],
        wu(qa), wu(pa), wu(pb), wu(qb));
      dist += L;
    }
    // en los extremos (cruces) y en los codos un círculo de asfalto: esquinas redondeadas, sin muescas
    if (!r.bridge) { const Q = r.p;
      for (let i = 0; i < Q.length; i++) {
        if (i > 0 && i < Q.length - 1) { const ux = Q[i][0] - Q[i - 1][0], uz = Q[i][1] - Q[i - 1][1], vx = Q[i + 1][0] - Q[i][0], vz = Q[i + 1][1] - Q[i][1]; if ((ux * vx + uz * vz) / ((Math.hypot(ux, uz) * Math.hypot(vx, vz)) || 1) > 0.97) continue; }
        const [cx, cz] = Q[i], S = 14, pc = profileY(r, cx, cz), y = (x, z) => (pc ?? terrain.height(x, z, terrain.ground(x, z))) + lift - 0.012, yc = y(cx, cz);
        for (let k = 0; k < S; k++) { const t0 = k / S * 6.2832, t1 = (k + 1) / S * 6.2832, x0 = cx + Math.cos(t0) * hw, z0 = cz + Math.sin(t0) * hw, x1 = cx + Math.cos(t1) * hw, z1 = cz + Math.sin(t1) * hw;
          gb.tri([cx, yc, cz], [x1, y(x1, z1), z1], [x0, y(x0, z0), z0], [cx / 4, cz / 4], [x1 / 4, z1 / 4], [x0 / 4, z0 / 4]); }
      } }
  }
  // (3.3.43, Darío en la rotonda de la Plaza de la Fuente Vieja de Puebla: «esto está muy roto») las rotondas pequeñas (un
  // anillo de vías de un solo sentido de menos de 160 m) llevan una isleta a la altura de la calzada, con su bordillo: antes
  // el centro quedaba hundido y los taludes de la calzada caían dentro como un embudo
  if (terrain.rl) for (const { cx, cz, Rin, ring } of data.islands || findIslands(data.roads)) {
    let ys = 0, n = 0; for (const r of ring) for (const p of r.p) { const y = profileY(r, p[0], p[1]); if (y !== null && y !== undefined) { ys += y; n++; } }
    const yI = (n ? ys / n : terrain.ground(cx, cz)) + lift + 0.12, S = 24, B = blend ? (Math.max(Math.abs(cx), Math.abs(cz)) > (terrain.E ?? Infinity) - 4 ? blendOut : blend) : byMat.shoulder;
    for (let k = 0; k < S; k++) {
      const t0 = k / S * 6.2832, t1 = (k + 1) / S * 6.2832, x0 = cx + Math.cos(t0) * Rin, z0 = cz + Math.sin(t0) * Rin, x1 = cx + Math.cos(t1) * Rin, z1 = cz + Math.sin(t1) * Rin;
      B.tri([cx, yI, cz], [x1, yI, z1], [x0, yI, z0], [cx / 4, cz / 4], [x1 / 4, z1 / 4], [x0 / 4, z0 / 4]);
      const gb = byMat.concrete, lo = Math.min(yI - 0.3, terrain.meshGround(x0, z0) - 0.1); // bordillo, hasta el suelo si la isleta queda en alto
      gb.quad([x0, lo, z0], [x1, lo, z1], [x1, yI, z1], [x0, yI, z0], [k / 4, 0], [(k + 1) / 4, 0], [(k + 1) / 4, 0.3], [k / 4, 0.3]);
      gb.quad([x1, lo, z1], [x0, lo, z0], [x0, yI, z0], [x1, yI, z1], [(k + 1) / 4, 0], [k / 4, 0], [k / 4, 0.3], [(k + 1) / 4, 0.3]);
    }
  }
  if (data.blocks?.length) { const lf = lift * 0.6; for (const b of data.blocks) { const B = blend ? (Math.max(Math.abs(b.x0), Math.abs(b.z0)) > (terrain.E ?? Infinity) - 4 ? blendOut : blend) : byMat.shoulder; const n = b.nx, Y = b.y, X = (i) => b.x0 + i * b.cell, Z = (j) => b.z0 + j * b.cell; // (3.3.57) manzanas rellenas
    for (let j = 0; j < b.nz - 1; j++) for (let i = 0; i < n - 1; i++) { const a = Y[j * n + i], c = Y[j * n + i + 1], d = Y[(j + 1) * n + i], e = Y[(j + 1) * n + i + 1]; if (!(a === a && c === c && d === d && e === e)) continue;
      const A = [X(i), a + lf, Z(j)], Bq = [X(i + 1), c + lf, Z(j)], Cq = [X(i + 1), e + lf, Z(j + 1)], D = [X(i), d + lf, Z(j + 1)];
      B.tri(A, D, Cq, [A[0] / 4, A[2] / 4], [D[0] / 4, D[2] / 4], [Cq[0] / 4, Cq[2] / 4]); B.tri(A, Cq, Bq, [A[0] / 4, A[2] / 4], [Cq[0] / 4, Cq[2] / 4], [Bq[0] / 4, Bq[2] / 4]); } } }
  const group = new THREE.Group();
  const mats = {
    asphalt: roadBias(new THREE.MeshStandardMaterial({ map: tex.asphalt, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2 })), // mate: con 0,95 brillaba al sol como plástico
    concrete: roadBias(new THREE.MeshStandardMaterial({ map: tex.concrete, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 })),
    dirt: roadBias(new THREE.MeshStandardMaterial({ map: tex.dirt, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, transparent: true, opacity: 0.85 }), 0.0012),
    sidewalk: roadBias(new THREE.MeshStandardMaterial({ map: tex.sidewalk, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1 }), 0.0012),
    shoulder: roadBias(new THREE.MeshStandardMaterial({ map: tex.dirt, color: 0xc9c0ad, roughness: 1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }), 0.0008),
  };
  for (const [k, gb] of Object.entries(byMat)) if (gb.pos.length) { const m = new THREE.Mesh(gb.build(), mats[k]); m.receiveShadow = true; group.add(m); }
  if (blend?.pos.length) { const m = new THREE.Mesh(blend.build(), data.groundMat); m.receiveShadow = true; group.add(m); }
  if (blendOut?.pos.length) { const m = new THREE.Mesh(blendOut.build(), data.groundMat); m.receiveShadow = true; group.add(m); group.userData.blendOut = m; }
  // líneas de la carretera: bordes en las carreteras (nacional, comarcal, provincial) y (3.2.43, Darío) raya
  // discontinua en el centro de las de doble sentido (y entre los dos carriles de cada calzada de la autovía)
  const lines = new GeoBuilder();
  const EDGE = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'motorway']), MID = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'motorway']);
  // (3.3.14, Darío: «en los cruces las líneas se vuelven locas») las rayas no se pintan sobre la calzada de otra carretera
  // igual o más ancha que se cruza con esta (la principal sigue con sus rayas por la boca de las secundarias; en un cruce de
  // dos iguales, el centro queda limpio). Tramos de la misma carretera o casi paralelos no cuentan
  const crossed = (x, z, ux, uz, w, y) => {
    const l = terrain.rl?.get(Math.floor(x / RL_C) * 100003 + Math.floor(z / RL_C)); if (!l) return false; const S = terrain.SG;
    for (const q of l) {
      const hw = S[q + 6]; if (hw * 2 < w - 0.15) continue;
      const ax = S[q], az = S[q + 1], dx = S[q + 2] - ax, dz = S[q + 3] - az, L2 = dx * dx + dz * dz || 1, L = Math.sqrt(L2);
      if (Math.abs((dx * ux + dz * uz) / L) > 0.9) continue;
      const tr = ((x - ax) * dx + (z - az) * dz) / L2; if (tr < -0.02 || tr > 1.02) continue;
      const t = Math.max(0, Math.min(1, tr)); if (Math.hypot(x - ax - dx * t, z - az - dz * t) > hw + 0.5) continue;
      if (y === null || Math.abs(S[q + 4] + (S[q + 5] - S[q + 4]) * t - y) < 1.5) return true;
    }
    return false;
  };
  for (const r of data.roads) {
    if (r.s !== 'asphalt' || r.rotonda) continue;
    const edge = r.lines || (EDGE.has(r.k) && r.w >= 5.5), mid = MID.has(r.k) && r.w >= 5 && (!r.ow || r.k === 'motorway' || r.k === 'trunk');
    if (!edge && !mid) continue;
    const xing = (p, ux, uz, y) => !r.bridge && crossed(p[0], p[1], ux, uz, r.w, y);
    const P = densify(r.p, step);
    // a la altura de la calzada, que es plana de lado a lado (media de sus dos bordes): el terreno del eje puede quedar por debajo
    const hy = (x, z) => r.bridge ? terrain.height(x, z) : terrain.height(x, z, terrain.ground(x, z));
    const yAt = (x, z, nx, nz) => { const c = !r.bridge ? profileY(r, x, z) : null; const hw = r.w / 2; return (c !== null && c !== false ? c : (hy(x + nx * hw, z + nz * hw) + hy(x - nx * hw, z - nz * hw)) / 2) + lift + 0.02; };
    if (mid) { // trazos de 3,5 m cada 9 m
      let acc = 0;
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-3) continue;
        const nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L, w = 0.06;
        for (let t0 = Math.floor(acc / 9) * 9 - acc; t0 < L; t0 += 9) { // trozos del trazo que caen en este tramo (los trazos pasan de un tramo al otro)
          const t1 = Math.min(L, t0 + 3.5); if (t1 <= 0) continue; const tA = Math.max(0, t0);
          const A = [a[0] + (b[0] - a[0]) * tA / L, a[1] + (b[1] - a[1]) * tA / L], B = [a[0] + (b[0] - a[0]) * t1 / L, a[1] + (b[1] - a[1]) * t1 / L];
          const ya = yAt(A[0], A[1], nx, nz), yb = yAt(B[0], B[1], nx, nz);
          if (xing(A, nz, -nx, ya) || xing(B, nz, -nx, yb)) continue;
          lines.quad([A[0] - nx * w, ya, A[1] - nz * w], [A[0] + nx * w, ya, A[1] + nz * w], [B[0] + nx * w, yb, B[1] + nz * w], [B[0] - nx * w, yb, B[1] - nz * w], [0, 0], [1, 0], [1, 1], [0, 1]);
        }
        acc += L;
      }
    }
    if (edge) for (let i = 0; i < P.length - 1; i++) {
      for (const off of [-r.w / 2 + 0.3, r.w / 2 - 0.3]) {
        const a = P[i], b = P[i + 1], na = sideNormal(P, i), nb = sideNormal(P, i + 1);
        const A = [a[0] + na[0] * off, a[1] + na[1] * off], B = [b[0] + nb[0] * off, b[1] + nb[1] * off];
        const w = 0.07, ca = profileY(r, a[0], a[1]), cb = profileY(r, b[0], b[1]), y = (p) => (r.bridge ? terrain.height(p[0], p[1]) : r.lv && ca !== null ? (p === A ? ca : cb) : terrain.height(p[0], p[1], terrain.ground(p[0], p[1]))) + lift + 0.02; // las de la carretera de abajo no suben al puente
        { const ux = b[0] - a[0], uz = b[1] - a[1], ul = Math.hypot(ux, uz) || 1; if (xing(A, ux / ul, uz / ul, y(A)) || xing(B, ux / ul, uz / ul, y(B))) continue; }
        lines.quad([A[0] - na[0] * w, y(A), A[1] - na[1] * w], [A[0] + na[0] * w, y(A), A[1] + na[1] * w], [B[0] + nb[0] * w, y(B), B[1] + nb[1] * w], [B[0] - nb[0] * w, y(B), B[1] - nb[1] * w], [0, 0], [1, 0], [1, 1], [0, 1]);
      }
    }
  }
  if (lamps.length) {
    let H, g, head, reach;
    if (urban) {
      H = 6; reach = 1.1;
      const pole = new THREE.CylinderGeometry(0.06, 0.09, H, 6); pole.translate(0, H / 2, 0);
      const arm = new THREE.BoxGeometry(0.08, 0.08, 1.2); arm.translate(0, H - 0.05, 0.55);
      g = mergeGeometries([pole, arm]);
      head = new THREE.BoxGeometry(0.3, 0.12, 0.55); head.translate(0, H - 0.25, 1.1);
    } else { // farol de brazo de forja anclado a la pared, con tejadillo
      H = 3.9; reach = 0.7;
      const plate = new THREE.BoxGeometry(0.16, 0.3, 0.04); plate.translate(0, H - 0.1, 0.02);
      const arm = new THREE.BoxGeometry(0.04, 0.04, 0.72); arm.translate(0, H, 0.36);
      const brace = new THREE.BoxGeometry(0.03, 0.03, 0.5); brace.rotateX(0.75); brace.translate(0, H - 0.18, 0.2);
      const cap = new THREE.ConeGeometry(0.2, 0.18, 4); cap.rotateY(Math.PI / 4); cap.translate(0, H - 0.12, reach);
      g = mergeGeometries([plate, arm, brace, cap].map(x => x.index ? x.toNonIndexed() : x));
      head = new THREE.CylinderGeometry(0.15, 0.1, 0.32, 4); head.rotateY(Math.PI / 4); head.translate(0, H - 0.37, reach);
    }
    const im = new THREE.InstancedMesh(g, reflejo(new THREE.MeshStandardMaterial({ color: urban ? 0x4a5056 : 0x26282a, roughness: 0.5, metalness: 0.6 }), 'metal'), lamps.length);
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff4d8, emissive: 0xffc870, emissiveIntensity: 0, roughness: 0.3 });
    night.lamps.push(lampMat);
    const ih = new THREE.InstancedMesh(head, lampMat, lamps.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();
    lamps.forEach(([x, z, rot], i) => {
      q.setFromAxisAngle(up, rot); const y = terrain.height(x, z); m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, m); ih.setMatrixAt(i, m);
      v.set(0, 0, reach).applyQuaternion(q); lamps[i] = [x, z, rot, x + v.x, y + H - 0.5, z + v.z]; // posición de la bombilla
      if (colliders && urban) colliders.addSegment(x - 0.12, z, x + 0.12, z, 'tree');
    });
    im.castShadow = true; group.add(im, ih); group.userData.lamps = lamps;
  }
  if (!urban && colliders) { const up = utilityPoles(data, terrain, colliders); group.add(up); lampsExtra = up.userData.lamps || []; }
  if (lines.pos.length) group.add(new THREE.Mesh(lines.build(), roadBias(new THREE.MeshStandardMaterial({ color: 0xe8e8e0, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -4 }), 0.0019)));
  // (3.2.44, Darío) guardarraíles (bionda) por fuera de las curvas de las carreteras, y por los dos lados donde la calzada
  // va alta sobre el terreno (terraplén de más de 1,8 m). Poste cada 4 m y la banda de acero a 0,45-0,75 m
  { const towns = (data.places || []).filter(p => p.kind === 'village' || p.kind === 'hamlet' || p.kind === 'town');
    const inTown = (x, z) => Math.hypot(x, z) < 650 || towns.some(p => Math.hypot(p.c[0] - x, p.c[1] - z) < (p.kind === 'hamlet' ? 220 : 380));
    const rail = new GeoBuilder(), GR = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'motorway', 'motorway_link', 'trunk_link', 'secondary_link', 'tertiary_link', 'unclassified']);
    for (const r of data.roads) {
      if (!GR.has(r.k) || r.bridge || r.rotonda || r.s !== 'asphalt' || r.p.length < 2) continue;
      const P = densify(r.p, 2), N = P.length; if (N < 6) continue;
      const acc = [0]; for (let i = 1; i < N; i++) acc.push(acc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      const tot = acc[N - 1], hw = r.w / 2 + 0.7, roadY = (x, z) => { const c = profileY(r, x, z); return c !== null && c !== false ? c : terrain.height(x, z, terrain.ground(x, z)); };
      // giro con signo en cada punto (rumbo de 12 m antes a 12 m después): curva cerrada = más de 0,25 rad en 24 m (radio < ~100 m)
      const turn = (i) => { let j0 = i, j1 = i; while (j0 > 0 && acc[i] - acc[j0] < 12) j0--; while (j1 < N - 1 && acc[j1] - acc[i] < 12) j1++;
        if (j0 === i || j1 === i) return 0; const h0 = Math.atan2(P[i][0] - P[j0][0], P[i][1] - P[j0][1]), h1 = Math.atan2(P[j1][0] - P[i][0], P[j1][1] - P[i][1]); return Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0)); };
      const want = []; // por cada punto: [lado +1, lado -1]
      for (let i = 0; i < N; i++) {
        const w = [false, false]; if (acc[i] < 18 || tot - acc[i] < 18 || inTown(P[i][0], P[i][1])) { want.push(w); continue; } // nada en los cruces ni dentro de los pueblos
        const tr = turn(i); if (Math.abs(tr) > 0.25) w[tr > 0 ? 0 : 1] = true; // por fuera de la curva
        const n = sideNormal(P, i);
        for (const [k, sd] of [[0, 1], [1, -1]]) { const x = P[i][0] + n[0] * hw * sd, z = P[i][1] + n[1] * hw * sd; if (roadY(P[i][0], P[i][1]) - terrain.meshGround(x + n[0] * 3 * sd, z + n[1] * 3 * sd) > 1.8) w[k] = true; }
        want.push(w);
      }
      for (const [k, sd] of [[0, 1], [1, -1]]) {
        // tramos seguidos de al menos 16 m (los sueltos no), alargados 6 m por cada lado
        const on = want.map(w => w[k]), run = on.slice();
        for (let i = 0; i < N; i++) if (on[i]) { let j = i; while (j < N && on[j]) j++; if (acc[j - 1] - acc[i] < 10) for (let q = i; q < j; q++) run[q] = false; else { for (let q = i; q >= 0 && acc[i] - acc[q] < 6; q--) run[q] = true; for (let q = j - 1; q < N && acc[q] - acc[j - 1] < 6; q++) run[q] = true; } i = j; }
        // nunca encima de otra calzada (cruces y desvíos): ni el punto del guardarraíl ni a 1,5 m por fuera
        for (let i = 0; i < N; i++) if (run[i]) { const n = sideNormal(P, i), x = P[i][0] + n[0] * hw * sd, z = P[i][1] + n[1] * hw * sd; if (onRoad(x, z) || onRoad(x + n[0] * 1.5 * sd, z + n[1] * 1.5 * sd)) { for (let q = Math.max(0, i - 3); q <= Math.min(N - 1, i + 3); q++) run[q] = false; } }
        let lastPost = -1e9;
        for (let i = 0; i < N - 1; i++) {
          if (!run[i] || !run[i + 1]) continue;
          const na = sideNormal(P, i), nb = sideNormal(P, i + 1), A = [P[i][0] + na[0] * hw * sd, P[i][1] + na[1] * hw * sd], B = [P[i + 1][0] + nb[0] * hw * sd, P[i + 1][1] + nb[1] * hw * sd];
          const ya = roadY(P[i][0], P[i][1]), yb = roadY(P[i + 1][0], P[i + 1][1]);
          rail.quad([A[0], ya + 0.45, A[1]], [B[0], yb + 0.45, B[1]], [B[0], yb + 0.75, B[1]], [A[0], ya + 0.75, A[1]], [0, 0], [1, 0], [1, 1], [0, 1]);
          if (acc[i] - lastPost >= 4) { lastPost = acc[i]; const tx = (B[0] - A[0]), tz = (B[1] - A[1]), tl = Math.hypot(tx, tz) || 1, ux = tx / tl * 0.06, uz = tz / tl * 0.06, ox = na[0] * sd * 0.12, oz = na[1] * sd * 0.12;
            const px = A[0] + ox, pz = A[1] + oz, y0 = terrain.meshGround(px, pz) - 0.2;
            rail.quad([px - ux, y0, pz - uz], [px + ux, y0, pz + uz], [px + ux, ya + 0.7, pz + uz], [px - ux, ya + 0.7, pz - uz], [0, 0], [1, 0], [1, 1], [0, 1]);
            rail.quad([px - ox * 0.5, y0, pz - oz * 0.5], [px + ox * 0.5, y0, pz + oz * 0.5], [px + ox * 0.5, ya + 0.7, pz + oz * 0.5], [px - ox * 0.5, ya + 0.7, pz - oz * 0.5], [0, 0], [1, 0], [1, 1], [0, 1]); }
        }
      }
    }
    if (rail.pos.length) group.add(new THREE.Mesh(rail.build(), reflejo(new THREE.MeshStandardMaterial({ color: 0xb4b8bc, metalness: 0.55, roughness: 0.45, side: THREE.DoubleSide }), 'metal')));
  }
  if (lampsExtra.length) group.userData.lamps = [...(group.userData.lamps || []), ...lampsExtra];
  return group;
}
// postes de madera del tendido eléctrico con su farola de brazo y los cables combados entre poste y poste
function utilityPoles(data, terrain, colliders) {
  const [cx, cz] = data.plaza?.start || data.spawn, H = 7.2, poles = [], wires = [];
  for (const r of data.roads) {
    if (!['residential', 'living_street', 'tertiary', 'unclassified'].includes(r.k)) continue;
    const P = densify(r.p, 2); let dist = 0, next = 6, prev = null; const conc = Math.abs(Math.round(r.p[0][0] * 13 + r.p[0][1] * 7)) % 2;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); dist += L;
      if (dist < next || Math.hypot(a[0] - cx, a[1] - cz) > 300) continue;
      const n = sideNormal(P, i); let spot = null;
      for (const side of [1, -1]) {
        const o = r.w / 2 + 0.45, x = a[0] + n[0] * o * side, z = a[1] + n[1] * o * side;
        if (!colliders.nearest(x, z, 0.6) && !poles.some(p => Math.hypot(p[0] - x, p[1] - z) < 12)) { spot = [x, z, Math.atan2(-n[0] * side, -n[1] * side), conc]; break; }
      }
      if (!spot) { next = dist + 4; continue; }
      poles.push(spot); next = dist + 30 + (poles.length % 3) * 4;
      if (prev && Math.hypot(prev[0] - spot[0], prev[1] - spot[1]) < 45) wires.push([prev, spot]);
      prev = spot;
    }
  }
  const g = new THREE.Group(); if (!poles.length) return g;
  const pole = new THREE.CylinderGeometry(0.09, 0.13, H, 6); pole.translate(0, H / 2, 0);
  const cross = new THREE.BoxGeometry(0.9, 0.08, 0.08); cross.translate(0, H - 0.3, 0);
  const arm = new THREE.CylinderGeometry(0.035, 0.035, 1.5, 5); arm.rotateX(Math.PI / 2 - 0.25); arm.translate(0, H - 1.6, 0.7);
  const head = new THREE.BoxGeometry(0.22, 0.1, 0.5); head.translate(0, H - 1.42, 1.45);
  const wood = new THREE.MeshStandardMaterial({ color: 0x4d3b2a, roughness: 1 }), metal = reflejo(new THREE.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.5, metalness: 0.5 }), 'metal');
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff4d8, emissive: 0xffd8a0, emissiveIntensity: 0, roughness: 0.3 }); night.lamps.push(lampMat);
  // unos de madera y otros de hormigón (los más nuevos), por calles
  const concrete = new THREE.MeshStandardMaterial({ color: 0xb4b2ac, roughness: 0.95 });
  const kind = poles.map(p => p[3]), nW = kind.filter(k => !k).length;
  const sq = new THREE.BoxGeometry(0.2, H, 0.16); sq.translate(0, H / 2, 0);
  const ipW = new THREE.InstancedMesh(mergeGeometries([pole, cross]), wood, Math.max(1, nW)), ipC = new THREE.InstancedMesh(mergeGeometries([sq, cross.clone()]), concrete, Math.max(1, poles.length - nW));
  ipW.count = nW; ipC.count = poles.length - nW; 
  let iW = 0, iC = 0; const lampsOut = [];
  const ia = new THREE.InstancedMesh(arm, metal, poles.length), ih = new THREE.InstancedMesh(head, lampMat, poles.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  poles.forEach(([x, z, rot], i) => {
    q.setFromAxisAngle(up, rot); m.compose(new THREE.Vector3(x, terrain.height(x, z), z), q, one);
    (kind[i] ? ipC : ipW).setMatrixAt(kind[i] ? iC++ : iW++, m); ia.setMatrixAt(i, m); ih.setMatrixAt(i, m);
    colliders.addSegment(x - 0.12, z, x + 0.12, z, 'tree');
    const y = terrain.height(x, z); lampsOut.push([x, z, rot, x + Math.sin(rot) * 1.45, y + H - 1.5, z + Math.cos(rot) * 1.45]);
  });
  g.userData.lamps = lampsOut;
  ipW.castShadow = ipC.castShadow = true; g.add(ipW, ipC, ia, ih);
  // dos cables por vano, a los extremos de la cruceta, con su catenaria
  const pts = [];
  for (const [a, b] of wires) for (const off of [-0.4, 0.4]) {
    const ya = terrain.height(a[0], a[1]) + H - 0.25, yb = terrain.height(b[0], b[1]) + H - 0.25;
    const ax = a[0] + Math.cos(a[2]) * off, az = a[1] - Math.sin(a[2]) * off, bx = b[0] + Math.cos(b[2]) * off, bz = b[1] - Math.sin(b[2]) * off;
    const L = Math.hypot(bx - ax, bz - az), sag = 0.012 * L * L / 10 + 0.3;
    for (let k = 0; k < 8; k++) for (const t of [k / 8, (k + 1) / 8]) pts.push(ax + (bx - ax) * t, ya + (yb - ya) * t - Math.sin(t * Math.PI) * sag, az + (bz - az) * t);
  }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x1a1a1a })));
  return g;
}
function densify(p, step) {
  const out = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / step));
    for (let k = 1; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  return out;
}
function sideNormal(P, i) {
  const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)];
  const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l];
}

// ---------- muros de piedra seca ----------
// tapias de piedra de huertos y corrales y ruinas de casas caídas: donde la calle del pueblo no tiene
// fachada al lado, un muro continuo a 0,6 m del borde que cierra el paso (en Valde no hay huecos abiertos
// a la calle; lo dijo Darío). No vienen en el Catastro.
export function yardWalls(data, colliders, avoid = []) {
  const [cx, cz] = data.plaza?.start || data.spawn, out = [];
  const pave = data.roads.filter(r => r.k !== 'path');
  const grid = new Map(), C = 8, key = (x, z) => `${Math.floor(x / C)},${Math.floor(z / C)}`;
  for (const r of pave) { const P = densify(r.p, 1.5); for (const p of P) { const k = key(p[0], p[1]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([p[0], p[1], r.w / 2, r]); } }
  // ¿cae encima de otra calle? (la propia no cuenta: el muro va pegado a ella)
  const onRoad = (x, z, own) => { const i = Math.floor(x / C), j = Math.floor(z / C); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) for (const [px, pz, hw, rr] of grid.get(`${a},${b}`) || []) if (Math.hypot(px - x, pz - z) < hw + (rr === own ? 0.3 : 1.0)) return true; return false; };
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const STREETS = new Set(['residential', 'living_street', 'tertiary', 'unclassified', 'secondary']);
  // Las tapias siguen la línea de fachadas: en cada lado de la calle se mide (con un rayo perpendicular) a qué
  // distancia está la casa, y los huecos entre una casa y la siguiente se cierran a esa misma distancia.
  const REACH = 18, MAXGAP = 60;
  for (const r of data.roads) {
    if (!STREETS.has(r.k)) continue;
    const P = densify(r.p, 2);
    for (const side of [1, -1]) {
      const N = P.map((p, i) => sideNormal(P, Math.min(i, P.length - 2)));
      const d0 = r.w / 2 + 0.3;
      const F = P.map((p, i) => { // distancia del eje a la fachada en este punto (o null si no hay casa)
        const n = N[i], ax = p[0] + n[0] * d0 * side, az = p[1] + n[1] * d0 * side;
        const t = colliders.raycast(ax, az, ax + n[0] * REACH * side, az + n[1] * REACH * side);
        return t < 1 ? d0 + t * REACH : null;
      });
      let i = 0;
      while (i < P.length) {
        if (F[i] == null || (i + 1 < P.length && F[i + 1] != null)) { i++; continue; }
        // i = última muestra con casa; buscar la siguiente con casa
        let j = i + 1; while (j < P.length && F[j] == null) j++;
        if (j >= P.length || (j - i) * 2 > MAXGAP || j - i < 2) { i = j; continue; }
        const pts = [], ok = [];
        for (let k = i; k <= j; k++) {
          const f = F[i] + (F[j] - F[i]) * (k - i) / (j - i) + 0.15, n = N[k], x = P[k][0] + n[0] * f * side, z = P[k][1] + n[1] * f * side;
          const dc = Math.hypot(x - cx, z - cz);
          pts.push([x, z]); ok.push(dc > 30 && dc < 300 && !onRoad(x, z, r) && !avoid.some(s_ => Math.hypot(s_.x - x, s_.z - z) < 20));
        }
        // trozos seguidos sin calles cruzando; empiezan y acaban pegados a la casa
        let run = [];
        const emit = () => {
          if (run.length >= 2) {
            const ruin = rnd() < 0.25, base = ruin ? 2.2 + rnd() * 1.2 : 1.0 + rnd() * 0.6;
            out.push({ p: run, hs: run.map(() => ruin ? base * (0.55 + rnd() * 0.6) : base + (rnd() - 0.5) * 0.15), ruin });
          }
          run = [];
        };
        pts.forEach((q, k) => { if (ok[k]) run.push(q); else emit(); }); emit();
        i = j;
      }
    }
  }
  return out;
}
export function buildWalls(data, terrain, tex, colliders) {
  const gStone = new GeoBuilder(), gBlock = new GeoBuilder();
  for (const w of data.walls) {
    const gb = w.mat === 'bloque' ? gBlock : gStone;
    const P = w.hs ? w.p : densify(w.p, 2), t = w.ruin ? 0.3 : 0.25; let dist = 0;
    const H = (i) => w.hs ? w.hs[i] : w.h || 1.2;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], n = sideNormal(P, i), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const ya = terrain.height(a[0], a[1]) - 0.2, yb = terrain.height(b[0], b[1]) - 0.2, ha = H(i), hb = H(i + 1), h = Math.max(ha, hb);
      for (const s of [1, -1]) {
        const A = [a[0] + n[0] * t * s, a[1] + n[1] * t * s], B = [b[0] + n[0] * t * s, b[1] + n[1] * t * s];
        const q = [[A[0], ya, A[1]], [B[0], yb, B[1]], [B[0], yb + hb, B[1]], [A[0], ya + ha, A[1]]];
        const uv = [[dist / 3, 0], [(dist + L) / 3, 0], [(dist + L) / 3, hb / 3], [dist / 3, ha / 3]];
        if (s > 0) gb.quad(q[1], q[0], q[3], q[2], uv[1], uv[0], uv[3], uv[2]); else gb.quad(...q, ...uv);
      }
      const A = [a[0] + n[0] * t, a[1] + n[1] * t], B = [b[0] + n[0] * t, b[1] + n[1] * t], C = [b[0] - n[0] * t, b[1] - n[1] * t], D = [a[0] - n[0] * t, a[1] - n[1] * t];
      gb.quad([D[0], ya + ha, D[1]], [C[0], yb + hb, C[1]], [B[0], yb + hb, B[1]], [A[0], ya + ha, A[1]], [0, 0], [L / 3, 0], [L / 3, 0.15], [0, 0.15]);
      if (i === 0 || i === P.length - 2) { // remate del extremo del muro
        const e = i === 0 ? a : b, ye = i === 0 ? ya : yb, he = i === 0 ? ha : hb, E1 = [e[0] + n[0] * t, e[1] + n[1] * t], E2 = [e[0] - n[0] * t, e[1] - n[1] * t];
        gb.quad([E1[0], ye, E1[1]], [E2[0], ye, E2[1]], [E2[0], ye + he, E2[1]], [E1[0], ye + he, E1[1]], [0, 0], [0.17, 0], [0.17, he / 3], [0, he / 3]);
      }
      colliders.addSegment(a[0], a[1], b[0], b[1], 'wall', undefined, h <= 1.6 ? Math.max(ya + ha, yb + hb) : undefined); // las tapias bajas se saltan
      dist += L;
    }
  }
  const out = new THREE.Group();
  for (const [gb, map] of [[gStone, tex.stone], [gBlock, tex.block || tex.stone]]) {
    if (!gb.pos.length) continue;
    const m = new THREE.Mesh(gb.build(), new THREE.MeshStandardMaterial({ map, roughness: 1, side: THREE.DoubleSide }));
    m.castShadow = m.receiveShadow = true; out.add(m);
  }
  return out;
}

// ---------- árboles instanciados con dos niveles de detalle ----------
// (2.0.1, Darío: «todos los árboles son iguales») varias especies, repartidas con sentido: encinares en lo seco,
// robledales y pinares por manchas, chopos y fresnos en las orillas de ríos y embalses, algún castaño suelto.
// Tres formas de copa (redonda, a lóbulos y de pino); el resto lo hacen las proporciones y el color de cada especie
const _dark = new THREE.Color(), _tm = new THREE.Matrix4(), _tc = new THREE.Color();
export const TREE_SP = { // fam: 0 redonda, 1 a lóbulos, 2 pino · t: tronco [grosor, alto] · c: copa [ancho, alto] · y: centro de la copa
  encina: { fam: 0, t: [1, 1], c: [2.3, 1.55, 2.3], y: 2.45, h: [0.2, 0.25], s: [0.2, 0.28], l: [0.34, 0.42] },
  castano: { fam: 0, t: [1.45, 1.2], c: [3.0, 2.3, 3.0], y: 3.4, h: [0.21, 0.25], s: [0.38, 0.46], l: [0.4, 0.48] },
  chopo: { fam: 0, t: [0.75, 1.4], c: [1.05, 3.9, 1.05], y: 5.0, h: [0.17, 0.2], s: [0.42, 0.52], l: [0.44, 0.52] },
  roble: { fam: 1, t: [1.1, 1.3], c: [2.6, 2.2, 2.6], y: 3.3, h: [0.19, 0.24], s: [0.3, 0.38], l: [0.38, 0.46] },
  fresno: { fam: 1, t: [0.8, 1.45], c: [1.9, 2.2, 1.9], y: 3.5, h: [0.17, 0.21], s: [0.34, 0.42], l: [0.44, 0.52] },
  pino: { fam: 2, t: [0.9, 2.5], c: [1.55, 2.5, 1.55], y: 5.6, h: [0.33, 0.38], s: [0.26, 0.34], l: [0.27, 0.33] },
};
const _hh = (a, b) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function _vn(x, z, S) { const gx = x / S, gz = z / S, i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz), a = _hh(i, j), b = _hh(i + 1, j), c = _hh(i, j + 1), d = _hh(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
// ¿orilla de río o de embalse? rejilla de 40 m marcada a lo largo de los ríos y del contorno de las láminas de agua
export function treeWet(water) {
  if (!water) return null; const C = 40, set = new Set(), mark = (x, z) => { const i = Math.floor(x / C), j = Math.floor(z / C); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) set.add((i + a) * 100003 + j + b); };
  const line = (P, closed) => { for (let k = 0; k < P.length - (closed ? 0 : 1); k++) { const p = P[k], q = P[(k + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 20)); for (let t = 0; t <= n; t++) mark(p[0] + (q[0] - p[0]) * t / n, p[1] + (q[1] - p[1]) * t / n); } };
  for (const r of water.rivers || []) line(r.p, false); for (const w of water.polys || []) line(w.p, true);
  return (x, z) => set.has(Math.floor(x / C) * 100003 + Math.floor(z / C));
}
export function treeSpecies(x, z, wet) {
  const r = _hh(Math.round(x * 10), Math.round(z * 10));
  if (wet?.(x, z)) return r < 0.55 ? 'chopo' : r < 0.85 ? 'fresno' : 'roble';
  const n = _vn(x + 5000, z - 3000, 420), m = _vn(x - 800, z + 1200, 260);
  if (n > 0.7) return r < 0.88 ? 'pino' : 'encina'; // pinar
  if (n < 0.3) return r < 0.74 ? 'roble' : r < 0.9 ? 'encina' : 'fresno'; // robledal
  if (m > 0.8) return r < 0.55 ? 'castano' : 'roble'; // sotos de castaños
  return r < 0.72 ? 'encina' : r < 0.87 ? 'roble' : r < 0.95 ? 'pino' : 'castano';
}
// matrices del tronco y de la copa, y color, de un árbol de esa especie
export function treeParts(x, y, z, sc, sp, outerK = 1) {
  const S = TREE_SP[sp], q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (x * 13.37 + z * 7.1) % 6.28);
  const mt = new THREE.Matrix4().compose(new THREE.Vector3(x, y - 0.1, z), q, new THREE.Vector3(sc * S.t[0], sc * S.t[1], sc * S.t[0]));
  const mc = new THREE.Matrix4().compose(new THREE.Vector3(x, y + sc * S.y, z), q, new THREE.Vector3(sc * S.c[0] * outerK, sc * S.c[1], sc * S.c[2] * outerK));
  const f1 = (((x * 3.1 + z) % 1) + 1) % 1, f2 = (((x + z * 2.3) % 1) + 1) % 1, f3 = (((x * 1.7 - z * 0.9) % 1) + 1) % 1;
  const col = new THREE.Color().setHSL(S.h[0] + (S.h[1] - S.h[0]) * f1, S.s[0] + (S.s[1] - S.s[0]) * f3, S.l[0] + (S.l[1] - S.l[0]) * f2);
  return [mt, mc, col, S.fam];
}
export function crownGeometry(detail, lobes, spread = 0.5, size = 0.78, jit = 0.3, smooth = false) {
  const g = mergeGeometries(Array.from({ length: lobes }, (_, k) => {
    let g = new THREE.IcosahedronGeometry(1, detail);
    if (smooth) { g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g); } // vértices compartidos: el bulto se deforma entero, sin grietas
    const p = g.attributes.position;
    let s = k * 97 + 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < p.count; i++) { const f = 1.12 - jit + r() * jit; p.setXYZ(i, p.getX(i) * f, p.getY(i) * f * 0.8, p.getZ(i) * f); }
    const a = k * 2.1; g.scale(size, size, size);
    if (k) g.translate(Math.cos(a) * spread, 0.12 * k * (spread / 0.5) * (lobes > 4 ? 0.5 : 1) - 0.15, Math.sin(a) * spread);
    return g.index && !smooth ? g.toNonIndexed() : g;
  }));
  if (smooth) { // (3.3.88) normales suaves y UV esféricas: de lejos, una bola de hojas, no un poliedro de caras planas
    const p = g.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = Math.atan2(p.getZ(i), p.getX(i)) / 6.283 * 3; uv[i * 2 + 1] = p.getY(i) * 1.5; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  }
  g.computeVertexNormals(); return g;
}
// copa de pino: pisos de conos, cada vez más estrechos
function pineCrown(seg, tiers) {
  const parts = []; for (let k = 0; k < tiers; k++) { const t = k / Math.max(1, tiers - 1), r = 1 - t * 0.6, h = 0.9 - t * 0.2, c = new THREE.ConeGeometry(r, h, seg); c.translate(0, -0.75 + t * 1.35, 0); c.rotateY(k * 0.7); parts.push(c.index ? c.toNonIndexed() : c); }
  const g = mergeGeometries(parts); g.computeVertexNormals(); return g;
}
// geometrías de cada forma de copa: [cerca, media, lejos]
// (3.3.88, Darío: «de lejos son pirámides grises y de cerca bolas verdes; algunos hasta cambian de especie») las copas
// media y lejana tienen el mismo bulto que las hojas de cerca (bola de ~1,1 de radio y ~1,9 de alto en el espacio de la
// copa), centradas y con normales suaves; antes eran más bajas, ladeadas y con caras planas que parecían otra especie
export function crownFamilies() {
  const fit = (g, rx, ry) => { g.computeBoundingBox(); const b = g.boundingBox; g.translate(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, -(b.min.z + b.max.z) / 2);
    g.scale(2 * rx / (b.max.x - b.min.x), 2 * ry / (b.max.y - b.min.y), 2 * rx / (b.max.z - b.min.z)); return g; };
  const RX = 1.08, RY = 0.9; // lo que abulta la nube de hojas de cerca (sin contar los huecos de sus bordes)
  const far0 = fit(crownGeometry(0, 1, 0, 0.78, 0.12, true), RX, RY), far1 = fit(crownGeometry(0, 2, 0.35, 0.72, 0.14, true), RX, RY);
  const mid0 = fit(crownGeometry(1, 1, 0, 0.78, 0.12, true), RX, RY), mid1 = fit(crownGeometry(0, 3, 0.38, 0.7, 0.14, true), RX, RY);
  const midPine = pineCrown(7, 3), farPine = pineCrown(6, 2); midPine.scale(1.12, 1, 1.12); farPine.scale(1.12, 1, 1.12);
  const near0 = crownGeometry(1, 4); near0.scale(0.72, 0.72, 0.72);
  const near1 = crownGeometry(1, 6, 0.72, 0.6); near1.scale(0.72, 0.72, 0.72);
  // (3.3.75) el núcleo del pino de cerca, algo más estrecho y bajo: el piso de abajo asomaba por debajo de las hojas
  // como una falda negra (a contraluz se veía un trapecio oscuro bajo cada pino)
  // (3.3.88) con los mismos tres pisos que las hojas (PINE_TIERS), un poco por dentro de ellas
  const nearPine = pineCrown(9, 3); nearPine.scale(1.12 * 0.62, 0.9, 1.12 * 0.62); nearPine.translate(0, 0.02, 0);
  return [[near0, mid0, far0], [near1, mid1, far1], [nearPine, midPine, farPine]];
}
// (2.0, Darío: árboles más realistas) los cercanos llevan tronco que se abre en ramas y la copa cubierta de
// «tarjetas» de hojas (hojitas sueltas con transparencia), como la hierba de los prados, alrededor de un núcleo oscuro
function leafTexture() {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  let sd = 7; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 230; i++) {
    const x = 18 + r() * (S - 36), y = 18 + r() * (S - 36), d = Math.hypot(x - S / 2, y - S / 2) / (S / 2); if (d > 0.95 && r() < 0.7) continue;
    const L = 9 + r() * 9, W = L * (0.42 + r() * 0.15), a = r() * 6.283;
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = `hsl(${88 + r() * 30},${34 + r() * 22}%,${30 + r() * 26}%)`; g.beginPath(); g.ellipse(0, 0, L, W, 0, 0, 6.283); g.fill();
    g.strokeStyle = 'rgba(30,45,20,0.45)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-L, 0); g.lineTo(L, 0); g.stroke(); // nervio
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// (3.3.88) pisos del pino, en el espacio de la copa: los mismos que la copa sencilla de media distancia (pineCrown(7, 3)
// ensanchada 1,12), para que de cerca siga siendo un pino de pisos y no una bola (Darío: «cambian de especie»)
const PINE_TIERS = [0, 0.5, 1].map(t => ({ r: (1 - t * 0.6) * 1.12, y0: -0.75 + t * 1.35 - (0.9 - t * 0.2) / 2, h: 0.9 - t * 0.2 }));
function leafCards(n = 64, cone = false) {
  const pos = [], nor = [], uv = [], idx = []; let sd = 11; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  if (cone) { // hojas por la cara de cada piso (más en los de abajo, que son más anchos), algo más pequeñas
    const W = PINE_TIERS.map(T => T.r * Math.hypot(T.r, T.h)), WS = W.reduce((x, y) => x + y, 0);
    for (let i = 0; i < n; i++) {
      let q = r() * WS, k = 0; while (k < 2 && q > W[k]) q -= W[k++];
      const T = PINE_TIERS[k], th = r() * 6.283, under = i % 4 === 3; // una de cada cuatro tapa los bajos del piso (desde abajo se veía el núcleo oscuro)
      const u = under ? 0.04 * r() : Math.pow(r(), 1.3) * 0.92, rad = under ? T.r * (0.3 + r() * 0.6) : T.r * (1 - u) * (0.88 + r() * 0.16), y = T.y0 + u * T.h;
      const nrm = under ? new THREE.Vector3(Math.cos(th) * 0.5, -1, Math.sin(th) * 0.5).normalize() : new THREE.Vector3(Math.cos(th) * T.h, T.r * 0.9, Math.sin(th) * T.h).normalize();
      a.copy(up).cross(nrm); if (a.lengthSq() < 1e-4) a.set(1, 0, 0); a.normalize(); b.copy(nrm).cross(a).normalize();
      const rot = r() * 6.283, ca = Math.cos(rot), sa = Math.sin(rot), sz = (0.2 + r() * 0.12) * (1 - u * 0.4);
      const A = a.clone().multiplyScalar(ca).addScaledVector(b, sa).multiplyScalar(sz), B = b.clone().multiplyScalar(ca).addScaledVector(a, -sa).multiplyScalar(sz);
      const base = pos.length / 3;
      for (const [s1, s2, uu, w] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) {
        v.set(Math.cos(th) * rad, y, Math.sin(th) * rad).addScaledVector(A, s1).addScaledVector(B, s2);
        pos.push(v.x, v.y, v.z); nor.push(nrm.x, nrm.y, nrm.z); uv.push(uu, w);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    n = 0;
  }
  for (let i = 0; i < n; i++) {
    // repartidas por la superficie de la copa (esfera algo achatada), un poco hacia dentro y hacia fuera
    const th = r() * 6.283, ph = Math.acos(1 - 2 * Math.pow(r(), 0.8)), rad = 0.7 + r() * 0.35;
    const cx = Math.sin(ph) * Math.cos(th) * rad, cy = Math.cos(ph) * rad * 0.82 - 0.05, cz = Math.sin(ph) * Math.sin(th) * rad;
    let cx_, cz_;
    if (cone) { const k = Math.max(0.12, 1 - (cy + 0.8) / 1.9); const rr = Math.hypot(cx, cz) || 1; cx_ = cx / rr * k * 0.95; cz_ = cz / rr * k * 0.95; } else { cx_ = cx; cz_ = cz; }
    const nrm = new THREE.Vector3(cx_, cy * (cone ? 0.6 : 1.2), cz_).normalize();
    a.copy(up).cross(nrm); if (a.lengthSq() < 1e-4) a.set(1, 0, 0); a.normalize(); b.copy(nrm).cross(a).normalize();
    const rot = r() * 6.283, ca = Math.cos(rot), sa = Math.sin(rot), sz = 0.32 + r() * 0.18;
    const A = a.clone().multiplyScalar(ca).addScaledVector(b, sa).multiplyScalar(sz), B = b.clone().multiplyScalar(ca).addScaledVector(a, -sa).multiplyScalar(sz);
    const tilt = nrm.clone().multiplyScalar(0.15 * (r() - 0.5)); const base = pos.length / 3;
    for (const [s1, s2, u, w] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) {
      v.set(cx_, cy, cz_).addScaledVector(A, s1).addScaledVector(B, s2).add(tilt.clone().multiplyScalar(s1));
      pos.push(v.x, v.y, v.z); nor.push(nrm.x, nrm.y, nrm.z); uv.push(u, w);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
// tronco que se abre en 3 ramas metidas en la copa (en el espacio del tronco: 2 m de alto a escala 1)
function branchyTrunk() {
  const parts = [], trunk = new THREE.CylinderGeometry(0.11, 0.2, 2.1, 7); trunk.translate(0, 1.05, 0); parts.push(trunk);
  for (let k = 0; k < 4; k++) {
    const a = k * 1.7 + 0.4, L = 0.9 + (k % 2) * 0.35, br = new THREE.CylinderGeometry(0.035, 0.08, L, 5); br.translate(0, L / 2, 0);
    br.rotateZ(0.65 + (k % 2) * 0.25); br.rotateY(a); br.translate(0, 1.55 + k * 0.12, 0); parts.push(br.index ? br.toNonIndexed() : br);
  }
  const g = mergeGeometries(parts.map(q => q.index ? q.toNonIndexed() : q)); g.computeVertexNormals(); return g;
}
// (3.1.8) material de las copas sencillas (de lejos), con el tono medido para que coincida con las hojas de cerca
export function farLeafMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ map: tex.leaves, color: 0x8cf070, roughness: 0.95 });
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal = normalize(mix(objectNormal, vec3(0.0, 1.0, 0.0), 0.55));'); };
  m.customProgramCacheKey = () => 'copaLejos'; return fundirArbol(translucir(m, 'copa'), false); // (3.3.75) borde que se enciende a contraluz
}
// (3.3.90, Darío: «transición suave entre el árbol de textura baja y el normal») fundido por tramado: en una franja de
// distancia (alrededor del radio de los detallados) cada píxel de la copa es del modelo detallado o del sencillo según
// un ruido de pantalla, con la misma cuenta en los dos, así que se complementan sin huecos ni dobles. TREE_FADE: (x, z
// del jugador, distancia a la que el detallado ya no se ve, ancho de la franja). Sin texturas ni pasadas nuevas
export const TREE_FADE = { value: new THREE.Vector4(0, 0, -1, 1) };
export function fundirArbol(mat, detallado) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r); sh.uniforms.uTreeFade = TREE_FADE;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vTreeXZ;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vTreeXZ = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
      #else
        vTreeXZ = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz;
      #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vTreeXZ; uniform vec4 uTreeFade;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (uTreeFade.z > 0.0) {
        float kHi = 1.0 - smoothstep(uTreeFade.z - uTreeFade.w, uTreeFade.z, distance(vTreeXZ, uTreeFade.xy));
        float nz = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); // ruido de pantalla (IGN)
        ${detallado ? 'if (nz >= kHi) discard;' : 'if (nz < kHi) discard;'}
      }`);
  };
  const key = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (key ? key() : '') + (detallado ? 'fundeHi' : 'fundeLo');
  mat.needsUpdate = true; return mat;
}
export class Trees {
  // (1.91, rendimiento) los árboles lejanos van por zonas de 400 m, cada una con su esfera de recorte: solo se dibujan
  // las que caen delante de la cámara y a menos de ~70 % de la niebla. Los troncos, solo cerca; más lejos, copas más sencillas.
  // (2.0.1) cada zona lleva una malla de copas por forma (redonda, a lóbulos, pino)
  constructor(data, terrain, tex, colliders, wet = null) {
    this.list = data.trees; this.terrain = terrain;
    const leafMat = fundirArbol(translucir(new THREE.MeshStandardMaterial({ map: tex.leaves, color: 0x9aa884, roughness: 0.95, flatShading: true }), 'copa'), true);
    const barkMat = new THREE.MeshStandardMaterial({ map: tex.bark, roughness: 1 });
    // (3.1.8, Darío: de lejos se veían verde oscuro y al acercarse se aclaraban de golpe) las copas sencillas de lejos
    // se iluminan como las hojas de cerca (normales hacia arriba y hacia fuera, sin caras negras) y con su mismo tono
    const farMat = this.farMat = farLeafMaterial(tex);
    const trunkGeo = new THREE.CylinderGeometry(0.12, 0.2, 2, 6); trunkGeo.translate(0, 1, 0);
    const NEAR = this.NEAR = 1000, CELL = 400;
    this.lite = false; // (3.1.7) calidad baja: menos árboles detallados y copas sencillas antes
    this.fams = crownFamilies(); const NF = this.fams.length;
    this.hiTrunk = new THREE.InstancedMesh(branchyTrunk(), barkMat, NEAR); this.hiTrunk.castShadow = true;
    // (3.3.88) los pinos, tronco recto hasta arriba: las ramas abiertas del otro asomaban por la punta estrecha de la copa
    const pineTrunk = new THREE.CylinderGeometry(0.08, 0.2, 2.6, 7); pineTrunk.translate(0, 1.3, 0); this.hiTrunkP = new THREE.InstancedMesh(pineTrunk, barkMat, NEAR); this.hiTrunkP.castShadow = true;
    const lt = leafTexture(), leafCard = fundirArbol(translucir(new THREE.MeshStandardMaterial({ map: lt, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9, color: 0xc4d0a8 }), 'hoja'), true); // (3.3.75) la luz atraviesa las hojas
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: lt, alphaTest: 0.45 });
    this.hiCrown = []; this.hiLeaves = [];
    for (let f = 0; f < NF; f++) {
      const c = new THREE.InstancedMesh(this.fams[f][0], leafMat, NEAR); c.castShadow = true; this.hiCrown.push(c); /* (2.0.1) el núcleo no recibe sombra: dentro de las hojas salía negro */
      const l = new THREE.InstancedMesh(leafCards(f === 2 ? 150 : 64, f === 2), leafCard, NEAR); l.castShadow = l.receiveShadow = true; l.customDepthMaterial = depth; this.hiLeaves.push(l);
    }
    // (3.3.60) matrices (tronco y copa) y colores de todos en arrays con tipo: un Matrix4 y un Color por árbol eran ~15 MB
    const NT = this.list.length; this.M = new Float32Array(NT * 32); this.C = new Float32Array(NT * 3); this.gone = new Uint8Array(NT);
    this.fam = []; this.slot = []; this.kinds = {};
    const byCell = new Map();
    this.list.forEach(([x, z, sc], i) => {
      const sp = treeSpecies(x, z, wet), [mt, mc, col, f] = treeParts(x, terrain.height(x, z), z, sc, sp);
      mt.toArray(this.M, i * 32); mc.toArray(this.M, i * 32 + 16); col.toArray(this.C, i * 3); this.fam.push(f); this.kinds[sp] = (this.kinds[sp] || 0) + 1;
      const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); let a = byCell.get(k); if (!a) byCell.set(k, a = []); a.push(i);
      const r = 0.3 * sc; colliders.addSegment(x - r, z, x + r, z, 'tree'); colliders.addSegment(x, z - r, x, z + r, 'tree');
    });
    this.group = new THREE.Group(); this.cells = [];
    for (const [k, ids] of byCell) {
      const [ci, cj] = k.split(',').map(Number), trunk = new THREE.InstancedMesh(trunkGeo, barkMat, ids.length), crowns = [];
      for (let f = 0; f < NF; f++) {
        const mine = ids.filter(i => this.fam[i] === f); if (!mine.length) continue;
        const crown = new THREE.InstancedMesh(this.fams[f][1], farMat, mine.length);
        mine.forEach((i, n) => { crown.setMatrixAt(n, this.mat(i, 1)); crown.setColorAt(n, this.col(i)); this.slot[i] = [crown, null, n]; });
        crown.computeBoundingSphere(); crown.boundingSphere.radius += 10; crowns.push({ mesh: crown, f }); this.group.add(crown);
      }
      ids.forEach((i, n) => { trunk.setMatrixAt(n, this.mat(i, 0)); this.slot[i][1] = trunk; this.slot[i][3] = n; });
      trunk.computeBoundingSphere(); trunk.boundingSphere.radius += 8;
      this.group.add(trunk); this.cells.push({ x: (ci + 0.5) * CELL, z: (cj + 0.5) * CELL, crowns, trunk });
    }
    this.zero = new THREE.Matrix4().makeScale(0, 0, 0); this.near = []; this.last = null; this.lastVis = null;
    this.group.add(this.hiTrunk, this.hiTrunkP, ...this.hiCrown, ...this.hiLeaves);
    this.hiTrunk.count = this.hiTrunkP.count = 0; for (const m of [...this.hiCrown, ...this.hiLeaves]) m.count = 0;
  }
  // (3.3.47) árbol talado (limpiar tu finca): sus matrices pasan a escala 0, de lejos y de cerca, y deja de chocar
  mat(i, w) { return _tm.fromArray(this.M, i * 32 + w * 16); } // (3.3.60) w: 0 tronco, 1 copa (copia de paso: setMatrixAt la copia)
  col(i) { return _tc.fromArray(this.C, i * 3); }
  hide(i, colliders) {
    if (this.gone[i]) return; this.gone[i] = 1; this.zero.toArray(this.M, i * 32); this.zero.toArray(this.M, i * 32 + 16);
    const [cr, tr, n, tn] = this.slot[i]; tr.setMatrixAt(tn, this.zero); cr.setMatrixAt(n, this.zero); tr.instanceMatrix.needsUpdate = cr.instanceMatrix.needsUpdate = true;
    const [x, z] = this.list[i]; colliders?.removeNear(x, z, 0.3, 'tree'); this.last = null;
  }
  // zonas visibles según la distancia (cada 15 m) y los cercanos con el modelo detallado y sombra
  update(pos, far = 2800) {
    TREE_FADE.value.x = pos.x; TREE_FADE.value.y = pos.z; // (3.3.90) el fundido sigue al jugador en cada fotograma
    if (!this.lastVis || Math.hypot(pos.x - this.lastVis.x, pos.z - this.lastVis.z) > 15 || Math.abs(far - this.lastVis.far) > 60) {
      this.lastVis = { x: pos.x, z: pos.z, far };
      const L = this.lite, R = Math.max(L ? 350 : 500, far * 0.7) + 200, T = (L ? 150 : 450) + 200, F = (L ? 300 : 900) + 200; // +200: medio lado de la zona
      for (const c of this.cells) {
        const d = Math.hypot(c.x - pos.x, c.z - pos.z); c.trunk.visible = d < T;
        for (const o of c.crowns) { o.mesh.visible = d < R; const g = this.fams[o.f][d < F ? 1 : 2]; if (o.mesh.geometry !== g) o.mesh.geometry = g; }
      }
    }
    if (this.last && Math.hypot(pos.x - this.last.x, pos.z - this.last.z) < 15 && this.last.lite === this.lite) return;
    this.last = { x: pos.x, z: pos.z, lite: this.lite };
    const touched = new Set(), ext = this.ext; // (3.3.88) ext: las encinas de fuera (Outer), que también pasan al modelo detallado
    for (const i of this.near) {
      if (typeof i !== 'number') { if (!i.gone && ext) { const P = ext.treePartsOf(i); i.trunks.setMatrixAt(i.i, P[0]); i.trunks.instanceMatrix.needsUpdate = true; if (i.cm) { i.cm.setMatrixAt(i.j, P[1]); i.cm.instanceMatrix.needsUpdate = true; } } continue; }
      const [cr, tr, n, tn] = this.slot[i]; tr.setMatrixAt(tn, this.mat(i, 0)); cr.setMatrixAt(n, this.mat(i, 1)); touched.add(cr); touched.add(tr);
    }
    this.near = [];
    // (2.0.2) los más cercanos primero: antes se cogían los 600 primeros de la lista y en los sotos espesos
    // algunos árboles de al lado se quedaban con la copa sencilla hasta que te alejabas
    const R2 = (this.hiR ?? (this.lite ? 60 : 170)) ** 2, cand = [], MAX = this.lite ? 120 : this.NEAR;
    for (let i = 0; i < this.list.length; i++) {
      const [x, z] = this.list[i]; const dx = x - pos.x, dz = z - pos.z, d2 = dx * dx + dz * dz;
      if (d2 < R2) cand.push([d2, i]);
    }
    ext?.nearTrees(pos, R2, cand);
    if (cand.length > MAX) { cand.sort((a, b) => a[0] - b[0]); cand.length = MAX; }
    for (const c of cand) this.near.push(c[1]);
    // (3.3.90) franja de fundido: el detallado se desvanece entre Rf - W y Rf (Rf = radio de los elegidos menos los 15 m
    // que se puede andar sin volver a elegir, así ninguno sale de la lista aún visible). Los de la franja (y 15 m más)
    // conservan también la copa sencilla, que es la que aparece donde se va el detallado
    const Rsel = cand.length >= MAX && cand.length ? Math.sqrt(cand[cand.length - 1][0]) : Math.sqrt(R2), W = this.lite ? 15 : 30, Rf = Rsel - 15;
    const fade = Rf - W > 5; TREE_FADE.value.z = fade ? Rf : -1; TREE_FADE.value.w = W;
    const keepLo2 = fade ? Math.max(0, Rf - W - 15) ** 2 : Infinity;
    const cnt = this.hiCrown.map(() => 0); let nT = 0, nP = 0;
    this.near.forEach((i, k) => {
      const lo = cand[k][0] >= keepLo2; // se queda también con la copa sencilla
      let f, mt, mc, col;
      if (typeof i === 'number') { f = this.fam[i]; mt = this.mat(i, 0); col = this.col(i); }
      else { [mt, mc, col, f] = ext.treePartsOf(i); }
      const j = cnt[f]++;
      if (f === 2) this.hiTrunkP.setMatrixAt(nP++, mt); else this.hiTrunk.setMatrixAt(nT++, mt); if (!mc) mc = this.mat(i, 1); this.hiCrown[f].setMatrixAt(j, mc); this.hiCrown[f].setColorAt(j, _dark.copy(col).multiplyScalar(0.85));
      this.hiLeaves[f].setMatrixAt(j, mc); this.hiLeaves[f].setColorAt(j, col);
      if (typeof i === 'number') { const [cr, tr, n, tn] = this.slot[i]; tr.setMatrixAt(tn, this.zero); if (!lo) cr.setMatrixAt(n, this.zero); touched.add(cr); touched.add(tr); }
      else { i.trunks.setMatrixAt(i.i, this.zero); i.trunks.instanceMatrix.needsUpdate = true; if (i.cm && !lo) { i.cm.setMatrixAt(i.j, this.zero); i.cm.instanceMatrix.needsUpdate = true; } }
    });
    this.hiTrunk.count = nT; this.hiTrunkP.count = nP; this.hiCrown.forEach((m, f) => { m.count = this.hiLeaves[f].count = cnt[f]; });
    for (const im of touched) im.instanceMatrix.needsUpdate = true;
    for (const im of [this.hiTrunk, this.hiTrunkP, ...this.hiCrown, ...this.hiLeaves]) {
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.computeBoundingSphere(); if (im.boundingSphere) im.boundingSphere.radius += 6;
    }
  }
}

// ---------- terreno con ortofoto PNOA + textura de detalle ----------
export function buildTerrain(meta, terrain, orthoFull, orthoCenter, tex, mask = null, paint = null, lc = null) {
  const n = meta.n, size = (n - 1) * meta.cell;
  const geo = new THREE.PlaneGeometry(size, size, n - 1, n - 1); geo.rotateX(-Math.PI / 2);
  geo.translate(meta.origin[0] + size / 2, 0, meta.origin[1] + size / 2);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, terrain.ground(p.getX(i), p.getZ(i)));
  const FS = terrain.fs || [];
  if (FS.length) { // fuera los trozos que cubren las mallas finas
    const idx = geo.index.array, keep = [];
    for (let t = 0; t < idx.length; t += 3) {
      const cx = (p.getX(idx[t]) + p.getX(idx[t + 1]) + p.getX(idx[t + 2])) / 3, cz = (p.getZ(idx[t]) + p.getZ(idx[t + 1]) + p.getZ(idx[t + 2])) / 3;
      if (!FS.some(f => cx > f.x0 && cx < f.x1 && cz > f.z0 && cz < f.z1)) keep.push(idx[t], idx[t + 1], idx[t + 2]);
    }
    geo.setIndex(keep);
  }
  geo.computeVertexNormals();
  const mat = terrainMaterial(orthoFull, orthoCenter, meta.ortho.full, meta.ortho.center, tex, mask, paint, null, lc);
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true;
  for (const f of FS) {
    const fg = new THREE.PlaneGeometry(f.x1 - f.x0, f.z1 - f.z0, f.nx - 1, f.nz - 1); fg.rotateX(-Math.PI / 2); fg.translate((f.x0 + f.x1) / 2, 0, (f.z0 + f.z1) / 2);
    const q = fg.attributes.position; for (let i = 0; i < q.count; i++) q.setY(i, terrain.ground(q.getX(i), q.getZ(i)));
    fg.computeVertexNormals(); const fm = new THREE.Mesh(fg, mat); fm.receiveShadow = true; mesh.add(fm);
  }
  return mesh;
}
// (3.3.16) huecos en la rejilla gruesa donde se dibuja un parche de boca de túnel (los 8 más cercanos, los pone Rail)
export const TUN_RECTS = { value: Array.from({ length: 8 }, () => new THREE.Vector4(9e5, 9e5, 9e5, 9e5)) };
// y el hueco del tubo en las 8 bocas más cercanas: (x, z, y del carril, semiancho) y (dirección hacia dentro, largo, pendiente)
export const TUN_P = { value: Array.from({ length: 8 }, () => new THREE.Vector4(9e5, 9e5, 0, 0)) }, TUN_D = { value: Array.from({ length: 8 }, () => new THREE.Vector4(1, 0, 0, 0)) };
export function terrainMaterial(orthoFull, orthoCenter, fb, cb, tex, mask = null, paint = null, mid = null, lc = null) {
  const mat = new THREE.MeshStandardMaterial({ map: orthoFull, roughness: 1 });
  mat.userData.tV = { value: null }; mat.userData.vB = { value: new THREE.Vector4(9e5, 9e5, 9e5 + 1, 9e5 + 1) }; // foto fina de otro pueblo (la pone Outer)
  mat.onBeforeCompile = (sh) => { mat.userData.sh = sh;
    sh.uniforms.tCenter = mat.userData.tC || (mat.userData.tC = { value: orthoCenter }); sh.uniforms.tDetail = { value: tex.detail };
    sh.uniforms.tMask = { value: mask?.tex || null }; sh.uniforms.maskB = { value: mask?.bounds || new THREE.Vector4(0, 0, 1, 1) }; sh.uniforms.tAsph = { value: tex.asphalt }; sh.uniforms.tConc = { value: tex.concrete }; sh.uniforms.tDirt = { value: tex.dirt }; sh.uniforms.tGrass = { value: tex.grass }; sh.uniforms.tGravel = { value: tex.gravel }; sh.uniforms.tPaint = { value: paint?.tex || null }; sh.uniforms.paintB = { value: paint?.bounds || new THREE.Vector4(0, 0, 1, 1) };
    if (mid) { sh.uniforms.tMid = mid.tex; sh.uniforms.midB = mid.bounds; }
    if (lc) { // mapa de suelo: el grande y el de detalle, cada uno con sus límites (en la comarca cambian al moverse)
      sh.uniforms.tLcF = lc.full.isTexture ? { value: lc.full } : lc.full; sh.uniforms.tLcC = lc.center.isTexture ? { value: lc.center } : lc.center;
      sh.uniforms.lcFB = lc.fullB || { value: new THREE.Vector4(...fb) }; sh.uniforms.lcCB = lc.centerB || { value: new THREE.Vector4(...cb) }; sh.uniforms.tMonte = { value: tex.monte }; sh.uniforms.tBosque = { value: tex.bosque }; }
    sh.uniforms.tVil = mat.userData.tV; sh.uniforms.vilB = mat.userData.vB;
    sh.uniforms.fullB = { value: new THREE.Vector4(...fb) }; sh.uniforms.centerB = mat.userData.cB || (mat.userData.cB = { value: new THREE.Vector4(...cb) });
    sh.uniforms.tunR = TUN_RECTS; sh.uniforms.tunP = TUN_P; sh.uniforms.tunD = TUN_D;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos; varying float vHoleC;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed,1.0)).xyz; vHoleC = uv.x < -4.0 ? 1.0 : 0.0;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (vHoleC > 0.5) for (int i = 0; i < 8; i++) { vec4 b = tunR[i]; if (vWPos.x > b.x && vWPos.x < b.z && vWPos.z > b.y && vWPos.z < b.w) discard; }
      for (int i = 0; i < 8; i++) { vec4 P = tunP[i]; if (P.w <= 0.0) continue; vec4 D = tunD[i]; vec2 r = vWPos.xz - P.xy; // boca de túnel: el monte no tapa el tubo
        float a = dot(r, D.xy), l = abs(r.x * D.y - r.y * D.x); if (a < -3.0 || a > min(D.z, 70.0) || l > P.w + 0.25) continue;
        float h = vWPos.y - (P.z + D.w * a), rv = 4.3 + (P.w - 4.3) * 0.45, q = clamp(l / (P.w + 0.25), 0.0, 1.0);
        if (h > -0.75 && h < 2.6 + (rv + 0.25) * sqrt(1.0 - q * q)) discard; }`)
      .replace('#include <common>', `#include <common>
      varying vec3 vWPos; varying float vHoleC; uniform vec4 tunR[8]; uniform vec4 tunP[8]; uniform vec4 tunD[8]; uniform sampler2D tCenter; uniform sampler2D tDetail; uniform vec4 fullB; uniform vec4 centerB; uniform sampler2D tVil; uniform vec4 vilB;
      uniform sampler2D tMask; uniform sampler2D tAsph; uniform sampler2D tConc; uniform sampler2D tDirt; uniform vec4 maskB; uniform sampler2D tGrass; uniform sampler2D tGravel; uniform sampler2D tPaint; uniform vec4 paintB;${lc ? ' uniform sampler2D tLcF; uniform sampler2D tLcC; uniform vec4 lcFB; uniform vec4 lcCB; uniform sampler2D tMonte; uniform sampler2D tBosque;' : ''}${mid ? ' uniform sampler2D tMid; uniform vec4 midB;' : ''}`)
      .replace('#include <map_fragment>', `
      vec2 uvF = vec2((vWPos.x - fullB.x) / (fullB.z - fullB.x), (vWPos.z - fullB.y) / (fullB.w - fullB.y));
      // la malla del pueblo llega unos metros más allá de su foto: ahí la foto se refleja en espejo en vez de estirarse en rayas
      // (sin texturas nuevas: en el móvil el sombreador ya va al límite de texturas y con una más el suelo no se dibujaba)
      vec4 col = texture2D(map, 1.0 - abs(1.0 - abs(uvF)));
      ${mid ? `vec2 uvMd = vec2((vWPos.x - midB.x) / (midB.z - midB.x), (vWPos.z - midB.y) / (midB.w - midB.y));
      if (uvMd.x > 0.0 && uvMd.x < 1.0 && uvMd.y > 0.0 && uvMd.y < 1.0) { // ortofoto media (2 m/px) alrededor del jugador
        vec4 mc = texture2D(tMid, uvMd); vec2 em = min(uvMd, 1.0 - uvMd);
        col.rgb = mix(col.rgb, mc.rgb, mc.a * smoothstep(0.0, 0.03, min(em.x, em.y)));
      }` : ''}
      vec2 uvV = vec2((vWPos.x - vilB.x) / (vilB.z - vilB.x), (vWPos.z - vilB.y) / (vilB.w - vilB.y)); float kV = 0.0;
      if (uvV.x > 0.0 && uvV.x < 1.0 && uvV.y > 0.0 && uvV.y < 1.0) { // otro pueblo dentro de este mapa (Villanueva): su foto fina
        vec2 ev = min(uvV, 1.0 - uvV); kV = smoothstep(0.0, 0.05, min(ev.x, ev.y)); col = mix(col, texture2D(tVil, uvV), kV);
      }
      vec2 uvC = vec2((vWPos.x - centerB.x) / (centerB.z - centerB.x), (vWPos.z - centerB.y) / (centerB.w - centerB.y));
      if (uvC.x > 0.0 && uvC.x < 1.0 && uvC.y > 0.0 && uvC.y < 1.0) {
        vec2 e = min(uvC, 1.0 - uvC); float k = smoothstep(0.0, 0.05, min(e.x, e.y));
        col = mix(col, texture2D(tCenter, uvC), k);
      }
      float d = texture2D(tDetail, vWPos.xz / 3.0).r * 0.6 + texture2D(tDetail, vWPos.xz / 17.0).r * 0.4;
      col.rgb *= mix(1.0, d * 1.9, 0.55);
      col.rgb = pow(col.rgb, vec3(1.08)) * 1.08; // la ortofoto es plana; algo de contraste
      ${lc ? `// suelo según lo que es cada sitio (sacado de la ortofoto y retocado en el plano): de cerca, texturas de verdad
      float nearC = 1.0 - smoothstep(110.0, 300.0, distance(vWPos.xz, cameraPosition.xz));
      if (nearC > 0.0) {
        vec2 uvLF = vec2((vWPos.x - lcFB.x) / (lcFB.z - lcFB.x), (vWPos.z - lcFB.y) / (lcFB.w - lcFB.y));
        vec4 lf = texture2D(tLcF, clamp(uvLF, 0.0, 1.0)); vec3 lw = lf.rgb; // alfa 0: aún sin cargar (mosaico de la comarca)
        // un pelín fuera (la foto se corrió unos metros al cuadrarla con el Catastro) vale el borde: si no, quedaba una franja de foto pelada
        if (uvLF.x < -0.004 || uvLF.x > 1.004 || uvLF.y < -0.004 || uvLF.y > 1.004) lf.a = 0.0;
        vec2 uvL = vec2((vWPos.x - lcCB.x) / (lcCB.z - lcCB.x), (vWPos.z - lcCB.y) / (lcCB.w - lcCB.y));
        if (uvL.x > 0.0 && uvL.x < 1.0 && uvL.y > 0.0 && uvL.y < 1.0) { vec2 e2 = min(uvL, 1.0 - uvL); float kc = smoothstep(0.0, 0.04, min(e2.x, e2.y)); lw = mix(lw, texture2D(tLcC, uvL).rgb, kc); lf.a = max(lf.a, kc); }
        nearC *= step(0.5, lf.a) * (1.0 - 0.8 * kV); // en la foto fina de otro pueblo manda la foto: el mapa de suelo de aquí es basto y la emborronaba
        vec4 w = vec4(lw, max(0.0, 1.0 - lw.r - lw.g - lw.b)); float gv = 0.0; // tierra, hierba, monte, bosque; grava solo pintada
        ${paint ? `vec2 uvP = (vWPos.xz - paintB.xy) / paintB.zw;
        if (uvP.x > 0.0 && uvP.x < 1.0 && uvP.y > 0.0 && uvP.y < 1.0) { // pintado por Darío en el plano: manda sobre lo de la foto
          vec4 pk = texture2D(tPaint, uvP); vec3 q = pk.rgb; // el lienzo no va premultiplicado
          float mo = max(0.0, min(q.r, q.g) - q.b), bo = max(0.0, min(q.g, q.b) - q.r);
          vec4 pw = vec4(max(0.0, q.r - mo), max(0.0, q.g - mo - bo), mo, bo); float pg = max(0.0, q.b - bo);
          float pa = smoothstep(0.15, 0.6, pk.a); w = mix(w, pw, pa); gv = pg * pa;
        }` : ''}
        vec3 tc = (texture2D(tDirt, vWPos.xz / 3.0).rgb * w.x + (texture2D(tGrass, vWPos.xz / 2.5).rgb * 0.6 + texture2D(tGrass, vWPos.xz / 7.3 + 0.37).rgb * 0.4) * w.y + texture2D(tMonte, vWPos.xz / 4.0).rgb * w.z
                 + texture2D(tBosque, vWPos.xz / 3.0).rgb * w.w + texture2D(tGravel, vWPos.xz / 2.0).rgb * gv) / max(0.001, w.x + w.y + w.z + w.w + gv);
        // conserva el tono de la foto (la hierba seca sigue amarillenta, el prado de regadío verde)
        float lo = dot(col.rgb, vec3(0.3, 0.59, 0.11)), lt = dot(tc, vec3(0.3, 0.59, 0.11));
        vec3 tint = col.rgb / max(lo, 0.02) * lt;
        vec3 fin = mix(tc, tint, 0.35) * mix(1.0, lo / max(lt, 0.02), 0.35);
        col.rgb = mix(col.rgb, fin * (0.86 + 0.28 * d), 0.85 * nearC);
      }` : ''}
      ${mask ? `vec2 uvM = (vWPos.xz - maskB.xy) / maskB.zw;
      if (uvM.x > 0.0 && uvM.x < 1.0 && uvM.y > 0.0 && uvM.y < 1.0) {
        vec4 mk = texture2D(tMask, uvM); float a = smoothstep(0.3, 0.7, mk.a); // alfa: el rojo vale 255 hasta en el borde difuminado y ensanchaba el asfalto
        vec3 asph = mix(texture2D(tConc, vWPos.xz / 4.0).rgb, texture2D(tAsph, vWPos.xz / 4.0).rgb, smoothstep(0.3, 0.7, mk.g / max(mk.r, 0.01))) * (0.92 + 0.16 * d);
        col.rgb = mix(col.rgb, asph, a);
      }` : ''}
      diffuseColor *= col;`);
  };
  mat.customProgramCacheKey = () => 'terrain' + (mask ? 'm' : '') + (paint ? 'p' : '') + (mid ? 'd' : '') + (lc ? 'l' : '');
  return causticas(mat); // (3.3.81) luz ondulante en el fondo del agua
}

// ---------- curvas redondeadas: recorte de esquinas (Chaikin) sin mover cruces ni extremos ----------
// (3.3.14, Darío: «curvas suaves») cada codo de la vía se cambia por un arco de circunferencia con el radio de su clase
// (autovía 400 m, nacional 250, comarcal 100, calle 12...), lo más que dejan sus tramos y sin apartarse más de unos metros
// del trazado de OSM. Antes se recortaban las esquinas 14 m como mucho y en los tramos largos quedaban quiebros.
// Donde OSM parte una carretera en dos vías (cambio de nombre, de término municipal...) se suaviza como una sola: antes ese
// punto quedaba fijo y era un quiebro seguro. Los cruces de verdad (puntos que comparten tres o más vías) no se mueven.
const FILLET_R = { motorway: 400, trunk: 250, primary: 200, secondary: 150, tertiary: 100, unclassified: 60, motorway_link: 60, trunk_link: 50, primary_link: 50, secondary_link: 40, tertiary_link: 35, track: 25, service: 10, residential: 18, living_street: 12, path: 6, footway: 6, cycleway: 8, pedestrian: 6, steps: 0 };
const FILLET_SHIFT = { motorway: 10, trunk: 8, primary: 7, secondary: 6, tertiary: 5, unclassified: 4, track: 3.5, residential: 2.5, living_street: 1.8, service: 2 }; // (3.3.58, Darío: «las curvas tienen que ser curvas, no ángulos rectos») con 1,2 m un codo de 90° de una calle salía con radio 3 m, casi en ángulo
function filletPolyline(P, R0, shiftMax, fixed) {
  const n = P.length; if (n < 3 || R0 <= 0) return { out: P.map(p => [p[0], p[1]]), at: P.map((_, i) => i) };
  const len = []; for (let i = 0; i < n - 1; i++) len.push(Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]));
  // tangente de cada codo: lo que pide el radio, sin pasarse de la mitad de sus tramos (el entero si el otro extremo no gira)
  const T = new Float64Array(n), th = new Float64Array(n);
  for (let i = 1; i < n - 1; i++) {
    if (fixed(i) || len[i - 1] < 0.05 || len[i] < 0.05) continue;
    const ux = (P[i][0] - P[i - 1][0]) / len[i - 1], uz = (P[i][1] - P[i - 1][1]) / len[i - 1], vx = (P[i + 1][0] - P[i][0]) / len[i], vz = (P[i + 1][1] - P[i][1]) / len[i];
    const a = Math.acos(Math.max(-1, Math.min(1, ux * vx + uz * vz))); if (a < 0.03 || a > 2.8) continue; // casi recto, o vuelta atrás (fondo de saco)
    const t2 = Math.tan(a / 2), sec = 1 / Math.cos(a / 2) - 1;
    let R = R0; if (sec > 1e-6) R = Math.min(R, shiftMax / sec); th[i] = a; T[i] = R * t2;
  }
  for (let i = 1; i < n - 1; i++) if (T[i]) {
    const lim = (k, other) => (T[other] && other > 0 && other < n - 1 ? 0.5 : 0.9) * len[k];
    T[i] = Math.min(T[i], lim(i - 1, i - 1), lim(i, i + 1));
  }
  const out = [], at = [];
  const put = (x, z) => { const q = out[out.length - 1]; if (q && Math.abs(q[0] - x) < 0.05 && Math.abs(q[1] - z) < 0.05) return out.length - 1; out.push([x, z]); return out.length - 1; }; // sin puntos repetidos (donde dos arcos se tocan): un tramo de largo 0 dejaba rayas negras
  for (let i = 0; i < n; i++) {
    if (!T[i] || T[i] < 0.05) { at.push(put(P[i][0], P[i][1])); continue; }
    const t = T[i], a = th[i], R = t / Math.tan(a / 2);
    const A = [P[i][0] + (P[i - 1][0] - P[i][0]) / len[i - 1] * t, P[i][1] + (P[i - 1][1] - P[i][1]) / len[i - 1] * t];
    const B = [P[i][0] + (P[i + 1][0] - P[i][0]) / len[i] * t, P[i][1] + (P[i + 1][1] - P[i][1]) / len[i] * t];
    // centro del arco: desde A, perpendicular al tramo de llegada, hacia el lado del giro
    const ux = (P[i][0] - P[i - 1][0]) / len[i - 1], uz = (P[i][1] - P[i - 1][1]) / len[i - 1], vx = (P[i + 1][0] - P[i][0]) / len[i], vz = (P[i + 1][1] - P[i][1]) / len[i];
    const sg = ux * vz - uz * vx > 0 ? 1 : -1, cx = A[0] - uz * sg * R, cz = A[1] + ux * sg * R;
    const a0 = Math.atan2(A[1] - cz, A[0] - cx); let da = Math.atan2(B[1] - cz, B[0] - cx) - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    let k = Math.max(2, Math.ceil(Math.abs(da) / 0.09), Math.ceil(R * Math.abs(da) / 30)); if (k % 2) k++; // número par de tramos: el punto del medio cae en el arco
    for (let q = 0; q <= k; q++) { const ang = a0 + da * q / k, j = put(cx + Math.cos(ang) * R, cz + Math.sin(ang) * R); if (q === k / 2) at.push(j); }
  }
  return { out, at };
}
export function smoothRoads(roads) {
  const key = (p) => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`, count = new Map(), ends = new Map();
  for (const r of roads) for (const p of r.p) count.set(key(p), (count.get(key(p)) || 0) + 1);
  roads.forEach((r, i) => { if (r.p.length < 2) return; for (const e of [0, 1]) { const k = key(e ? r.p[r.p.length - 1] : r.p[0]); let l = ends.get(k); if (!l) ends.set(k, l = []); l.push([i, e]); } });
  // vías que siguen una en otra: el punto lo comparten solo ellas dos, por sus extremos (sin puentes ni rotondas)
  const joinable = (r) => !r.bridge && !r.rotonda && r.p.length >= 2;
  const next = (i, e) => { const r = roads[i], k = key(e ? r.p[r.p.length - 1] : r.p[0]), l = ends.get(k);
    if (!l || l.length !== 2 || count.get(k) !== 2) return null; const o = l[0][0] === i && l[0][1] === e ? l[1] : l[0];
    return o[0] !== i && joinable(roads[o[0]]) && roads[o[0]].k === r.k ? o : null; };
  const done = new Uint8Array(roads.length);
  for (let s = 0; s < roads.length; s++) {
    if (done[s] || roads[s].p.length < 2) continue;
    const r0 = roads[s]; let chain = [[s, 0]]; // [vía, al revés]
    if (joinable(r0)) { // hacia atrás hasta el principio de la cadena y luego hacia delante
      const seen = new Set([s]); let cur = [s, 0];
      for (;;) { const o = next(cur[0], cur[1] ? 1 : 0); if (!o || seen.has(o[0])) break; seen.add(o[0]); cur = [o[0], o[1] ? 0 : 1]; chain.unshift([o[0], o[1] ? 0 : 1]); }
      cur = [s, 0];
      for (;;) { const o = next(cur[0], cur[1] ? 0 : 1); if (!o || seen.has(o[0])) break; seen.add(o[0]); cur = [o[0], o[1]]; chain.push([o[0], o[1]]); }
    }
    // la cadena entera como una sola línea; joints = índice del punto donde se unen dos vías
    const P = [], joints = [];
    chain.forEach(([i, rev], c) => { const q = rev ? [...roads[i].p].reverse() : roads[i].p; if (c) { joints.push(P.length - 1); P.push(...q.slice(1)); } else P.push(...q); });
    const r = roads[chain[0][0]], J = new Set(joints);
    const fixed = (i) => !J.has(i) && count.get(key(P[i])) > 1;
    const { out, at } = filletPolyline(P, FILLET_R[r.k] ?? 20, FILLET_SHIFT[r.k] ?? 2, fixed);
    let from = 0;
    chain.forEach(([i, rev], c) => {
      const to = c < joints.length ? at[joints[c]] : out.length - 1, part = out.slice(from, to + 1).map(p => [p[0], p[1]]);
      roads[i].p = rev ? part.reverse() : part; done[i] = 1; from = to;
    });
  }
  return roads;
}

// ---------- máscara del suelo del pueblo: asfalto de fachada a fachada alrededor de las calles ----------
export function villageMask(data, center, R = 320, size = 1024) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
  const s = size / (2 * R), X = (x) => (x - center[0] + R) * s, Y = (z) => (z - center[1] + R) * s;
  // rojo: suelo pavimentado; verde: de asfalto. Hoy todo es asfalto, el canal queda por si alguna calle es de hormigón.
  g.lineCap = 'round'; g.lineJoin = 'round'; g.filter = 'blur(2px)';
  const conc = () => false; // todo asfalto (hormigón descartado tras verlo Darío)
  for (const pass of [0, 1]) for (const r of data.roads) {
    if (r.k === 'track' || r.k === 'path' || r.k === 'trunk') continue;
    if (pass !== (conc(r) ? 0 : 1)) continue;
    g.strokeStyle = pass ? '#ff0' : '#f00'; g.lineWidth = (r.w + 0.3) * s; g.beginPath(); // solo la calle: lo de al lado es tierra (Darío)
    r.p.forEach((p, i) => i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))); g.stroke();
  }
  // solo dentro del casco urbano: se desvanece hacia las afueras
  g.filter = 'none'; g.globalCompositeOperation = 'destination-in';
  const grad = g.createRadialGradient(size / 2, size / 2, 220 * s, size / 2, size / 2, 290 * s);
  grad.addColorStop(0, '#fff'); grad.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = grad; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
  return { tex: t, bounds: new THREE.Vector4(center[0] - R, center[1] - R, 2 * R, 2 * R) };
}

// ---------- puentes: tablero recto de orilla a orilla, pretiles de piedra y pilas ----------
// pasos superiores: un puente que cruza otra carretera (la autovía, una nacional...) tiene que pasar por encima con
// gálibo, aunque el terreno (rejilla de 8 o 40 m) no tenga los terraplenes reales. Se sube el tablero sobre la carretera
// de abajo y se alarga con rampas por las carreteras que llegan a él, para que no quede un muro en medio.
const ROAD_CLEAR = 5.6, TRACK_CLEAR = 4, RAMP = 0.075;
// puentes del plano: {xy, alto: 'auto' | 'suelo' | metros}. Cogen el puente del juego que siguen (o crean uno nuevo):
// 'suelo' le quita el puente, un número fija su altura sobre el punto más bajo del suelo que salva
export function applyPuentes(puentes, sets, terrain) {
  const extra = [];
  for (const pt of puentes || []) {
    const L = []; for (let i = 0; i + 1 < pt.xy.length; i += 2) L.push([pt.xy[i], pt.xy[i + 1]]); if (L.length < 2) continue;
    const near = (x, z) => { let d = Infinity; for (let i = 0; i < L.length - 1; i++) { const a = L[i], b = L[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)); d = Math.min(d, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)); } return d; };
    const alto = pt.alto === 'suelo' ? 'suelo' : isFinite(+pt.alto) && pt.alto !== 'auto' ? +pt.alto : 'auto';
    let hit = false;
    for (const roads of sets) for (const r of roads) {
      if (!r.bridge && !r.wasBridge && !pt.presa) continue; /* presa: el camino que va por la coronación pasa a ser el tablero */
      if (r.p.filter(([x, z]) => near(x, z) < 12).length < r.p.length * 0.6) continue;
      hit = true;
      if (alto === 'suelo') { r.bridge = false; r.wasBridge = true; } else { r.bridge = true; r.alto = alto; if (pt.presa) { r.presa = true; r.presaAB = pt.ab; } }
      // (3.3.35) presa: lo que sigue del camino pasado el cuerpo de la presa vuelve a ser camino normal (sin pretiles)
      if (pt.presa && pt.ab) {
        const [ax, az, bx, bz] = pt.ab, dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = ([x, z]) => ((x - ax) * dx + (z - az) * dz) / l2;
        const inn = r.p.map(q => t(q) > -6 / Math.sqrt(l2) && t(q) < 1 + 6 / Math.sqrt(l2)), i0 = inn.indexOf(true), i1 = inn.lastIndexOf(true);
        if (i0 >= 0 && i1 > i0 && (i0 > 0 || i1 < r.p.length - 1)) {
          const P0 = r.p; r.p = P0.slice(i0, i1 + 1);
          const { presa, presaAB, bridge, alto: al, ...base } = r;
          if (i0 > 0) extra.push([roads, { ...base, p: P0.slice(0, i0 + 1) }]);
          if (i1 < P0.length - 1) extra.push([roads, { ...base, p: P0.slice(i1) }]);
        }
      }
    }
    if (!hit && alto !== 'suelo') { // puente nuevo: con el ancho de la carretera más cercana
      const [mx, mz] = L[Math.floor(L.length / 2)], far = Math.max(Math.abs(mx), Math.abs(mz)) > (terrain.E ? terrain.E - 100 : 1e9);
      const roads = sets[far && sets[1] ? 1 : 0]; let w = 6, bd = 40;
      for (const r of roads) for (const [x, z] of r.p) { const d = Math.hypot(x - mx, z - mz); if (d < bd) { bd = d; w = r.w; } }
      roads.push({ k: 'tertiary', w, s: 'asphalt', p: L, bridge: true, alto, plano: true });
    }
  }
  for (const [roads, r] of extra) roads.push(r);
}
function overpasses(roads, terrain) {
  const key = (p) => `${Math.round(p[0])},${Math.round(p[1])}`, ends = new Map();
  roads.forEach((r, i) => { if (r.p.length > 1) for (const p of [r.p[0], r.p[r.p.length - 1]]) { const k = key(p); if (!ends.has(k)) ends.set(k, []); ends.get(k).push(i); } });
  const box = roads.map(r => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const [x, z] of r.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return [x0, z0, x1, z1]; });
  roads.forEach((r, bi) => {
    if (!r.bridge || r.p.length < 2 || r.ramped) return;
    const P = r.p, [bx0, bz0, bx1, bz1] = box[bi], conn = new Set([...(ends.get(key(P[0])) || []), ...(ends.get(key(P[P.length - 1])) || [])]);
    const L = P.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - P[i][0], p[1] - P[i][1]), 0); if (L < 8) return;
    const sameE = (q, e) => q && r.p.length && Math.hypot(q[0] - (e ? r.p[r.p.length - 1] : r.p[0])[0], q[1] - (e ? r.p[r.p.length - 1] : r.p[0])[1]) < 0.5, ha = (sameE(P[0], 0) && r.endY?.[0]) || terrain.ground(P[0][0], P[0][1]), hb = (sameE(P[P.length - 1], 1) && r.endY?.[1]) || terrain.ground(P[P.length - 1][0], P[P.length - 1][1]);
    const clr = [], under = [], uSeg = [];
    roads.forEach((q, qi) => {
      if (qi === bi || q.bridge || conn.has(qi) || q.k === 'path' || q.k === 'footway') return;
      const b = box[qi]; if (b[0] > bx1 || b[2] < bx0 || b[1] > bz1 || b[3] < bz0) return;
      let s0 = 0;
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i], c = P[i + 1], rx = c[0] - a[0], rz = c[1] - a[1], l = Math.hypot(rx, rz);
        for (let k = 0; k < q.p.length - 1; k++) {
          const e = q.p[k], f = q.p[k + 1], sx = f[0] - e[0], sz = f[1] - e[1], den = rx * sz - rz * sx; if (Math.abs(den) < 1e-9) continue;
          const u = ((e[0] - a[0]) * sz - (e[1] - a[1]) * sx) / den, v = ((e[0] - a[0]) * rz - (e[1] - a[1]) * rx) / den;
          if (u < 0.02 || u > 0.98 || v < 0 || v > 1) continue;
          const x = a[0] + rx * u, z = a[1] + rz * u, sb = s0 + u * l, deck = Math.max(ha + (hb - ha) * sb / L, terrain.ground(x, z));
          const need = terrain.ground(x, z) + (q.k === 'track' ? TRACK_CLEAR : ROAD_CLEAR) + 0.9;
          under.push([x, z, (q.w || 6) / 2 + 2]); // sin pilas encima de la carretera de abajo
          if (!uSeg.some(u => u.p === q.p)) uSeg.push({ p: q.p, hw: (q.w || 6) / 2 }); // la calzada entera: el hueco abierto la cubre aunque cruce en diagonal
          if (need > deck + 0.5) clr.push([x, z, need, (q.w || 6) / 2 + 2]);
        }
        s0 += l;
      }
    });
    // cruces con la vía del AVE (fitRailBridges deja [x, z, altura]): también con rampas por las carreteras que llegan
    // (si el tablero ya va alto por el valle, como un viaducto, no hace falta)
    (r.clr || []).forEach((c, ci) => { if (c.length !== 3) return;
      // (3.2.42, reporte de Darío en Sarracín) hueco abierto sobre la vía: 8 m a cada lado si cruza en perpendicular; en
      // diagonal, lo que haga falta para que el terraplén del puente no caiga encima de la vía (8 m medidos en perpendicular)
      const sn = Math.max(0.2, r.railSin?.[ci] ?? 1), wr = Math.min(40, 8 / sn);
      let sb = 0, bd = Infinity, s1 = 0;
      for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1e-9, t = Math.max(0, Math.min(1, ((c[0] - a[0]) * dx + (c[1] - a[1]) * dz) / (l * l))), d = Math.hypot(c[0] - a[0] - dx * t, c[1] - a[1] - dz * t); if (d < bd) { bd = d; sb = s1 + t * l; } s1 += l; }
      under.push([c[0], c[1], wr, 1]);
      if (c[2] > Math.max(ha + (hb - ha) * sb / L, terrain.ground(c[0], c[1])) + 0.5) clr.push([c[0], c[1], c[2], Math.max(6, wr - 2)]);
    });
    // (3.3.14, Darío: «puentes sin caídas, con rampas largas») el gálibo sobre el agua de los embalses (outer.js, 3 m) va
    // ahora con rampas suaves por las carreteras de llegada; antes subía al 15 % dentro del propio puente (un escalón)
    const wat = (r.clr || []).filter(c => c.length === 5);
    for (const [x, z, H] of wat) clr.push([x, z, H, 3]);
    r.waterOnly = wat.length > 0 && clr.length === wat.length;
    r.under = under; r.uSeg = uSeg;
    if (typeof r.alto === 'number') { // altura fijada en el plano: sobre el punto más bajo del suelo bajo el puente
      const D = densify(P, 4); let lo = Infinity; for (const [x, z] of D) lo = Math.min(lo, terrain.ground(x, z));
      const m = D[Math.floor(D.length / 2)]; clr.length = 0; clr.push([m[0], m[1], lo + r.alto + 0.9, L / 2]);
    }
    // (3.3.15, reporte de Darío: «me he hundido en este paso sobre la presa») la coronación de una presa va a nivel: antes
    // el tablero iba en línea recta de un extremo al otro y, con un extremo 5 m más bajo, se metía dentro del muro de la
    // presa. Ahora todo el tablero va a la altura del extremo más alto y por el otro lado baja en rampa por la carretera
    if (r.presa) {
      // (3.3.35, Darío en la presa de la central: «¿qué tipo de puente es este?») a nivel solo encima del cuerpo de la presa
      // (de a a b); antes todo el camino de servicio iba a esa altura, con pretiles, más allá de la presa y hasta la curva
      const A = r.presaAB; if (A) clr.push([(A[0] + A[2]) / 2, (A[1] + A[3]) / 2, Math.max(ha, hb) + 0.1, Math.hypot(A[2] - A[0], A[3] - A[1]) / 2 + 2]);
      else { const m = densify(P, 4); const c = m[Math.floor(m.length / 2)]; clr.push([c[0], c[1], Math.max(ha, hb) + 0.1, L / 2 + 2]); }
    }
    if (!clr.length) return;
    r.clr = clr.map(([x, z, H, w]) => [x, z, H, w, RAMP]);
    // rampas: se toma el tramo de la carretera que llega a cada extremo, lo justo para bajar al suelo
    const top = Math.max(...clr.map(c => c[2]));
    const ext = (end, first) => {
      const need = top - terrain.ground(end[0], end[1]) - 0.3; if (need <= 0) return [];
      let want = need / RAMP - Math.min(...clr.map(c => Math.max(0, Math.hypot(c[0] - end[0], c[1] - end[1]) - c[3]))) + 8; if (want <= 0) return [];
      // (3.3.14) si la carretera de llegada se acaba antes (otra vía sigue en el mismo punto), la rampa sigue por la siguiente:
      // antes, con una de llegada corta, la rampa se hacía empinada (hasta el 25 %)
      const out = [], used = new Set([bi]); let at = end, dir = null;
      for (let hop = 0; hop < 5 && want > 0; hop++) {
        const cand = [...(ends.get(key(at)) || [])].filter(i => !used.has(i) && !roads[i].bridge); if (!cand.length) break;
        const pick = (i) => { const q = roads[i], Q = key(q.p[0]) === key(at) ? q.p : [...q.p].reverse(); return { i, Q }; };
        let best = pick(cand[0]); if (dir && cand.length > 1) { let bd = -2; for (const i of cand) { const c = pick(i), dx = c.Q[1][0] - c.Q[0][0], dz = c.Q[1][1] - c.Q[0][1], l = Math.hypot(dx, dz) || 1, d = (dx * dir[0] + dz * dir[1]) / l; if (d > bd) { bd = d; best = c; } } }
        const Q = best.Q; used.add(best.i);
        for (let i = 1; i < Q.length && want > 0; i++) {
          const d = Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]);
          if (d <= want) { out.push(Q[i]); want -= d; } else { const t = want / d; out.push([Q[i - 1][0] + (Q[i][0] - Q[i - 1][0]) * t, Q[i - 1][1] + (Q[i][1] - Q[i - 1][1]) * t]); want = 0; }
        }
        const n = Q.length; at = Q[n - 1]; const l = Math.hypot(Q[n - 1][0] - Q[n - 2][0], Q[n - 1][1] - Q[n - 2][1]) || 1; dir = [(Q[n - 1][0] - Q[n - 2][0]) / l, (Q[n - 1][1] - Q[n - 2][1]) / l];
      }
      // (3.3.25, Darío en Mombuey: «revisa la rampa de este puente») si el camino se acaba antes de llegar abajo (en el mapa de
      // origen muchos caminos terminan a 20 m del puente), el terraplén sigue recto hasta el suelo: antes subía 6 m en 20 m
      if (want > 2 && !(ends.get(key(at)) || []).some(i => !used.has(i) && !roads[i].bridge)) {
        const prev = out.length > 1 ? out[out.length - 2] : out.length ? end : (first ? P[1] : P[P.length - 2]), last = out.length ? out[out.length - 1] : end;
        const dx = last[0] - prev[0], dz = last[1] - prev[1], l = Math.hypot(dx, dz);
        if (l > 0.5) out.push([last[0] + dx / l * want, last[1] + dz / l * want]);
      }
      return first ? out.reverse() : out;
    };
    const a = ext(P[0], true), b = ext(P[P.length - 1], false);
    r.deckP = [...a, ...P, ...b];
    { const pl = (Q) => Q.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - Q[i][0], p[1] - Q[i][1]), 0); const la = a.length ? pl([...a, P[0]]) : 0; r.span = [la, la + L]; } // el puente de verdad, dentro de deckP
    // si la carretera que llega es corta (acaba en un cruce enseguida), la rampa se hace más empinada para llegar al suelo
    // en vez de dejar un escalón de varios metros al principio del puente
    const fit = (E) => { const av = Math.min(...clr.map(c => Math.hypot(c[0] - E[0], c[1] - E[1]) - c[3])); return av > 1 ? (top - terrain.ground(E[0], E[1]) - 0.2) / av : 0; };
    const sl = Math.min(0.12, Math.max(RAMP, fit(r.deckP[0]), fit(r.deckP[r.deckP.length - 1]))); // (3.3.14) como mucho el 12 % (antes 25 %)
    if (sl > RAMP) r.clr = clr.map(([x, z, H, w]) => [x, z, H, w, sl]); r.ramped = true; // r.p no cambia: el grafo de carreteras sigue unido por sus extremos
  });
}
export function buildBridges(roads, terrain, tex, colliders) {
  const deck = new GeoBuilder(), wall = new GeoBuilder(), bank = new GeoBuilder(), cwall = new GeoBuilder(); // cwall: pasos elevados de hormigón
  overpasses(roads, terrain);
  // primero el perfil de cada puente, para saber cuáles van en paralelo (las dos calzadas de una autovía)
  const BR = [], HC = 16, hash = new Map(), hk = (x, z) => Math.floor(x / HC) * 100003 + Math.floor(z / HC);
  for (const r of roads) {
    if (!r.bridge || r.p.length < 2) continue;
    const P = r.deckP || r.p;
    let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    if (L < 3) continue;
    const sameE = (q, e) => q && r.p.length && Math.hypot(q[0] - (e ? r.p[r.p.length - 1] : r.p[0])[0], q[1] - (e ? r.p[r.p.length - 1] : r.p[0])[1]) < 0.5, ha = (sameE(P[0], 0) && r.endY?.[0]) || terrain.ground(P[0][0], P[0][1]), hb = (sameE(P[P.length - 1], 1) && r.endY?.[1]) || terrain.ground(P[P.length - 1][0], P[P.length - 1][1]);
    const D = densify(P, 3), Y = [];
    // sobre la vía: gálibo de la catenaria (cae al 15 %); sobre otra carretera, rampas más suaves
    let a2 = 0; for (let i = 0; i < D.length; i++) { if (i) a2 += Math.hypot(D[i][0] - D[i - 1][0], D[i][1] - D[i - 1][1]); let y = Math.max(ha + (hb - ha) * a2 / L, terrain.ground(D[i][0], D[i][1])) + 0.1; for (const [cx, cz, H, w = 6, sl = 0.15] of r.clr || []) y = Math.max(y, H - Math.max(0, Math.hypot(D[i][0] - cx, D[i][1] - cz) - w) * sl); Y.push(y); }
    { const Y0 = Y.slice(); for (let n = 0; n < 40; n++) for (let i = 1; i < Y.length - 1; i++) Y[i] = Math.max(Y0[i], (Y[i - 1] + 2 * Y[i] + Y[i + 1]) / 4); } // tablero liso: sin altibajos del suelo de debajo
    const bi = BR.length; BR.push({ r, D, Y, hw: r.w / 2 + 0.5, g0: D.map(p => terrain.ground(p[0], p[1])) }); // g0: el suelo (o la calzada) antes de poner los tableros
    D.forEach((p, i) => { const k = hk(p[0], p[1]); if (!hash.has(k)) hash.set(k, []); hash.get(k).push([bi, i]); });
  }
  // la otra calzada al lado (por ese lado, a menos de 9 m de borde a borde y casi paralela): ni pretil ni talud entre ellas
  const twin = (bi, i, side) => {
    const { D, hw } = BR[bi], n = sideNormal(D, i), p = D[i]; let best = null, bd = 9;
    // (3.2.47) ±2 celdas (32 m): con ±1 (16 m) la otra calzada de una autovía (ejes a ~20 m) a veces no se encontraba y en la mediana quedaban agujeros
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) for (const [bj, j] of hash.get(hk(p[0] + a * HC, p[1] + b * HC)) || []) {
      if (bj === bi) continue; const o = BR[bj], q = o.D[j], dx = q[0] - p[0], dz = q[1] - p[1], along = (dx * n[0] + dz * n[1]) * side;
      if (along <= 0) continue; const gap = Math.hypot(dx, dz) - hw - o.hw; if (gap > bd || Math.hypot(dx, dz) > along * 1.25) continue;
      const m = sideNormal(o.D, j); if (Math.abs(n[0] * m[0] + n[1] * m[1]) < 0.85) continue; bd = gap; best = { bj, j, q, gap };
    }
    return best;
  };
  // borde que cae encima del tablero de otro puente a la misma altura (un ramal pegado a la calzada, que arrancan juntos):
  // ahí no va ni pretil ni talud, los dos tableros forman uno solo más ancho
  const inside = (bi, x, z, y) => {
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [bj, j] of hash.get(hk(x + a * HC, z + b * HC)) || []) {
      if (bj === bi) continue; const o = BR[bj];
      for (const k of [j - 1, j]) if (k >= 0 && k + 1 < o.D.length && segDist(x, z, o.D[k], o.D[k + 1]) < o.hw - 0.3 && Math.abs(o.Y[j] - y) < 1.5) return true;
    }
    return false;
  };
  for (let bi = 0; bi < BR.length; bi++) {
    const { r, D, Y, hw } = BR[bi], RS = r.ramped && !r.waterOnly, WB = RS ? cwall : wall; // RS: paso elevado de hormigón (el de un embalse sigue siendo de piedra)
    const sAt = []; { let s = 0; D.forEach((p, i) => { if (i) s += Math.hypot(p[0] - D[i - 1][0], p[1] - D[i - 1][1]); sAt.push(s); }); }
    const inSpan = (i) => r.waterOnly && r.span && sAt[i] >= r.span[0] - 1 && sAt[i] <= r.span[1] + 1; // sobre el agua: vano abierto
    // tramos bajo los que pasa algo (se dejan abiertos, con pilas); el resto de un paso elevado es terraplén con muros hasta el suelo
    // distancia a la calzada de abajo más cercana (con su semiancho descontado)
    const uDist = (x, z) => { let d = Infinity; for (const u of r.uSeg || []) for (let k = 0; k < u.p.length - 1; k++) d = Math.min(d, segDist(x, z, u.p[k], u.p[k + 1]) - u.hw); return d; };
    // abierto: sobre la vía, o donde el talud del terraplén (1:1,5) llegaría a la calzada de abajo; los trozos cerrados cortos entre dos
    // huecos (la mediana de una autovía) también se dejan abiertos, con pila en medio, en vez de un montón de tierra en la mediana
    const opn = D.map(([x, z], i) => !r.ramped || inSpan(i) || (r.clr || []).some(([cx, cz, , w = 6]) => w >= 20 && Math.hypot(x - cx, z - cz) < w + 4) || (r.under || []).some(([cx, cz, w]) => Math.hypot(x - cx, z - cz) < w + 6) || uDist(x, z) < 2.5 + Math.max(0, Y[i] - terrain.ground(x, z)) * 1.5);
    { let i = 0; while (i < D.length) { if (opn[i]) { i++; continue; } let j = i; while (j < D.length && !opn[j]) j++; if (i > 0 && j < D.length && (j - i) * 3 < 40) for (let k = i; k < j; k++) opn[k] = true; i = j; } }
    // pilas de un paso elevado: en lo más lejos de las calzadas de abajo (la mediana, los lados), separadas al menos 12 m
    const pil = new Set();
    if (RS) { const ud = D.map(([x, z]) => uDist(x, z)); let last = -1e9, acc = 0;
      for (let i = 1; i < D.length - 1; i++) { acc += Math.hypot(D[i][0] - D[i - 1][0], D[i][1] - D[i - 1][1]);
        if (!opn[i] || ud[i] < 1.8 || ud[i] < ud[i - 1] || ud[i] < ud[i + 1] || acc - last < 12) continue;
        if ((r.under || []).some(([cx, cz, w, rl]) => rl && Math.hypot(D[i][0] - cx, D[i][1] - cz) < w + 3)) continue; // la vía del tren
        pil.add(i); last = acc; } }
    const open = (x, z) => { let bi = 0, bd = Infinity; for (let i = 0; i < D.length; i++) { const d = (D[i][0] - x) ** 2 + (D[i][1] - z) ** 2; if (d < bd) { bd = d; bi = i; } } return opn[bi]; };
    // estribo: donde acaba el terraplén y empieza el vano abierto, una cara de piedra hasta el suelo
    if (r.ramped) for (let i = 0; i < D.length - 1; i++) {
      const c0 = !opn[i], c1 = !opn[i + 1]; if (c0 === c1) continue;
      const k = c0 ? i : i + 1, n = sideNormal(D, k), y = Y[k] - 0.5, dd = Math.max(0, y - terrain.ground(D[k][0], D[k][1])) * 1.5 + 0.6;
      const L1 = [D[k][0] + n[0] * hw, D[k][1] + n[1] * hw], R1 = [D[k][0] - n[0] * hw, D[k][1] - n[1] * hw], L2 = [D[k][0] + n[0] * (hw + dd), D[k][1] + n[1] * (hw + dd)], R2 = [D[k][0] - n[0] * (hw + dd), D[k][1] - n[1] * (hw + dd)];
      // (1.43) el pie de la cara, a la altura más baja de sus cuatro esquinas: junto a la vía hay montecitos y, si cada esquina
      // tomaba su suelo, la cara salía torcida, como alas o una caja hundida al lado del tablero («asfalto roto»)
      const gb = Math.min(...[L1, R1, L2, R2].map(P => terrain.ground(P[0], P[1]))) - 0.3, g = () => gb;
      WB.quad([L2[0], g(L2), L2[1]], [R2[0], g(R2), R2[1]], [R1[0], y, R1[1]], [L1[0], y, L1[1]], [0, 0], [hw + dd, 0], [hw + dd, (y - g(R2)) / 2], [0, (y - g(L2)) / 2]);
    }
    for (let i = 0; i < D.length - 1; i++) terrain.addDeck(D[i][0], D[i][1], D[i + 1][0], D[i + 1][1], Y[i], Y[i + 1], hw);
    let dist = 0;
    for (let i = 0; i < D.length - 1; i++) {
      const a = D[i], b = D[i + 1], na = sideNormal(D, i), nb = sideNormal(D, i + 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (const side of [1, -1]) {
        const o = side * hw, A = [a[0] + na[0] * o, a[1] + na[1] * o], B = [b[0] + nb[0] * o, b[1] + nb[1] * o];
        if (inside(bi, A[0], A[1], Y[i]) && inside(bi, B[0], B[1], Y[i + 1])) continue;
        const ta = twin(bi, i, side), tb = twin(bi, i + 1, side);
        if (ta || tb) { // entre las dos calzadas: el hueco se cierra con un tablero al mismo nivel, sin muro
          // (3.2.47, reporte de Darío en Rionegro: «me caigo del puente sin salirme, la mediana rota y con baches») cada puente
          // cierra su mitad del hueco, hasta la línea media, con el borde del otro proyectado sobre su eje (no el punto más
          // cercano de su lista, que daba dientes de sierra) y su altura interpolada; antes solo lo hacía uno de los dos y,
          // donde ese no encontraba al otro, quedaba un agujero
          const t1 = ta || tb, t2 = tb || ta;
          const ea = (t, P) => { const O = BR[t.bj]; let bd = Infinity, R = null;
            for (let k = Math.max(0, t.j - 8); k < Math.min(O.D.length - 1, t.j + 8); k++) { const a0 = O.D[k], b0 = O.D[k + 1], dx = b0[0] - a0[0], dz = b0[1] - a0[1], L = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((P[0] - a0[0]) * dx + (P[1] - a0[1]) * dz) / L)), qx = a0[0] + dx * u, qz = a0[1] + dz * u, d = Math.hypot(P[0] - qx, P[1] - qz); if (d < bd) { bd = d; R = [qx, qz, O.Y[k] + (O.Y[k + 1] - O.Y[k]) * u]; } }
            const dx = P[0] - R[0], dz = P[1] - R[1], l = Math.hypot(dx, dz) || 1; return [R[0] + dx / l * O.hw, R[1] + dz / l * O.hw, R[2]]; };
          const QA = ea(t1, A), QB = ea(t2, B), MA = [(A[0] + QA[0]) / 2, (A[1] + QA[1]) / 2, (Y[i] + QA[2]) / 2], MB = [(B[0] + QB[0]) / 2, (B[1] + QB[1]) / 2, (Y[i + 1] + QB[2]) / 2];
          const fq = side > 0 ? [[A[0], Y[i] - 0.02, A[1]], [B[0], Y[i + 1] - 0.02, B[1]], [MB[0], MB[2] - 0.02, MB[1]], [MA[0], MA[2] - 0.02, MA[1]]] : [[B[0], Y[i + 1] - 0.02, B[1]], [A[0], Y[i] - 0.02, A[1]], [MA[0], MA[2] - 0.02, MA[1]], [MB[0], MB[2] - 0.02, MB[1]]];
          { const [p0, p1, , p3] = fq, ux = p1[0] - p0[0], uz = p1[2] - p0[2], vx = p3[0] - p0[0], vz = p3[2] - p0[2]; if (uz * vx - ux * vz < 0) fq.reverse(); } // la cara hacia arriba (luz de arriba)
          WB.quad(...fq, ...fq.map(P => [P[0] / 4, P[2] / 4]));
          const ca = [(A[0] + MA[0]) / 2, (A[1] + MA[1]) / 2], cb = [(B[0] + MB[0]) / 2, (B[1] + MB[1]) / 2];
          terrain.addDeck(ca[0], ca[1], cb[0], cb[1], (Y[i] + MA[2]) / 2, (Y[i + 1] + MB[2]) / 2, Math.hypot(A[0] - MA[0], A[1] - MA[1]) / 2 + 0.6);
          continue;
        }
        const ya = Y[i], yb = Y[i + 1], bot = 0.9;
        // (3.3.92, Darío en el puente de la N-631 sobre la A-52 en Rionegro: «este puente está roto») al pie de la rampa,
        // donde el tablero aún va a ras del suelo, el pretil salía de golpe en medio del asfalto (allí la N-631 y el ramal
        // van juntos por el suelo antes de subir cada uno a su puente). A menos de 0,7 m del suelo no hay pretil ni talud
        if (!opn[i] && !opn[i + 1] && Math.max(ya - BR[bi].g0[i], yb - BR[bi].g0[i + 1]) < 0.7) continue;
        // pretil (0,8 m) y canto del tablero
        const q = (y0a, y1a, y0b, y1b) => side > 0
          ? WB.quad([A[0], y0a, A[1]], [B[0], y0b, B[1]], [B[0], y1b, B[1]], [A[0], y1a, A[1]], [dist / 2, y0a / 2], [(dist + l) / 2, y0b / 2], [(dist + l) / 2, y1b / 2], [dist / 2, y1a / 2])
          : WB.quad([B[0], y0b, B[1]], [A[0], y0a, A[1]], [A[0], y1a, A[1]], [B[0], y1b, B[1]], [(dist + l) / 2, y0b / 2], [dist / 2, y0a / 2], [dist / 2, y1a / 2], [(dist + l) / 2, y1b / 2]);
        if (opn[i] || opn[i + 1]) q(ya - bot, ya + 0.8, yb - bot, yb + 0.8);
        else { // rampa: terraplén de tierra con talud 1:1,5 hasta el suelo (no un muro de piedra)
          q(ya - 0.5, ya + 0.8, yb - 0.5, yb + 0.8);
          const da = Math.max(0, ya - 0.5 - terrain.ground(A[0], A[1])) * 1.5 + 0.6, db = Math.max(0, yb - 0.5 - terrain.ground(B[0], B[1])) * 1.5 + 0.6;
          const TA = [A[0] + na[0] * side * da, A[1] + na[1] * side * da], TB = [B[0] + nb[0] * side * db, B[1] + nb[1] * side * db];
          const ta = terrain.ground(TA[0], TA[1]) - 0.3, tb = terrain.ground(TB[0], TB[1]) - 0.3, uv = (P) => [P[0] / 6, P[1] / 6];
          if (side > 0) bank.quad([A[0], ya - 0.5, A[1]], [TA[0], ta, TA[1]], [TB[0], tb, TB[1]], [B[0], yb - 0.5, B[1]], uv(A), uv(TA), uv(TB), uv(B));
          else bank.quad([B[0], yb - 0.5, B[1]], [TB[0], tb, TB[1]], [TA[0], ta, TA[1]], [A[0], ya - 0.5, A[1]], uv(B), uv(TB), uv(TA), uv(A));
          if (colliders && Math.min(da, db) > 2.4) colliders.addSegment(TA[0], TA[1], TB[0], TB[1], 'wall'); // al pie del talud no se pasa por debajo
        }
        const In = [a[0] + na[0] * (o - side * 0.35), a[1] + na[1] * (o - side * 0.35)], Ib = [b[0] + nb[0] * (o - side * 0.35), b[1] + nb[1] * (o - side * 0.35)];
        WB.quad([In[0], ya + 0.8, In[1]], [A[0], ya + 0.8, A[1]], [B[0], yb + 0.8, B[1]], [Ib[0], yb + 0.8, Ib[1]], [dist / 2, 0], [dist / 2, 0.18], [(dist + l) / 2, 0.18], [(dist + l) / 2, 0]); // (3.3.35) tapa con la piedra a escala (antes estirada)
        if (side < 0) WB.quad([B[0], yb + 0.8, B[1]], [A[0], ya + 0.8, A[1]], [In[0], ya + 0.8, In[1]], [Ib[0], yb + 0.8, Ib[1]], [(dist + l) / 2, 0.18], [dist / 2, 0.18], [dist / 2, 0], [(dist + l) / 2, 0]);
        // (3.3.35, Darío: «los muros deberían ser sólidos y son solo perfiles») la cara de dentro del pretil, la que da al
        // tablero: antes solo estaban la de fuera y la tapa, y desde el puente el pretil era una lámina sin grosor
        if (side > 0) WB.quad([Ib[0], yb - 0.05, Ib[1]], [In[0], ya - 0.05, In[1]], [In[0], ya + 0.8, In[1]], [Ib[0], yb + 0.8, Ib[1]], [(dist + l) / 2, 0], [dist / 2, 0], [dist / 2, 0.42], [(dist + l) / 2, 0.42]);
        else WB.quad([In[0], ya - 0.05, In[1]], [Ib[0], yb - 0.05, Ib[1]], [Ib[0], yb + 0.8, Ib[1]], [In[0], ya + 0.8, In[1]], [dist / 2, 0], [(dist + l) / 2, 0], [(dist + l) / 2, 0.42], [dist / 2, 0.42]);
        if (colliders) colliders.addSegment(A[0], A[1], B[0], B[1], 'wall', Math.min(ya, yb) - 2.2);
      }
      // panza del tablero
      const pa = [a[0] + na[0] * hw, a[1] + na[1] * hw], qa = [a[0] - na[0] * hw, a[1] - na[1] * hw], pb = [b[0] + nb[0] * hw, b[1] + nb[1] * hw], qb = [b[0] - nb[0] * hw, b[1] - nb[1] * hw];
      deck.quad([pa[0], Y[i] - 0.9, pa[1]], [qa[0], Y[i] - 0.9, qa[1]], [qb[0], Y[i + 1] - 0.9, qb[1]], [pb[0], Y[i + 1] - 0.9, pb[1]], [0, 0], [1, 0], [1, 1], [0, 1]);
      // pilas donde el tablero va alto
      const gap = Y[i] - terrain.ground(a[0], a[1]);
      if (gap > 2 && opn[i] && (RS ? pil.has(i) : Math.floor((dist + l) / 14) > Math.floor(dist / 14)) && (RS || r.waterOnly || !(r.clr || []).some(([cx, cz, , w = 0]) => w < 20 && Math.hypot(a[0] - cx, a[1] - cz) < hw + 8)) && (RS || (!(r.under || []).some(([cx, cz, w]) => Math.hypot(a[0] - cx, a[1] - cz) < w + 3) && uDist(a[0], a[1]) > hw * 0.8 + 1.5))) { // sin pilas en la vía ni en la carretera de abajo
        const g0 = terrain.ground(a[0], a[1]) - 1, w = hw * 0.8, t = 0.8, ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
        if (RS) { // pila redonda de hormigón en el eje, como las de la autovía
          const R = 0.6, S = 10; for (let k = 0; k < S; k++) { const t0 = k / S * 6.2832, t1 = (k + 1) / S * 6.2832, p0 = [a[0] + Math.cos(t0) * R, a[1] + Math.sin(t0) * R], p1 = [a[0] + Math.cos(t1) * R, a[1] + Math.sin(t1) * R];
            WB.quad([p1[0], g0, p1[1]], [p0[0], g0, p0[1]], [p0[0], Y[i] - 0.9, p0[1]], [p1[0], Y[i] - 0.9, p1[1]], [k / S * 2, 0], [(k + 1) / S * 2, 0], [(k + 1) / S * 2, gap / 2], [k / S * 2, gap / 2]); }
          if (colliders) colliders.addSegment(a[0] - ux * R, a[1] - uz * R, a[0] + ux * R, a[1] + uz * R, 'wall', undefined, Y[i] - 0.9); // solo abajo: por el tablero de encima se pasa
        } else {
        const c = [[-w, -t], [w, -t], [w, t], [-w, t]].map(([s1, s2]) => [a[0] + na[0] * s1 + ux * s2, a[1] + na[1] * s1 + uz * s2]);
        for (let k = 0; k < 4; k++) { const p0 = c[k], p1 = c[(k + 1) % 4]; WB.quad([p1[0], g0, p1[1]], [p0[0], g0, p0[1]], [p0[0], Y[i] - 0.9, p0[1]], [p1[0], Y[i] - 0.9, p1[1]], [0, 0], [1, 0], [1, gap / 2], [0, gap / 2]); }
        }
      }
      dist += l;
    }
  }
  const g = new THREE.Group();
  if (wall.pos.length) { const m = new THREE.Mesh(wall.build(), new THREE.MeshStandardMaterial({ map: tex.stone, roughness: 0.95, vertexColors: true, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; g.add(m); }
  if (cwall.pos.length) { const m = new THREE.Mesh(cwall.build(), new THREE.MeshStandardMaterial({ map: tex.concrete, color: 0xe4e0d8, roughness: 0.9, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; g.add(m); }
  if (bank.pos.length) { const m = new THREE.Mesh(bank.build(), new THREE.MeshStandardMaterial({ map: tex.dirt, color: 0xd9cfb4, roughness: 1, side: THREE.DoubleSide })); m.receiveShadow = true; g.add(m); }
  if (deck.pos.length) g.add(new THREE.Mesh(deck.build(), new THREE.MeshStandardMaterial({ color: 0x7d7568, roughness: 1, side: THREE.DoubleSide })));
  return g;
}

// ---------- lo que Darío dibujó en el plano (public/world/<mapa>/plano.json) ----------
const ptInPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const pairs = (xy) => { const P = []; for (let i = 0; i + 1 < xy.length; i += 2) P.push([xy[i], xy[i + 1]]); return P; };
// suelo pintado en el plano: tierra (rojo), hierba (verde), grava (azul); la goma recorta. Cubre la foto de cerca (±300 m)
export function groundPaint(strokes, R = 0, size = 0, box = null) {
  if (!strokes?.length) return null;
  if (box) return paintBox(strokes, box);
  // el lienzo cubre todo lo pintado (al menos 300 m, como mucho el terreno del pueblo, 1800 m) con hasta 4096 px
  if (!R) { R = 300; for (const st of strokes) { const P = pairs(st.xy); for (const [x, z] of P) R = Math.max(R, Math.abs(x) + (st.r || 2) + 4, Math.abs(z) + (st.r || 2) + 4); } R = Math.min(1800, Math.ceil(R / 50) * 50); }
  if (!size) size = R <= 300 ? 2048 : 4096;
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), s = size / (2 * R);
  g.lineCap = 'round'; g.lineJoin = 'round'; g.filter = 'blur(1px)';
  const COL = { tierra: '#f00', hierba: '#0f0', grava: '#00f', monte: '#ff0', bosque: '#0ff' }; // el terreno los separa por colores
  for (const st of strokes) {
    const P = pairs(st.xy); if (!P.length) continue;
    g.globalCompositeOperation = st.mat === 'borrar' ? 'destination-out' : 'source-over'; g.strokeStyle = COL[st.mat] || '#000'; g.lineWidth = Math.max(1, 2 * st.r * s);
    g.beginPath(); P.forEach((p, i) => i ? g.lineTo((p[0] + R) * s, (p[1] + R) * s) : g.moveTo((p[0] + R) * s, (p[1] + R) * s)); if (P.length === 1) g.lineTo((P[0][0] + R) * s + 0.01, (P[0][1] + R) * s); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
  return { tex: t, bounds: new THREE.Vector4(-R, -R, 2 * R, 2 * R) };
}
// (2.8, Darío: pintar fuera de Valde) lo pintado lejos del pueblo, en un lienzo que cubre solo esa zona (hasta 4096 px)
export function outerPaint(strokes, inner = 1650) {
  const far = (strokes || []).filter(st => { const P = pairs(st.xy); return P.some(([x, z]) => Math.abs(x) > inner || Math.abs(z) > inner); });
  if (!far.some(st => st.mat !== 'borrar')) return null;
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const st of far) for (const [x, z] of pairs(st.xy)) { const r = (st.r || 2) + 4; x0 = Math.min(x0, x - r); z0 = Math.min(z0, z - r); x1 = Math.max(x1, x + r); z1 = Math.max(z1, z + r); }
  return paintBox(far, [x0, z0, x1, z1]);
}
function paintBox(strokes, [x0, z0, x1, z1]) {
  const W = x1 - x0, H = z1 - z0, s = Math.min(1, 4096 / Math.max(W, H)), cw = Math.max(8, Math.ceil(W * s)), ch = Math.max(8, Math.ceil(H * s));
  const c = document.createElement('canvas'); c.width = cw; c.height = ch; const g = c.getContext('2d');
  g.lineCap = 'round'; g.lineJoin = 'round';
  const COL = { tierra: '#f00', hierba: '#0f0', grava: '#00f', monte: '#ff0', bosque: '#0ff' };
  for (const st of strokes) {
    const P = pairs(st.xy); if (!P.length) continue;
    g.globalCompositeOperation = st.mat === 'borrar' ? 'destination-out' : 'source-over'; g.strokeStyle = COL[st.mat] || '#000'; g.lineWidth = Math.max(1, 2 * st.r * s);
    g.beginPath(); P.forEach((p, i) => i ? g.lineTo((p[0] - x0) * s, (p[1] - z0) * s) : g.moveTo((p[0] - x0) * s, (p[1] - z0) * s)); if (P.length === 1) g.lineTo((P[0][0] - x0) * s + 0.01, (P[0][1] - z0) * s); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
  return { tex: t, bounds: new THREE.Vector4(x0, z0, W, H) };
}
// (2.8) los claros y rocas del plano también quitan los árboles de la comarca (los de outer.json)
export function planoTreeBlock(plano) {
  const P = [...(plano?.claros || []), ...(plano?.rocas || []).map(r => r.xy)].map(pairs).filter(p => p.length >= 3);
  if (!P.length) return null;
  const bb = P.map(p => [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))]);
  return (x, z) => P.some((p, i) => x >= bb[i][0] && x <= bb[i][2] && z >= bb[i][1] && z <= bb[i][3] && ptInPoly(x, z, p));
}
// desniveles del plano: la zona queda llana a su altura media + dh, y un talud de w metros la une con lo de alrededor
const TALUD = { suave: 12, medio: 6, fuerte: 3, muro: 1 };
export function applyLevels(terrain, niveles) {
  const lim = -terrain.ox - 16; // fuera del mapa del pueblo no hay malla de 8 m que afinar (uno junto a z 1800 estiraba la rejilla hasta allí)
  const all = (niveles || []).map(n => ({ p: pairs(n.xy), dh: +n.dh || 0, w: TALUD[n.talud] ?? 6 })).filter(n => n.p.length >= 3 && n.p.every(([x, z]) => Math.abs(x) < lim && Math.abs(z) < lim));
  if (!all.length) return;
  // grupos: zonas que se tocan o están a menos de 60 m comparten rejilla
  const C = terrain.cell, snap = (v, up) => terrain.ox + (up ? Math.ceil : Math.floor)((v - terrain.ox) / C) * C; // a líneas de la malla de 8 m: sin grietas en la costura
  let G = all.map(n => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of n.p) { x0 = Math.min(x0, x - n.w - 8); x1 = Math.max(x1, x + n.w + 8); z0 = Math.min(z0, z - n.w - 8); z1 = Math.max(z1, z + n.w + 8); } return { x0, x1, z0, z1, L: [n] }; });
  for (let merged = true; merged;) { merged = false;
    for (let i = 0; i < G.length && !merged; i++) for (let j = i + 1; j < G.length; j++) { const a = G[i], b = G[j];
      if (a.x0 - 60 < b.x1 && b.x0 - 60 < a.x1 && a.z0 - 60 < b.z1 && b.z0 - 60 < a.z1) { G[i] = { x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), z0: Math.min(a.z0, b.z0), z1: Math.max(a.z1, b.z1), L: [...a.L, ...b.L] }; G.splice(j, 1); merged = true; break; } } }
  for (const g of G) {
    const x0 = Math.max(snap(g.x0), terrain.ox), z0 = Math.max(snap(g.z0), terrain.oz), x1 = Math.min(snap(g.x1, true), -terrain.ox), z1 = Math.min(snap(g.z1, true), -terrain.oz);
    const cell = (x1 - x0) * (z1 - z0) > 260 * 260 ? 2 : 1;
    levelPatch(terrain, terrain.setFine(x0, z0, x1, z1, cell), g.L);
  }
}
function levelPatch(terrain, f, L) {
  const h = f.h, cell = f.cell;
  for (const n of L) {
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (const [x, z] of n.p) { a0 = Math.min(a0, x); a1 = Math.max(a1, x); b0 = Math.min(b0, z); b1 = Math.max(b1, z); }
    let sum = 0, cnt = 0; // altura media dentro de la zona
    for (let z = b0; z <= b1; z += 1) for (let x = a0; x <= a1; x += 1) if (ptInPoly(x, z, n.p)) { sum += terrain.innerHeight(x, z); cnt++; }
    const target = (cnt ? sum / cnt : terrain.innerHeight(n.p[0][0], n.p[0][1])) + n.dh;
    const i0 = Math.max(0, Math.floor((a0 - n.w - f.x0) / cell)), i1 = Math.min(f.nx - 1, Math.ceil((a1 + n.w - f.x0) / cell));
    const j0 = Math.max(0, Math.floor((b0 - n.w - f.z0) / cell)), j1 = Math.min(f.nz - 1, Math.ceil((b1 + n.w - f.z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = f.x0 + i * cell, z = f.z0 + j * cell;
      let k = 1;
      if (!ptInPoly(x, z, n.p)) { let d = Infinity; for (let e = 0; e < n.p.length; e++) d = Math.min(d, segDist(x, z, n.p[e], n.p[(e + 1) % n.p.length])); if (d >= n.w) continue; k = 1 - d / n.w; k = k * k * (3 - 2 * k); }
      h[j * f.nx + i] += (target - h[j * f.nx + i]) * k;
    }
  }
}
const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
// Casas quitadas y añadidas, arboledas y claros, y el ajuste de la foto. Va antes de construir nada.
export function applyPlano(data, plano) {
  const f = plano.foto || {}, s = f.scale || 1, dx = f.dx || 0, dz = f.dz || 0;
  // la foto se corrió (dx, dz) y se escaló respecto al centro del pueblo para cuadrar con el Catastro
  for (const o of [data.ortho.full, data.ortho.center]) { const b = o.bounds; o.bounds = [dx + b[0] * s, dz + b[1] * s, dx + b[2] * s, dz + b[3] * s]; }
  const cen = (p) => [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length];
  data.buildings = data.buildings.filter(b => !(plano.quitar || []).some(q => q.id === b.id && Math.hypot(...cen(b.p).map((v, i) => v - q.c[i])) < 1.5));
  // (2.7) estilo de cada casa (piedra, adobe, ladrillo, bloque) marcado en el plano; se busca antes de cambiarle la forma
  for (const e of plano.estilos || []) { const b = data.buildings.find(b => b.id === e.id && Math.hypot(...cen(b.p).map((v, i) => v - e.c[i])) < 1.5); if (b) b.style = e.estilo; }
  // casas del Catastro a las que Darío les cambió la forma tirando de sus esquinas
  for (const fm of plano.formas || []) { const b = data.buildings.find(b => b.id === fm.id && Math.hypot(...cen(b.p).map((v, i) => v - fm.c[i])) < 1.5); if (b) { const p = pairs(fm.xy); if (p.length >= 3) b.p = p; } }
  const nuevos = (plano.edificios || []).map((e, i) => ({ p: pairs(e.xy), f: e.f || 1, id: 'plano' + i, style: e.estilo || undefined })).filter(b => b.p.length >= 3);
  data.buildings.push(...nuevos);
  // árboles: fuera de los claros, de las casas nuevas y de las tapias dibujadas
  const lines = [...(plano.lineas || []), ...(plano.setos || []), ...(plano.vallas || [])].map(l => pairs(l.xy)), claros = [...(plano.claros || []), ...(plano.rocas || []).map(r => r.xy)].map(pairs);
  // (3.3.10) por cuadrícula: antes cada árbol miraba todos los claros, casas nuevas y tapias (segundos de carga)
  const polys = new BoxGrid(64); for (const P of claros) if (P.length >= 3) polys.add(P, bbox(P)); for (const b of nuevos) polys.add(b.p, bbox(b.p));
  const segs = new SegGrid(32); for (const P of lines) segs.addLine(P, 1.2);
  const blocked = (x, z) => polys.some(x, z, P => ptInPoly(x, z, P)) || !!segs.near(x, z);
  data.trees = data.trees.filter(([x, z]) => !blocked(x, z));
  // arboledas: se rellenan con encinas cada 5 m, sin pisar casas ni calles
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let rg = null, hg = null; // (solo si hay arboledas)
  const onRoad = (x, z) => { if (!rg) { rg = new SegGrid(32); for (const r of data.roads) rg.addLine(r.p, r.w / 2 + 1.5); } return !!rg.near(x, z); };
  const inHouse = (x, z) => { if (!hg) { hg = new BoxGrid(32); for (const b of data.buildings) hg.add(b.p, bbox(b.p)); } return hg.some(x, z, P => ptInPoly(x, z, P)); };
  for (const xy of plano.arboledas || []) {
    const P = pairs(xy); if (P.length < 3) continue;
    const xs = P.map(p => p[0]), zs = P.map(p => p[1]), SP = 5;
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += SP) for (let z = Math.min(...zs); z <= Math.max(...zs); z += SP) {
      const tx = x + (rnd() - 0.5) * SP * 0.8, tz = z + (rnd() - 0.5) * SP * 0.8;
      if (ptInPoly(tx, tz, P) && !blocked(tx, tz) && !inHouse(tx, tz) && !onRoad(tx, tz)) data.trees.push([tx, tz, 0.9 + rnd() * 0.45]);
    }
  }
}
// Tapias (bajas, de altura pareja) y ruinas (más altas, con el remate desigual) en el formato de buildWalls
export function planoWalls(plano) {
  let seed = 23; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  return (plano.lineas || []).map(l => {
    const P = pairs(l.xy); if (P.length < 2) return null;
    const ruin = l.kind === 'ruin', bloque = l.mat === 'bloque', irr = l.mat === 'irregular', p = densify(P, ruin || irr ? 1 : 2);
    // altura elegida en el plano: baja, media (la de antes) o alta
    const H = ruin ? { baja: 1.4, media: 2.6, alta: 3.8 } : { baja: 0.8, media: 1.3, alta: 2.1 }, h0 = H[l.alto] || H.media;
    const base = h0 * (ruin ? 0.85 + rnd() * 0.3 : 0.92 + rnd() * 0.16);
    // regular: remate recto; irregular: piedra seca amontonada, con el remate desigual
    return { p, hs: p.map(() => ruin ? base * (0.45 + rnd() * 0.65) : irr ? base * (0.72 + rnd() * 0.5) : base), ruin: ruin || irr, mat: bloque ? 'bloque' : 'piedra' };
  }).filter(Boolean);
}

// Rocas naturales (berrocales de granito) en las zonas que Darío dibujó: bolos redondeados medio enterrados
export function buildRocks(plano, terrain, tex, colliders) {
  const zones = plano.rocas || [], group = new THREE.Group(); if (!zones.length) return group;
  let seed = 31; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const list = [];
  for (const z of zones) {
    const P = pairs(z.xy); if (P.length < 3) continue;
    const [r0, r1] = { baja: [0.5, 1.1], media: [0.9, 2.0], alta: [1.6, 3.4] }[z.alto] || [0.9, 2.0];
    const xs = P.map(p => p[0]), zs = P.map(p => p[1]), SP = (r0 + r1) * 0.9;
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += SP) for (let y = Math.min(...zs); y <= Math.max(...zs); y += SP) {
      const tx = x + (rnd() - 0.5) * SP, tz = y + (rnd() - 0.5) * SP;
      if (!ptInPoly(tx, tz, P) || rnd() < 0.15) continue;
      const r = r0 + (r1 - r0) * rnd() ** 1.5; list.push([tx, tz, r]);
      if (rnd() < 0.35) { const a = rnd() * 6.28, rr = r * (0.35 + rnd() * 0.3); list.push([tx + Math.cos(a) * r * 0.9, tz + Math.sin(a) * r * 0.9, rr]); } // piedra pequeña al lado
    }
  }
  // un bolo: icosaedro deformado, aplastado y con caras planas, como el granito erosionado
  // (1.91, rendimiento) por zonas de 200 m: de cerca el bolo detallado y con sombra, más lejos más sencillo, y a más
  // de ~800 m (o más allá de la niebla) no se dibuja; antes iban los 3.400 bolos detallados y con sombra siempre
  const rockGeo = (det) => {
    const geo = new THREE.IcosahedronGeometry(1, det), pa = geo.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i); const n = 0.82 + 0.18 * Math.sin(v.x * 3.1 + v.z * 2.3) * Math.cos(v.y * 2.7 - v.x); v.multiplyScalar(n); pa.setXYZ(i, v.x, v.y * 0.72, v.z); }
    geo.computeVertexNormals(); return geo;
  };
  const geos = [rockGeo(2), rockGeo(1), rockGeo(0)];
  const mat = new THREE.MeshStandardMaterial({ map: tex.granite || tex.stone, color: 0xffffff, roughness: 1, flatShading: true });
  const CELL = 200, byCell = new Map();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
  list.forEach(([x, z, r]) => {
    e.set((rnd() - 0.5) * 0.5, rnd() * 6.28, (rnd() - 0.5) * 0.5); q.setFromEuler(e);
    sc.set(r * (0.9 + rnd() * 0.4), r * (0.7 + rnd() * 0.4), r * (0.9 + rnd() * 0.4));
    p.set(x, terrain.height(x, z) - r * 0.25, z); m.compose(p, q, sc);
    const k = 0.62 + rnd() * 0.22; col.setRGB(k, k, k * (0.97 + rnd() * 0.04)); // gris, cada bolo un poco distinto
    const key = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); let a = byCell.get(key); if (!a) byCell.set(key, a = []); a.push([m.clone(), col.clone()]);
    const cr = r * 0.85, top = r * 0.85 < 1.6 ? terrain.height(x, z) + r * 0.85 : undefined; // las rocas bajas se saltan
    colliders.addSegment(x - cr, z, x + cr, z, 'wall', undefined, top); colliders.addSegment(x, z - cr, x, z + cr, 'wall', undefined, top);
  });
  const cells = [];
  for (const [key, a] of byCell) {
    const [ci, cj] = key.split(',').map(Number), im = new THREE.InstancedMesh(geos[0], mat, a.length); im.receiveShadow = true;
    a.forEach(([mm, cc], i) => { im.setMatrixAt(i, mm); im.setColorAt(i, cc); });
    im.computeBoundingSphere(); im.boundingSphere.radius += 4; group.add(im); cells.push({ x: (ci + 0.5) * CELL, z: (cj + 0.5) * CELL, im });
  }
  let last = null;
  group.userData.update = (pos, far = 2800) => {
    if (last && Math.hypot(pos.x - last.x, pos.z - last.z) < 10 && Math.abs(far - last.far) < 60) return;
    last = { x: pos.x, z: pos.z, far }; const R = Math.min(800, far * 0.45) + 140;
    for (const c of cells) {
      const d = Math.hypot(c.x - pos.x, c.z - pos.z); c.im.visible = d < R;
      const g = geos[d < 260 ? 0 : d < 520 ? 1 : 2]; if (c.im.geometry !== g) c.im.geometry = g;
      c.im.castShadow = d < 240;
    }
  };
  return group;
}
