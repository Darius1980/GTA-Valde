// Vegetación levantada sobre las zonas de la ortofoto (tools/nuevo_zonas.py): robles y pinos donde la foto tiene copas,
// matas en el monte y hierba alta cerca del jugador donde hay prado. Va por trozos de 120 m: de cerca con el modelo
// detallado, de lejos con uno sencillo, y las matas y la hierba solo cerca.
import * as THREE from 'three';

const TROZO = 120, CERCA = 260, LEJOS = 1100, MATAS = 220;
const HIERBA_R = 30, HIERBA_N = 9000;

// número fijo por posición (cada árbol siempre igual)
const hash = (x, z) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// une piezas en una sola geometría con color por vértice
function unir(piezas) {
  const geos = piezas.map(([g, color, m]) => {
    if (g.index) g = g.toNonIndexed(); if (m) g.applyMatrix4(m);
    const c = new THREE.Color(color), n = g.attributes.position.count, col = new Float32Array(n * 3);
    // un poco de variación por vértice para que las copas no queden planas
    for (let i = 0; i < n; i++) { const k = 0.85 + 0.3 * hash(i * 7, n); col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); return g;
  });
  const pos = [], nor = [], col = [];
  for (const g of geos) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); col.push(...g.attributes.color.array); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
const M = (x, y, z, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));
const copa = (d) => { const g = new THREE.IcosahedronGeometry(1, d); const p = g.attributes.position; // copa irregular
  for (let i = 0; i < p.count; i++) { const k = 0.82 + 0.36 * hash(Math.round(p.getX(i) * 50), Math.round(p.getY(i) * 50 + p.getZ(i) * 31)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
  g.computeVertexNormals(); return g; };

// modelos de 1 m de alto (se escalan al tamaño de cada árbol)
const TRONCO = 0x5a4634, HOJA_ROBLE = 0x4f6b2c, HOJA_PINO = 0x3d5a32, MATA = 0x4f5a30;
function modelos() {
  const roble = unir([[new THREE.CylinderGeometry(0.025, 0.04, 0.5, 6), TRONCO, M(0, 0.25, 0)],
    [copa(1), HOJA_ROBLE, M(0, 0.62, 0, 0.36, 0.3, 0.36)], [copa(1), HOJA_ROBLE, M(0.14, 0.72, 0.06, 0.24, 0.22, 0.24)], [copa(1), HOJA_ROBLE, M(-0.12, 0.7, -0.08, 0.25, 0.22, 0.25)]]);
  const robleL = unir([[new THREE.CylinderGeometry(0.03, 0.04, 0.45, 4), TRONCO, M(0, 0.22, 0)], [new THREE.IcosahedronGeometry(1, 0), HOJA_ROBLE, M(0, 0.65, 0, 0.4, 0.32, 0.4)]]);
  // pino resinero / negral: tronco alto y desnudo, copa arriba
  const pino = unir([[new THREE.CylinderGeometry(0.009, 0.016, 0.8, 6), 0x6a4a35, M(0, 0.4, 0)],
    [copa(1), HOJA_PINO, M(0, 0.82, 0, 0.2, 0.13, 0.2)], [copa(1), HOJA_PINO, M(0.07, 0.9, 0.03, 0.15, 0.1, 0.15)], [copa(1), HOJA_PINO, M(-0.06, 0.74, -0.04, 0.17, 0.1, 0.17)]]);
  const pinoL = unir([[new THREE.CylinderGeometry(0.01, 0.016, 0.75, 4), 0x6a4a35, M(0, 0.37, 0)], [new THREE.IcosahedronGeometry(1, 0), HOJA_PINO, M(0, 0.84, 0, 0.21, 0.14, 0.21)]]);
  const mata = unir([[copa(1), MATA, M(0, 0.45, 0, 0.55, 0.5, 0.55)], [copa(0), 0x6a6a3c, M(0.25, 0.32, 0.1, 0.35, 0.34, 0.35)]]);
  return [[roble, robleL], [pino, pinoL], [mata, null]];
}

export class Vegetacion {
  constructor(buf, relieve, choques, zonasImg) {
    this.relieve = relieve; this.grupo = new THREE.Group(); this.trozos = new Map();
    const d = new DataView(buf), n = buf.byteLength / 6;
    for (let k = 0; k < n; k++) {
      const x = d.getInt16(k * 6, true) / 10, z = d.getInt16(k * 6 + 2, true) / 10, t = d.getUint8(k * 6 + 4) / 10, tipo = d.getUint8(k * 6 + 5);
      const key = Math.floor(x / TROZO) * 1000 + Math.floor(z / TROZO);
      let tr = this.trozos.get(key);
      if (!tr) { tr = { cx: (Math.floor(x / TROZO) + 0.5) * TROZO, cz: (Math.floor(z / TROZO) + 0.5) * TROZO, items: [[], [], []], mallas: [null, null, null], nivel: [0, 0, 0] }; this.trozos.set(key, tr); }
      tr.items[tipo].push(x, z, t);
      if (tipo < 2) choques.circulo(x, z, tipo === 1 ? 0.18 : 0.25); // los troncos no se atraviesan
    }
    this.geos = modelos();
    this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
    this.hierbaInit(zonasImg);
    this.ultimo = new THREE.Vector2(1e9, 1e9);
  }

  // matrices de un tipo en un trozo, con el modelo de cerca (alto) o de lejos (bajo)
  crear(tr, tipo, alto) {
    const it = tr.items[tipo], n = it.length / 3, geo = this.geos[tipo][alto ? 0 : 1];
    const m = new THREE.InstancedMesh(geo, this.mat, n), mat = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const x = it[i * 3], z = it[i * 3 + 1], t = it[i * 3 + 2], r = hash(x * 10, z * 10);
      const ancho = t * (tipo === 2 ? 1.3 : 0.85 + 0.35 * r);
      q.setFromEuler(e.set((r - 0.5) * 0.08, r * 6.283, (hash(z, x) - 0.5) * 0.08));
      mat.compose(new THREE.Vector3(x, this.relieve.altura(x, z) - 0.15, z), q, new THREE.Vector3(ancho, t, ancho));
      m.setMatrixAt(i, mat);
      c.setHSL(0, 0, 0.8 + 0.4 * hash(z * 3, x * 7)); m.setColorAt(i, c); // árboles más claros y más oscuros
    }
    m.castShadow = alto; m.receiveShadow = true; m.computeBoundingSphere();
    return m;
  }

  actualizar(x, z, t) {
    this.hierbaActualizar(x, z, t);
    if (this.ultimo.distanceTo(new THREE.Vector2(x, z)) < 12) return;
    this.ultimo.set(x, z);
    const r = TROZO * 0.5;
    for (const tr of this.trozos.values()) {
      const d = Math.hypot(Math.max(0, Math.abs(x - tr.cx) - r), Math.max(0, Math.abs(z - tr.cz) - r));
      for (let tipo = 0; tipo < 3; tipo++) {
        if (!tr.items[tipo].length) continue;
        const niv = tipo === 2 ? (d < MATAS ? 1 : 0) : d < CERCA ? 2 : d < LEJOS ? 1 : 0;
        if (niv === tr.nivel[tipo]) continue;
        if (tr.mallas[tipo]) { this.grupo.remove(tr.mallas[tipo]); tr.mallas[tipo].dispose(); tr.mallas[tipo] = null; }
        tr.nivel[tipo] = niv;
        if (niv) { tr.mallas[tipo] = this.crear(tr, tipo, tipo === 2 || niv === 2); this.grupo.add(tr.mallas[tipo]); }
      }
    }
  }

  // hierba alta: matojos repartidos alrededor del jugador donde la foto dice prado; se mueve con el viento
  hierbaInit(img) {
    const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
    g.drawImage(img, 0, 0, 1024, 1024); this.zonas = g.getImageData(0, 0, 1024, 1024).data;
    // matojo: 9 hojas finas de distinta altura, abiertas en corro; verde apagado abajo, pajizo en la punta
    const pos = [], col = [];
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4 + 0.3, dx = Math.cos(a), dz = Math.sin(a), w = 0.012, h = 0.16 + 0.2 * hash(k, 3), inc = 0.05 + 0.08 * hash(k, 9), r0 = 0.03 * hash(k, 5);
      const px = -dz * w, pz = dx * w, bx = dx * r0, bz = dz * r0, seco = hash(k, 11) > 0.6;
      pos.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, bx + dx * inc, h, bz + dz * inc);
      const base = [0.2, 0.25, 0.1], punta = seco ? [0.55, 0.5, 0.3] : [0.36, 0.44, 0.17];
      col.push(...base, ...base, ...punta);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
    // normales hacia arriba: la hierba se ve iluminada como el suelo, sin caras negras
    const nn = geo.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, 0, 1, 0);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
    this.tiempo = { value: 0 };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = this.tiempo;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float s = sin(uT * 1.7 + wp.x * 0.35 + wp.z * 0.21) + 0.5 * sin(uT * 3.1 + wp.x * 0.9);
          transformed.xz += vec2(0.7, 0.4) * s * 0.05 * position.y / 0.35;`);
    };
    this.hierba = new THREE.InstancedMesh(geo, mat, HIERBA_N); this.hierba.count = 0; this.hierba.frustumCulled = false; this.hierba.receiveShadow = true;
    this.grupo.add(this.hierba); this.hUlt = new THREE.Vector2(1e9, 1e9);
  }
  pesoHierba(x, z) { // canal verde del mapa de zonas (fila 0 = norte)
    const u = Math.max(0, Math.min(1023, Math.round((x + 1800) / 3600 * 1023))), v = Math.max(0, Math.min(1023, Math.round((z + 1800) / 3600 * 1023)));
    return this.zonas[(v * 1024 + u) * 4 + 1] / 255;
  }
  hierbaActualizar(x, z, t) {
    this.tiempo.value = t;
    if (this.hUlt.distanceTo(new THREE.Vector2(x, z)) < 6) return;
    this.hUlt.set(x, z);
    const S = 0.55, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); let n = 0;
    const i0 = Math.floor((x - HIERBA_R) / S), i1 = Math.floor((x + HIERBA_R) / S), j0 = Math.floor((z - HIERBA_R) / S), j1 = Math.floor((z + HIERBA_R) / S);
    for (let i = i0; i <= i1 && n < HIERBA_N; i++) for (let j = j0; j <= j1 && n < HIERBA_N; j++) {
      const r = hash(i, j), px = (i + hash(j, i)) * S, pz = (j + r) * S;
      if ((px - x) ** 2 + (pz - z) ** 2 > HIERBA_R * HIERBA_R) continue;
      if (r > this.pesoHierba(px, pz) * 0.9 - 0.15) continue;
      const k = 0.7 + 0.7 * hash(i * 3, j * 5);
      q.setFromEuler(e.set(0, r * 40, 0)); m.compose(new THREE.Vector3(px, this.relieve.altura(px, pz), pz), q, new THREE.Vector3(k, k * (0.8 + 0.5 * r), k));
      this.hierba.setMatrixAt(n++, m);
    }
    this.hierba.count = n; this.hierba.instanceMatrix.needsUpdate = true;
  }
}
