// Ferrocarril: la línea de alta velocidad Olmedo–Zamora–Galicia que cruza al norte del pueblo (vía doble con
// balasto, traviesas, carriles y catenaria; el viaducto sobre el embalse de Agavanzal; bocas de túnel) y la vía
// convencional Zamora–A Coruña. Los trenes de alta velocidad pasan cada dos horas (de juego) en cada sentido.
// Datos: public/world/<mapa>/rail.json (tools/build_rail.py).
import * as THREE from 'three';
import { GeoBuilder } from './world.js';

const GAUGE = 1.435, SPEED = 75; // ancho internacional; ~270 km/h

// pasos superiores: donde una carretera cruza por puente sobre la vía, se reparte lo que falta hasta 7,6 m de gálibo
// (catenaria) entre bajar la vía (desmonte más hondo, en suave a lo largo de 300 m) y subir el puente (un montecito
// de tierra en cada estribo). Va antes de applyRail; devuelve los montículos y deja en cada puente r.clr los puntos de cruce
export const CLEAR = 7.6;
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
        hits.push({ t, ac: t.acc[k] + (t.acc[k + 1] - t.acc[k]) * v, x, z, ry: c[2] + (d[2] - c[2]) * v, deck });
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
    if (lift > 0.2) { const R = Math.max(25, lift / 0.12); mounds.push([P[0][0], P[0][1], ha + lift, lift, R], [P[P.length - 1][0], P[P.length - 1][1], hb + lift, lift, R]); }
  }
  for (const t of rail.tracks) if (t.drops.length) for (let k = 0; k < t.p.length; k++) {
    let d = 0; for (const [ac, dr] of t.drops) { const x = Math.abs(t.acc[k] - ac); if (x < 300) d = Math.max(d, dr * 0.5 * (1 + Math.cos(Math.PI * x / 300))); }
    t.p[k][2] -= d;
  }
  return mounds;
}

// el terreno se acomoda a la vía: explanada de 14 m a la altura del balasto y taludes de desmonte y terraplén
export function applyRail(terrain, rail, mounds = []) {
  if (!rail?.tracks?.length) return;
  const grids = [{ h: terrain.h, n: terrain.n, cell: terrain.cell, ox: terrain.ox, oz: terrain.oz, inner: true }];
  if (terrain.o) grids.push({ h: terrain.o.h, n: terrain.o.n, cell: terrain.o.cell, ox: terrain.o.ox, oz: terrain.o.oz });
  for (const G of grids) {
    const best = new Map(), core = 7 + (G.inner ? 0 : G.cell * 1.15), R = core + 30;
    for (const t of rail.tracks) {
      const P = t.p;
      for (let k = 0; k < P.length - 1; k++) {
        if (t.f[k] !== 'n' || t.f[k + 1] !== 'n') continue;
        const [ax, az, ay] = P[k], [bx, bz, by] = P[k + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
        const i0 = Math.floor((Math.min(ax, bx) - R - G.ox) / G.cell), i1 = Math.ceil((Math.max(ax, bx) + R - G.ox) / G.cell);
        const j0 = Math.floor((Math.min(az, bz) - R - G.oz) / G.cell), j1 = Math.ceil((Math.max(az, bz) + R - G.oz) / G.cell);
        for (let j = Math.max(0, j0); j <= Math.min(G.n - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(G.n - 1, i1); i++) {
          const x = G.ox + i * G.cell, z = G.oz + j * G.cell, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
          const d = Math.hypot(x - ax - dx * u, z - az - dz * u), key = j * G.n + i, b = best.get(key);
          if (!b || d < b[0]) best.set(key, [d, ay + (by - ay) * u - 0.9]);
        }
      }
    }
    for (const [key, [d, y]] of best) {
      const h = G.h[key];
      if (d < core) G.h[key] = y;
      else if (h > y) G.h[key] = Math.min(h, y + (d - core) * 1.0);   // desmonte
      else G.h[key] = Math.max(h, y - (d - core) * 0.6);              // terraplén
    }
    // montecitos de los estribos de los pasos superiores (fuera de la explanada de la vía)
    for (const [mx, mz, top, lift, R0] of mounds) {
      const R = Math.max(R0, G.cell * 1.2);
      const i0 = Math.max(0, Math.floor((mx - R - G.ox) / G.cell)), i1 = Math.min(G.n - 1, Math.ceil((mx + R - G.ox) / G.cell));
      const j0 = Math.max(0, Math.floor((mz - R - G.oz) / G.cell)), j1 = Math.min(G.n - 1, Math.ceil((mz + R - G.oz) / G.cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const key = j * G.n + i, d = Math.hypot(G.ox + i * G.cell - mx, G.oz + j * G.cell - mz); if (d > R) continue;
        const b = best.get(key); if (b && b[0] < core + G.cell) continue; // que la malla interpolada no tape la vía
        const k = d / R; G.h[key] = Math.max(G.h[key], top - lift * k * k * (3 - 2 * k));
      }
    }
  }
}

function ballastTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#7d776f'; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 2600; i++) { const v = 90 + Math.random() * 90 | 0; g.fillStyle = `rgb(${v},${v - 4},${v - 10})`; g.fillRect(Math.random() * 128, Math.random() * 256, 2, 2); }
  for (const y of [40, 168]) { g.fillStyle = '#b9b4aa'; g.fillRect(14, y, 100, 30); g.fillStyle = '#9d988f'; g.fillRect(14, y + 24, 100, 6); } // traviesas de hormigón cada 0,6 m
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class Rail {
  constructor(rail, { terrain, colliders, scene, roads = [] }) {
    this.group = new THREE.Group(); this.tracks = []; this.trains = []; this.terrain = terrain;
    if (!rail?.tracks?.length) return;
    const bal = new GeoBuilder(), steel = new GeoBuilder(), conc = new GeoBuilder(), dark = new GeoBuilder();
    for (const t of rail.tracks) {
      const P = t.p, N = P.length, acc = [0];
      for (let k = 1; k < N; k++) acc.push(acc[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
      const nrm = P.map((_, k) => { const a = P[Math.max(0, k - 1)], b = P[Math.min(N - 1, k + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; });
      const T = { ...t, acc, nrm, len: acc[N - 1] }; this.tracks.push(T);
      const at = (k, o, dy = 0) => [P[k][0] + nrm[k][0] * o, P[k][2] + dy, P[k][1] + nrm[k][1] * o];
      for (let k = 0; k < N - 1; k++) {
        if (t.f[k] === 't' && t.f[k + 1] === 't') continue; // dentro del túnel no se ve
        if (t.f[k] === 'n' && t.f[k + 1] === 'n') terrain.addDeck?.(P[k][0], P[k][1], P[k + 1][0], P[k + 1][1], P[k][2] - 0.22, P[k + 1][2] - 0.22, 2.2); // se pisa el balasto, no el suelo de debajo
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
      for (let k = 1; k < N; k++) if ((t.f[k] === 't') !== (t.f[k - 1] === 't')) {
        const kk = t.f[k] === 't' ? k : k - 1, n = nrm[kk], y = P[kk][2] - 0.8, x = P[kk][0], z = P[kk][1];
        const q = (o0, o1, y0, y1, B) => { const a = [x + n[0] * o0, y + y0, z + n[1] * o0], b = [x + n[0] * o1, y + y0, z + n[1] * o1]; B.quad(a, b, [b[0], y + y1, b[2]], [a[0], y + y1, a[2]], [0, 0], [1, 0], [1, 1], [0, 1]); };
        q(-4.5, -3.2, 0, 8.5, conc); q(3.2, 4.5, 0, 8.5, conc); q(-4.5, 4.5, 7.2, 9, conc); q(-3.2, 3.2, 0, 7.2, dark);
      }
    }
    // viaductos y puentes: un tablero para las dos vías, con pretiles y pilas hasta el fondo
    const hs = this.tracks.filter(t => t.hs);
    if (hs.length) {
      const A = hs[0], B = hs[1], P = A.p, N = P.length;
      // pilas cada ~50 m, pero no en medio de un camino o carretera: se corren unos metros por el tablero
      const near = []; for (const r of roads) for (let i = 0; i < r.p.length - 1; i++) near.push([r.p[i], r.p[i + 1], (r.w || 4) / 2 + 6]);
      const onRoad = (k) => near.some(([a, b, cl]) => { const x = P[k][0], z = P[k][1], dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < cl; });
      const pierAt = new Set();
      for (let k = 0; k < N - 1; k++) if (Math.floor(A.acc[k + 1] / 50) > Math.floor(A.acc[k] / 50)) {
        for (const dk of [0, 1, -1, 2, -2, 3, -3]) { const kk = k + dk; if (kk >= 0 && kk < N - 1 && A.f[kk] === 'b' && A.f[kk + 1] === 'b' && !onRoad(kk)) { pierAt.add(kk); break; } }
      }
      for (let k = 0; k < N - 1; k++) {
        if (A.f[k] !== 'b' && A.f[k + 1] !== 'b') continue;
        let off = 0, wd = 7; // si hay otra vía al lado, el tablero cubre las dos
        if (B) { const q = B.p[nearestIdx(B, P[k][0], P[k][1])], s = (q[0] - P[k][0]) * A.nrm[k][0] + (q[1] - P[k][1]) * A.nrm[k][1]; off = s / 2; wd = 7 + Math.abs(s); }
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
    }
    const tb = ballastTex();
    const mk = (b, mat, shadow = false) => { if (!b.pos.length) return; const m = new THREE.Mesh(b.build(), mat); m.receiveShadow = true; m.castShadow = shadow; this.group.add(m); };
    mk(bal, new THREE.MeshStandardMaterial({ map: tb, roughness: 1, side: THREE.DoubleSide }));
    mk(steel, new THREE.MeshStandardMaterial({ color: 0x9a9894, metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide }));
    mk(conc, new THREE.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.9, side: THREE.DoubleSide }), true);
    mk(dark, new THREE.MeshBasicMaterial({ color: 0x050505 }));
    this.buildCatenary();
    // trenes: uno de cada sentido cada dos horas; el sentido de cada vía, circulando por la derecha
    const A = hs[0], B = hs[1];
    if (A) {
      A.dir = 1; if (B) { const k = Math.floor(A.p.length / 2), q = B.p[nearestIdx(B, A.p[k][0], A.p[k][1])], s = (q[0] - A.p[k][0]) * A.nrm[k][0] + (q[1] - A.p[k][1]) * A.nrm[k][1]; A.dir = s > 0 ? 1 : -1; B.dir = -A.dir; }
      // normal (-dz, dx) apunta a la izquierda del avance: si la otra vía está a la izquierda, se circula por la derecha
      this.lines = [A, B].filter(Boolean); this.lines.forEach((T, i) => { T.offset = i; T.lastSlot = null; });
    }
    this.carMats = null; scene.add(this.group);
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
      const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x8c8f92, metalness: 0.6, roughness: 0.5 }), masts.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
      masts.forEach(([x, y, z, r], i) => { q.setFromAxisAngle(up, r); m.compose(new THREE.Vector3(x, y, z), q, one); im.setMatrixAt(i, m); });
      im.castShadow = true; this.group.add(im);
    }
    if (mid.length) { // mástil central: brazos de 2,35 m (media entrevía típica) a cada lado, escalados a la entrevía real
      const pole = new THREE.BoxGeometry(0.3, 7.8, 0.3); pole.translate(0, 3.9, 0);
      const arm = new THREE.BoxGeometry(0.1, 0.1, 2); arm.translate(0, 6.6, 0);
      const im = new THREE.InstancedMesh(pole, new THREE.MeshStandardMaterial({ color: 0x8c8f92, metalness: 0.6, roughness: 0.5 }), mid.length), ia = new THREE.InstancedMesh(arm, im.material, mid.length);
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
      this.carMats = { body: new THREE.MeshStandardMaterial({ map: t, roughness: 0.35, metalness: 0.2 }), plain: new THREE.MeshStandardMaterial({ color: 0xf3f3f1, roughness: 0.35, metalness: 0.2 }), glass: new THREE.MeshStandardMaterial({ color: 0x1d2329, roughness: 0.1, metalness: 0.5 }), under: new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.8 }), light: new THREE.MeshBasicMaterial({ color: 0xfff6d8 }) };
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
  // posición a s metros del principio de la vía
  pose(T, s, out) {
    const a = T.acc; let lo = 0, hi = a.length - 1; s = Math.max(0, Math.min(T.len, s));
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] <= s) lo = m; else hi = m; }
    const p = T.p[lo], q = T.p[hi], u = (s - a[lo]) / ((a[hi] - a[lo]) || 1);
    out.x = p[0] + (q[0] - p[0]) * u; out.z = p[1] + (q[1] - p[1]) * u; out.y = p[2] + (q[2] - p[2]) * u;
    out.h = Math.atan2(q[0] - p[0], q[1] - p[1]); out.pitch = Math.atan2(q[2] - p[2], a[hi] - a[lo] || 1);
    return out;
  }
  update(dt, hour, focus, night = 0, cars = null, skip = null) {
    if (!this.lines) return;
    this.carHits = [];
    // salidas: vía 0 a las horas pares, vía 1 a las impares (cada dos horas en cada sentido)
    for (const T of this.lines) {
      const slot = Math.floor((hour - T.offset + 24) / 2);
      if (T.lastSlot !== null && slot !== T.lastSlot) this.trains.push({ T, s: T.dir > 0 ? -250 : T.len + 250, cars: this.makeTrain() });
      T.lastSlot = slot;
    }
    const o = {}, pos = new THREE.Vector3();
    let near = Infinity, nearV = 0; this.hit = null;
    for (const tr of [...this.trains]) {
      tr.s += tr.T.dir * SPEED * dt;
      const done = tr.T.dir > 0 ? tr.s - 220 > tr.T.len : tr.s + 220 < 0;
      if (done) { for (const c of tr.cars) this.group.remove(c); this.trains.splice(this.trains.indexOf(tr), 1); continue; }
      tr.cars.forEach((c, i) => {
        const s = tr.s - tr.T.dir * (12.3 + i * 25.1);
        const inside = s < 0 || s > tr.T.len || tr.T.f[Math.min(tr.T.f.length - 1, Math.floor(s / 10))] === 't';
        c.visible = !inside; if (inside) return;
        this.pose(tr.T, s, o); c.position.set(o.x, o.y, o.z); c.rotation.set(0, 0, 0); c.rotation.y = o.h + (tr.T.dir < 0 ? Math.PI : 0); c.rotateX(-o.pitch * tr.T.dir);
        const d = Math.hypot(o.x - focus.x, o.z - focus.z);
        if (d < near) { near = d; nearV = ((o.x - focus.x) * Math.sin(c.rotation.y) + (o.z - focus.z) * Math.cos(c.rotation.y)) / (d || 1); }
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
    const ctx = this.engine.ctx; if (!ctx || !rail?.lines) return;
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
