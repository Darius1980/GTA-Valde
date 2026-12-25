// Entorno lejano (radio de 10 km): relieve con ortofoto, carreteras y caminos, pueblos de alrededor y encinas.
// Todo va por teselas que se construyen al acercarse y se ocultan más allá de la niebla.
import * as THREE from 'three';
import { buildBuildings, buildRoads, terrainMaterial, crownFamilies, farLeafMaterial, treeWet, treeSpecies, treeParts, smoothRoads, buildBridges, OUT_C, findIslands, findBlocks } from './world.js';
import { weatherize } from './weather.js';
import { reflejo } from './reflejos.js';
import { waterMaterial, stillFlow } from './water.js';
import { wetMirror } from './reflejo.js';

const TILE = 2000; // teselas de carreteras, edificios y árboles

export class Outer {
  constructor({ data, terrain, tex, colliders, ortho, scene, base, mainMat, paint = null, treeBlock = null, v = '' }) {
    Object.assign(this, { data, terrain, tex, colliders, scene, base, ortho, mainMat, v });
    this.group = new THREE.Group(); scene.add(this.group);
    this.shared = new Map(); this.surfaces = []; this.U = null;
    this.places = data.places || [];
    // ---- relieve por trozos de 32 x 32 celdas
    const t = data.terrain, n = t.nx || t.n, nz = t.nz || t.n, cell = t.cell, o = t.origin[0], oz = t.origin[1], E = t.edge, h = terrain.o.h, C = OUT_C; // (3.3) rejilla rectangular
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
      if (w.lv != null) { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of w.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { p: w.p, h: w.h, y: w.lv, x0, x1, z0, z1 }; } // (3.3.55) nivel de embalses.js, sacado antes de hundir el vaso
      const hs = [];
      for (let i = 0; i < w.p.length; i++) { const a = w.p[i], b = w.p[(i + 1) % w.p.length], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10)); for (let t = 0; t < k; t++) hs.push(terrain.ground(a[0] + (b[0] - a[0]) * t / k, a[1] + (b[1] - a[1]) * t / k)); }
      hs.sort((a, b) => a - b); const y = hs[Math.floor(hs.length * 0.1)] + 0.35;
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of w.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      return { p: w.p, y, x0, x1, z0, z1 };
    });
    this.pg = new Map(); // (3.3.55) rejilla de 1 km con los embalses que la tocan: waterAt sin recorrer los 1.300 trozos
    for (const w of this.ponds) for (let i = Math.floor(w.x0 / 1000); i <= Math.floor(w.x1 / 1000); i++) for (let j = Math.floor(w.z0 / 1000); j <= Math.floor(w.z1 / 1000); j++) { const k = i * 4099 + j; if (!this.pg.has(k)) this.pg.set(k, []); this.pg.get(k).push(w); }
    for (const w of this.ponds) {
      const i0 = Math.max(0, Math.floor((w.x0 - o) / cell)), i1 = Math.min(n - 1, Math.ceil((w.x1 - o) / cell)), j0 = Math.max(0, Math.floor((w.z0 - oz) / cell)), j1 = Math.min(nz - 1, Math.ceil((w.z1 - oz) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const k = j * n + i; if (h[k] <= w.y - 0.6 || h[k] > w.y + 0.6) continue;
        const x = o + i * cell, z = oz + j * cell; if (Math.max(Math.abs(x), Math.abs(z)) < E - 200) continue; // el pueblo tiene su propio relieve
        if (this.waterAt(x, z) === w.y) h[k] = w.y - 0.6;
      }
    }
    const H = (i, j) => h[Math.min(nz - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
    // (2.10) más allá de 11 km del pueblo (el mundo llega ya a 22 km) los trozos van con la mitad de puntos, y con un
    // faldón que baja 25 m por su borde para tapar las rendijas con los trozos finos de al lado
    // (3.3) con 96 x 80 km los trozos se hacen al acercarse (cerca de la niebla) y se liberan al alejarse
    this.makeChunk = (ci, cj) => {
      const cw = Math.min(C, n - 1 - ci), cd = Math.min(C, nz - 1 - cj);
      const s = terrain.outerStep(ci, cj), W = cw / s + 1, D = cd / s + 1;
      const skirt = s > 1 ? 2 * (W + D) - 4 : 0, NV = W * D + skirt;
      const pos = new Float32Array(NV * 3), nor = new Float32Array(NV * 3), idx = [];
      for (let b = 0; b < D; b++) for (let a = 0; a < W; a++) {
        const i = ci + a * s, j = cj + b * s, k = (b * W + a) * 3;
        pos[k] = o + i * cell; pos[k + 1] = H(i, j); pos[k + 2] = oz + j * cell;
        const nx = H(i - s, j) - H(i + s, j), nz = H(i, j - s) - H(i, j + s), ny = 2 * s * cell, L = Math.hypot(nx, ny, nz);
        nor[k] = nx / L; nor[k + 1] = ny / L; nor[k + 2] = nz / L;
      }
      for (let b = 0; b < D - 1; b++) for (let a = 0; a < W - 1; a++) {
        const xc = o + (ci + (a + 0.5) * s) * cell, zc = oz + (cj + (b + 0.5) * s) * cell;
        if (Math.abs(xc) < E && Math.abs(zc) < E) continue; // ahí está el terreno detallado del pueblo
        const A = b * W + a, B = A + 1, Cc = A + W, Dd = Cc + 1;
        idx.push(A, Cc, B, B, Cc, Dd);
      }
      if (skirt) { // el borde, en orden, y una cinta hacia abajo
        const ring = []; for (let a = 0; a < W; a++) ring.push(a); for (let b = 1; b < D; b++) ring.push(b * W + W - 1); for (let a = W - 2; a >= 0; a--) ring.push((D - 1) * W + a); for (let b = D - 2; b > 0; b--) ring.push(b * W);
        ring.forEach((v, q) => { const k = (W * D + q) * 3; pos[k] = pos[v * 3]; pos[k + 1] = pos[v * 3 + 1] - 25; pos[k + 2] = pos[v * 3 + 2]; nor[k] = nor[v * 3]; nor[k + 1] = nor[v * 3 + 1]; nor[k + 2] = nor[v * 3 + 2]; });
        for (let q = 0; q < ring.length; q++) { const q2 = (q + 1) % ring.length, a0 = ring[q], a1 = ring[q2], b0 = W * D + q, b1 = W * D + q2; idx.push(a0, b0, a1, a1, b0, b1, a0, a1, b0, a1, b1, b0); }
      }
      if (!idx.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(NV * 2).fill(-5), 2)); // (3.3.16) -5: trozo de rejilla gruesa (se agujerea en las bocas de túnel)
      g.setIndex(idx); g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
    };
    for (let cj = 0; cj < nz - 1; cj += C) for (let ci = 0; ci < n - 1; ci += C) {
      const x0 = o + ci * cell, z0 = oz + cj * cell, x1 = o + Math.min(n - 1, ci + C) * cell, z1 = oz + Math.min(nz - 1, cj + C) * cell;
      if (Math.abs(x0 + x1) / 2 < E - (x1 - x0) / 2 && Math.abs(z0 + z1) / 2 < E - (z1 - z0) / 2) continue; // entero dentro del pueblo
      this.chunks.push({ ci, cj, x0, z0, x1, z1, obj: null, empty: false });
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
      let cur = null, curT = null, RP = r.deckP || r.p; // los pasos elevados, con sus rampas
      // (3.3.62, Darío cerca de Cubillos: «la carretera desaparece para reaparecer poco después») un tramo recto largo (la
      // N-630 tiene tramos de 2 km sin puntos) iba entero a la tesela de su punto medio y solo se veía cerca de ella: se parte
      if (RP.some((p, i) => i && Math.hypot(p[0] - RP[i - 1][0], p[1] - RP[i - 1][1]) > 200)) RP = RP.flatMap((p, i) => { if (!i) return [p]; const q = RP[i - 1], n = Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 200); return Array.from({ length: n }, (_, k) => k === n - 1 ? p : [q[0] + (p[0] - q[0]) * (k + 1) / n, q[1] + (p[1] - q[1]) * (k + 1) / n]); });
      for (let i = 0; i < RP.length - 1; i++) {
        const a = RP[i], b = RP[i + 1], T = tile((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        if (T !== curT) { cur = { ...r, p: [a], deckP: undefined }; curT = T; T.roads.push(cur); } // deckP: el trozo ya va en p
        cur.p.push(b);
      }
    }
    for (const I of findIslands(data.roads)) { const T = tile(I.cx, I.cz); (T.isl = T.isl || []).push(I); } // (3.3.43) isletas de las rotondas
    { // (3.3.57) plazas y triángulos sin casas entre calles, rellenos a la altura de las calles (no donde hay casas ni agua)
      const blocks = findBlocks(data.roads, terrain, (x, z) => { const m = Math.max(Math.abs(x), Math.abs(z)); return m < (terrain.E ?? 0) + 60 || m > 21800 || this.waterAt(x, z) != null; }, data.groups.flatMap(g => g.b.map(b => b.p)));
      for (const b of blocks) { terrain.addBlock(b); const T = tile(b.x0 + b.nx * b.cell / 2, b.z0 + b.nz * b.cell / 2); (T.blk = T.blk || []).push(b); }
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
    { const tb = treeBlock; treeBlock = (x, z) => tb?.(x, z) || this.#wet(x, z); } // (3.3.55) ni una encina dentro del agua (el fondo ya no es un llano)
    for (const tr of data.trees) if (!treeBlock?.(tr[0], tr[1])) tile(tr[0], tr[1]).trees.push(tr); // (2.8) sin los claros del plano
    // (3.3) fuera del cuadrado de 22 km, las casas y encinas de cada tesela están en su fichero (outer_t/<i>_<j>.json)
    this.treeBlock = treeBlock;
    for (const [i, j] of data.ext?.keys || []) { const T = tile((i + 0.5) * TILE, (j + 0.5) * TILE); T.ext = data.ext.dir + `${i}_${j}.json`; }
    // (3.3.60) las del cuadrado viejo vienen de outer.json, pero también tienen su fichero (outer_o/, vite.config.js): al
    // acabar de cargar se sueltan las lejanas (releaseOld) y se vuelven a pedir al acercarse, igual que las de fuera
    for (const T of this.tiles.values()) if (!T.ext && (T.b.length || T.trees.length)) T.oldFile = 'outer_o/' + T.k.replace(',', '_') + '.json';
    // encina: copa ancha y achaparrada, tronco corto
    this.fams = crownFamilies(); this.wet = treeWet(data.water); this.trunk = new THREE.CylinderGeometry(0.13, 0.21, 2, 5); this.trunk.translate(0, 1, 0);
    this.leafMat = farLeafMaterial(tex); // (3.1.8) el mismo tono que los árboles de cerca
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
  #wet(x, z) { const wy = this.waterAt(x, z); return wy != null && this.terrain.meshGround(x, z) < wy - 0.3; }
  // ¿hay agua aquí? (embalses y lagunas): el coche se frena
  waterAt(x, z) {
    for (const w of this.pg?.get(Math.floor(x / 1000) * 4099 + Math.floor(z / 1000)) || (this.pg ? [] : this.ponds)) {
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
      want.push([i, j, i >= 0 && j >= 0 && i < (d.nx || d.n) && j < (d.nz || d.n) ? this.base + d.file.replace('{i}', i).replace('{j}', j) : null]);
    }
    if (M.lc) for (const w of want.slice(0, 4)) want.push([w[0], w[1], w[2] && this.base + d.suelo.replace('{i}', w[0]).replace('{j}', w[1])]);
    const load = (url) => {
      if (!url) return Promise.resolve(null);
      if (M.imgs.has(url)) return M.imgs.get(url);
      const p = new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
      M.imgs.set(url, p); if (M.imgs.size > 12) M.imgs.delete(M.imgs.keys().next().value);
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
  setWeather(U) { this.U = U; for (const m of this.surfaces) { weatherize(m, U); reflejo(m, 'mojado'); if (this.#calzada(m)) wetMirror(m); } }
  #calzada(m) { const t = this.tex; return !!m.map && (m.map === t.asphalt || m.map === t.concrete || m.map === t.dirt); } // (3.3.79) charcos con reflejo plano
  // un material por textura para todas las teselas (menos programas y cambios de estado)
  share(obj) {
    obj.traverse(o => {
      if (!o.isMesh) return; const m = o.material;
      const key = `${m.type}|${m.map?.uuid || ''}|${m.color?.getHex()}|${m.side}|${m.transparent}|${o.isInstancedMesh}`;
      if (this.shared.has(key)) { if (m !== this.shared.get(key)) m.dispose(); o.material = this.shared.get(key); return; }
      this.shared.set(key, m);
      const t = this.tex, surf = m.map && (m.map === t.roof || m.map === t.flatRoof || m.map === t.asphalt || m.map === t.concrete || m.map === t.dirt);
      if (surf) { this.surfaces.push(m); if (this.U) { weatherize(m, this.U); reflejo(m, 'mojado'); if (this.#calzada(m)) wetMirror(m); } }
    });
  }
  // (1.91, rendimiento) una tesela se construye por partes, una en cada fotograma (calles; casas; ríos y encinas), en vez
  // de todo de golpe (0,2-0,3 s de tirón en cada tesela nueva); build(T) la hace entera de una vez (al cargar partida)
  build(T) { while (!this.buildStep(T)); }
  buildStep(T) {
    if (!T.obj) {
      T.obj = new THREE.Group(); T.cols = []; T.treeCells = []; T.steps = [];
      const g = T.obj;
      for (let i = 0; i < T.roads.length; i += 25) { const part = T.roads.slice(i, i + 25); T.steps.push(() => g.add(buildRoads({ roads: part, islands: i === 0 ? T.isl || [] : [], blocks: i === 0 ? T.blk || [] : [], style: 'rural', step: 6, lift: 0.14, groundMat: this.terrainMat, places: this.places }, this.terrain, this.tex, null))); }
      const BS = this.bStep || 250; for (let i = 0; i < T.b.length; i += BS) { const part = T.b.slice(i, i + BS); T.steps.push(() => g.add(buildBuildings({ buildings: part, style: 'rural' }, this.terrain, this.tex, this.colliders))); }
      if (T.rivers) T.steps.push(() => g.add(this.riverMesh(T.rivers)));
      if (T.trees.length) T.steps.push(() => this.buildTrees(T));
      if (!T.steps.length) T.steps.push(() => {});
      this.group.add(g); // (3.3.37) se ve según se va haciendo (antes, solo al acabar la tesela entera: en las ciudades tardaba)
    }
    const g = T.obj;
    this.colliders.record(true);
    const nc = g.children.length; T.steps.shift()();
    T.cols.push(...this.colliders.record(false));
    if (this.soltar) for (let i = nc; i < g.children.length; i++) if (!g.children[i].isInstancedMesh) this.soltar(g.children[i]); // (3.3.37) las encinas no // (3.3.60) cada parte al hacerla, no al acabar la tesela (en las ciudades tardan)
    if (T.steps.length) return false;
    this.share(g);
    T.built = true; this.treeVis(T, this.lastPos || { x: T.cx, z: T.cz }, this.lastFar || 2800);
    return true;
  }
  // encinas por zonas de 500 m, cada una con su esfera: las que no se ven, o quedan lejos, no se dibujan
  buildTrees(T) {
    const g = T.obj, SUB = 500, by = new Map(); T.treeRefs = [];
    for (const tr of T.trees) { if (this.treeGone?.(tr[0], tr[1])) continue; /* (3.3.47) los talados en tus fincas */ const k = Math.floor(tr[0] / SUB) + ',' + Math.floor(tr[1] / SUB); let a = by.get(k); if (!a) by.set(k, a = []); a.push(tr); }
    for (const [k, list] of by) {
      const parts = list.map(([x, z, sc]) => treeParts(x, this.terrain.height(x, z), z, sc, treeSpecies(x, z, this.wet))); // (3.3.88) sin ensanchar: el mismo bulto que de cerca
      const trunks = new THREE.InstancedMesh(this.trunk, this.barkMat, list.length), crowns = [];
      parts.forEach((P, i) => { trunks.setMatrixAt(i, P[0]); T.treeRefs.push(P.ref = { x: list[i][0], z: list[i][1], sc: list[i][2], trunks, i }); });
      for (let f = 0; f < this.fams.length; f++) {
        const mine = parts.filter(P => P[3] === f); if (!mine.length) continue;
        const cm = new THREE.InstancedMesh(this.fams[f][1], this.leafMat, mine.length); mine.forEach((P, i) => { cm.setMatrixAt(i, P[1]); cm.setColorAt(i, P[2]); P.ref.cm = cm; P.ref.j = i; });
        cm.computeBoundingSphere(); cm.boundingSphere.radius += 10; crowns.push({ mesh: cm, f }); g.add(cm);
      }
      list.forEach(([x, z, sc]) => { const r = 0.35 * sc; this.colliders.addSegment(x - r, z, x + r, z, 'tree'); this.colliders.addSegment(x, z - r, x, z + r, 'tree'); });
      trunks.computeBoundingSphere(); g.add(trunks); const [ci, cj] = k.split(',').map(Number);
      T.treeCells.push({ x: (ci + 0.5) * SUB, z: (cj + 0.5) * SUB, crowns, trunks });
    }
    this.onTrees?.(); // (3.3.88) que los de al lado pasen ya al modelo detallado
  }
  // (3.3.88, Darío) las encinas de fuera del mapa central también pasan al modelo detallado (hojas, ramas, sombra) al
  // acercarse: antes se quedaban siempre con la copa sencilla, también a dos pasos. Las que caen a menos de √R2 de pos
  nearTrees(pos, R2, out) {
    const R = Math.sqrt(R2);
    for (const T of this.tiles.values()) {
      if (!T.built || !T.treeRefs || Math.abs(T.cx - pos.x) > TILE / 2 + R || Math.abs(T.cz - pos.z) > TILE / 2 + R) continue;
      for (const r of T.treeRefs) { if (r.gone) continue; const dx = r.x - pos.x, dz = r.z - pos.z, d2 = dx * dx + dz * dz; if (d2 < R2) out.push([d2, r]); }
    }
  }
  // matrices de tronco y copa y color de una de fuera (las mismas con que se construyó su tesela)
  treePartsOf(r) { return treeParts(r.x, this.terrain.height(r.x, r.z), r.z, r.sc, treeSpecies(r.x, r.z, this.wet)); }
  // (3.3.47) encinas de fuera dentro de una caja (las de las teselas cargadas, hechas o no)
  treesIn(x0, z0, x1, z1) {
    const out = [];
    for (const T of this.tiles.values()) { if (T.cx + TILE / 2 < x0 || T.cx - TILE / 2 > x1 || T.cz + TILE / 2 < z0 || T.cz - TILE / 2 > z1) continue;
      for (const tr of T.trees) if (tr[0] >= x0 && tr[0] <= x1 && tr[1] >= z0 && tr[1] <= z1) out.push(tr); }
    return out;
  }
  // talar una: si su tesela está hecha, se esconde ya; al rehacerla, treeGone la deja fuera
  fell(x, z) {
    const T = this.tiles.get(`${Math.floor(x / TILE)},${Math.floor(z / TILE)}`); if (!T?.treeRefs) return;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const r of T.treeRefs) if (Math.abs(r.x - x) < 0.01 && Math.abs(r.z - z) < 0.01) {
      r.gone = true; this.onTrees?.(); r.trunks.setMatrixAt(r.i, zero); r.trunks.instanceMatrix.needsUpdate = true;
      if (r.cm) { r.cm.setMatrixAt(r.j, zero); r.cm.instanceMatrix.needsUpdate = true; }
    }
    this.colliders.removeNear(x, z, 0.3, 'tree');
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
    // (3.3.2) las casas y encinas de fuera también se sueltan (se vuelven a pedir si vuelves; el navegador las tiene en caché)
    if (T.extFile && !T.loading) this.#drop(T);
  }
  #drop(T) { T.b.length = T.b0; T.trees.length = T.tr0; T.ext = T.extFile; T.extFile = null; }
  // (3.3.60, Darío: «cargar solo un radio alrededor del jugador e ir vaciando lo que se aleja») las casas y encinas del
  // cuadrado viejo dejan de estar todas en memoria: al empezar a jugar se sueltan las de las teselas a más de `keep` m
  // (se vuelven a pedir de outer_o/ al acercarse) y las cercanas se sueltan al liberar su tesela. Solo si el servidor
  // tiene esos ficheros y son de este outer.json (index.json con los mismos totales); si no, todo sigue como antes.
  async releaseOld(pos, raw, keep = 3000) {
    if (!raw || this.oldDone) return null; this.oldDone = true;
    const ix = await fetch(this.base + 'outer_o/index.json' + (this.v ? '?v=' + this.v : '')).then(r => r.ok ? r.json() : null).catch(() => null);
    if (!ix || ix.nb !== raw.nb || ix.nt !== raw.nt) { window.__crashEv?.('comarca: sin teselas outer_o, todo en memoria'); return null; }
    let n = 0, m = 0;
    for (const T of this.tiles.values()) {
      if (!T.oldFile || T.ext || T.extFile || T.loading) continue;
      T.extFile = T.oldFile + (this.v ? '?v=' + this.v : ''); T.b0 = 0; T.tr0 = 0; m++;
      if (!T.obj && this.#dist(T, this.lastPos || pos) > keep) { this.#drop(T); n++; }
    }
    this.data.groups = []; this.data.trees = []; // lo que queda está en sus teselas
    window.__crashEv?.(`comarca: ${n} de ${m} teselas soltadas`);
    return { n, m };
  }
  // (3.3) en las villas y ciudades (Zamora, Benavente, Puebla), los bloques de pisos de ladrillo o revocados y los grandes
  // con azotea; las naves y garajes de dentro del casco, como casas (el Catastro los da como agrarios)
  #urbanize(b) {
    const c = b.p[0], T = (this.towns ||= this.places.filter(p => p.kind === 'town' || p.kind === 'city').map(p => ({ c: p.c, R: p.kind === 'city' ? 3200 : 1500 })));
    if (!T.some(t => Math.hypot(t.c[0] - c[0], t.c[1] - c[1]) < t.R)) return;
    const f = b.f || 1, h = Math.abs(Math.round(c[0] * 7.3 + c[1] * 3.1)) % 10;
    if (b.use === 'agr' && f >= 2) b.use = 'res';
    if (f >= 3) b.style = h < 5 ? 'ladrillo' : h < 8 ? 'bloque' : 'adobe';
    let a = 0; for (let i = 0, j = b.p.length - 1; i < b.p.length; j = i++) a += (b.p[j][0] + b.p[i][0]) * (b.p[j][1] - b.p[i][1]);
    if (f >= 5 || Math.abs(a) / 2 > 900) b.flat = true;
  }
  // (3.3) casas y encinas de una tesela de fuera: se piden una vez y se quedan (aunque la tesela se libere)
  #fetchExt(T) {
    if (T.loading) return T.loadingP; T.loading = true;
    return T.loadingP = fetch(this.base + T.ext).then(r => r.ok ? r.json() : { b: [], trees: [] }).catch(() => null).then(d => {
      if (!d) { T.loading = false; return; } // sin red: se reintenta en la próxima pasada
      if (T.oldFile) this.fixOld?.(d); else for (const b of d.b || []) this.#urbanize(b); // (3.3.60) las del cuadrado viejo, con lo del plano
      T.extFile = T.ext; T.b0 = T.b.length; T.tr0 = T.trees.length; // (3.3.2) para soltarlo al liberar la tesela
      T.b.push(...(d.b || [])); for (const tr of d.trees || []) if (!this.treeBlock?.(tr[0], tr[1])) T.trees.push(tr);
      T.ext = null; T.loading = false;
    });
  }
  // (3.3) relieve por trozos: se hacen los que entran en la vista (los más cercanos primero, unos pocos por fotograma)
  // y se liberan los que quedan muy atrás
  #chunks(pos, R, budget) {
    const want = [];
    for (const c of this.chunks) {
      const dx = Math.max(c.x0 - pos.x, 0, pos.x - c.x1), dz = Math.max(c.z0 - pos.z, 0, pos.z - c.z1), d2 = dx * dx + dz * dz;
      if (c.obj) { c.obj.visible = d2 < R * R; if (d2 > (R + 900) ** 2) { this.group.remove(c.obj); c.obj.geometry.dispose(); c.obj = null; } }
      else if (!c.empty && d2 < (R + 400) ** 2) want.push([d2, c]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, c] of want.slice(0, budget)) { const m = this.makeChunk(c.ci, c.cj); if (!m) { c.empty = true; continue; } c.obj = m; this.soltar?.(m); this.group.add(m); m.visible = true; }
    return want.length > budget;
  }
  // (3.3) ¿se puede estar aquí? Dentro de la caja del mapa y de este lado de la raya con Portugal
  // (3.3.37) en la versión ligera, además, dentro del círculo alrededor del pueblo de salida (sinCirculo: sin mirarlo)
  get reducido() { return this.data.reducido || null; }
  inside(x, z, pad = 0, sinCirculo = false) {
    const L = this.data.reducido; if (L && !sinCirculo && (x - L.x) ** 2 + (z - L.z) ** 2 > (L.R - pad) ** 2) return false;
    const B = this.data.box; if (B && (x < B[0] + pad || x > B[1] - pad || z < B[2] + pad || z > B[3] - pad)) return false;
    if (!B) { const h = this.data.half - pad; if (Math.abs(x) > h || Math.abs(z) > h) return false; }
    const S = this.data.spain; if (!S) return true;
    const t = this.data.terrain, n = t.nx || t.n, nz = t.nz || t.n;
    if (!this.mask) { // filas en RLE (empieza por España): una vez, a un byte por celda
      this.mask = new Uint8Array(n * nz);
      S.forEach((row, j) => { let k = j * n, v = 1; for (const len of row) { if (v) this.mask.fill(1, k, k + len); k += len; v ^= 1; } });
    }
    const i = Math.round((x - t.origin[0]) / t.cell), j = Math.round((z - t.origin[1]) / t.cell);
    return i >= 0 && j >= 0 && i < n && j < nz && this.mask[j * n + i] === 1;
  }
  // visibilidad por distancia (la niebla tapa lo de más allá) y construcción progresiva
  update(pos, far) {
    this.waterU.uT.value = performance.now() / 1000 % 3600; this.waterU.uSky.value.copy(this.scene.fog.color);
    const R = far + 150; this.lastPos = { x: pos.x, z: pos.z }; this.lastFar = far;
    if (!this._c || ((this._c + 1) & 3) === 0 || this._cMore) this._cMore = this.#chunks(pos, R, this._c ? 2 : 999); this._c = (this._c || 0) + 1; // la primera vez, todo lo que se ve
    const q = this.queue;
    // (3.3.37, Darío: al llegar a Zamora solo se veía la carretera) se construye por tiempo, no un trozo cada dos fotogramas:
    // unos ms por fotograma, y bastantes más si lo que falta está a tu alrededor
    if ((this._t = (this._t || 0) + 1) % 10) {
      if (q.length) { const t0 = performance.now(), urg = this.#dist(q[0], pos) < 350, B = urg ? (this.budgetUrg ?? 16) : (this.budget ?? 5);
        do { if (this.buildStep(q[0])) q.shift(); } while (q.length && performance.now() - t0 < B); }
      return;
    }
    this.scan(pos, Math.min(R, far * 0.6 + 150)); this.detail(pos); this.midUpdate(pos); // (1.91) calles, casas y encinas: hasta ~60 % de la niebla (el relieve con la foto, hasta el final)
  }
  scan(pos, R) {
    const want = [];
    for (const T of this.tiles.values()) {
      const dx = Math.max(Math.abs(pos.x - T.cx) - TILE / 2, 0), dz = Math.max(Math.abs(pos.z - T.cz) - TILE / 2, 0), d = Math.hypot(dx, dz);
      // (1.91) se construye a menos de 100 m del límite de la vista (antes 300) y se libera a 700 m (antes 1,5 km):
      // menos teselas cargadas a la vez, y lo que queda atrás deja sitio a lo que viene
      if (T.built) { T.obj.visible = d < R; if (d > R + (this.freeAt ?? 700)) this.free(T); /* (3.2.33) en iPhone se liberan antes */ else if (T.obj.visible) this.treeVis(T, pos, this.lastFar); }
      else if (d < R + 900 && T.ext) this.#fetchExt(T); // (3.3.37) las casas de fuera se piden antes, para tenerlas al llegar
      else if (T.extFile && !T.loading && d > R + 2500) { this.#drop(T); continue; } // (3.3.60) pedidas pero no hechas, y ya muy atrás
      else if (d < R + 100 && !this.queue.includes(T)) want.push([d, T]);
    }
    // lo que ya no hace falta sale de la cola (una tesela a medias se termina para no dejar trozos sueltos)
    this.queue = this.queue.filter(T => T.obj || this.#near(T, pos, R + 100));
    want.sort((a, b) => a[0] - b[0]); for (const [, T] of want) this.queue.push(T);
    this.queue.sort((a, b) => this.#dist(a, pos) - (a.obj ? 300 : 0) - this.#dist(b, pos) + (b.obj ? 300 : 0)); // la más cercana primero (la empezada, con ventaja)
  }
  // (3.3.37) ¿falta por construir algo a tu alrededor? (para el aviso «Cargando edificios…»)
  busyNear(pos, r = 300) {
    for (const T of this.tiles.values()) if (!T.built && (T.ext || T.loading || T.b.length || T.roads.length) && this.#dist(T, pos) < r) return true;
    return false;
  }
  #dist(T, pos) { return Math.hypot(Math.max(Math.abs(pos.x - T.cx) - TILE / 2, 0), Math.max(Math.abs(pos.z - T.cz) - TILE / 2, 0)); }
  #near(T, pos, R) { return this.#dist(T, pos) < R; }
  // construir ya lo que rodea al jugador (al cargar una partida lejos del pueblo)
  prime(pos, far) { while (this.#chunks(pos, far + 150, 64)); this.update(pos, far); this.scan(pos, Math.min(far + 150, far * 0.6 + 150)); while (this.queue.length) this.build(this.queue.shift()); }
  // (3.3.37, Darío: al empezar en Zamora solo se veía la carretera) antes de quitar la pantalla de carga: pide las casas de
  // las teselas de fuera que rodean el sitio, espera a tenerlas (como mucho maxMs) y lo construye todo
  async ready(pos, far, maxMs = 15000) {
    const R = Math.min(far + 150, far * 0.6 + 150) + 100, ps = [];
    for (const T of this.tiles.values()) if (T.ext && this.#dist(T, pos) < R) ps.push(this.#fetchExt(T));
    if (ps.length) await Promise.race([Promise.all(ps), new Promise(r => setTimeout(r, maxMs))]);
    // lo que tienes alrededor (450 m), por partes y dejando respirar al navegador entre una y otra: hacerlo todo de golpe
    // en Zamora subía la memoria a 1 GB (los restos de construir no se pueden recoger hasta que se suelta el hilo)
    while (this.#chunks(pos, far + 150, 16)) await new Promise(r => setTimeout(r, 0));
    this.scan(pos, Math.min(far + 150, far * 0.6 + 150));
    const t1 = performance.now() + maxMs;
    for (;;) {
      const T = this.queue.find(T => this.#dist(T, pos) < 450); if (!T || performance.now() > t1) break;
      if (this.buildStep(T)) this.queue.splice(this.queue.indexOf(T), 1);
      await new Promise(r => setTimeout(r, 0));
    }
  }
  placeName(x, z) {
    let best = null, bd = 1400;
    for (const p of this.places) { const d = Math.hypot(p.c[0] - x, p.c[1] - z); if (d < bd && p.kind !== 'locality' && p.kind !== 'isolated_dwelling') { bd = d; best = p; } }
    return best?.name;
  }
}
