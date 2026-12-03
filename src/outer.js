// Entorno lejano (radio de 10 km): relieve con ortofoto, carreteras y caminos, pueblos de alrededor y encinas.
// Todo va por teselas que se construyen al acercarse y se ocultan más allá de la niebla.
import * as THREE from 'three';
import { buildBuildings, buildRoads, terrainMaterial, crownFamilies, treeWet, treeSpecies, treeParts, smoothRoads, buildBridges } from './world.js';
import { weatherize } from './weather.js';
import { waterMaterial, stillFlow } from './water.js';

const TILE = 2000; // teselas de carreteras, edificios y árboles

export class Outer {
  constructor({ data, terrain, tex, colliders, ortho, scene, base, mainMat, paint = null, treeBlock = null }) {
    Object.assign(this, { data, terrain, tex, colliders, scene, base, ortho, mainMat });
    this.group = new THREE.Group(); scene.add(this.group);
    this.shared = new Map(); this.surfaces = []; this.U = null;
    this.places = data.places || [];
    // ---- relieve por trozos de 32 x 32 celdas
    const t = data.terrain, n = t.n, cell = t.cell, o = t.origin[0], E = t.edge, h = terrain.o.h, C = 32;
    // ortofoto media: mosaico de 2 x 2 teselas de 2 km alrededor del jugador en un lienzo de 2048 px
    this.mid = null;
    if (data.mid) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 2048;
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      this.mid = { cv, g: cv.getContext('2d'), tex: { value: t }, bounds: { value: new THREE.Vector4(9e5, 9e5, 9e5 + 1, 9e5 + 1) }, key: null, imgs: new Map() };
      // y el mapa de suelo de esas mismas teselas (tierra/hierba/monte/bosque, tools/landcover.py), en otro lienzo igual
      if (data.mid.suelo) { const c2 = document.createElement('canvas'); c2.width = c2.height = 1024; const t2 = new THREE.CanvasTexture(c2); t2.anisotropy = 4; this.mid.lc = { cv: c2, g: c2.getContext('2d'), tex: { value: t2 } }; }
    }
    this.lc = this.mid?.lc ? { full: this.mid.lc.tex, fullB: this.mid.bounds, center: { value: null }, centerB: { value: new THREE.Vector4(9e5, 9e5, 9e5 + 1, 9e5 + 1) } } : null;
    const mat = terrainMaterial(ortho, ortho, data.ortho.bounds, [9e5, 9e5, 9e5 + 1, 9e5 + 1], tex, null, paint, this.mid, this.lc); // (2.8) con lo pintado en el plano lejos del pueblo
    this.terrainMat = mat; this.surfaces.push(mat);
    this.chunks = [];
    // ---- (1.64) láminas de agua de embalses y lagunas: su nivel (el de la orilla) se calcula antes que el relieve, y en
    // la rejilla lejana los fondos que asomaban hasta 0,6 m por encima del agua (orillas de barro de cuando se tomó el
    // relieve) se hunden por debajo: el embalse se ve lleno hasta su orilla y las lanchas pasan por los brazos
    const W0 = data.water || { polys: [], rivers: [] };
    this.ponds = W0.polys.map(w => {
      const hs = [];
      for (let i = 0; i < w.p.length; i++) { const a = w.p[i], b = w.p[(i + 1) % w.p.length], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10)); for (let t = 0; t < k; t++) hs.push(terrain.ground(a[0] + (b[0] - a[0]) * t / k, a[1] + (b[1] - a[1]) * t / k)); }
      hs.sort((a, b) => a - b); const y = hs[Math.floor(hs.length * 0.1)] + 0.35;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of w.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      return { p: w.p, y, x0, x1, z0, z1 };
    });
    for (const w of this.ponds) {
      const i0 = Math.max(0, Math.floor((w.x0 - o) / cell)), i1 = Math.min(n - 1, Math.ceil((w.x1 - o) / cell)), j0 = Math.max(0, Math.floor((w.z0 - o) / cell)), j1 = Math.min(n - 1, Math.ceil((w.z1 - o) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * n + i; if (h[k] <= w.y - 0.6 || h[k] > w.y + 0.6) continue;
        const x = o + i * cell, z = o + j * cell; if (Math.max(Math.abs(x), Math.abs(z)) < E - 200) continue; // el pueblo tiene su propio relieve
        if (this.waterAt(x, z) === w.y) h[k] = w.y - 0.6;
      }
    }
    const H = (i, j) => h[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
    // (2.10) más allá de 11 km del pueblo (el mundo llega ya a 22 km) los trozos van con la mitad de puntos, y con un
    // faldón que baja 25 m por su borde para tapar las rendijas con los trozos finos de al lado
    for (let cj = 0; cj < n - 1; cj += C) for (let ci = 0; ci < n - 1; ci += C) {
      const cw = Math.min(C, n - 1 - ci), cd = Math.min(C, n - 1 - cj);
      const far = Math.max(Math.abs(o + (ci + cw / 2) * cell), Math.abs(o + (cj + cd / 2) * cell)) > 11000;
      const s = far && cw % 2 === 0 && cd % 2 === 0 ? 2 : 1, W = cw / s + 1, D = cd / s + 1;
      const skirt = s > 1 ? 2 * (W + D) - 4 : 0, NV = W * D + skirt;
      const pos = new Float32Array(NV * 3), nor = new Float32Array(NV * 3), idx = [];
      for (let b = 0; b < D; b++) for (let a = 0; a < W; a++) {
        const i = ci + a * s, j = cj + b * s, k = (b * W + a) * 3;
        pos[k] = o + i * cell; pos[k + 1] = H(i, j); pos[k + 2] = o + j * cell;
        const nx = H(i - s, j) - H(i + s, j), nz = H(i, j - s) - H(i, j + s), ny = 2 * s * cell, L = Math.hypot(nx, ny, nz);
        nor[k] = nx / L; nor[k + 1] = ny / L; nor[k + 2] = nz / L;
      }
      for (let b = 0; b < D - 1; b++) for (let a = 0; a < W - 1; a++) {
        const xc = o + (ci + (a + 0.5) * s) * cell, zc = o + (cj + (b + 0.5) * s) * cell;
        if (Math.abs(xc) < E && Math.abs(zc) < E) continue; // ahí está el terreno detallado del pueblo
        const A = b * W + a, B = A + 1, Cc = A + W, Dd = Cc + 1;
        idx.push(A, Cc, B, B, Cc, Dd);
      }
      if (skirt) { // el borde, en orden, y una cinta hacia abajo
        const ring = []; for (let a = 0; a < W; a++) ring.push(a); for (let b = 1; b < D; b++) ring.push(b * W + W - 1); for (let a = W - 2; a >= 0; a--) ring.push((D - 1) * W + a); for (let b = D - 2; b > 0; b--) ring.push(b * W);
        ring.forEach((v, q) => { const k = (W * D + q) * 3; pos[k] = pos[v * 3]; pos[k + 1] = pos[v * 3 + 1] - 25; pos[k + 2] = pos[v * 3 + 2]; nor[k] = nor[v * 3]; nor[k + 1] = nor[v * 3 + 1]; nor[k + 2] = nor[v * 3 + 2]; });
        for (let q = 0; q < ring.length; q++) { const q2 = (q + 1) % ring.length, a0 = ring[q], a1 = ring[q2], b0 = W * D + q, b1 = W * D + q2; idx.push(a0, b0, a1, a1, b0, b1, a0, a1, b0, a1, b1, b0); }
      }
      if (!idx.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(NV * 2), 2));
      g.setIndex(idx); g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; this.group.add(m);
      this.chunks.push({ obj: m, box: g.boundingBox });
    }
    // ---- teselas de 2 km: carreteras, edificios y encinas, construidas al acercarse
    this.tiles = new Map();
    const tile = (x, z) => { const k = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`; if (!this.tiles.has(k)) this.tiles.set(k, { k, roads: [], b: [], trees: [], built: false, obj: null, cx: (Math.floor(x / TILE) + 0.5) * TILE, cz: (Math.floor(z / TILE) + 0.5) * TILE }); return this.tiles.get(k); };
    if (!data.roads.smoothed) smoothRoads(data.roads);
    // ---- agua: láminas de embalses y lagunas a la altura de su orilla, y ríos y arroyos como cintas
    ({ mat: this.waterMat, U: this.waterU } = waterMaterial());
    const W = W0, pondGeo = [];
    W.polys.forEach((w, wi) => {
      const y = this.ponds[wi].y;
      const shape = new THREE.Shape(w.p.map(q => new THREE.Vector2(q[0], -q[1])));
      for (const hl of w.h || []) shape.holes.push(new THREE.Path(hl.map(q => new THREE.Vector2(q[0], -q[1]))));
      const g = new THREE.ShapeGeometry(shape); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); pondGeo.push(stillFlow(g));
    });
    for (const g of pondGeo) { const m = new THREE.Mesh(g, this.waterMat); m.receiveShadow = true; m.renderOrder = 2; this.group.add(m); }
    // (1.64) los puentes sobre un embalse dejan paso a las lanchas: el tablero va al menos 3 m por encima del agua
    // (rampa suave desde los estribos). Antes el de Valparaíso quedaba a metro y medio y la lancha no pasaba
    for (const r of data.roads) {
      if (!r.bridge) continue; const P = r.deckP || r.p;
      for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5));
        for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n, wy = this.waterAt(x, z); if (wy != null && terrain.ground(x, z) < wy) (r.clr = r.clr || []).push([x, z, wy + 3, 3, 0.15]); } }
    }
    this.group.add(buildBridges(data.roads, terrain, tex, colliders));
    for (const r of data.roads) { // cada carretera se trocea por teselas
      let cur = null, curT = null; const RP = r.deckP || r.p; // los pasos elevados, con sus rampas
      for (let i = 0; i < RP.length - 1; i++) {
        const a = RP[i], b = RP[i + 1], T = tile((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        if (T !== curT) { cur = { ...r, p: [a], deckP: undefined }; curT = T; T.roads.push(cur); } // deckP: el trozo ya va en p
        cur.p.push(b);
      }
    }
    for (const r of W.rivers) {
      let cur = null, curT = null; const RP = r.deckP || r.p; // los pasos elevados, con sus rampas
      for (let i = 0; i < RP.length - 1; i++) {
        const a = RP[i], b = RP[i + 1], T = tile((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        if (T !== curT) { cur = { ...r, p: [a] }; curT = T; (T.rivers = T.rivers || []).push(cur); }
        cur.p.push(b);
      }
    }
    for (const g of data.groups) for (const b of g.b) { const c = b.p[0]; tile(c[0], c[1]).b.push(b); }
    for (const tr of data.trees) if (!treeBlock?.(tr[0], tr[1])) tile(tr[0], tr[1]).trees.push(tr); // (2.8) sin los claros del plano
    // encina: copa ancha y achaparrada, tronco corto
    this.fams = crownFamilies(); this.wet = treeWet(data.water); this.trunk = new THREE.CylinderGeometry(0.13, 0.21, 2, 5); this.trunk.translate(0, 1, 0);
    this.leafMat = new THREE.MeshStandardMaterial({ map: tex.leaves, color: 0x9aa884, roughness: 0.95, flatShading: true });
    this.barkMat = new THREE.MeshStandardMaterial({ map: tex.bark, roughness: 1 });
    this.queue = [];
  }
  // cauces: cinta de agua siguiendo el fondo del valle
  riverMesh(list) {
    const pos = [], idx = [], flow = [];
    for (const r of list) {
      const sp = r.w > 6 ? 0.5 : 0.8; // m/s: los arroyos estrechos corren más
      const P = []; for (let i = 0; i < r.p.length - 1; i++) { const a = r.p[i], b = r.p[i + 1], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8)); for (let t = 0; t < k; t++) P.push([a[0] + (b[0] - a[0]) * t / k, a[1] + (b[1] - a[1]) * t / k]); }
      P.push(r.p[r.p.length - 1]);
      const hw = r.w / 2; let prevHid = true;
      P.forEach((p, i) => {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
        // un cauce que va pegado a lo largo de una calle o carretera (en los pueblos suelen ir canalizados por debajo,
        // y en el mapa a veces están corridos unos metros) no se pinta: si no, la calle sale inundada
        const hid = this.alongRoad(p[0], p[1], dx / L, dz / L, hw) || this.waterAt(p[0], p[1]) != null; // dentro de un embalse el cauce no se pinta: dejaba una raya por el medio
        const y = Math.min(this.terrain.ground(p[0] + nx * hw, p[1] + nz * hw), this.terrain.ground(p[0] - nx * hw, p[1] - nz * hw), this.terrain.ground(p[0], p[1])) + 0.25;
        const o = pos.length / 3; pos.push(p[0] + nx * hw, y, p[1] + nz * hw, p[0] - nx * hw, y, p[1] - nz * hw); flow.push(dx / L * sp, dz / L * sp, dx / L * sp, dz / L * sp);
        if (i && !(hid && prevHid)) idx.push(o - 2, o, o - 1, o - 1, o, o + 1);
        prevHid = hid;
      });
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2)); g.setIndex(idx); g.computeVertexNormals();
    // la orientación de cada cinta depende del sentido del cauce: normales siempre hacia arriba
    const nr = g.attributes.normal; for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 0, 1, 0);
    const m = new THREE.Mesh(g, this.waterMat); m.renderOrder = 2; return m;
  }
  // ¿va este tramo de cauce (dirección ux, uz) a lo largo de una calle o carretera que lo pisa?
  alongRoad(x, z, ux, uz, hw) {
    if (!this.rh) { // todas las vías (también caminos y pistas), troceadas en celdas de 20 m
      this.rh = new Map();
      // (2.10) solo las celdas por donde pasa algún cauce (y sus vecinas): con 22 km la rejilla de todas las vías ocupaba ~50 MB
      const near = new Set(), cell = (x, z) => Math.floor(x / 20) * 100003 + Math.floor(z / 20);
      for (const rv of this.data.water?.rivers || []) for (let i = 0; i < rv.p.length - 1; i++) {
        const [ax, az] = rv.p[i], [bx, bz] = rv.p[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 10);
        for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; for (let gi = -1; gi <= 1; gi++) for (let gj = -1; gj <= 1; gj++) near.add(cell(x + gi * 20, z + gj * 20)); }
      }
      for (const r of this.data.roads) for (let i = 0; i < r.p.length - 1; i++) {
        const [ax, az] = r.p[i], [bx, bz] = r.p[i + 1], s = { ax, az, bx, bz, hw: (r.w || 4) / 2 }, n = Math.ceil(Math.hypot(bx - ax, bz - az) / 10);
        const keys = new Set(); for (let k = 0; k <= n; k++) keys.add(Math.floor((ax + (bx - ax) * k / n) / 20) * 100003 + Math.floor((az + (bz - az) * k / n) / 20));
        for (const key of keys) { if (!near.has(key)) continue; let l = this.rh.get(key); if (!l) this.rh.set(key, l = []); l.push(s); }
      }
    }
    const rl = this.rh;
    for (let gi = -1; gi <= 1; gi++) for (let gj = -1; gj <= 1; gj++) {
      const l = rl.get((Math.floor(x / 20) + gi) * 100003 + Math.floor(z / 20) + gj); if (!l) continue;
      for (const s of l) {
        const dx = s.bx - s.ax, dz = s.bz - s.az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / L2));
        if (Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) > s.hw + hw + 6) continue;
        if (Math.abs(ux * dx + uz * dz) / Math.sqrt(L2) > 0.7) return true;
      }
    }
    return false;
  }
  // ¿hay agua aquí? (embalses y lagunas): el coche se frena
  waterAt(x, z) {
    for (const w of this.ponds) {
      if (x < w.x0 || x > w.x1 || z < w.z0 || z > w.z1) continue;
      let c = false; const p = w.p;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
      if (c) return w.y;
    }
    return null;
  }
  // ortofoto de detalle del pueblo más cercano (se carga al acercarse)
  detail(pos) {
    const list = this.data.detail || []; let best = null, bd = 1600;
    for (const d of list) { const k = Math.hypot(d.c[0] - pos.x, d.c[1] - pos.z); if (k < bd) { bd = k; best = d; } }
    if (!best || best === this.curDetail || this.loadingDetail) return;
    this.loadingDetail = true;
    new THREE.TextureLoader().load(this.base + best.file, t => {
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.loadingDetail = false;
      const u = this.terrainMat.userData; if (!u.tC) { u.tC = { value: this.ortho }; u.cB = { value: new THREE.Vector4(9e5, 9e5, 9e5 + 1, 9e5 + 1) }; } // aún sin compilar: el shader cogerá estos
      const old = this.curDetail && u.tC.value; u.tC.value = t; u.cB.value.set(...best.bounds);
      const mu = this.mainMat?.userData; if (mu?.tV) { mu.tV.value = t; mu.vB.value.set(...best.bounds); } // también en el mapa del pueblo (Villanueva queda dentro)
      if (old && old !== this.ortho) old.dispose(); this.curDetail = best;
      if (this.lc && best.suelo) new THREE.TextureLoader().load(this.base + best.suelo, s => { // su mapa de suelo, con los mismos límites
        if (this.curDetail !== best) { s.dispose(); return; } s.anisotropy = 4; this.lc.center.value?.dispose(); this.lc.center.value = s; this.lc.centerB.value.set(...best.bounds);
      });
    }, undefined, () => { this.loadingDetail = false; this.curDetail = best; });
  }
  // mosaico de ortofoto media: se recompone al acercarse a otra esquina de la rejilla de 2 km
  midUpdate(pos) {
    const M = this.mid, d = this.data.mid; if (!M) return;
    const T = d.tile, ci = Math.round((pos.x - d.x0) / T), cj = Math.round((pos.z - d.z0) / T), key = `${ci},${cj}`;
    if (key === M.key || M.busy) return;
    M.busy = true;
    const want = [];
    for (const [a, b] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
      const i = ci + a, j = cj + b;
      want.push([i, j, i >= 0 && j >= 0 && i < d.n && j < d.n ? this.base + d.file.replace('{i}', i).replace('{j}', j) : null]);
    }
    if (M.lc) for (const w of want.slice(0, 4)) want.push([w[0], w[1], w[2] && this.base + d.suelo.replace('{i}', w[0]).replace('{j}', w[1])]);
    const load = (url) => {
      if (!url) return Promise.resolve(null);
      if (M.imgs.has(url)) return M.imgs.get(url);
      const p = new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
      M.imgs.set(url, p); if (M.imgs.size > 24) M.imgs.delete(M.imgs.keys().next().value);
      return p;
    };
    Promise.all(want.map(w => load(w[2]))).then(ims => {
      M.busy = false; const g = M.g; g.clearRect(0, 0, 2048, 2048);
      ims.slice(0, 4).forEach((im, k) => { if (im) g.drawImage(im, (k % 2) * 1024, (k >> 1) * 1024, 1024, 1024); });
      if (M.lc) { const h = M.lc.g; h.clearRect(0, 0, 1024, 1024); ims.slice(4).forEach((im, k) => { if (im) h.drawImage(im, (k % 2) * 512, (k >> 1) * 512, 512, 512); }); M.lc.tex.value.needsUpdate = true; }
      const x0 = d.x0 + (ci - 1) * T, z0 = d.z0 + (cj - 1) * T;
      M.bounds.value.set(x0, z0 + 2 * T, x0 + 2 * T, z0); M.tex.value.needsUpdate = true; M.key = key; // fila de arriba = norte (z menor), como las demás
    });
  }
  setWeather(U) { this.U = U; for (const m of this.surfaces) weatherize(m, U); }
  // un material por textura para todas las teselas (menos programas y cambios de estado)
  share(obj) {
    obj.traverse(o => {
      if (!o.isMesh) return; const m = o.material;
      const key = `${m.type}|${m.map?.uuid || ''}|${m.color?.getHex()}|${m.side}|${m.transparent}|${o.isInstancedMesh}`;
      if (this.shared.has(key)) { if (m !== this.shared.get(key)) m.dispose(); o.material = this.shared.get(key); return; }
      this.shared.set(key, m);
      const t = this.tex, surf = m.map && (m.map === t.roof || m.map === t.flatRoof || m.map === t.asphalt || m.map === t.concrete || m.map === t.dirt);
      if (surf) { this.surfaces.push(m); if (this.U) weatherize(m, this.U); }
    });
  }
  // (1.91, rendimiento) una tesela se construye por partes, una en cada fotograma (calles; casas; ríos y encinas), en vez
  // de todo de golpe (0,2-0,3 s de tirón en cada tesela nueva); build(T) la hace entera de una vez (al cargar partida)
  build(T) { while (!this.buildStep(T)); }
  buildStep(T) {
    if (!T.obj) {
      T.obj = new THREE.Group(); T.cols = []; T.treeCells = []; T.steps = [];
      const g = T.obj;
      for (let i = 0; i < T.roads.length; i += 25) { const part = T.roads.slice(i, i + 25); T.steps.push(() => g.add(buildRoads({ roads: part, style: 'rural', step: 6, lift: 0.14, groundMat: this.terrainMat }, this.terrain, this.tex, null))); }
      for (let i = 0; i < T.b.length; i += 250) { const part = T.b.slice(i, i + 250); T.steps.push(() => g.add(buildBuildings({ buildings: part, style: 'rural' }, this.terrain, this.tex, this.colliders))); }
      if (T.rivers) T.steps.push(() => g.add(this.riverMesh(T.rivers)));
      if (T.trees.length) T.steps.push(() => this.buildTrees(T));
      if (!T.steps.length) T.steps.push(() => {});
    }
    const g = T.obj;
    this.colliders.record(true);
    T.steps.shift()();
    T.cols.push(...this.colliders.record(false));
    if (T.steps.length) return false;
    this.share(g);
    T.built = true; this.group.add(g); this.treeVis(T, this.lastPos || { x: T.cx, z: T.cz }, this.lastFar || 2800);
    return true;
  }
  // encinas por zonas de 500 m, cada una con su esfera: las que no se ven, o quedan lejos, no se dibujan
  buildTrees(T) {
    const g = T.obj, SUB = 500, by = new Map();
    for (const tr of T.trees) { const k = Math.floor(tr[0] / SUB) + ',' + Math.floor(tr[1] / SUB); let a = by.get(k); if (!a) by.set(k, a = []); a.push(tr); }
    for (const [k, list] of by) {
      const parts = list.map(([x, z, sc]) => treeParts(x, this.terrain.height(x, z), z, sc, treeSpecies(x, z, this.wet), 1.15));
      const trunks = new THREE.InstancedMesh(this.trunk, this.barkMat, list.length), crowns = [];
      parts.forEach((P, i) => trunks.setMatrixAt(i, P[0]));
      for (let f = 0; f < this.fams.length; f++) {
        const mine = parts.filter(P => P[3] === f); if (!mine.length) continue;
        const cm = new THREE.InstancedMesh(this.fams[f][1], this.leafMat, mine.length); mine.forEach((P, i) => { cm.setMatrixAt(i, P[1]); cm.setColorAt(i, P[2]); });
        cm.computeBoundingSphere(); cm.boundingSphere.radius += 10; crowns.push({ mesh: cm, f }); g.add(cm);
      }
      list.forEach(([x, z, sc]) => { const r = 0.35 * sc; this.colliders.addSegment(x - r, z, x + r, z, 'tree'); this.colliders.addSegment(x, z - r, x, z + r, 'tree'); });
      trunks.computeBoundingSphere(); g.add(trunks); const [ci, cj] = k.split(',').map(Number);
      T.treeCells.push({ x: (ci + 0.5) * SUB, z: (cj + 0.5) * SUB, crowns, trunks });
    }
  }
  treeVis(T, pos, far) {
    const R = Math.max(500, far * 0.7) + 250;
    for (const c of T.treeCells || []) {
      const d = Math.hypot(c.x - pos.x, c.z - pos.z); c.trunks.visible = d < 650;
      for (const o of c.crowns) { o.mesh.visible = d < R; o.mesh.castShadow = d < 450; const gg = this.fams[o.f][d < 1100 ? 1 : 2]; if (o.mesh.geometry !== gg) o.mesh.geometry = gg; }
    }
  }
  // tesela que ha quedado muy atrás: se libera su memoria (geometrías en la GPU y colisiones); se reconstruye si vuelves
  free(T) {
    this.group.remove(T.obj);
    T.obj.traverse(o => { if (o.geometry && o.geometry !== this.trunk && !this.fams.some(F => F.includes(o.geometry))) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
    this.colliders.removeRecorded(T.cols);
    T.obj = null; T.built = false; T.cols = null; T.treeCells = null; T.steps = null;
  }
  // visibilidad por distancia (la niebla tapa lo de más allá) y construcción progresiva
  update(pos, far) {
    this.waterU.uT.value = performance.now() / 1000 % 3600; this.waterU.uSky.value.copy(this.scene.fog.color);
    const R = far + 150; this.lastPos = { x: pos.x, z: pos.z }; this.lastFar = far;
    for (const c of this.chunks) {
      const b = c.box, dx = Math.max(b.min.x - pos.x, 0, pos.x - b.max.x), dz = Math.max(b.min.z - pos.z, 0, pos.z - b.max.z);
      c.obj.visible = dx * dx + dz * dz < R * R;
    }
    const q = this.queue;
    if ((this._t = (this._t || 0) + 1) % 10) { if (q.length && (this._t & 1) === 0 && this.buildStep(q[0])) q.shift(); return; }
    this.scan(pos, Math.min(R, far * 0.6 + 150)); this.detail(pos); this.midUpdate(pos); // (1.91) calles, casas y encinas: hasta ~60 % de la niebla (el relieve con la foto, hasta el final)
  }
  scan(pos, R) {
    const want = [];
    for (const T of this.tiles.values()) {
      const dx = Math.max(Math.abs(pos.x - T.cx) - TILE / 2, 0), dz = Math.max(Math.abs(pos.z - T.cz) - TILE / 2, 0), d = Math.hypot(dx, dz);
      // (1.91) se construye a menos de 100 m del límite de la vista (antes 300) y se libera a 700 m (antes 1,5 km):
      // menos teselas cargadas a la vez, y lo que queda atrás deja sitio a lo que viene
      if (T.built) { T.obj.visible = d < R; if (d > R + 700) this.free(T); else if (T.obj.visible) this.treeVis(T, pos, this.lastFar); }
      else if (d < R + 100 && !this.queue.includes(T)) want.push([d, T]);
    }
    // lo que ya no hace falta sale de la cola (una tesela a medias se termina para no dejar trozos sueltos)
    this.queue = this.queue.filter(T => T.obj || this.#near(T, pos, R + 100));
    want.sort((a, b) => a[0] - b[0]); for (const [, T] of want) this.queue.push(T);
    this.queue.sort((a, b) => (b.obj ? 1 : 0) - (a.obj ? 1 : 0) || this.#dist(a, pos) - this.#dist(b, pos));
  }
  #dist(T, pos) { return Math.hypot(Math.max(Math.abs(pos.x - T.cx) - TILE / 2, 0), Math.max(Math.abs(pos.z - T.cz) - TILE / 2, 0)); }
  #near(T, pos, R) { return this.#dist(T, pos) < R; }
  // construir ya lo que rodea al jugador (al cargar una partida lejos del pueblo)
  prime(pos, far) { this.update(pos, far); this.scan(pos, Math.min(far + 150, far * 0.6 + 150)); while (this.queue.length) this.build(this.queue.shift()); }
  placeName(x, z) {
    let best = null, bd = 1400;
    for (const p of this.places) { const d = Math.hypot(p.c[0] - x, p.c[1] - z); if (d < bd && p.kind !== 'locality' && p.kind !== 'isolated_dwelling') { bd = d; best = p; } }
    return best?.name;
  }
}
