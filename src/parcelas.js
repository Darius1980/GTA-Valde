// (3.3.64, Darío: «parcelar todos los campos que estén en los alrededores de los pueblos y poder adquirirlos, cualquiera»)
// Todas las fincas del Catastro de alrededor de los pueblos que no son campos de cultivo (montes, prados, eriales…):
// tools/build_parcelas.py → world/<mapa>/parcelas/t_<i>_<j>.json por kilómetro. Se cargan solo las de cerca del
// jugador. granja.js las ofrece en venta (y también los campos de cultivo de campos.json) y, compradas, las trata igual
// que una finca: sus árboles son tuyos (talar, plantar) y se pueden arar y sembrar.
import * as THREE from 'three';

const TILE = 1000;
export const inPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const xi = p[i][0], zi = p[i][1], xj = p[j][0], zj = p[j][1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };

// [x0, z0, dx, dz, …] en medios metros → [[x, z], …] en metros
export function decode(q) { const p = []; let x = 0, z = 0; for (let k = 0; k < q.length; k += 2) { x += q[k]; z += q[k + 1]; p.push([x / 2, z / 2]); } return p; }
// una finca con la misma forma que las de campos.js (id, p, a, caja, centro, cultivo)
export function finca(id, a, p) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, cx = 0, cz = 0;
  for (const [x, z] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); cx += x; cz += z; }
  return { id, p, a, crop: 'prado', stage: 1, x0, x1, z0, z1, c: [cx / p.length, cz / p.length], pueblo: -1, extra: true };
}

export class Parcelas {
  constructor({ url, q = '', scene, terrain }) {
    Object.assign(this, { url, q, scene, terrain });
    this.tiles = new Map(); this.index = null; this.key = '';
    fetch(url + 'index.json' + q).then(r => r.ok ? r.json() : []).then(a => { this.index = new Set(a); this.key = ''; }).catch(() => { this.index = new Set(); });
    this.line = null; this.lineF = null;
  }
  // las teselas de alrededor (3×3 km); las que quedan lejos se sueltan
  tick(pos) {
    if (!this.index) return;
    const i = Math.floor(pos.x / TILE), j = Math.floor(pos.z / TILE), key = i + '_' + j; if (key === this.key) return; this.key = key;
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
      const k = a + '_' + b; if (!this.index.has(k) || this.tiles.has(k)) continue;
      const T = { list: null }; this.tiles.set(k, T);
      fetch(this.url + `t_${k}.json` + this.q).then(r => r.ok ? r.json() : []).then(rows => { T.list = rows.map(([id, area, ...q]) => finca(id, area, decode(q))); }).catch(() => { T.list = []; });
    }
    for (const k of [...this.tiles.keys()]) { const [a, b] = k.split('_').map(Number); if (Math.abs(a - i) > 2 || Math.abs(b - j) > 2) this.tiles.delete(k); }
  }
  at(x, z) {
    const i = Math.floor(x / TILE), j = Math.floor(z / TILE);
    for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
      const T = this.tiles.get(a + '_' + b); if (!T?.list) continue;
      for (const f of T.list) if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1 && inPoly(x, z, f.p)) return f;
    }
    return null;
  }
  get loaded() { let n = 0; for (const T of this.tiles.values()) n += T.list?.length || 0; return n; }
  // la linde de la parcela en la que estás: una cinta amarilla pegada al suelo y mojones blancos en las esquinas
  outline(f, color = 0xffd23a) {
    if (f === this.lineF && color === this.lineC) return; this.lineF = f; this.lineC = color;
    if (this.line) { this.scene.remove(this.line); this.line.children[0].geometry.dispose(); this.line.children[1].dispose(); this.line = null; } // (la piedra es compartida: solo la cinta)
    if (!f) return;
    const T = this.terrain, pos = [], W = 0.22, g = new THREE.Group();
    const h = (x, z) => T.height(x, z) + 0.12;
    for (let i = 0, j = f.p.length - 1; i < f.p.length; j = i++) {
      const [ax, az] = f.p[j], [bx, bz] = f.p[i], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
      const nx = -(bz - az) / L * W, nz = (bx - ax) / L * W, n = Math.max(1, Math.ceil(L / 3));
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n, x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
        const y0 = h(x0, z0), y1 = h(x1, z1);
        pos.push(x0 - nx, y0, z0 - nz, x1 - nx, y1, z1 - nz, x1 + nx, y1, z1 + nz, x0 - nx, y0, z0 - nz, x1 + nx, y1, z1 + nz, x0 + nx, y0, z0 + nz);
      }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.computeBoundingSphere();
    this.mat = this.mat || new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    this.mat.color.setHex(color); g.add(new THREE.Mesh(geo, this.mat)); // amarilla: se vende; roja: es de otro jugador
    this.stoneGeo = this.stoneGeo || new THREE.BoxGeometry(0.22, 0.5, 0.22); this.stoneMat = this.stoneMat || new THREE.MeshStandardMaterial({ color: 0xe9e4d6, roughness: 0.8 });
    const corners = f.p.length > 60 ? f.p.filter((_, k) => k % Math.ceil(f.p.length / 60) === 0) : f.p;
    const st = new THREE.InstancedMesh(this.stoneGeo, this.stoneMat, corners.length), m4 = new THREE.Matrix4();
    corners.forEach(([x, z], k) => st.setMatrixAt(k, m4.makeTranslation(x, T.height(x, z) + 0.2, z))); st.computeBoundingSphere(); st.castShadow = true; g.add(st);
    this.scene.add(g); this.line = g;
  }
}
