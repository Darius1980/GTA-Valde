// Campos de cultivo (pedido de Darío, 1.47): las fincas del Catastro que en la ortofoto se ven labradas o de prado,
// fuera de los pueblos (tools/build_campos.py → campos.json). Cerca del jugador cada campo se llena de matas
// (espigas de centeno, trigo o cebada, patatas...) que se mueven con el viento. Lo que hay en cada campo lo dice el
// archivo; en los campos que compra el jugador (granja.js) manda lo que él siembra y cuándo.
import * as THREE from 'three';

// cultivos: altura (m), color verde, color maduro, tipo de mata
export const CULTIVOS = {
  centeno: { name: 'Centeno', h: 1.35, verde: 0x7f9a4a, maduro: 0xcdb27a, kind: 'espiga' },
  trigo: { name: 'Trigo', h: 0.95, verde: 0x86a64c, maduro: 0xe0bd62, kind: 'espiga' },
  cebada: { name: 'Cebada', h: 0.8, verde: 0x93ad58, maduro: 0xd8c486, kind: 'espiga' },
  patata: { name: 'Patatas', h: 0.55, verde: 0x4f7a32, maduro: 0x6d7a3a, kind: 'mata' },
  alfalfa: { name: 'Alfalfa', h: 0.45, verde: 0x5d8f3a, maduro: 0x5d8f3a, kind: 'hierba' },
  rastrojo: { name: 'Rastrojo', h: 0.18, verde: 0xc2a970, maduro: 0xc2a970, kind: 'hierba' },
};
export const CODES = ['centeno', 'trigo', 'cebada', 'patata', 'alfalfa', 'rastrojo', 'barbecho', 'prado'];

const CHUNK = 32;
const inPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const xi = p[i][0], zi = p[i][1], xj = p[j][0], zj = p[j][1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
function hash2(x, z) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

// texturas de las matas, dibujadas a mano en un canvas (blanco y gris: el color lo pone cada instancia)
function stalkTex(kind) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  if (kind === 'espiga') {
    for (let k = 0; k < 26; k++) {
      const x = 4 + Math.random() * 120, top = 6 + Math.random() * 26, lean = (Math.random() - 0.5) * 14, s = 0.75 + Math.random() * 0.25;
      g.strokeStyle = `rgba(${200 * s | 0},${210 * s | 0},${170 * s | 0},1)`; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x + lean * 0.3, 70, x + lean, top + 14); g.stroke();
      g.fillStyle = `rgb(${255 * s | 0},${250 * s | 0},${225 * s | 0})`; // la espiga
      g.beginPath(); g.ellipse(x + lean, top + 7, 2.6, 9, lean * 0.02, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,250,220,0.8)'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(x + lean, top); g.lineTo(x + lean + lean * 0.1, top - 6); g.stroke(); // raspa
    }
  } else if (kind === 'mata') {
    for (let k = 0; k < 40; k++) {
      const x = 10 + Math.random() * 108, y = 30 + Math.random() * 90, r = 6 + Math.random() * 9, s = 0.65 + Math.random() * 0.35;
      g.fillStyle = `rgb(${190 * s | 0},${235 * s | 0},${170 * s | 0})`; g.beginPath(); g.ellipse(x, y, r, r * 0.6, Math.random() * 3, 0, Math.PI * 2); g.fill();
    }
  } else {
    for (let k = 0; k < 90; k++) {
      const x = Math.random() * 128, h = 50 + Math.random() * 78, l = (Math.random() - 0.5) * 16, s = 0.7 + Math.random() * 0.3;
      g.strokeStyle = `rgb(${220 * s | 0},${240 * s | 0},${200 * s | 0})`; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x, 128); g.quadraticCurveTo(x, 128 - h * 0.6, x + l, 128 - h); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; return t;
}
// mata: tres planos cruzados de 1,2 m de ancho; la altura la da la escala de la instancia
function tuftGeo() {
  const pos = [], uv = [], idx = [];
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI / 3, cx = Math.cos(a) * 0.6, cz = Math.sin(a) * 0.6, b = pos.length / 3;
    pos.push(-cx, 0, -cz, cx, 0, cz, cx, 1, cz, -cx, 1, -cz); uv.push(0, 0, 1, 0, 1, 1, 0, 1); idx.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2); // las dos caras, con la normal hacia arriba: sin caras oscuras
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v, i) => i % 3 === 1 ? 1 : 0), 3)); // luz como el suelo: sin caras oscuras
  return g;
}

export class Campos {
  constructor({ list, terrain, scene, isMobile, villages = [], blocked = null }) {
    Object.assign(this, { terrain, scene, isMobile });
    this.list = (list || []).map((f, i) => {
      const p = []; for (let k = 0; k < f.p.length; k += 2) p.push([f.p[k], f.p[k + 1]]);
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, cx = 0, cz = 0;
      for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); cx += x; cz += z; }
      return { i, id: f.r || 'c' + i, p, a: f.a, crop: CODES[f.c] || 'prado', stage: f.s ?? 1, x0, x1, z0, z1, c: [cx / p.length, cz / p.length], pueblo: f.v ?? -1 };
    });
    this.villages = villages;
    // (1.77, Darío) nada de siembra en pistas, helipuertos ni explanadas: blocked(x, z) dice si ahí no puede crecer nada.
    // Un campo que queda casi entero dentro pasa a ser prado (sin matas, sin fumigar ni venderse); si solo lo toca, se
    // siembra lo de fuera.
    this.blocked = blocked;
    if (blocked) for (const f of this.list) {
      let hit = 0, tot = 0; const nx = 8, nz = 8;
      for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
        const x = f.x0 + (a + 0.5) / nx * (f.x1 - f.x0), z = f.z0 + (b + 0.5) / nz * (f.z1 - f.z0);
        if (!inPoly(x, z, f.p)) continue; tot++; if (blocked(x, z)) hit++;
      }
      if (!hit && !blocked(f.c[0], f.c[1]) && !f.p.some(([x, z]) => blocked(x, z))) continue;
      f.aero = true; // lo toca el aeródromo: cada mata se comprueba
      if (!tot || hit / tot > 0.4) { f.crop = 'prado'; f.noFarm = true; }
    }
    // índice de trozos de 32 m: qué campos tocan cada uno
    this.grid = new Map();
    for (const f of this.list) for (let i = Math.floor(f.x0 / CHUNK); i <= Math.floor(f.x1 / CHUNK); i++) for (let j = Math.floor(f.z0 / CHUNK); j <= Math.floor(f.z1 / CHUNK); j++) {
      const k = i + ',' + j; let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(f);
    }
    this.geo = tuftGeo(); this.U = { time: { value: 0 }, wind: { value: 0.5 } };
    this.mats = {};
    for (const kind of ['espiga', 'mata', 'hierba']) {
      const m = new THREE.MeshStandardMaterial({ map: stalkTex(kind), alphaTest: 0.45, roughness: 0.95 });
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = this.U.time; sh.uniforms.uWind = this.U.wind;
        sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
          { vec4 wp0 = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0); float k = position.y * position.y;
            float w = sin(uTime * 1.7 + wp0.x * 0.21 + wp0.z * 0.13) * 0.6 + sin(uTime * 3.1 + wp0.x * 0.5) * 0.25;
            transformed.x += k * w * 0.16 * uWind / max(0.3, length(instanceMatrix[0].xyz)); transformed.z += k * w * 0.08 * uWind / max(0.3, length(instanceMatrix[2].xyz)); }`);
      };
      m.customProgramCacheKey = () => 'campo' + kind;
      this.mats[kind] = m;
    }
    this.chunks = new Map(); this.group = new THREE.Group(); scene.add(this.group);
    this.R = isMobile ? 120 : 200; this.NEAR = isMobile ? 55 : 85;
    this.override = null; // (granja.js) función f → {crop, stage, mask?} para los campos del jugador
    this.lastKey = ''; this.dirty = new Set();
  }
  // campo en (x, z)
  at(x, z) {
    const a = this.grid.get(Math.floor(x / CHUNK) + ',' + Math.floor(z / CHUNK)); if (!a) return null;
    for (const f of a) if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1 && inPoly(x, z, f.p)) return f;
    return null;
  }
  look(f) { const o = this.override?.(f); return o || { crop: f.crop, stage: f.stage }; }
  // el campo ha cambiado (sembrado, segado...): rehacer sus trozos
  refresh(f) { for (const [k, ch] of this.chunks) if (ch.fields.includes(f)) this.dirty.add(k); }
  #build(key, lod) {
    const fields = this.grid.get(key); const [ci, cj] = key.split(',').map(Number);
    const step = lod ? 1.9 : 0.95, byKind = { espiga: [], mata: [], hierba: [] }, col = new THREE.Color(), c2 = new THREE.Color();
    for (const f of fields) {
      const L = this.look(f), spec = CULTIVOS[L.crop]; if (!spec) continue; // barbecho y prado: el suelo de la foto
      const st = Math.max(0, Math.min(1, L.stage)); if (st <= 0.02) continue;
      col.set(spec.verde); c2.set(spec.maduro); const ripe = Math.max(0, (st - 0.6) / 0.4);
      const tall = spec.h * (L.crop === 'rastrojo' ? 1 : 0.25 + 0.75 * Math.min(1, st / 0.7));
      const pts = byKind[spec.kind], patata = spec.kind === 'mata';
      for (let x = ci * CHUNK + step / 2; x < (ci + 1) * CHUNK; x += step) for (let z = cj * CHUNK + step / 2; z < (cj + 1) * CHUNK; z += step) {
        const r1 = hash2(x * 7.1, z * 3.3), r2 = hash2(z * 5.7, x * 9.1);
        const px = x + (patata ? 0 : (r1 - 0.5) * step * 0.9), pz = z + (r2 - 0.5) * step * 0.9; // las patatas, en surcos rectos
        if (px < f.x0 || px > f.x1 || pz < f.z0 || pz > f.z1 || !inPoly(px, pz, f.p)) continue;
        if (L.mask && !L.mask(px, pz)) continue;
        if (f.aero && this.blocked(px, pz)) continue; // pista, explanada o helipuerto
        if (this.#edge(px, pz, f) < 1.2) continue; // linde: un metro sin sembrar
        const cc = col.clone().lerp(c2, ripe).multiplyScalar(0.82 + r1 * 0.3);
        pts.push(px, pz, tall * (0.8 + r2 * 0.4) * (lod ? 1.1 : 1), r1 * 6.28, cc.r, cc.g, cc.b, lod ? 2 : 1);
      }
    }
    const g = new THREE.Group(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    for (const kind in byKind) {
      const a = byKind[kind], n = a.length / 8; if (!n) continue;
      const im = new THREE.InstancedMesh(this.geo, this.mats[kind], n); im.receiveShadow = true;
      for (let k = 0; k < n; k++) {
        const o = k * 8, x = a[o], z = a[o + 1], w = a[o + 7];
        q.setFromAxisAngle(up, a[o + 3]); s.set(w * (kind === 'mata' ? 1.1 : 1), a[o + 2], w * (kind === 'mata' ? 1.1 : 1)); p.set(x, this.terrain.height(x, z) - 0.03, z);
        im.setMatrixAt(k, m4.compose(p, q, s)); im.setColorAt(k, col.setRGB(a[o + 4], a[o + 5], a[o + 6]));
      }
      im.computeBoundingSphere(); im.boundingSphere.radius += 1.5; // (1.91) con su esfera: los trozos que no se ven no se dibujan
      g.add(im);
    }
    return { g, fields, lod };
  }
  #edge(x, z, f) { // distancia al borde del campo (solo cuenta si es poca)
    let d = Infinity; const p = f.p;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const ax = p[j][0], az = p[j][1], ex = p[i][0] - ax, ez = p[i][1] - az, L2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L2));
      d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t)); if (d < 1.2) return d;
    }
    return d;
  }
  #drop(k) { const ch = this.chunks.get(k); if (!ch) return; this.group.remove(ch.g); for (const m of ch.g.children) m.dispose(); this.chunks.delete(k); }
  update(dt, pos, wind = 0.5) {
    this.U.time.value += dt; if (Number.isFinite(wind)) this.U.wind.value += (wind - this.U.wind.value) * Math.min(1, dt);
    if (!this.list.length) return;
    const ci = Math.floor(pos.x / CHUNK), cj = Math.floor(pos.z / CHUNK), key = ci + ',' + cj;
    if (key === this.lastKey && !this.dirty.size) return;
    this.lastKey = key;
    const want = new Map(), n = Math.ceil(this.R / CHUNK);
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) {
      const k = i + ',' + j; if (!this.grid.has(k)) continue;
      const d = Math.hypot((i + 0.5) * CHUNK - pos.x, (j + 0.5) * CHUNK - pos.z); if (d > this.R) continue;
      want.set(k, d > this.NEAR ? 1 : 0);
    }
    for (const k of [...this.chunks.keys()]) if (!want.has(k)) this.#drop(k);
    let built = 0;
    for (const [k, lod] of [...want].sort((a, b) => a[1] - b[1])) {
      const ch = this.chunks.get(k);
      if (ch && ch.lod === lod && !this.dirty.has(k)) continue;
      if (built++ > 6) { this.lastKey = ''; break; } // de poco en poco: sin tirones
      this.#drop(k); const nc = this.#build(k, lod); this.chunks.set(k, nc); this.group.add(nc.g); this.dirty.delete(k);
    }
  }
}
