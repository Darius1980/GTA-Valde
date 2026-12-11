// (3.3.10) búsquedas por cuadrícula para el arranque: antes muchas comprobaciones recorrían todas las calles, casas o
// zonas del mapa por cada punto (applyPlano, granja, vía...), y con el mapa grande eso eran segundos de carga
export const bbox = (P, pad = 0) => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const p of P) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < z0) z0 = p[1]; if (p[1] > z1) z1 = p[1]; } return [x0 - pad, z0 - pad, x1 + pad, z1 + pad]; };
export const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)); return Math.hypot(x - ax - dx * t, z - az - dz * t); };

// objetos con caja [x0, z0, x1, z1]; cada uno se apunta en las celdas que toca su caja
export class BoxGrid {
  constructor(cell = 64) { this.C = cell; this.m = new Map(); }
  #k(i, j) { return (i + 32768) * 65536 + (j + 32768); }
  add(item, b) {
    const C = this.C, i0 = Math.floor(b[0] / C), i1 = Math.floor(b[2] / C), j0 = Math.floor(b[1] / C), j1 = Math.floor(b[3] / C);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 4096) { (this.big ||= []).push(item); return this; } // cajas enormes: se miran siempre
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = this.#k(i, j), l = this.m.get(k); if (l) l.push(item); else this.m.set(k, [item]); }
    return this;
  }
  // los objetos de la celda del punto (puede repetir los que van en varias celdas solo entre celdas distintas: aquí no)
  at(x, z) { const l = this.m.get(this.#k(Math.floor(x / this.C), Math.floor(z / this.C))); return this.big ? (l ? l.concat(this.big) : this.big) : (l || NONE); }
  some(x, z, fn) { for (const it of this.at(x, z)) if (fn(it)) return true; return false; }
  // objetos cuyas celdas tocan la caja b (sin repetir)
  inBox(b) {
    const C = this.C, out = new Set(this.big || []), i0 = Math.floor(b[0] / C), i1 = Math.floor(b[2] / C), j0 = Math.floor(b[1] / C), j1 = Math.floor(b[3] / C);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const l = this.m.get(this.#k(i, j)); if (l) for (const it of l) out.add(it); }
    return out;
  }
}
const NONE = [];

// tramos de líneas (calles, tapias...): [ax, az, bx, bz, margen, dueño]; near(x, z) da si algún tramo queda a menos de su margen
export class SegGrid extends BoxGrid {
  addLine(P, pad, owner) { for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; this.add([a[0], a[1], b[0], b[1], pad, owner], [Math.min(a[0], b[0]) - pad, Math.min(a[1], b[1]) - pad, Math.max(a[0], b[0]) + pad, Math.max(a[1], b[1]) + pad]); } return this; }
  near(x, z) { for (const s of this.at(x, z)) if (segDist(x, z, s[0], s[1], s[2], s[3]) < s[4]) return s; return null; }
}

// (3.3.10, memoria) una rejilla Map(clave entera → [números]) ya terminada pasa a arrays con tipo: get(k) da una vista
// Int32Array (o undefined). Con el mapa grande, las rejillas de calles en Map+arrays ocupaban decenas de MB
export class PackedMap {
  constructor(map) {
    const n = map.size; let cap = 16; while (cap < n * 2) cap *= 2;
    let tot = 0; for (const l of map.values()) tot += l.length;
    this.mask = cap - 1; this.sk = new Float64Array(cap).fill(NaN); this.si = new Int32Array(cap); this.off = new Int32Array(n + 1); this.v = new Int32Array(tot);
    let i = 0, o = 0;
    for (const [k, l] of map) {
      let h = this.#h(k); while (!Number.isNaN(this.sk[h])) h = (h + 1) & this.mask;
      this.sk[h] = k; this.si[h] = i; this.off[i] = o; this.v.set(l, o); o += l.length; this.off[++i] = o;
    }
    this.size = n;
  }
  #h(k) { return Math.imul((k | 0) ^ ((k / 4294967296) | 0), 0x9E3779B1) >>> 0 & this.mask; }
  get(k) {
    let h = this.#h(k);
    for (;;) { const s = this.sk[h]; if (s === k) { const i = this.si[h]; return this.v.subarray(this.off[i], this.off[i + 1]); } if (Number.isNaN(s)) return undefined; h = (h + 1) & this.mask; }
  }
  has(k) { return this.get(k) !== undefined; }
}
