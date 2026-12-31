// Ferrocarril: la línea de alta velocidad Olmedo–Zamora–Galicia que cruza al norte del pueblo (vía doble con
// balasto, traviesas, carriles y catenaria; el viaducto sobre el embalse de Agavanzal; bocas de túnel) y la vía
// convencional Zamora–A Coruña. Los trenes de alta velocidad pasan cada dos horas (de juego) en cada sentido.
// Datos: public/world/<mapa>/rail.json (tools/build_rail.py).
import { reflejoAuto, reflejo } from './reflejos.js';
import * as THREE from 'three';
import { GeoBuilder, OUT_C, TUN_RECTS, TUN_P, TUN_D } from './world.js';
import { textTex } from './models.js';
import { SegGrid } from './spatial.js';
import { servicio, estado, cuando, pisan, horarioConCruces } from './horario.js';
export const AVE_SANABRIA = [-28714, -9896]; // edificio de la estación Sanabria AV (OSM)

const GAUGE = 1.435, SPEED = 75; // ancho internacional; ~270 km/h
// (3.1.9) el regional de la convencional: 2 coches, hasta 120 km/h, para en cada estación del mapa; 6 composiciones
// van y vuelven sin parar de un extremo a otro (fuera del mapa dan la vuelta), así que pasa uno cada ~9 minutos por sentido
export const REG = { V: 33, A: 0.65, DWELL: 40, TURN: 90, N: 4, CAR: 25.1, LOOP: 4.3 };
// (3.1.11) vía única: entre dos estaciones solo puede haber un tren (cantón); en cada estación hay vía de cruce
// (los que van hacia Zamora entran por ella) y allí esperan al de sentido contrario
const AP_HALF = 170; // (3.3.96) media longitud de un apartadero de cruce (horario.js usa la misma)
const smooth = (x) => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);

// pasos superiores: donde una carretera cruza por puente sobre la vía, se reparte lo que falta hasta 7,6 m de gálibo
// (catenaria) entre bajar la vía (desmonte más hondo, en suave a lo largo de 300 m) y subir el puente (un montecito
// de tierra en cada estribo). Va antes de applyRail; devuelve los montículos y deja en cada puente r.clr los puntos de cruce
// (3.2.42, reportes de Darío) la vía de OSM viene en tramos rectos con quiebros de 4-10° (el tren daba tirones en las
// curvas) y con escalones de altura donde se juntan dos trozos (saltos de 2-4 m en Sarracín). Se suaviza el trazado y la
// rasante no pasa del 2,5 %: donde hay un escalón se hace una rampa centrada en él
export function smoothRail(rail) {
  for (const t of rail?.tracks || []) {
    if (t.hs) continue; // el AVE ya va bien (viaductos ajustados); esto es para el regional
    const P = t.p, N = P.length; if (N < 5) continue;
    for (let it = 0; it < 12; it++) {
      const X = P.map(p => p[0]), Z = P.map(p => p[1]);
      for (let k = 1; k < N - 1; k++) { P[k][0] = (X[k - 1] + 2 * X[k] + X[k + 1]) / 4; P[k][1] = (Z[k - 1] + 2 * Z[k] + Z[k + 1]) / 4; }
    }
    const G = 0.025, L = [0]; for (let k = 1; k < N; k++) L.push(Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
    const lo = P.map(p => p[2]), hi = P.map(p => p[2]);
    for (let k = 1; k < N; k++) { lo[k] = Math.min(lo[k], lo[k - 1] + G * L[k]); hi[k] = Math.max(hi[k], hi[k - 1] - G * L[k]); }
    for (let k = N - 2; k >= 0; k--) { lo[k] = Math.min(lo[k], lo[k + 1] + G * L[k + 1]); hi[k] = Math.max(hi[k], hi[k + 1] - G * L[k + 1]); }
    for (let k = 0; k < N; k++) P[k][2] = (lo[k] + hi[k]) / 2;
  }
}
export const CLEAR = 7.6;
// (3.3.3, reportes de Darío en Mombuey y cerca de Zamora: «un muro en medio de la carretera») donde la vía va en un
// puente corto sobre una carretera pero el perfil del AVE pasa casi a ras de suelo, el tablero era un muro. Ahí la
// carretera pasa por encima en un paso superior (como en los demás cruces): se corta un tramo de 30 m como puente y la
// vía vuelve a ir por tierra (fitRailBridges la baja y levanta los estribos)
// (3.3.62, Darío cerca de Montamarta: «el tren pasa por arriba pero la vía está por debajo») las dos vías del AVE vienen de
// OSM por separado y a veces solo una lleva la marca de puente: una seguía en viaducto sobre la N-630 y la otra se bajaba 10 m
// para pasar por debajo, con el tablero común de las dos flotando encima. Antes de decidir nada, si una vía va en puente, la
// de al lado (a menos de 20 m) también
export function pairBridges(rail) {
  const hs = (rail?.tracks || []).filter(t => t.hs); let n = 0;
  for (const A of hs) for (const B of hs) {
    if (A === B) continue; if (typeof B.f === 'string') B.f = B.f.split('');
    const G = new Map(), C = 40, key = (x, z) => Math.floor(x / C) * 100003 + Math.floor(z / C);
    A.p.forEach((p, k) => { if (A.f[k] !== 'b') return; const q = key(p[0], p[1]); if (!G.has(q)) G.set(q, []); G.get(q).push(k); });
    if (!G.size) continue;
    B.p.forEach((p, k) => { if (B.f[k] === 'b' || B.f[k] === 't') return; let best = -1, bd = 20;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const ka of G.get(key(p[0] + a * C, p[1] + b * C)) || []) { const d = Math.hypot(A.p[ka][0] - p[0], A.p[ka][1] - p[1]); if (d < bd) { bd = d; best = ka; } }
      if (best >= 0) { B.f[k] = 'b'; n++; } });
  }
  return n;
}
export function railUnderpasses(rail, roadLists, terrain, liftOnly = false) {
  if (!rail?.tracks?.length) return 0;
  const SKIP = { path: 1, footway: 1, cycleway: 1, steps: 1, pedestrian: 1, bridleway: 1 }; let n = 0;
  // (3.3.62) en un cruce casi paralelo (la N-630 bajo la vía, a 20°) la carretera va decenas de metros junto a la vía: el
  // puente se alarga lo que dure eso, para que el terraplén de la vía no caiga encima de la calzada
  const extendB = (t, k, v, r, sinA) => { const Q = t.p, ext = Math.min(150, ((r.w || 6) / 2 + 14 + 46) / Math.max(0.1, sinA)); // 46: la explanada de la vía en la malla de 40 m (applyRail) también if (typeof t.f === 'string') t.f = t.f.split('');
    const ac = Math.hypot(Q[k + 1][0] - Q[k][0], Q[k + 1][1] - Q[k][1]) * v; let a = 0;
    for (let q = k; q >= 0 && ac - a <= ext; q--) { if (t.f[q] === 'n') t.f[q] = 'b'; if (q) a -= Math.hypot(Q[q][0] - Q[q - 1][0], Q[q][1] - Q[q - 1][1]); }
    a = 0; for (let q = k + 1; q < Q.length; q++) { a += Math.hypot(Q[q][0] - Q[q - 1][0], Q[q][1] - Q[q - 1][1]); if (a - ac > ext) break; if (t.f[q] === 'n') t.f[q] = 'b'; } };
  // rejilla de 100 m con los tramos de puente de la vía (con el mapa grande son ~500.000 tramos de carretera)
  const GC = 100, grid = new Map(), gk = (i, j) => i * 100003 + j;
  for (const t of rail.tracks) for (let k = 0; k < t.p.length - 1; k++) {
    if (t.f[k] !== 'b' && t.f[k + 1] !== 'b') continue;
    const c = t.p[k], d = t.p[k + 1];
    for (let i = Math.floor(Math.min(c[0], d[0]) / GC); i <= Math.floor(Math.max(c[0], d[0]) / GC); i++) for (let j = Math.floor(Math.min(c[1], d[1]) / GC); j <= Math.floor(Math.max(c[1], d[1]) / GC); j++) {
      const key = gk(i, j); let l = grid.get(key); if (!l) grid.set(key, l = []); l.push([t, k]); }
  }
  if (!grid.size) return 0;
  for (const roads of roadLists) for (let ri = 0; ri < roads.length; ri++) {
    const r = roads[ri]; if (r.bridge || r.tunnel || SKIP[r.k] || r.p.length < 2) continue;
    const P = r.p; let cut = null;
    for (let i = 0; i < P.length - 1 && !cut; i++) {
      const a = P[i], b = P[i + 1], rx = b[0] - a[0], rz = b[1] - a[1];
      const cand = new Set();
      for (let gi = Math.floor(Math.min(a[0], b[0]) / GC); gi <= Math.floor(Math.max(a[0], b[0]) / GC); gi++) for (let gj = Math.floor(Math.min(a[1], b[1]) / GC); gj <= Math.floor(Math.max(a[1], b[1]) / GC); gj++) for (const e of grid.get(gk(gi, gj)) || []) cand.add(e);
      for (const [t, k] of cand) { const Q = t.p; {
        if (t.f[k] !== 'b' && t.f[k + 1] !== 'b') continue;
        const c = Q[k], d = Q[k + 1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx; if (Math.abs(den) < 1e-9) continue;
        const u = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, v = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
        if (u < 0 || u > 1 || v < 0 || v > 1) continue;
        const x = a[0] + rx * u, z = a[1] + rz * u, ry = c[2] + (d[2] - c[2]) * v;
        const g0 = terrain.ground(x, z), clr0 = ry - 3.2 - g0;
        // el terraplén de la vía (applyRail: explanada de 7 m y talud 0,6 a cada lado de lo que va por tierra) también sube
        // la carretera si el puente acaba cerca: se cuenta para ver si de verdad queda hueco
        let k0 = k, k1 = k + 1; while (k0 > 0 && t.f[k0] === 'b') k0--; while (k1 < Q.length - 1 && t.f[k1] === 'b') k1++;
        const dist = (q) => Math.hypot(Q[q][0] - x, Q[q][1] - z), dn = Math.min(t.f[k0] === 'b' ? 1e9 : dist(k0), t.f[k1] === 'b' ? 1e9 : dist(k1));
        const est = Math.max(g0, ry - 0.9 - Math.max(0, dn - 7 - 40) * 0.6); // 40: lo que reparte la malla de fuera (celdas de 40 m)
        const sinA = Math.abs(den) / ((Math.hypot(rx, rz) || 1e-9) * (Math.hypot(sx, sz) || 1e-9));
        if (ry - 3.2 - est > 4.5) { (r.railUnder = r.railUnder || []).push([x, z, ry, sinA]);
          // (3.3.62) en un cruce casi paralelo (la N-630 bajo la vía, a 20°) la carretera va decenas de metros junto a la vía:
          // el puente se alarga lo que dure eso, para que el terraplén de la vía no caiga encima de la calzada
          extendB(t, k, v, r, sinA);
          continue; } // hay hueco de verdad: se queda el puente de la vía (la carretera pasa por debajo con gálibo: levelRoads)
        let len = 0; for (let q = k0; q < k1; q++) len += Math.hypot(Q[q + 1][0] - Q[q][0], Q[q + 1][1] - Q[q][1]);
        if (len > 80 || clr0 > 4.5) { // viaducto: se alarga hasta 60 m a cada lado de la carretera (que el terraplén no la suba)
          if (typeof t.f === 'string') t.f = t.f.split('');
          for (let q = Math.max(0, k - 6); q <= Math.min(Q.length - 1, k + 7); q++) if (t.f[q] === 'n') t.f[q] = 'b';
          extendB(t, k, v, r, sinA);
          if (clr0 < 4.5) (t.lifts = t.lifts || []).push([k, v, 4.6 - clr0]); // y si el perfil va bajo, se sube la vía en ese tramo
          (r.railUnder = r.railUnder || []).push([x, z, ry + Math.max(0, 4.6 - clr0), sinA]); continue; }
        if (liftOnly) { (t.lifts = t.lifts || []).push([k, v, 4.6 - clr0]); continue; } // 2.ª pasada (tras bajar la vía en los pasos superiores): solo se sube
        if (typeof t.f === 'string') t.f = t.f.split(''); // viene como texto de rail.json
        for (let q = k0; q <= k1; q++) if (t.f[q] === 'b') t.f[q] = 'n';
        if (!cut) cut = { i, u };
      } }
    }
    if (!cut) continue;
    // la carretera se parte en tres: antes, el puente (30 m centrado en el cruce) y después
    const acc = [0]; for (let i = 1; i < P.length; i++) acc.push(acc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const tot = acc[P.length - 1], sc = acc[cut.i] + (acc[cut.i + 1] - acc[cut.i]) * cut.u;
    const s0 = Math.max(0, sc - 15), s1 = Math.min(tot, sc + 15); if (s1 - s0 < 12) continue;
    const at = (s) => { let i = 0; while (i < P.length - 2 && acc[i + 1] < s) i++; const f = (s - acc[i]) / Math.max(1e-9, acc[i + 1] - acc[i]); return [P[i][0] + (P[i + 1][0] - P[i][0]) * f, P[i][1] + (P[i + 1][1] - P[i][1]) * f]; };
    const A = at(s0), B = at(s1), mid = P.filter((_, i) => acc[i] > s0 + 0.5 && acc[i] < s1 - 0.5);
    const before = P.filter((_, i) => acc[i] < s0 - 0.5), after = P.filter((_, i) => acc[i] > s1 + 0.5);
    const parts = [];
    if (s0 > 0.5) parts.push({ ...r, p: [...before, A] });
    parts.push({ ...r, p: [A, ...mid, B], bridge: true, railOver: true });
    if (s1 < tot - 0.5) parts.push({ ...r, p: [B, ...after] });
    roads.splice(ri, 1, ...parts); ri += parts.length - 1; n++;
  }
  for (const t of rail.tracks) if (t.lifts) {
    const Q = t.p, acc = [0]; for (let k = 1; k < Q.length; k++) acc.push(acc[k - 1] + Math.hypot(Q[k][0] - Q[k - 1][0], Q[k][1] - Q[k - 1][1]));
    const L = t.lifts.map(([k, v, up]) => [acc[k] + (acc[k + 1] - acc[k]) * v, up]);
    for (let k = 0; k < Q.length; k++) { let d = 0; for (const [ac, up] of L) { const x = Math.abs(acc[k] - ac); if (x < 300) d = Math.max(d, up * 0.5 * (1 + Math.cos(Math.PI * x / 300))); } Q[k][2] += d; }
    delete t.lifts;
  }
  return n;
}
export function fitRailBridges(rail, roads, terrain) {
  const mounds = []; if (!rail?.tracks?.length) return mounds;
  for (const t of rail.tracks) { t.acc = [0]; for (let k = 1; k < t.p.length; k++) t.acc.push(t.acc[k - 1] + Math.hypot(t.p[k][0] - t.p[k - 1][0], t.p[k][1] - t.p[k - 1][1])); t.drops = []; }
  for (const r of roads) {
    if (!r.bridge || r.p.length < 2) continue;
    const P = r.p; let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    if (L < 3) continue;
    const ha = terrain.ground(P[0][0], P[0][1]), hb = terrain.ground(P[P.length - 1][0], P[P.length - 1][1]);
    const hits = []; let s0 = 0;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (const t of rail.tracks) for (let k = 0; k < t.p.length - 1; k++) {
        if (t.f[k] !== 'n' || t.f[k + 1] !== 'n') continue;
        const c = t.p[k], d = t.p[k + 1], rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx; if (Math.abs(den) < 1e-9) continue;
        const u = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, v = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den;
        if (u < 0 || u > 1 || v < 0 || v > 1) continue;
        const x = a[0] + rx * u, z = a[1] + rz * u, sb = s0 + u * l, deck = Math.max(ha + (hb - ha) * sb / L, terrain.ground(x, z)) + 0.1;
        hits.push({ t, ac: t.acc[k] + (t.acc[k + 1] - t.acc[k]) * v, x, z, ry: c[2] + (d[2] - c[2]) * v, deck, sin: Math.abs(den) / ((l || 1e-9) * (Math.hypot(sx, sz) || 1e-9)) });
      }
      s0 += l;
    }
    if (!hits.length) continue;
    let lift = 0;
    for (const h of hits) {
      const def = h.ry + CLEAR - h.deck; if (def <= 0) continue;
      let drop = Math.min(def * 0.55, 5), up = def - drop; if (up > 4) { drop = Math.min(8, def - 4); up = def - drop; }
      h.t.drops.push([h.ac, drop]); h.ry -= drop; lift = Math.max(lift, up);
    }
    r.clr = hits.map(h => [h.x, h.z, h.ry + CLEAR]);
    r.railSin = hits.map(h => h.sin); // (3.2.42) seno del ángulo de cruce: en diagonal el hueco sobre la vía tiene que ser más largo
    if (lift > 0.2) { const R = Math.max(25, lift / 0.12); mounds.push([P[0][0], P[0][1], ha + lift, lift, R], [P[P.length - 1][0], P[P.length - 1][1], hb + lift, lift, R]); }
  }
  for (const t of rail.tracks) if (t.drops.length) for (let k = 0; k < t.p.length; k++) {
    let d = 0; for (const [ac, dr] of t.drops) { const x = Math.abs(t.acc[k] - ac); if (x < 300) d = Math.max(d, dr * 0.5 * (1 + Math.cos(Math.PI * x / 300))); }
    t.p[k][2] -= d;
  }
  return mounds;
}

// ---------- (3.3.15, Darío: «que los túneles sean agujeros de verdad, cilindros huecos metidos en la montaña») ----------
// bóveda de herradura (radio 4,3 m, arranque a 2,6 m sobre el carril, solera a -0,8) en todo el túnel; en las bocas de los
// túneles largos, muro de hormigón con su embocadura y un parche de relieve de 2 m (trinchera delante y monte encima) que
// sustituye a la rejilla de 40 m, que no da para una boca: antes el monte tapaba la entrada y se pintaba un fondo negro
const BORE_R = 4.3, BORE_C = 2.6, BORE_F = -0.8, BORE_T = 0.7, HEAD_H = 10.5, LONG_T = 60, PATCH_CELL = 2;
export function tunnelRuns(t) {
  const runs = [], f = t.f; for (let k = 0; k < f.length; k++) if (f[k] === 't') { let j = k; while (j + 1 < f.length && f[j + 1] === 't') j++; runs.push([k, j]); k = j; }
  return runs;
}
// (3.3.16) vía doble en un solo túnel: las dos vías del AVE van a 4,5-7 m dentro del mismo tubo. Para cada punto de túnel,
// el desplazamiento a la otra vía (si está a menos de 12 m); la de índice menor dibuja un tubo ancho para las dos
export function tunnelPairs(rail) {
  if (rail._tp) return rail._tp;
  const T = rail.tracks, H = new Map(), C = 12, key = (x, z) => Math.floor(x / C) * 100003 + Math.floor(z / C);
  const nrmOf = (P, k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; };
  const hasT = T.map(t => t.f.includes('t'));
  T.forEach((t, ti) => { if (hasT[ti]) t.p.forEach((q, k) => { const kk = key(q[0], q[1]); if (!H.has(kk)) H.set(kk, []); H.get(kk).push(ti, k); }); });
  const res = T.map(t => ({ off: new Float32Array(t.p.length).fill(NaN), sec: new Uint8Array(t.p.length) }));
  T.forEach((t, ti) => t.p.forEach((q, k) => {
    if (t.f[k] !== 't') return;
    let bd = 12, bt = -1, bq = null; const i0 = Math.floor(q[0] / C), j0 = Math.floor(q[1] / C);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const l = H.get(i * 100003 + j); if (l) for (let m = 0; m < l.length; m += 2) { if (l[m] === ti) continue; const r = T[l[m]].p[l[m + 1]], d = Math.hypot(r[0] - q[0], r[1] - q[1]); if (d < bd) { bd = d; bt = l[m]; bq = r; } } }
    if (bt < 0) return;
    const n = nrmOf(t.p, k); res[ti].off[k] = (bq[0] - q[0]) * n[0] + (bq[1] - q[1]) * n[1]; res[ti].sec[k] = bt < ti ? 1 : 0;
  }));
  Object.defineProperty(rail, '_tp', { value: res, enumerable: false }); return res;
}
// ancho del tubo en un punto: centro (desplazado hacia la otra vía) y semiancho
const boreAt = (tp, k) => { const s = tp?.off[k]; return Number.isFinite(s) && !tp.sec[k] ? [s / 2, BORE_R + Math.abs(s) / 2] : [0, BORE_R]; };
const boreTop = (w) => BORE_C + BORE_R + (w - BORE_R) * 0.45 + BORE_T;
const boreProf = (w, grow = 0) => { const R = w + grow, Rv = BORE_R + (w - BORE_R) * 0.45 + grow, out = [[-R, BORE_F], [-R, BORE_C]];
  for (let i = 1; i < 14; i++) { const a = Math.PI - Math.PI * i / 14; out.push([Math.cos(a) * R, BORE_C + Math.sin(a) * Rv]); } out.push([R, BORE_C], [R, BORE_F]); return out; };
export function railPortals(rail) {
  const out = [], TP = tunnelPairs(rail);
  for (const [ti, t] of (rail?.tracks || []).entries()) {
    const P = t.p, N = P.length, acc = [0], tp = TP[ti]; for (let k = 1; k < N; k++) acc.push(acc[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
    for (const [k0, k1] of tunnelRuns(t)) {
      const len = acc[k1] - acc[k0]; if (len < LONG_T) continue;
      for (const [k, sg] of [[k0, 1], [k1, -1]]) {
        if (k - sg < 0 || k - sg >= N || tp.sec[k]) continue; // la vía empieza ya dentro (borde del mapa), o la boca es de la otra vía
        const a = P[Math.max(0, k - 1)], b = P[Math.min(N - 1, k + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, dx = sg * tx, dz = sg * tz;
        const kin = Math.max(0, Math.min(N - 1, k + sg * 3)), g = (P[kin][2] - P[k][2]) / (Math.abs(acc[kin] - acc[k]) || 1), [off, w] = boreAt(tp, k);
        out.push({ ti, k, sg, x: P[k][0] - tz * off, z: P[k][1] + tx * off, y: P[k][2], dx, dz, nx: -dz, nz: dx, g, len, w, hw: w + 3.3, headH: Math.max(HEAD_H, BORE_C + BORE_R + (w - BORE_R) * 0.45 + BORE_T + 2.6) }); // ls: la normal de la vía es (nx, nz) * ls
      }
    }
  }
  return out;
}
const portalLocal = (p, x, z) => [(x - p.x) * p.dx + (z - p.z) * p.dz, (x - p.x) * p.nx + (z - p.z) * p.nz];
// rectángulos de los parches (los de bocas juntas, como las dos del AVE, se unen) con el relieve natural de antes de la vía
function portalPatches(rail, terrain) {
  const portals = rail.portals, boxes = portals.map(p => {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const a of [-75, Math.min(45, p.len * 0.5)]) for (const l of [-46 - p.w, 46 + p.w]) { const x = p.x + p.dx * a + p.nx * l, z = p.z + p.dz * a + p.nz * l; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return { x0, x1, z0, z1, ps: [p] };
  });
  for (let merged = true; merged;) { merged = false;
    for (let i = 0; i < boxes.length && !merged; i++) for (let j = i + 1; j < boxes.length; j++) { const A = boxes[i], B = boxes[j];
      if (A.x0 < B.x1 && B.x0 < A.x1 && A.z0 < B.z1 && B.z0 < A.z1) { A.x0 = Math.min(A.x0, B.x0); A.x1 = Math.max(A.x1, B.x1); A.z0 = Math.min(A.z0, B.z0); A.z1 = Math.max(A.z1, B.z1); A.ps.push(...B.ps); boxes.splice(j, 1); merged = true; break; } } }
  return boxes.map(b => {
    const c = PATCH_CELL, x0 = Math.floor(b.x0 / c) * c, z0 = Math.floor(b.z0 / c) * c, nx = Math.ceil((b.x1 - x0) / c) + 1, nz = Math.ceil((b.z1 - z0) / c) + 1;
    const hn = new Float32Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) hn[j * nx + i] = terrain.meshGround(x0 + i * c, z0 + j * c);
    return { x0, z0, x1: x0 + (nx - 1) * c, z1: z0 + (nz - 1) * c, nx, nz, cell: c, hn, ps: b.ps };
  });
}
// relieve final del parche: monte por encima de la bóveda en la boca, trinchera delante y, en el borde, la rejilla de siempre
function finishPatch(f, terrain) {
  const { nx, nz, cell, hn, ps } = f, h = new Float32Array(nx * nz), B = 16;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = f.x0 + i * cell, z = f.z0 + j * cell, Hn = hn[j * nx + i]; let F = Hn;
    for (const p of ps) { // monte encima de la boca (si allí el terreno era bajo, se rellena como un falso túnel)
      const [a, l] = portalLocal(p, x, z), Lc = Math.min(45, p.len * 0.5); if (a < -0.01 || a > p.len) continue;
      const want = p.y + p.g * a + p.headH - 0.3 - Math.max(0, Math.abs(l) - p.hw) * 0.8, w = 1 - smooth((a - (Lc - 18)) / 18);
      if (want > F) F = F + (want - F) * w;
      F = Math.max(F, p.y + p.g * a + boreTop(p.w) + 2 - Math.max(0, Math.abs(l) - p.w - 6)); // y nunca menos de 2 m de tierra sobre la bóveda
    }
    for (const p of ps) { // trinchera hasta el muro: solera a 0,9 m bajo el carril, 5,5 m a cada lado, y taludes de roca
      const [a, l] = portalLocal(p, x, z); if (a >= 0 || a < -80 || Math.abs(l) > 60) continue;
      const y = p.y + p.g * a - 0.9, d = Math.max(0, Math.abs(l) - p.w - 1.2);
      if (Hn > y) F = Math.min(F, y + d * 1.4); else F = Math.max(Math.min(F, y + d * 1.4), y - d * 0.6);
    }
    const e = Math.min(i, j, nx - 1 - i, nz - 1 - j) * cell, w = smooth(e / B);
    h[j * nx + i] = w < 1 ? terrain.meshGround(x, z) * (1 - w) + F * w : F;
  }
  f.h = h; delete f.hn;
}

// el terreno se acomoda a la vía: explanada de 14 m a la altura del balasto y taludes de desmonte y terraplén
export function applyRail(terrain, rail, mounds = []) {
  if (!rail?.tracks?.length) return;
  rail.portals = railPortals(rail); rail.patches = terrain.o && rail.portals.length ? portalPatches(rail, terrain) : [];
  // (3.3.16) la explanada no se come el monte de encima de las bocas: nada más allá del plano del muro
  const beyond = (x, z, near) => { for (const p of near) { const [a, l] = portalLocal(p, x, z); if (a > 0 && a < p.len - 5 && Math.abs(l) < 120) return true; } return false; };
  const grids = [{ h: terrain.h, n: terrain.n, cell: terrain.cell, ox: terrain.ox, oz: terrain.oz, inner: true }];
  if (terrain.o) grids.push({ h: terrain.o.h, n: terrain.o.n, nz: terrain.o.nz, cell: terrain.o.cell, ox: terrain.o.ox, oz: terrain.o.oz });
  // (3.1.13) los trozos de la malla lejana que tocan la vía (con su explanada y taludes) se dibujan con todos los puntos
  if (terrain.o) { const o = terrain.o, R = 7 + o.cell * 1.15 + 4.5 + 30, set = terrain.railChunks = new Set();
    for (const t of rail.tracks) for (const [x, z] of t.p) for (const dx of [-R, 0, R]) for (const dz of [-R, 0, R]) {
      const i = Math.floor((x + dx - o.ox) / o.cell), j = Math.floor((z + dz - o.oz) / o.cell); if (i < 0 || j < 0 || i >= o.n - 1 || j >= o.nz - 1) continue;
      set.add((i - i % OUT_C) * 100003 + (j - j % OUT_C)); } }
  for (const G of grids) {
    const best = new Map(), core0 = 7 + (G.inner ? 0 : G.cell * 1.15);
    for (const t of rail.tracks) {
      const P = t.p; let acc = 0;
      for (let k = 0; k < P.length - 1; k++) {
        const segL = Math.hypot(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]); acc += segL;
        if (t.f[k] !== 'n' || t.f[k + 1] !== 'n') continue;
        const nearP = rail.portals.filter(p => Math.hypot(p.x - P[k][0], p.z - P[k][1]) < 260);
        const core = core0 + (t.stations?.some(st => Math.abs(st.s - acc) < 140) || (t.stations && horarioConCruces(t).loops.some(x => Math.abs(x - acc) < AP_HALF + 25)) ? 4.5 : 0), R = core + 30; // (3.1.11) en las estaciones, explanada para la vía de cruce y su andén
        const [ax, az, ay] = P[k], [bx, bz, by] = P[k + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        const i0 = Math.floor((Math.min(ax, bx) - R - G.ox) / G.cell), i1 = Math.ceil((Math.max(ax, bx) + R - G.ox) / G.cell);
        const j0 = Math.floor((Math.min(az, bz) - R - G.oz) / G.cell), j1 = Math.ceil((Math.max(az, bz) + R - G.oz) / G.cell);
        for (let j = Math.max(0, j0); j <= Math.min((G.nz || G.n) - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(G.n - 1, i1); i++) {
          const x = G.ox + i * G.cell, z = G.oz + j * G.cell, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
          if (nearP.length && beyond(x, z, nearP)) continue;
          const d = Math.hypot(x - ax - dx * u, z - az - dz * u), key = j * G.n + i, b = best.get(key);
          if (!b || d - core < b[0] - b[2]) best.set(key, [d, ay + (by - ay) * u - 0.9, core]);
        }
      }
    }
    // (3.3.16) encima de los túneles largos, al menos 2 m de tierra sobre la bóveda (la rejilla de 40 m se metía en el tubo)
    const TP = tunnelPairs(rail);
    for (const [ti, t] of rail.tracks.entries()) for (const [k0, k1] of tunnelRuns(t)) {
      const P = t.p; let len = 0; for (let k = k0; k < k1; k++) len += Math.hypot(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]); if (len < LONG_T) continue;
      for (let k = k0; k < k1; k++) {
        if (TP[ti].sec[k] && TP[ti].sec[k + 1]) continue;
        const [off, w] = boreAt(TP[ti], k), [ax, az, ay] = P[k], [bx, bz, by] = P[k + 1], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
        const cx = ax + nx * off, cz = az + nz * off, core = w + 6 + G.cell * 1.15, R = core + 25, top = boreTop(w) + 2;
        const i0 = Math.floor((Math.min(cx, bx + nx * off) - R - G.ox) / G.cell), i1 = Math.ceil((Math.max(cx, bx + nx * off) + R - G.ox) / G.cell);
        const j0 = Math.floor((Math.min(cz, bz + nz * off) - R - G.oz) / G.cell), j1 = Math.ceil((Math.max(cz, bz + nz * off) + R - G.oz) / G.cell);
        for (let j = Math.max(0, j0); j <= Math.min((G.nz || G.n) - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(G.n - 1, i1); i++) {
          const x = G.ox + i * G.cell, z = G.oz + j * G.cell, u = ((x - cx) * dx + (z - cz) * dz) / (L * L); if (u < 0 || u > 1) continue;
          const d = Math.abs((x - cx) * nx + (z - cz) * nz), key = j * G.n + i, want = ay + (by - ay) * u + top - Math.max(0, d - core);
          if (G.h[key] < want) G.h[key] = want; best.delete(key);
        }
      }
    }
    for (const [key, [d, y, core]] of best) {
      const h = G.h[key];
      if (d < core) G.h[key] = y;
      else if (h > y) G.h[key] = Math.min(h, y + (d - core) * 1.0);   // desmonte
      else G.h[key] = Math.max(h, y - (d - core) * 0.6);              // terraplén
    }
    // montecitos de los estribos de los pasos superiores (fuera de la explanada de la vía)
    for (const [mx, mz, top, lift, R0] of mounds) {
      const R = Math.max(R0, G.cell * 1.2);
      const i0 = Math.max(0, Math.floor((mx - R - G.ox) / G.cell)), i1 = Math.min(G.n - 1, Math.ceil((mx + R - G.ox) / G.cell));
      const j0 = Math.max(0, Math.floor((mz - R - G.oz) / G.cell)), j1 = Math.min((G.nz || G.n) - 1, Math.ceil((mz + R - G.oz) / G.cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const key = j * G.n + i, d = Math.hypot(G.ox + i * G.cell - mx, G.oz + j * G.cell - mz); if (d > R) continue;
        const b = best.get(key); if (b && b[0] < b[2] + G.cell) continue; // que la malla interpolada no tape la vía
        const k = d / R; G.h[key] = Math.max(G.h[key], top - lift * k * k * (3 - 2 * k));
      }
    }
  }
  for (const f of rail.patches) finishPatch(f, terrain);
  for (const f of rail.patches) terrain.addPatch(f);
}

// hormigón de encofrado de tablas para los muros de las bocas
function formworkTex() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#aaa59b'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) { const v = 150 + Math.random() * 40 | 0; g.fillStyle = `rgba(${v},${v - 3},${v - 9},0.5)`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  for (let y = 0; y < 256; y += 32) { g.fillStyle = 'rgba(70,66,60,0.28)'; g.fillRect(0, y, 256, 2); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, y + 2, 256, 2); } // juntas de las tablas
  for (let i = 0; i < 14; i++) { const x = Math.random() * 256, y = Math.random() * 200, gr = g.createLinearGradient(x, y, x, y + 60); gr.addColorStop(0, 'rgba(60,58,52,0.18)'); gr.addColorStop(1, 'rgba(60,58,52,0)'); g.fillStyle = gr; g.fillRect(x, y, 6 + Math.random() * 10, 60); } // churretes
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function ballastTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#7d776f'; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 2600; i++) { const v = 90 + Math.random() * 90 | 0; g.fillStyle = `rgb(${v},${v - 4},${v - 10})`; g.fillRect(Math.random() * 128, Math.random() * 256, 2, 2); }
  for (const y of [40, 168]) { g.fillStyle = '#b9b4aa'; g.fillRect(14, y, 100, 30); g.fillStyle = '#9d988f'; g.fillRect(14, y + 24, 100, 6); } // traviesas de hormigón cada 0,6 m
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class Rail {
  constructor(rail, { terrain, colliders, scene, roads = [], terrainMat = null }) {
    this.group = new THREE.Group(); this.tracks = []; this.trains = []; this.terrain = terrain;
    if (!rail?.tracks?.length) return;
    this.colliders = colliders; this.tpairs = tunnelPairs(rail); this.bores = []; this.portalB = new GeoBuilder(); this.lampB = new GeoBuilder(); this.portals = rail.portals || [];
    const conc = new GeoBuilder(), dark = new GeoBuilder(), tube = new GeoBuilder(); // tube: dentro del túnel (se oscurece hacia el fondo)
    // (3.1.9) la vía en trozos de 1,5 km, cada uno con su esfera: lo lejano no se dibuja (el mundo de 22 km tiene ~90 km de vía)
    const chunks = new Map(), chunkOf = (ti, a) => { const key = ti + '_' + Math.floor(a / 1500); let c = chunks.get(key); if (!c) chunks.set(key, c = { bal: new GeoBuilder(), steel: new GeoBuilder() }); return c; };
    let bal, steel;
    for (const [ti, t] of rail.tracks.entries()) {
      const P = t.p, N = P.length, acc = [0];
      for (let k = 1; k < N; k++) acc.push(acc[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
      const nrm = P.map((_, k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(N - 1, k + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; });
      const T = { ...t, acc, nrm, len: acc[N - 1] }; this.tracks.push(T);
      const at = (k, o, dy = 0) => [P[k][0] + nrm[k][0] * o, P[k][2] + dy, P[k][1] + nrm[k][1] * o];
      // (3.2.42, reporte de Darío: «bocas ciegas») los primeros 30 m del túnel se ven desde la boca: vía y bóveda que se
      // van oscureciendo; más adentro no se dibuja
      const TIN = 30, portals = []; for (let k = 1; k < N; k++) if ((t.f[k] === 't') !== (t.f[k - 1] === 't')) portals.push(acc[t.f[k] === 't' ? k : k - 1]);
      const din = (k) => t.f[k] !== 't' ? 0 : Math.min(Infinity, ...portals.map(a => Math.abs(acc[k] - a)));
      const longAt = new Uint8Array(N); for (const [k0, k1] of tunnelRuns(t)) if (acc[k1] - acc[k0] >= LONG_T) { longAt.fill(1, k0, k1 + 1); this.buildBore(T, ti, k0, k1, colliders); }
      for (let k = 0; k < N - 1; k++) {
        if (t.f[k] === 't' && t.f[k + 1] === 't' && !longAt[k]) { // túneles cortos (pasos bajo una calle): como antes
          const d0 = din(k), d1 = din(k + 1); if (Math.min(d0, d1) > TIN) continue;
          const sh = (d) => { const v = Math.max(0.04, 1 - d / TIN); return [v, v, v * 0.97]; };
          const wq = (o0, y0, o1, y1) => { const A = at(k, o0, y0), B = at(k, o1, y1), C = at(k + 1, o1, y1), D = at(k + 1, o0, y0), o = tube.pos.length / 3;
            tube.pos.push(...A, ...B, ...C, ...D); tube.uv.push(0, 0, 1, 0, 1, 1, 0, 1); tube.col.push(...sh(d0), ...sh(d0), ...sh(d1), ...sh(d1)); tube.idx.push(o, o + 1, o + 2, o, o + 2, o + 3); };
          wq(-3.2, -0.8, -3.2, 5.6); wq(-3.2, 5.6, -1.6, 7.2); wq(-1.6, 7.2, 1.6, 7.2); wq(1.6, 7.2, 3.2, 5.6); wq(3.2, 5.6, 3.2, -0.8); // hastiales y bóveda
          if (d0 <= TIN && d1 > TIN) { const q = (o0, o1, y0, y1) => { const a = at(k + 1, o0, y0), b = at(k + 1, o1, y0); dark.quad(a, b, [b[0], P[k + 1][2] + y1, b[2]], [a[0], P[k + 1][2] + y1, a[2]], [0, 0], [1, 0], [1, 1], [0, 1]); }; q(-3.2, 3.2, -0.8, 7.2); } // fondo negro
        }
        ({ bal, steel } = chunkOf(ti, acc[k]));
        { const inT = t.f[k] === 't' && t.f[k + 1] === 't', v = inT ? 0.06 + 0.75 * Math.pow(Math.max(0, 1 - Math.min(din(k), din(k + 1)) / 45), 1.8) : 1; bal.tint = steel.tint = [v, v, v]; } // (3.3.16) dentro del túnel, a oscuras
        if (t.f[k] === 'n' || t.f[k + 1] === 'n') terrain.addDeck?.(P[k][0], P[k][1], P[k + 1][0], P[k + 1][1], P[k][2] - 0.22, P[k + 1][2] - 0.22, 2.2); // se pisa el balasto, no el suelo de debajo
        const v0 = acc[k] / 1.2, v1 = acc[k + 1] / 1.2;
        // balasto: plataforma de 3,4 m y sus caídas
        bal.quad(at(k, 1.7, -0.22), at(k, -1.7, -0.22), at(k + 1, -1.7, -0.22), at(k + 1, 1.7, -0.22), [1, v0], [0, v0], [0, v1], [1, v1]);
        for (const s of [1, -1]) {
          const A = at(k, 1.7 * s, -0.22), B = at(k + 1, 1.7 * s, -0.22), C = at(k + 1, 2.7 * s, -0.75), D = at(k, 2.7 * s, -0.75);
          if (s > 0) bal.quad(D, A, B, C, [0, v0], [0.1, v0], [0.1, v1], [0, v1]); else bal.quad(A, D, C, B, [0.1, v0], [0, v0], [0, v1], [0.1, v1]);
        }
        // carriles: cabeza y alma
        for (const r of [GAUGE / 2, -GAUGE / 2]) {
          steel.quad(at(k, r + 0.036, 0), at(k, r - 0.036, 0), at(k + 1, r - 0.036, 0), at(k + 1, r + 0.036, 0), [0, 0], [1, 0], [1, 1], [0, 1]);
          steel.quad(at(k, r + 0.036, -0.17), at(k, r + 0.036, 0), at(k + 1, r + 0.036, 0), at(k + 1, r + 0.036, -0.17), [0, 0], [1, 0], [1, 1], [0, 1]);
          steel.quad(at(k, r - 0.036, 0), at(k, r - 0.036, -0.17), at(k + 1, r - 0.036, -0.17), at(k + 1, r - 0.036, 0), [0, 0], [1, 0], [1, 1], [0, 1]);
        }
      }
      // bocas de túnel
      for (let k = 1; k < N; k++) if ((t.f[k] === 't') !== (t.f[k - 1] === 't') && !longAt[t.f[k] === 't' ? k : k - 1]) {
        const kk = t.f[k] === 't' ? k : k - 1, n = nrm[kk], y = P[kk][2] - 0.8, x = P[kk][0], z = P[kk][1];
        const q = (o0, o1, y0, y1, B) => { const a = [x + n[0] * o0, y + y0, z + n[1] * o0], b = [x + n[0] * o1, y + y0, z + n[1] * o1]; B.quad(a, b, [b[0], y + y1, b[2]], [a[0], y + y1, a[2]], [0, 0], [1, 0], [1, 1], [0, 1]); };
        q(-4.5, -3.2, 0, 8.5, conc); q(3.2, 4.5, 0, 8.5, conc); q(-4.5, 4.5, 7.2, 9, conc); q(-8, -4.5, 0, 9, conc); q(4.5, 8, 0, 9, conc); // marco y muros de la boca (dentro, la bóveda)
      }
    }
    // viaductos y puentes: un tablero para las dos vías, con pretiles y pilas hasta el fondo
    // (3.3.43, Darío cerca de Robledo: «esta vía está flotando») también el regional y el enlace: sus puentes y viaductos
    // (como el de 300 m y 40 m de alto junto a Robledo) no tenían ni tablero ni pilas
    const hs = this.tracks.filter(t => t.hs);
    const viaduct = (A, B) => {
      const P = A.p, N = P.length;
      // pilas cada ~50 m, pero no en medio de un camino o carretera: se corren unos metros por el tablero
      const near = new SegGrid(64); for (const r of roads) near.addLine(r.p, (r.w || 4) / 2 + 6); // (3.3.10) por cuadrícula (antes, todas las calles por cada pila: ~2 s)
      const onRoad = (k) => !!near.near(P[k][0], P[k][1]);
      const pierAt = new Set();
      for (let k = 0; k < N - 1; k++) if (Math.floor(A.acc[k + 1] / 50) > Math.floor(A.acc[k] / 50)) {
        for (const dk of [0, 1, -1, 2, -2, 3, -3]) { const kk = k + dk; if (kk >= 0 && kk < N - 1 && A.f[kk] === 'b' && A.f[kk + 1] === 'b' && !onRoad(kk)) { pierAt.add(kk); break; } }
      }
      for (let k = 0; k < N - 1; k++) {
        if (A.f[k] !== 'b' && A.f[k + 1] !== 'b') continue;
        let off = 0, wd = 7; // si hay otra vía al lado, el tablero cubre las dos
        if (B) { const q = B.p[nearestIdx(B, P[k][0], P[k][1])], s = (q[0] - P[k][0]) * A.nrm[k][0] + (q[1] - P[k][1]) * A.nrm[k][1]; if (Math.abs(s) < 14 && Math.hypot(q[0] - P[k][0], q[1] - P[k][1]) < 20) { off = s / 2; wd = 7 + Math.abs(s); } } // (3.3) solo si la otra vía va al lado
        const c = (kk, o, dy) => [P[kk][0] + A.nrm[kk][0] * (off + o), P[kk][2] + dy, P[kk][1] + A.nrm[kk][1] * (off + o)], hw = wd / 2;
        conc.quad(c(k, hw, -0.75), c(k, -hw, -0.75), c(k + 1, -hw, -0.75), c(k + 1, hw, -0.75), [0, 0], [1, 0], [1, 1], [0, 1]);   // losa (bajo el balasto)
        conc.quad(c(k, -hw, -3.2), c(k, hw, -3.2), c(k + 1, hw, -3.2), c(k + 1, -hw, -3.2), [0, 0], [1, 0], [1, 1], [0, 1]);       // panza
        for (const s of [1, -1]) {
          const a0 = c(k, s * hw, -3.2), a1 = c(k, s * hw, 0.9), b0 = c(k + 1, s * hw, -3.2), b1 = c(k + 1, s * hw, 0.9);
          if (s > 0) conc.quad(a0, b0, b1, a1, [0, 0], [1, 0], [1, 1], [0, 1]); else conc.quad(b0, a0, a1, b1, [0, 0], [1, 0], [1, 1], [0, 1]);
          const ia = c(k, s * (hw - 0.3), 0.9), ib = c(k + 1, s * (hw - 0.3), 0.9), ja = c(k, s * (hw - 0.3), -0.75), jb = c(k + 1, s * (hw - 0.3), -0.75);
          if (s > 0) { conc.quad(ia, a1, b1, ib, [0, 0], [1, 0], [1, 1], [0, 1]); conc.quad(jb, ib, ia, ja, [0, 0], [1, 0], [1, 1], [0, 1]); }
          else { conc.quad(a1, ia, ib, b1, [0, 0], [1, 0], [1, 1], [0, 1]); conc.quad(ja, ia, ib, jb, [0, 0], [1, 0], [1, 1], [0, 1]); }
          const pa = c(k, s * hw, 0), pb = c(k + 1, s * hw, 0);
          colliders?.addSegment(pa[0], pa[2], pb[0], pb[2], 'wall', Math.min(pa[1], pb[1]) - 2.5);
        }
        const m0 = c(k, 0, -0.35), m1 = c(k + 1, 0, -0.35); terrain.addDeck?.(m0[0], m0[2], m1[0], m1[2], m0[1], m1[1], hw - 0.3); // se puede andar por él
        // pilas cada 50 m
        if (pierAt.has(k)) {
          const top = P[k][2] - 3.2, x = P[k][0] + A.nrm[k][0] * off, z = P[k][1] + A.nrm[k][1] * off, g = terrain.ground(x, z) - 4;
          if (top - g > 2) {
            const n = A.nrm[k], u = [n[1], -n[0]], w = Math.min(hw - 0.5, 4.5), d = 1.6;
            const cr = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => [x + n[0] * a + u[0] * b, z + n[1] * a + u[1] * b]);
            for (let i = 0; i < 4; i++) { const p0 = cr[i], p1 = cr[(i + 1) % 4]; colliders?.addSegment(p0[0], p0[1], p1[0], p1[1], 'wall', undefined, top); conc.quad([p1[0], g, p1[1]], [p0[0], g, p0[1]], [p0[0], top, p0[1]], [p1[0], top, p1[1]], [0, 0], [1, 0], [1, (top - g) / 8], [0, (top - g) / 8]); }
          }
        }
      }
    };
    if (hs.length) viaduct(hs[0], hs[1]);
    for (const t of this.tracks) if (!t.hs && t.f?.includes('b')) viaduct(t, null);
    const tb = ballastTex();
    const mk = (b, mat, shadow = false) => { if (!b.pos.length) return; const m = new THREE.Mesh(b.build(), mat); m.receiveShadow = true; m.castShadow = shadow; this.group.add(m); };
    const balMat = new THREE.MeshStandardMaterial({ map: tb, roughness: 1, side: THREE.DoubleSide, vertexColors: true }), steelMat = reflejoAuto(new THREE.MeshStandardMaterial({ color: 0x9a9894, metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide, vertexColors: true }));
    this.balMat = balMat; this.steelMat = steelMat; this.chunks = [];
    for (const c of chunks.values()) {
      if (!c.bal.pos.length) continue;
      const b = new THREE.Mesh(c.bal.build(), balMat), st = new THREE.Mesh(c.steel.build(), steelMat); b.receiveShadow = st.receiveShadow = true;
      b.geometry.computeBoundingSphere(); const sp = b.geometry.boundingSphere; this.group.add(b, st);
      this.chunks.push({ b, st, x: sp.center.x, z: sp.center.z, r: sp.radius });
    }
    this.buildStations(rail.tracks.findIndex(t => t.reg), colliders);
    const concMat = new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.9, side: THREE.DoubleSide });
    mk(conc, concMat, true);
    this.buildTunnels(concMat, terrainMat, rail.patches || []);
    mk(dark, new THREE.MeshBasicMaterial({ color: 0x050505 }));
    if (tube.pos.length) mk(tube, new THREE.MeshStandardMaterial({ color: 0x8c877e, roughness: 0.95, vertexColors: true, side: THREE.DoubleSide }));
    this.buildCatenary();
    this.buildAve(); // (3.3.38) AVE con horario fijo, igual para todos
    this.carMats = null; scene.add(this.group);
  }
  // (3.3.38) AVE: todos son servicios Zamora – Sanabria AV – Galicia y vuelta, con horario fijo cada 15 min por sentido.
  // Hacia Galicia (W): enlace + vía larga A. Hacia Zamora (E): A desde la raya hasta donde empieza la otra vía (B), toda B
  // y otra vez A hasta el enlace. En los dos trozos de vía única (cerca de Zamora y al final, hacia la raya) no se cruzan:
  // el que llega a Zamora es el mismo tren que sale luego hacia Galicia, y el que viene de la raya espera en Sanabria AV.
  buildAve() {
    const Lk = this.tracks.find(t => t.ave), hs = this.tracks.filter(t => t.hs), A = hs[0]; let B = hs[1];
    if (!Lk || !A) return;
    const sA0 = A.acc[Lk.aStart || 0], near = (T, x, z) => { let b = 0, bd = Infinity; for (let k = 0; k < T.p.length; k++) { const d = (T.p[k][0] - x) ** 2 + (T.p[k][1] - z) ** 2; if (d < bd) { bd = d; b = k; } } return [b, Math.sqrt(bd)]; };
    const path = (parts) => {
      const p = [];
      for (const [T, s0, s1] of parts) {
        const ks = []; for (let k = 0; k < T.p.length; k++) if (T.acc[k] >= Math.min(s0, s1) - 0.01 && T.acc[k] <= Math.max(s0, s1) + 0.01) ks.push(k);
        if (s1 < s0) ks.reverse();
        for (const k of ks) { const q = T.p[k], l = p[p.length - 1]; if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > 1) p.push(q); }
      }
      const acc = [0]; for (let k = 1; k < p.length; k++) acc.push(acc[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]));
      return { p, acc, len: acc[acc.length - 1] };
    };
    const W = path([[Lk, 0, Lk.len], [A, sA0, A.len]]);
    let E, sJ = A.len, sBe = sA0;
    if (B) { const [kJ, dJ] = near(A, B.p[0][0], B.p[0][1]), [kE, dE] = near(A, B.p[B.p.length - 1][0], B.p[B.p.length - 1][1]);
      if (dJ < 20 && dE < 20 && A.acc[kE] < A.acc[kJ]) { sJ = A.acc[kJ]; sBe = Math.max(sA0, A.acc[kE]); } else B = null; }
    E = B ? path([[A, A.len, sJ], [B, 0, B.len], [A, sBe, sA0], [Lk, Lk.len, 0]]) : path([[A, A.len, sA0], [Lk, Lk.len, 0]]);
    const [kS] = near(A, ...AVE_SANABRIA), cZ = 130, cS = Lk.len + A.acc[kS] - sA0 - 60, o = {};
    this.pose(W, cS, o); const [kSE] = near(E, o.x, o.z), cSE = E.acc[kSE], cZE = E.len - cZ;
    const P = { V: 75, a: 0.7, b: 0.9 }, M = 30, TURN = 120, LTR = 200; // (3.3.96) 2 min en Zamora (antes 4) para que quepa uno cada 10 min
    const svcW = servicio({ u0: cZ + 100, stops: [{ u: cZ + 100, dwell: TURN }, { u: cS + 100, dwell: 60 }], u1: W.len + 260, v1: P.V, ...P });
    const mkE = (x) => servicio({ u0: -260, v0: P.V, stops: [{ u: cSE + 100, dwell: 60, wait: x }, { u: cZE + 100, dwell: 0 }], u1: cZE + 100, ...P });
    // tramo de vía única del final (de donde empieza B hasta la raya): el que va a Galicia lo pisa desde que llega a él
    // hasta que sale del mapa; el que vuelve, desde que aparece hasta que deja atrás el desvío. Se busca la espera en
    // Sanabria AV del que vuelve para que no coincidan.
    const uJW = Lk.len + sJ - sA0, w0 = cuando(svcW, uJW), w1 = svcW.T;
    // (3.3.96, Darío: más trenes) y el tramo que comparten al salir de Zamora (el enlace y A hasta donde acaba B): el que
    // llega (E) lo pisa desde el desvío hasta Zamora y, dado la vuelta, sale (W) hasta el desvío. Entre que sale uno y
    // entra el siguiente tiene que haber margen: así se elige el periodo H más corto que cabe (10 min, si no 12, si no 15)
    const wSh = B ? cuando(svcW, Lk.len + sBe - sA0) : 0, eSh = B ? mkE(0).T - cuando(mkE(0), A.len - sJ + B.len) : 0;
    const H = [600, 720, 900].find(h => wSh + eSh + 2 * M <= h) || 900;
    let x = 0, svcE = mkE(0), phiE = 0;
    for (; x < H; x += 10) {
      svcE = mkE(x); phiE = ((-svcE.T) % H + H) % H;
      if (!B || !pisan(w0, w1, phiE, phiE + cuando(svcE, A.len - sJ + LTR), H, M)) break;
    }
    this.ave = { W, E, H, lines: [{ id: 'W', T: W, svc: svcW, phi: 0 }, { id: 'E', T: E, svc: svcE, phi: phiE }],
      stops: { zW: cZ, sW: cS, sE: cSE, zE: cZE }, wait: x, shared: [wSh, eSh] };
    this.aveTrips = []; this.aveMap = new Map(); this.avePool = [];
  }
  // trenes del AVE en circulación en el instante t
  aveAt_(t) {
    const want = new Set(), o = {};
    for (const L of this.ave.lines) {
      const { svc, phi } = L, H = this.ave.H;
      for (let n = Math.ceil((t - phi - svc.T) / H); n <= Math.floor((t - phi) / H); n++) {
        const tau = t - phi - n * H; if (tau < 0 || tau > svc.T) continue;
        const key = L.id + n; want.add(key); let q = this.aveMap.get(key);
        if (!q) { q = { k: key, L: L.id, T: L.T, dir: 1, cars: null }; this.aveMap.set(key, q); this.aveTrips.push(q); }
        estado(svc, tau, o); q.s = o.u; q.v = o.v; q.mode = o.mode; q.timer = o.timer; q.stop = o.stop; q.fin = tau >= svc.T - 0.01;
      }
    }
    for (const [key, q] of this.aveMap) if (!want.has(key)) {
      if (q.cars) { for (const c of q.cars) c.visible = false; this.avePool.push(q.cars); q.cars = null; }
      q.gone = true; this.aveMap.delete(key); this.aveTrips.splice(this.aveTrips.indexOf(q), 1);
    }
  }
  // segundos hasta que el AVE de la línea id está parado en su parada i (0 la primera)
  aveNext(id, i) {
    const L = this.ave?.lines.find(l => l.id === id); if (!L) return null;
    const ph = L.svc.ph.filter(p => p.k !== 'run' && p.i === i); if (!ph.length) return null;
    const a = ph[0].t0, e = ph[ph.length - 1].t1, H = this.ave.H, x = (((this.now() - L.phi - a) % H) + H) % H;
    return x < e - a ? 0 : H - x;
  }
  // (3.3.16) bóveda de un túnel largo, de boca a boca: herradura de hormigón que se oscurece hacia dentro, con lámparas
  buildBore(T, ti, k0, k1, colliders) {
    const P = T.p, nrm = T.nrm, acc = T.acc, B = new GeoBuilder(), tp = this.tpairs[ti];
    const at = (k, o, dy) => [P[k][0] + nrm[k][0] * o, P[k][2] + dy, P[k][1] + nrm[k][1] * o];
    const shade = (k) => { const d = Math.min(acc[k] - acc[k0], acc[k1] - acc[k]), v = 0.05 + 0.6 * Math.pow(Math.max(0, 1 - d / 45), 1.8); return [v, v, v * 0.97]; }; // la boca ya está en sombra
    const rings = []; for (let k = k0; k <= k1; k++) { const [off, w] = boreAt(tp, k); rings[k] = { off, w, pr: boreProf(w) }; }
    for (let k = k0; k < k1; k++) {
      if (tp.sec[k] && tp.sec[k + 1]) continue; // tramo dentro del tubo de la otra vía
      const c0 = shade(k), c1 = shade(k + 1), v0 = acc[k] / 4, v1 = acc[k + 1] / 4, A = rings[k], Bn = rings[k + 1];
      const ring = (k, R, i) => at(k, R.off + R.pr[i][0], R.pr[i][1]);
      for (let i = 0; i < A.pr.length - 1; i++) { const o = B.pos.length / 3; B.pos.push(...ring(k, A, i), ...ring(k, A, i + 1), ...ring(k + 1, Bn, i + 1), ...ring(k + 1, Bn, i)); B.uv.push(i / 8, v0, (i + 1) / 8, v0, (i + 1) / 8, v1, i / 8, v1); B.col.push(...c0, ...c0, ...c1, ...c1); B.idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
      { const o = B.pos.length / 3; B.pos.push(...at(k, A.off + A.w, BORE_F), ...at(k, A.off - A.w, BORE_F), ...at(k + 1, Bn.off - Bn.w, BORE_F), ...at(k + 1, Bn.off + Bn.w, BORE_F)); B.uv.push(0, v0, 1, v0, 1, v1, 0, v1); B.col.push(...c0, ...c0, ...c1, ...c1); B.idx.push(o, o + 1, o + 2, o, o + 2, o + 3); } // solera
      // por dentro no se atraviesan las paredes; por encima (el monte) no cuentan
      const top = BORE_C + BORE_R + (A.w - BORE_R) * 0.45;
      for (const sd of [1, -1]) { const a = at(k, A.off + sd * (A.w - 0.35), 0), b = at(k + 1, Bn.off + sd * (Bn.w - 0.35), 0); colliders?.addSegment(a[0], a[2], b[0], b[2], 'wall', Math.min(a[1], b[1]) - 2, Math.max(a[1], b[1]) + top - 0.5); }
      const ma = at(k, A.off, 0), mb = at(k + 1, Bn.off, 0);
      this.terrain.addTunnel?.(ma[0], ma[2], mb[0], mb[2], P[k][2] - 0.22, P[k + 1][2] - 0.22, A.w - 0.3, top, Math.abs(A.off));
      // lámparas cada 25 m, a un lado y a otro
      const s0 = acc[k] - acc[k0], li = Math.floor(s0 / 25);
      if (Math.floor((acc[k + 1] - acc[k0]) / 25) > li && li > 0) { const sd = li % 2 ? 1 : -1, o = A.off + sd * (A.w - 0.08), a = at(k, o, 2.1), b = at(k, o, 2.35), u = [nrm[k][1] * 0.3, -nrm[k][0] * 0.3];
        this.lampB.quad([a[0] - u[0], a[1], a[2] - u[1]], [a[0] + u[0], a[1], a[2] + u[1]], [b[0] + u[0], b[1], b[2] + u[1]], [b[0] - u[0], b[1], b[2] - u[1]], [0, 0], [1, 0], [1, 1], [0, 1]); }
    }
    if (!B.pos.length) return;
    const g = B.build(); g.computeBoundingSphere(); this.bores.push({ g, x: g.boundingSphere.center.x, z: g.boundingSphere.center.z, r: g.boundingSphere.radius });
  }
  // bocas de los túneles largos (muro con embocadura) y los parches de relieve de 2 m
  buildTunnels(concMat, terrainMat, patches) {
    const W = this.portalB;
    for (const p of this.portals) {
      const prof = boreProf(p.w), out = boreProf(p.w, BORE_T), Ro = p.w + BORE_T;
      const L = (a, l, h) => [p.x + p.dx * a + p.nx * l, p.y + h, p.z + p.dz * a + p.nz * l];
      const q = (A, B2, C, D) => W.quad(L(...A), L(...B2), L(...C), L(...D), [A[1] / 3, A[2] / 3], [B2[1] / 3, B2[2] / 3], [C[1] / 3, C[2] / 3], [D[1] / 3, D[2] / 3]); // textura en metros
      const ex = -1.6; // la embocadura sale 1,6 m del muro
      for (let i = 0; i < prof.length - 1; i++) {
        q([ex, ...prof[i]], [ex, ...prof[i + 1]], [0.5, ...prof[i + 1]], [0.5, ...prof[i]]);   // bóveda hasta la embocadura
        q([ex, ...out[i]], [0, ...out[i]], [0, ...out[i + 1]], [ex, ...out[i + 1]]);         // embocadura por fuera
        q([ex, ...prof[i]], [ex, ...out[i]], [ex, ...out[i + 1]], [ex, ...prof[i + 1]]);     // frente de la embocadura
      }
      q([-3, Ro, BORE_F - 0.03], [-3, -Ro, BORE_F - 0.03], [0.6, -Ro, BORE_F - 0.03], [0.6, Ro, BORE_F - 0.03]); // solera de la boca (sin rendija bajo el balasto)
      const top = Math.max(...out.map(o => o[1])) + 0.4, H = p.headH, hw = p.hw, F = BORE_F;
      for (const sd of [1, -1]) q([0, sd * Ro, F], [0, sd * hw, F], [0, sd * hw, top], [0, sd * Ro, top]); // estribos
      q([0, -hw, top], [0, hw, top], [0, hw, H], [0, -hw, H]); // dintel
      for (let i = 1; i < 15; i++) { const a = out[i], b = out[i + 1]; q([0, a[0], a[1]], [0, b[0], b[1]], [0, b[0], top], [0, a[0], top]); } // tímpanos sobre el arco
      q([0, -hw - 0.3, H], [0, hw + 0.3, H], [1.4, hw + 0.3, H], [1.4, -hw - 0.3, H]); q([-0.3, -hw - 0.3, H - 0.5], [-0.3, hw + 0.3, H - 0.5], [-0.3, hw + 0.3, H], [-0.3, -hw - 0.3, H]); // albardilla
      for (const sd of [1, -1]) { q([0, sd * hw, F - 1], [1.4, sd * hw, F - 1], [1.4, sd * hw, H], [0, sd * hw, H]); // cantos
        const a = L(0, sd * Ro, 0), b = L(0, sd * hw, 0); this.colliders?.addSegment(a[0], a[2], b[0], b[2], 'wall', p.y - 2, p.y + H); }
    }
    if (W.pos.length) { const m = new THREE.Mesh(W.build(), new THREE.MeshStandardMaterial({ map: formworkTex(), roughness: 0.92, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; this.group.add(m); }
    if (this.lampB.pos.length) this.group.add(new THREE.Mesh(this.lampB.build(), new THREE.MeshBasicMaterial({ color: 0xffd9a0, side: THREE.DoubleSide })));
    const boreMat = new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 0.95, vertexColors: true, side: THREE.DoubleSide });
    for (const b of this.bores) { b.m = new THREE.Mesh(b.g, boreMat); b.m.receiveShadow = true; this.group.add(b.m); }
    // parches: mismo material que el monte (la foto va por posición), sin el agujero de la rejilla gruesa
    this.patches = [];
    if (terrainMat) for (const f of patches) {
      const { nx, nz, cell, h } = f, pos = new Float32Array(nx * nz * 3), idx = [];
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = (j * nx + i) * 3; pos[k] = f.x0 + i * cell; pos[k + 1] = h[j * nx + i]; pos[k + 2] = f.z0 + j * cell; }
      for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const A = j * nx + i, B2 = A + 1, C = A + nx, D = C + 1; idx.push(A, C, B2, B2, C, D); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(nx * nz * 2), 2));
      g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, terrainMat); m.receiveShadow = true; m.visible = false; this.group.add(m);
      this.patches.push({ m, f, x: (f.x0 + f.x1) / 2, z: (f.z0 + f.z1) / 2, rect: new THREE.Vector4(f.x0 + 0.5, f.z0 + 0.5, f.x1 - 0.5, f.z1 - 0.5) });
    }
  }
  // cada medio segundo: parches (y su hueco en la rejilla) y bóvedas de los 8 más cercanos
  updateTunnels(focus) {
    if (this.patches?.length) {
      const near = this.patches.map(p => [Math.hypot(p.x - focus.x, p.z - focus.z), p]).filter(([d]) => d < 4000).sort((a, b) => a[0] - b[0]).slice(0, 8).map(([, p]) => p);
      for (const p of this.patches) p.m.visible = near.includes(p);
      TUN_RECTS.value.forEach((v, i) => near[i] ? v.copy(near[i].rect) : v.set(9e5, 9e5, 9e5, 9e5));
    }
    const np = this.portals.map(p => [Math.hypot(p.x - focus.x, p.z - focus.z), p]).filter(([d]) => d < 3000).sort((a, b) => a[0] - b[0]).slice(0, 8);
    for (let i = 0; i < 8; i++) { const p = np[i]?.[1]; if (p) { TUN_P.value[i].set(p.x, p.z, p.y, p.w); TUN_D.value[i].set(p.dx, p.dz, p.len, p.g); } else TUN_P.value[i].set(9e5, 9e5, 0, 0); }
    for (const b of this.bores) if (b.m) b.m.visible = Math.hypot(b.x - focus.x, b.z - focus.z) - b.r < 3000;
  }
  buildCatenary() {
    const masts = [], mid = [], wires = [], hs = this.tracks.filter(t => t.hs), B = hs[1];
    for (const t of hs) {
      const P = t.p; let next = 0;
      for (let k = 0; k < P.length - 1; k++) {
        if (t.f[k] === 't') continue;
        const [ax, az, ay] = P[k], [bx, bz, by] = P[k + 1], zig = (Math.floor(t.acc[k] / 60) % 2 ? 0.2 : -0.2);
        wires.push(ax, ay + 5.3, az, bx, by + 5.3, bz, ax, ay + 6.6, az, bx, by + 6.6, bz);
        if (t.acc[k] >= next) {
          next = t.acc[k] + 60;
          // vía doble: un solo mástil en la entrevía con un brazo a cada lado (así ningún tren lo atraviesa)
          if (B && t !== B) { const q = B.p[nearestIdx(B, ax, az)], sp = (q[0] - ax) * t.nrm[k][0] + (q[1] - az) * t.nrm[k][1]; if (Math.abs(sp) > 3.5 && Math.abs(sp) < 8) { mid.push([ax + t.nrm[k][0] * sp / 2, Math.min(ay, q[2]) - 0.6, az + t.nrm[k][1] * sp / 2, Math.atan2(t.nrm[k][0], t.nrm[k][1]), Math.abs(sp) / 2]); continue; } }
          if (t === B && Math.abs((A0 => { const q = A0.p[nearestIdx(A0, ax, az)]; return (q[0] - ax) * t.nrm[k][0] + (q[1] - az) * t.nrm[k][1]; })(hs[0])) < 8) continue;
          masts.push([ax + t.nrm[k][0] * 3.4, ay - 0.6, az + t.nrm[k][1] * 3.4, Math.atan2(t.nrm[k][0], t.nrm[k][1]), zig]);
        }
      }
    }
    if (masts.length) {
      const pole = new THREE.BoxGeometry(0.3, 7.8, 0.3); pole.translate(0, 3.9, 0);
      const arm = new THREE.BoxGeometry(0.1, 0.1, 3.6); arm.translate(0, 6.6, -1.7);
      const brace = new THREE.BoxGeometry(0.06, 0.06, 3.4); brace.rotateX(-0.36); brace.translate(0, 6.0, -1.6);
      const geo = mergeGeos([pole, arm, brace]);
      const im = new THREE.InstancedMesh(geo, reflejoAuto(new THREE.MeshStandardMaterial({ color: 0x8c8f92, metalness: 0.6, roughness: 0.5 })), masts.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
      masts.forEach(([x, y, z, r], i) => { q.setFromAxisAngle(up, r); m.compose(new THREE.Vector3(x, y, z), q, one); im.setMatrixAt(i, m); });
      im.castShadow = true; this.group.add(im);
    }
    if (mid.length) { // mástil central: brazos de 2,35 m (media entrevía típica) a cada lado, escalados a la entrevía real
      const pole = new THREE.BoxGeometry(0.3, 7.8, 0.3); pole.translate(0, 3.9, 0);
      const arm = new THREE.BoxGeometry(0.1, 0.1, 2); arm.translate(0, 6.6, 0);
      const im = new THREE.InstancedMesh(pole, reflejoAuto(new THREE.MeshStandardMaterial({ color: 0x8c8f92, metalness: 0.6, roughness: 0.5 })), mid.length), ia = new THREE.InstancedMesh(arm, im.material, mid.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      mid.forEach(([x, y, z, r, h], i) => { q.setFromAxisAngle(up, r); m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, m); m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, h + 0.1)); ia.setMatrixAt(i, m); });
      im.castShadow = ia.castShadow = true; this.group.add(im, ia);
    }
    if (wires.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); this.group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x3a3a3a }))); }
  }
  // ---- trenes
  makeTrain() {
    if (!this.carMats) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d');
      g.fillStyle = '#f3f3f1'; g.fillRect(0, 0, 256, 64); g.fillStyle = '#2b2f36'; g.fillRect(0, 18, 256, 14); // ventanas
      for (let x = 6; x < 256; x += 32) { g.fillStyle = '#4d5866'; g.fillRect(x, 20, 24, 10); }
      g.fillStyle = '#5b2a7a'; g.fillRect(0, 44, 256, 5); g.fillStyle = '#c9c9c6'; g.fillRect(0, 56, 256, 8);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
      this.carMats = { body: reflejoAuto(new THREE.MeshStandardMaterial({ map: t, roughness: 0.35, metalness: 0.2 })), plain: reflejoAuto(new THREE.MeshStandardMaterial({ color: 0xf3f3f1, roughness: 0.35, metalness: 0.2 })), glass: reflejoAuto(new THREE.MeshStandardMaterial({ color: 0x1d2329, roughness: 0.1, metalness: 0.5 })), under: new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.8 }), light: new THREE.MeshBasicMaterial({ color: 0xfff6d8 }) }; for (const m of Object.values(this.carMats)) reflejoAuto(m); // (3.3.77)
      // vagón: perfil redondeado extruido a lo largo (25 m)
      const s = new THREE.Shape(), W = 1.45, H = 3.7, r = 0.6;
      s.moveTo(-W, 0.5); s.lineTo(W, 0.5); s.lineTo(W, H - r); s.quadraticCurveTo(W, H, W - r, H); s.lineTo(-W + r, H); s.quadraticCurveTo(-W, H, -W, H - r); s.lineTo(-W, 0.5);
      const body = new THREE.ExtrudeGeometry(s, { depth: 24.6, bevelEnabled: false, curveSegments: 4 }); body.translate(0, 0, -12.3);
      // uv: la textura a lo largo de los costados
      const p = body.attributes.position, uv = body.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getZ(i) + 12.3) / 8, (p.getY(i) - 0.5) / 3.2);
      const nose = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2); nose.rotateX(Math.PI / 2); nose.scale(1.45, 1.6, 9); nose.translate(0, 2.1, 12.3);
      const shield = new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2); shield.rotateX(Math.PI / 2); shield.scale(1.2, 0.9, 5); shield.translate(0, 3.0, 14.2);
      const bogie = new THREE.BoxGeometry(2.6, 0.7, 3.2); bogie.translate(0, 0.45, 0);
      this.geo = { body, nose, shield, bogie, lamp: new THREE.SphereGeometry(0.18, 8, 6) };
    }
    const G = this.geo, M = this.carMats, cars = [];
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      const b = new THREE.Mesh(G.body, M.body); b.castShadow = true; g.add(b);
      for (const z of [-9, 9]) { const bo = new THREE.Mesh(G.bogie, M.under); bo.position.z = z; g.add(bo); }
      if (i === 0 || i === 7) {
        const cab = new THREE.Group(); cab.add(new THREE.Mesh(G.nose, M.plain), new THREE.Mesh(G.shield, M.glass));
        for (const x of [-0.8, 0.8]) { const l = new THREE.Mesh(G.lamp, M.light); l.position.set(x, 1.3, 20.6); cab.add(l); }
        if (i === 7) cab.rotation.y = Math.PI; g.add(cab); cab.traverse(o => { o.castShadow = true; });
      }
      this.group.add(g); cars.push(g);
    }
    return cars;
  }
  // ---- (3.1.9) estaciones y tren regional de la vía convencional (Zamora – Puebla de Sanabria)
  buildStations(ri, colliders) {
    const T = this.tracks[ri]; if (!T?.stations?.length) return;
    this.regT = T; this.stations = T.stations.map(st => ({ ...st }));
    const plat = new GeoBuilder(), line = new GeoBuilder(), loopB = new GeoBuilder(), loopS = new GeoBuilder(), o = {}, nrm = (h) => [-Math.cos(h), Math.sin(h)];
    const metal = reflejoAuto(new THREE.MeshStandardMaterial({ color: 0x5d6670, metalness: 0.5, roughness: 0.5 })), roofM = reflejoAuto(new THREE.MeshStandardMaterial({ color: 0x8a949c, metalness: 0.4, roughness: 0.5, side: THREE.DoubleSide }));
    const glass = reflejoAuto(new THREE.MeshStandardMaterial({ color: 0x9fb8c8, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.35 })), wood = new THREE.MeshStandardMaterial({ color: 0x7a5434, roughness: 0.8 });
    for (const st of this.stations) {
      const sd = st.side, at = (s, off, dy) => { this.pose(T, s, o); const n = nrm(o.h); return [o.x + n[0] * off * sd, o.y + dy, o.z + n[1] * off * sd]; };
      this.pose(T, st.s, o); st.y = o.y + 0.55; st.h = o.h; const n0 = nrm(o.h); st.px = o.x + n0[0] * 3.25 * sd; st.pz = o.z + n0[1] * 3.25 * sd;
      // andén de 100 m: borde a 1,75 m del eje de la vía, 3 m de ancho y 55 cm sobre el carril, con su línea blanca
      for (let s = st.s - 50; s < st.s + 49.9; s += 5) {
        const A = (off, dy) => at(s, off, dy), B = (off, dy) => at(s + 5, off, dy), v0 = (s - st.s) / 3, v1 = v0 + 5 / 3;
        plat.quad(A(1.75, 0.55), A(4.75, 0.55), B(4.75, 0.55), B(1.75, 0.55), [0, v0], [1, v0], [1, v1], [0, v1]);
        plat.quad(A(1.75, -0.9), A(1.75, 0.55), B(1.75, 0.55), B(1.75, -0.9), [0, v0], [0.3, v0], [0.3, v1], [0, v1]);
        plat.quad(A(4.75, 0.55), A(4.75, -0.9), B(4.75, -0.9), B(4.75, 0.55), [0, v0], [0.3, v0], [0.3, v1], [0, v1]);
        line.quad(A(1.9, 0.56), A(2.05, 0.56), B(2.05, 0.56), B(1.9, 0.56), [0, 0], [1, 0], [1, 1], [0, 1]);
        const a = A(3.25, 0.55), b = B(3.25, 0.55); this.terrain.addDeck?.(a[0], a[2], b[0], b[2], a[1], b[1], 1.5); // se sube andando (el escalón lo salva el suelo)
      }
      // (3.1.11) vía de cruce al otro lado (por ella pasan los que van hacia Zamora) y su andén
      const lo = -REG.LOOP, lat = (s) => lo * smooth((115 - Math.abs(s - st.s)) / 50);
      for (let s = st.s - 115; s < st.s + 114.9; s += 5) {
        const A = (off, dy) => at(s, lat(s) + off * -1, dy), B = (off, dy) => at(s + 5, lat(s + 5) + off * -1, dy), v0 = (s - st.s) / 1.2, v1 = v0 + 5 / 1.2;
        if (Math.abs(s - st.s) < 108) { loopB.quad(A(1.7, -0.22), A(-1.7, -0.22), B(-1.7, -0.22), B(1.7, -0.22), [1, v0], [0, v0], [0, v1], [1, v1]); }
        for (const r of [GAUGE / 2, -GAUGE / 2]) {
          loopS.quad(A(r + 0.036, 0), A(r - 0.036, 0), B(r - 0.036, 0), B(r + 0.036, 0), [0, 0], [1, 0], [1, 1], [0, 1]);
          loopS.quad(A(r + 0.036, -0.17), A(r + 0.036, 0), B(r + 0.036, 0), B(r + 0.036, -0.17), [0, 0], [1, 0], [1, 1], [0, 1]);
        }
      }
      for (let s = st.s - 50; s < st.s + 49.9; s += 5) {
        const A = (off, dy) => at(s, off, dy), B = (off, dy) => at(s + 5, off, dy), v0 = (s - st.s) / 3, v1 = v0 + 5 / 3, e0 = lo - 1.75, e1 = lo - 4.75;
        plat.quad(A(e0, 0.55), A(e1, 0.55), B(e1, 0.55), B(e0, 0.55), [0, v0], [1, v0], [1, v1], [0, v1]);
        plat.quad(A(e0, -0.9), A(e0, 0.55), B(e0, 0.55), B(e0, -0.9), [0, v0], [0.3, v0], [0.3, v1], [0, v1]);
        plat.quad(A(e1, 0.55), A(e1, -0.9), B(e1, -0.9), B(e1, 0.55), [0, v0], [0.3, v0], [0.3, v1], [0, v1]);
        line.quad(A(e0 - 0.15, 0.56), A(e0 - 0.3, 0.56), B(e0 - 0.3, 0.56), B(e0 - 0.15, 0.56), [0, 0], [1, 0], [1, 1], [0, 1]);
        const a = A(lo - 3.25, 0.55), b = B(lo - 3.25, 0.55); this.terrain.addDeck?.(a[0], a[2], b[0], b[2], a[1], b[1], 1.5);
      }
      for (const e of [st.s - 50, st.s + 50]) plat.quad(at(e, lo - 1.75, -0.9), at(e, lo - 4.75, -0.9), at(e, lo - 4.75, 0.55), at(e, lo - 1.75, 0.55), [0, 0], [1, 0], [1, 0.3], [0, 0.3]);
      { const [x, y, z] = at(st.s, lo - 4.3, 0.55), sg = new THREE.Group(); sg.position.set(x, y, z); sg.rotation.y = o.h + (sd > 0 ? Math.PI : 0); this.pose(T, st.s, o); // letrero en el andén de la vía de cruce
        for (const zz of [-1.6, 1.6]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.6, 0.08), metal); p.position.set(0, 1.3, zz); sg.add(p); }
        const tex2 = textTex(st.name, '#14468c', '#ffffff', 1024, 120), sm2 = new THREE.MeshBasicMaterial({ map: tex2 }), sd2 = new THREE.MeshBasicMaterial({ color: 0x14468c });
        const sign = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 3.8), [sm2, sm2, sd2, sd2, sd2, sd2]); sign.position.set(0, 2.45, 0); sg.add(sign); this.group.add(sg); }
      for (const e of [st.s - 50, st.s + 50]) plat.quad(at(e, 1.75, -0.9), at(e, 4.75, -0.9), at(e, 4.75, 0.55), at(e, 1.75, 0.55), [0, 0], [1, 0], [1, 0.3], [0, 0.3]);
      // marquesina, bancos, farolas y reloj (stationKit) y los letreros con el nombre
      const g = new THREE.Group(), [cx, cy, cz] = at(st.s, 3.6, 0.55); g.position.set(cx, cy, cz); g.rotation.y = o.h + (sd > 0 ? 0 : Math.PI);
      // en el grupo: z a lo largo de la vía, x hacia fuera del andén (+x lejos de la vía)
      const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = true; g.add(b); return b; };
      g.updateMatrixWorld(); const place = (G, dx) => (x, z) => { const v = new THREE.Vector3(x + dx, 0, z).applyMatrix4(G.matrixWorld); return [v.x, v.z]; };
      const kit = stationKit({ len: 100, w: 3, cLen: 24, colliders, place: place(g, 0.35) }); kit.position.x = 0.35; g.add(kit);
      { const [x2, y2, z2] = at(st.s, lo - 3.25, 0.55), g2 = new THREE.Group(); g2.position.set(x2, y2, z2); g2.rotation.y = o.h + (sd > 0 ? Math.PI : 0); g2.updateMatrixWorld();
        g2.add(stationKit({ len: 100, w: 3, cLen: 12, colliders, place: place(g2, 0) })); this.group.add(g2); }
      const tex = textTex(st.name, '#14468c', '#ffffff', 1024, 120), sm = new THREE.MeshBasicMaterial({ map: tex }), side = new THREE.MeshBasicMaterial({ color: 0x14468c });
      for (const z of [-28, 28]) {
        box(0.08, 2.6, 0.08, metal, 0.5, 1.3, z - 1.6); box(0.08, 2.6, 0.08, metal, 0.5, 1.3, z + 1.6);
        const sign = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.48, 3.8), [sm, sm, side, side, side, side]); sign.position.set(0.5, 2.45, z); g.add(sign);
      }
      this.group.add(g); st.g = g;
    }
    // (3.3.96) apartaderos de cruce entre estaciones (sin andén): una vía al lado por la que pasan los que van hacia Zamora
    // y donde esperan, si hace falta, a que pase el de frente (horario.js horarioConCruces)
    this.regC = horarioConCruces(T); this.loops = this.regC.loops.map(x => ({ s: x, side: 1 }));
    for (const ap of this.loops) {
      const at = (s, off, dy) => { this.pose(T, s, o); const n = nrm(o.h); return [o.x + n[0] * off, o.y + dy, o.z + n[1] * off]; };
      const lo = -REG.LOOP, lat = (s) => lo * smooth((AP_HALF - Math.abs(s - ap.s)) / 50);
      for (let s = ap.s - AP_HALF; s < ap.s + AP_HALF - 0.1; s += 5) {
        const A = (off, dy) => at(s, lat(s) + off * -1, dy), B = (off, dy) => at(s + 5, lat(s + 5) + off * -1, dy), v0 = (s - ap.s) / 1.2, v1 = v0 + 5 / 1.2;
        if (Math.abs(s - ap.s) < AP_HALF - 7) loopB.quad(A(1.7, -0.22), A(-1.7, -0.22), B(-1.7, -0.22), B(1.7, -0.22), [1, v0], [0, v0], [0, v1], [1, v1]);
        for (const r of [GAUGE / 2, -GAUGE / 2]) {
          loopS.quad(A(r + 0.036, 0), A(r - 0.036, 0), B(r - 0.036, 0), B(r + 0.036, 0), [0, 0], [1, 0], [1, 1], [0, 1]);
          loopS.quad(A(r + 0.036, -0.17), A(r + 0.036, 0), B(r + 0.036, 0), B(r + 0.036, -0.17), [0, 0], [1, 0], [1, 1], [0, 1]);
        }
      }
    }
    const pt = document.createElement('canvas'); pt.width = 64; pt.height = 64; const q = pt.getContext('2d'); q.fillStyle = '#b9b4ab'; q.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 500; i++) { const v = 160 + Math.random() * 40 | 0; q.fillStyle = `rgb(${v},${v - 3},${v - 9})`; q.fillRect(Math.random() * 64, Math.random() * 64, 2, 2); }
    q.fillStyle = '#8d887f'; q.fillRect(0, 0, 64, 1); const ptx = new THREE.CanvasTexture(pt); ptx.wrapS = ptx.wrapT = THREE.RepeatWrapping; ptx.colorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.Mesh(plat.build(), new THREE.MeshStandardMaterial({ map: ptx, roughness: 0.95, side: THREE.DoubleSide })); pm.receiveShadow = true;
    const lm = new THREE.Mesh(line.build(), new THREE.MeshBasicMaterial({ color: 0xf2f2ee, side: THREE.DoubleSide }));
    const lb = new THREE.Mesh(loopB.build(), this.balMat), ls = new THREE.Mesh(loopS.build(), this.steelMat); lb.receiveShadow = ls.receiveShadow = true;
    this.group.add(pm, lm, lb, ls);
    // (3.3.38) horario fijo, igual para todos los jugadores (horario.js): cada sentido sale cada H s de su extremo y en la
    // vía única los que van hacia Zamora esperan en la vía de cruce de una estación a que pase el que viene de frente
    // (3.3.96) regNodes: solo las estaciones (y los extremos), como antes; el horario va por todos los cruces (regC.nodes)
    this.regNodes = [-600, ...this.stations.map(st => st.s), T.len + 600];
    this.regH = this.regC.h; this.regFull = this.regC.nodes;
    this.regFullToSt = this.regC.nodes.map((x, i) => this.regC.tipos[i] === 'ap' ? -1 : this.regNodes.findIndex(y => Math.abs(y - x) < 1));
    this.regTrains = []; this.regMap = new Map(); this.regPool = [];
  }
  // reloj común: segundos del servidor (main.js pone online.srvNow); sin conexión, el del aparato
  now() { return this.clock ? this.clock() : Date.now() / 1000; }
  // trenes del regional en circulación en el instante t (los objetos se conservan mientras dura su viaje)
  regAt_(t) {
    const H = this.regH, N = this.regNodes, last = N.length - 1, want = new Set(), o = {};
    for (const [dir, svc, phi] of [[1, H.plus, 0], [-1, H.minus, H.phi]]) {
      const n0 = Math.ceil((t - phi - svc.T) / H.H), n1 = Math.floor((t - phi) / H.H);
      for (let n = n0; n <= n1; n++) {
        const key = (dir > 0 ? 'p' : 'm') + n, tau = t - phi - n * H.H; if (tau < 0 || tau > svc.T) continue;
        want.add(key); let q = this.regMap.get(key);
        if (!q) { q = { k: key, dir, cars: null }; this.regMap.set(key, q); this.regTrains.push(q); }
        estado(svc, tau, o);
        q.s = dir > 0 ? N[0] + o.u : N[last] - o.u; q.v = o.v; q.mode = o.mode; q.timer = o.timer; q.wait = o.ready || 0; q.cruce = 0;
        const st = o.mode === 'run' ? -1 : this.regFullToSt[svc.nodes[o.stop]];
        if (o.mode !== 'run' && st < 0) { q.mode = 'run'; q.cruce = o.timer; } // parado en un apartadero: para el resto, «de camino»
        if (st >= 0) { q.node = q.target = st; q.blk = -1; }
        else { // entre dos estaciones (o en un apartadero): la de antes y la siguiente, por dónde va
          let k = 0; if (dir > 0) { while (k < last - 1 && N[k + 1] <= q.s + 0.5) k++; q.node = k; q.target = k + 1; }
          else { k = last; while (k > 1 && N[k - 1] >= q.s - 0.5) k--; q.node = k; q.target = k - 1; }
          q.blk = dir > 0 ? q.node : q.target;
        }
        q.fin = tau >= svc.T - 0.01;
      }
    }
    for (const [key, q] of this.regMap) if (!want.has(key)) {
      if (q.cars) { for (const c of q.cars) c.visible = false; this.regPool.push(q.cars); q.cars = null; }
      q.gone = true; this.regMap.delete(key); this.regTrains.splice(this.regTrains.indexOf(q), 1);
    }
  }
  // parado (o esperando el cruce) en la estación i
  regAt(q, i) { return q.node === i + 1 && (q.mode === 'dwell' || q.mode === 'ready'); }
  // segundos hasta que un tren (de ese sentido, o de cualquiera) está parado en la estación i: sale del horario
  regNext(i, dir = 0) {
    const H = this.regH, t = this.now(); let best = null;
    for (const [d, svc, phi] of [[1, H.plus, 0], [-1, H.minus, H.phi]]) {
      if (dir && d !== dir) continue;
      const fi = this.regFullToSt.indexOf(i + 1), si = svc.nodes.indexOf(fi), ph = svc.ph.filter(p => p.k !== 'run' && p.i === si); if (!ph.length) continue;
      const a = ph[0].t0, e = ph[ph.length - 1].t1, x = (((t - phi - a) % H.H) + H.H) % H.H, wait = x < e - a ? 0 : H.H - x;
      if (!best || wait < best.wait) best = { wait, dir: d };
    }
    return best;
  }
  // desplazamiento lateral del tren en s: los que van hacia Zamora (dir -1) pasan por la vía de cruce de cada estación
  regLat(s, dir) {
    if (dir > 0) return 0;
    for (const st of this.stations) { const d = Math.abs(s - st.s); if (d < 115) return -st.side * REG.LOOP * smooth((115 - d) / 50); }
    for (const ap of this.loops || []) { const d = Math.abs(s - ap.s); if (d < AP_HALF) return -ap.side * REG.LOOP * smooth((AP_HALF - d) / 50); }
    return 0;
  }
  makeRegional() {
    if (!this.regMats) {
      const c = document.createElement('canvas'); c.width = 1024; c.height = 128; const g = c.getContext('2d');
      g.fillStyle = '#f2f3f1'; g.fillRect(0, 0, 1024, 128);
      g.fillStyle = '#2a3038'; g.fillRect(0, 34, 1024, 34);
      for (let x = 150; x < 880; x += 62) { g.fillStyle = '#56636f'; g.fillRect(x, 38, 50, 26); }
      g.fillStyle = '#7a1f5c'; g.fillRect(0, 82, 1024, 10); g.fillStyle = '#b3b3ad'; g.fillRect(0, 112, 1024, 16);
      for (const x of [70, 900]) { g.fillStyle = '#c9ccce'; g.fillRect(x - 4, 22, 64, 100); g.fillStyle = '#39424c'; g.fillRect(x, 28, 26, 90); g.fillRect(x + 30, 28, 26, 90); g.fillStyle = '#8fd16a'; g.fillRect(x + 22, 72, 12, 5); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      this.regMats = { body: reflejoAuto(new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, metalness: 0.15 })), front: reflejoAuto(new THREE.MeshStandardMaterial({ color: 0xf2f3f1, roughness: 0.4, metalness: 0.15 })), glass: reflejoAuto(new THREE.MeshStandardMaterial({ color: 0x1a2027, roughness: 0.1, metalness: 0.5 })), under: new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.8 }), light: new THREE.MeshBasicMaterial({ color: 0xfff6d8 }), red: new THREE.MeshBasicMaterial({ color: 0xff2a1a }) }; for (const m of Object.values(this.regMats)) reflejoAuto(m); // (3.3.77)
      const s = new THREE.Shape(), W = 1.45, H = 3.9, r = 0.5;
      s.moveTo(-W, 0.55); s.lineTo(W, 0.55); s.lineTo(W, H - r); s.quadraticCurveTo(W, H, W - r, H); s.lineTo(-W + r, H); s.quadraticCurveTo(-W, H, -W, H - r); s.lineTo(-W, 0.55);
      const body = new THREE.ExtrudeGeometry(s, { depth: 23.2, bevelEnabled: false, curveSegments: 3 }); body.translate(0, 0, -12.1);
      const p = body.attributes.position, uv = body.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getZ(i) + 12.1) / 23.2, (p.getY(i) - 0.55) / 3.35);
      // cabina: morro corto e inclinado, con el parabrisas
      const nose = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2); nose.rotateX(Math.PI / 2); nose.scale(1.45, 1.67, 1.9); nose.translate(0, 2.22, 11.1);
      const shield = new THREE.BoxGeometry(2.3, 1.1, 0.1); shield.rotateX(-0.5); shield.translate(0, 3.05, 12.55);
      const bogie = new THREE.BoxGeometry(2.5, 0.75, 3); bogie.translate(0, 0.42, 0);
      const skirt = new THREE.BoxGeometry(2.7, 0.5, 14); skirt.translate(0, 0.62, 0);
      this.regGeo = { body, nose, shield, bogie, skirt, lamp: new THREE.SphereGeometry(0.15, 8, 6) };
    }
    const G = this.regGeo, M = this.regMats, cars = [];
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      const b = new THREE.Mesh(G.body, M.body); b.castShadow = true; g.add(b);
      g.add(new THREE.Mesh(G.skirt, M.under));
      for (const z of [-8.5, 8.5]) { const bo = new THREE.Mesh(G.bogie, M.under); bo.position.z = z; g.add(bo); }
      const cab = new THREE.Group(); const nz = new THREE.Mesh(G.nose, M.front); nz.castShadow = true; cab.add(nz, new THREE.Mesh(G.shield, M.glass));
      for (const x of [-0.9, 0.9]) { const l = new THREE.Mesh(G.lamp, M.light); l.position.set(x, 1.35, 12.9); cab.add(l); const r = new THREE.Mesh(G.lamp, M.red); r.scale.setScalar(0.6); r.position.set(x * 1.15, 1.35, 12.75); cab.add(r); }
      cab.userData.lamps = cab.children.slice(2);
      if (i === 1) cab.rotation.y = Math.PI; g.add(cab); g.userData.cab = cab;
      this.group.add(g); cars.push(g);
    }
    return cars;
  }
  updateReg(dt, focus, cars, skip) {
    this.regAt_(this.now());
    const T = this.regT, o = {}, half = REG.CAR / 2;
    let near = Infinity, nearV = 0;
    for (const tr of this.regTrains) {
      this.pose(T, tr.s, o);
      const far = Math.hypot(o.x - focus.x, o.z - focus.z) > 3500 && tr !== this.riding;
      if (far || tr.s < -60 || tr.s > T.len + 60) { if (tr.cars) for (const c of tr.cars) c.visible = false; continue; }
      if (!tr.cars) { tr.cars = this.regPool.pop() || this.makeRegional(); for (const c of tr.cars) c.visible = true; }
      tr.cars.forEach((c, i) => {
        const s = tr.s + tr.dir * (i === 0 ? half : -half), inside = s < 0 || s > T.len || T.f[Math.min(T.f.length - 1, Math.floor(s / 10))] === 't';
        c.visible = true; if (s < 0 || s > T.len) { c.visible = false; return; } // (3.3.16) los túneles son huecos: el tren se ve entrar
        this.pose(T, s, o); const lat = this.regLat(s, tr.dir), lb = this.regLat(s + 4, tr.dir), lf = this.regLat(s - 4, tr.dir);
        o.x += -Math.cos(o.h) * lat; o.z += Math.sin(o.h) * lat; // la normal (-cos h, sin h)
        c.position.set(o.x, o.y, o.z); c.rotation.set(0, 0, 0); c.rotation.y = o.h - Math.atan2(lb - lf, 8) + (tr.dir < 0 ? Math.PI : 0); c.rotateX(-o.pitch * tr.dir);
        // luces: blancas delante, rojas detrás
        const cab = c.userData.cab, front = i === 0; cab.visible = true; for (const [j, l] of cab.userData.lamps.entries()) l.visible = (j % 2 === 0) === front;
        const d = Math.hypot(o.x - focus.x, o.z - focus.z), sp = Math.abs(tr.v);
        if (d < near && sp > 1) { near = d; nearV = ((o.x - focus.x) * Math.sin(c.rotation.y) + (o.z - focus.z) * Math.cos(c.rotation.y)) / (d || 1); }
        if (sp > 2.5 && tr !== this.riding) {
          const sh = Math.sin(c.rotation.y), ch = Math.cos(c.rotation.y), dx = focus.x - o.x, dz = focus.z - o.z, al = dx * sh + dz * ch, la = dx * ch - dz * sh;
          if (!this.riding && Math.abs(al) < half + 0.8 && Math.abs(la) < 1.9 && Math.abs(o.y - focus.y) < 3) this.hit = { x: o.x, z: o.z, h: c.rotation.y }; // yendo en el tren, nada te arrolla
          if (cars && d < 400) for (const car of cars) {
            if (car === skip || car.trainHit > 0 || !car.mesh.visible) continue;
            const cx = car.pos.x - o.x, cz = car.pos.z - o.z; if (cx * cx + cz * cz > 400) continue;
            const along = cx * sh + cz * ch, lc = cx * ch - cz * sh;
            if (Math.abs(along) < half + 0.5 && Math.abs(lc) < 1.7 + 1.1 * (car.s || 1) && Math.abs(car.pos.y - o.y) < 3) { car.trainHit = 3; this.carHits.push({ car, h: c.rotation.y, side: Math.sign(lc) || 1 }); }
          }
        }
      });
    }
    // el regional suena menos que el AVE: se cuenta como si estuviera más lejos
    if (near * 1.6 < this.near) { this.near = near * 1.6; this.approach = -nearV; }
  }
  // posición a s metros del principio de la vía
  pose(T, s, out) {
    const a = T.acc; let lo = 0, hi = a.length - 1; s = Math.max(0, Math.min(T.len, s));
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] <= s) lo = m; else hi = m; }
    const p = T.p[lo], q = T.p[hi], u = (s - a[lo]) / ((a[hi] - a[lo]) || 1);
    out.x = p[0] + (q[0] - p[0]) * u; out.z = p[1] + (q[1] - p[1]) * u; out.y = p[2] + (q[2] - p[2]) * u;
    // (3.1.14) rumbo y pendiente de la cuerda entre 7 m antes y 7 m después: en las curvas el vagón gira poco a poco, no a golpes en cada punto
    const A = this.at(T, s - 7, _pa), B = this.at(T, s + 7, _pb), d = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
    out.h = Math.atan2(B[0] - A[0], B[1] - A[1]); out.pitch = Math.atan2(B[2] - A[2], d);
    return out;
  }
  at(T, s, out) {
    const a = T.acc; let lo = 0, hi = a.length - 1; s = Math.max(0, Math.min(T.len, s));
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] <= s) lo = m; else hi = m; }
    const p = T.p[lo], q = T.p[hi], u = (s - a[lo]) / ((a[hi] - a[lo]) || 1);
    out[0] = p[0] + (q[0] - p[0]) * u; out[1] = p[1] + (q[1] - p[1]) * u; out[2] = p[2] + (q[2] - p[2]) * u; return out;
  }
  update(dt, hour, focus, night = 0, cars = null, skip = null) {
    this.carHits = [];
    if ((this.tt = (this.tt || 0) - dt) <= 0) { this.tt = 0.5; this.updateTunnels(focus); }
    if (this.chunks && (this.fr = (this.fr || 0) + 1) % 8 === 0) for (const c of this.chunks) { const d = Math.hypot(c.x - focus.x, c.z - focus.z) - c.r; c.b.visible = d < 3200; c.st.visible = d < 700; }
    this.near = Infinity; this.approach = 0; this.hit = null;
    if (this.regT) this.updateReg(dt, focus, cars, skip);
    if (!this.ave) return;
    this.aveAt_(this.now());
    const o = {};
    let near = this.near, nearV = -this.approach;
    for (const tr of this.aveTrips) {
      this.pose(tr.T, tr.s, o);
      const far = Math.hypot(o.x - focus.x, o.z - focus.z) > 6000 && tr !== this.ridingAve;
      if (far || tr.s < -60 || tr.s - 210 > tr.T.len) { if (tr.cars) for (const c of tr.cars) c.visible = false; continue; }
      if (!tr.cars) tr.cars = this.avePool.pop() || this.makeTrain();
      tr.cars.forEach((c, i) => {
        const s = tr.s - (12.3 + i * 25.1);
        const inside = s < 0 || s > tr.T.len; // (3.3.16) por dentro del túnel también se ve
        c.visible = !inside; if (inside) return;
        this.pose(tr.T, s, o); c.position.set(o.x, o.y, o.z); c.rotation.set(0, 0, 0); c.rotation.y = o.h; c.rotateX(-o.pitch);
        const d = Math.hypot(o.x - focus.x, o.z - focus.z);
        if (d < near && tr.v > 1) { near = d; nearV = ((o.x - focus.x) * Math.sin(c.rotation.y) + (o.z - focus.z) * Math.cos(c.rotation.y)) / (d || 1); }
        if (tr.v < 1 || tr === this.ridingAve) return; // parado en el andén no arrolla; yendo dentro, tampoco
        if (d < 2.6 && Math.abs(o.y - focus.y) < 3) this.hit = { x: o.x, z: o.z, h: c.rotation.y };
        // coches sin nadie dentro (aparcados o del tráfico) que están en la vía: el tren se los lleva por delante
        if (cars && d < 400) { const sh = Math.sin(c.rotation.y), ch = Math.cos(c.rotation.y);
          for (const car of cars) {
            if (car === skip || car.trainHit > 0 || !car.mesh.visible) continue;
            const dx = car.pos.x - o.x, dz = car.pos.z - o.z; if (dx * dx + dz * dz > 400) continue;
            const along = dx * sh + dz * ch, lat = dx * ch - dz * sh;
            if (Math.abs(along) < 13 && Math.abs(lat) < 1.7 + 1.1 * (car.s || 1) && Math.abs(car.pos.y - o.y) < 3) { car.trainHit = 3; this.carHits.push({ car, h: c.rotation.y, side: Math.sign(lat) || 1 }); }
          } }
      });
    }
    this.near = near; this.approach = -nearV; // >0 si viene hacia ti
  }
}
const _pa = [0, 0, 0], _pb = [0, 0, 0];
// (3.3.8, reporte de Darío: «las estaciones parecen cárceles, que sean más elegantes y tengan andenes») mobiliario de un
// andén: marquesina en V sobre una fila de pilares blancos, bancos, papeleras, farolas, reloj y la franja amarilla.
// Grupo local: z a lo largo de la vía (de -len/2 a len/2), x a lo ancho del andén (0 = centro, +x hacia la vía; las
// cuentas de dentro van con +x lejos de la vía y put() las pasa en espejo).
const KIT = {};
export function stationKit({ len, w, cLen, colliders, place }) {
  const M = KIT.m ||= {
    roof: reflejoAuto(new THREE.MeshStandardMaterial({ color: 0x9aa3aa, metalness: 0.55, roughness: 0.4, side: THREE.DoubleSide })),
    soffit: new THREE.MeshStandardMaterial({ color: 0xe6cfa8, emissive: 0x3a2c1a, roughness: 0.7, side: THREE.DoubleSide }), // tablilla de madera por debajo
    white: reflejoAuto(new THREE.MeshStandardMaterial({ color: 0xf2f0ea, metalness: 0.25, roughness: 0.45 })),
    dark: reflejoAuto(new THREE.MeshStandardMaterial({ color: 0x2f3438, metalness: 0.5, roughness: 0.5 })),
    wood: new THREE.MeshStandardMaterial({ color: 0x8a5a32, roughness: 0.75 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xfff4d6, emissive: 0xffe2a8, emissiveIntensity: 0.5, roughness: 0.3 }),
    yellow: new THREE.MeshBasicMaterial({ color: 0xe9c93a, side: THREE.DoubleSide }),
    face: new THREE.MeshBasicMaterial({ map: clockTex() }),
  };
  const parts = new Map(), put = (m, g, x, y, z, ry = 0, rz = 0) => { g.rotateZ(-rz); g.rotateY(ry); g.translate(-x, y, z); // x de abajo, en espejo (en el grupo +x mira a la vía)
    (parts.get(m) || parts.set(m, []).get(m)).push(g); };
  const B = (w0, h0, d0) => new THREE.BoxGeometry(w0, h0, d0), C = (r0, r1, h0, n = 10) => new THREE.CylinderGeometry(r0, r1, h0, n);
  const half = w / 2, H = 3.5, rw = w + 0.5, cx = 0.15;
  // marquesina en V: dos faldones que caen hacia la viga central, con canto
  for (const sg of [-1, 1]) {
    const k = 0.09 * sg;
    put(M.roof, B(rw / 2, 0.06, cLen), cx + sg * rw / 4, H + 0.12 + Math.abs(k) * rw / 4, 0, 0, k);
    put(M.soffit, B(rw / 2, 0.02, cLen - 0.1), cx + sg * rw / 4, H + 0.07 + Math.abs(k) * rw / 4, 0, 0, k);
    put(M.white, B(0.06, 0.32, cLen), cx + sg * rw / 2, H + 0.2 + 0.09 * rw / 2, 0);
  }
  put(M.white, B(0.3, 0.35, cLen), cx, H - 0.05, 0); // viga
  const nP = Math.max(2, Math.round(cLen / 7));
  for (let i = 0; i <= nP; i++) {
    const z = -cLen / 2 + 0.8 + (cLen - 1.6) * i / nP;
    put(M.white, C(0.11, 0.14, H, 12), cx, H / 2, z); put(M.white, B(0.9, 0.12, 0.14), cx, H - 0.25, z, 0, 0); // pilar y su ménsula
    if (place) { const [X, Z] = place(-cx, z); colliders?.addSegment?.(X - 0.15, Z, X + 0.15, Z, 'wall'); }
  }
  // bancos (mirando a la vía), papeleras y el reloj
  for (const z of [-cLen / 3, 0, cLen / 3]) {
    const bz = z + (z === 0 ? 2.2 : 0);
    put(M.wood, B(0.42, 0.06, 1.9), cx + 0.55, 0.46, bz); put(M.wood, B(0.06, 0.4, 1.9), cx + 0.78, 0.72, bz, 0, -0.15);
    for (const e of [-0.8, 0.8]) put(M.dark, B(0.4, 0.44, 0.06), cx + 0.6, 0.22, bz + e);
    put(M.dark, C(0.2, 0.17, 0.75, 10), cx + 0.7, 0.38, bz + 1.4);
  }
  put(M.dark, B(0.05, 0.9, 0.05), cx - 0.3, H - 0.5, 0); put(M.white, C(0.32, 0.32, 0.1, 18), cx - 0.3, H - 1.0, 0, 0, Math.PI / 2);
  put(M.face, C(0.29, 0.29, 0.11, 18), cx - 0.3, H - 1.0, 0, 0, Math.PI / 2);
  // farolas a lo largo del andén
  const nL = Math.max(2, Math.round(len / 18));
  for (let i = 0; i <= nL; i++) {
    const z = -len / 2 + 3 + (len - 6) * i / nL; if (Math.abs(z) < cLen / 2 + 1) continue;
    put(M.dark, C(0.06, 0.08, 4.2, 8), half - 0.35, 2.1, z); put(M.dark, B(0.6, 0.06, 0.08), half - 0.6, 4.15, z);
    put(M.lamp, B(0.32, 0.12, 0.22), half - 0.85, 4.08, z);
    if (i % 2) { put(M.wood, B(0.42, 0.06, 1.8), half - 0.6, 0.46, z + 2.5); for (const e of [-0.75, 0.75]) put(M.dark, B(0.4, 0.44, 0.06), half - 0.6, 0.22, z + 2.5 + e); }
  }
  // franja amarilla de seguridad a 60 cm del borde
  put(M.yellow, new THREE.PlaneGeometry(0.12, len - 0.4).rotateX(-Math.PI / 2), -half + 0.6, 0.012, 0);
  const g = new THREE.Group();
  for (const [m, list] of parts) { const mesh = new THREE.Mesh(list.length === 1 ? list[0] : mergeGeos(list), m); mesh.castShadow = m !== M.yellow; mesh.receiveShadow = true; g.add(mesh); }
  return g;
}
function clockTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const q = c.getContext('2d');
  q.fillStyle = '#fbfaf5'; q.fillRect(0, 0, 128, 128); q.strokeStyle = '#222'; q.lineWidth = 4; q.beginPath(); q.arc(64, 64, 58, 0, 7); q.stroke();
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; q.lineWidth = i % 3 ? 3 : 6; q.beginPath(); q.moveTo(64 + Math.sin(a) * 46, 64 - Math.cos(a) * 46); q.lineTo(64 + Math.sin(a) * 54, 64 - Math.cos(a) * 54); q.stroke(); }
  q.lineWidth = 5; q.beginPath(); q.moveTo(64, 64); q.lineTo(64 + 26, 64 - 15); q.stroke(); q.lineWidth = 3; q.beginPath(); q.moveTo(64, 64); q.lineTo(64 - 8, 64 - 42); q.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function nearestIdx(T, x, z) { let b = 0, bd = Infinity; for (let k = 0; k < T.p.length; k += 4) { const d = (T.p[k][0] - x) ** 2 + (T.p[k][1] - z) ** 2; if (d < bd) { bd = d; b = k; } }
  for (let k = Math.max(0, b - 4); k <= Math.min(T.p.length - 1, b + 4); k++) { const d = (T.p[k][0] - x) ** 2 + (T.p[k][1] - z) ** 2; if (d < bd) { bd = d; b = k; } } return b; }
function mergeGeos(list) {
  const pos = [], nor = [], idx = []; let o = 0;
  for (let g of list) { g = g.index ? g : g; const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); } for (const i of g.index.array) idx.push(i + o); o += p.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}

// el paso del tren: rugido de rodadura y aire que crece al acercarse, más agudo cuando viene y más grave al irse
export class TrainSound {
  constructor(engine, ambient) { this.engine = engine; this.ambient = ambient; }
  update(rail, cabin = 0) {
    const ctx = this.engine.ctx; if (!ctx || !rail?.tracks?.length) return;
    if (!this.g) {
      const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); let l = 0;
      for (let i = 0; i < d.length; i++) { l = (l + 0.04 * (Math.random() * 2 - 1)) / 1.04; d[i] = l * 3 + (Math.random() * 2 - 1) * 0.15; }
      const s = ctx.createBufferSource(); s.buffer = b; s.loop = true;
      this.f = ctx.createBiquadFilter(); this.f.type = 'lowpass'; this.f.frequency.value = 800; this.f.Q.value = 0.7;
      this.g = ctx.createGain(); this.g.gain.value = 0; s.connect(this.f); this.f.connect(this.g); this.g.connect(this.ambient?.bus || ctx.destination); s.start();
    }
    const t = ctx.currentTime, d = rail.near ?? Infinity, v = 1 / (1 + d / 25) ** 1.8;
    this.g.gain.setTargetAtTime(Math.min(0.7, v * 1.6) * (cabin ? 0.35 : 1), t, 0.08);
    this.f.frequency.setTargetAtTime(300 + 2600 * Math.exp(-d / 120) * (1 + 0.25 * (rail.approach || 0)), t, 0.1);
  }
}
