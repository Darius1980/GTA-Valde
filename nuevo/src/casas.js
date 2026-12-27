// Casas del Catastro: la huella real de cada edificio levantada con sus plantas, tejado a cuatro aguas cuando la
// planta es casi rectangular y plano cuando no; paredes que no se atraviesan.
import * as THREE from 'three';

const PLANTA = 2.9; // m por planta
const CELDA = 16;   // rejilla de choques

// número pseudoaleatorio fijo por casa (la misma casa sale siempre igual)
function semilla(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296; }

const PIEDRA = [0x8c8172, 0x7d7466, 0x9a8f7f, 0x857a6b];
const REVOCO = [0xd8cfbe, 0xcfc2a8, 0xe2dccf, 0xc9b99c];
const TEJA = [0x9c4f34, 0xa85c3d, 0x8e4a33];
const PIZARRA = [0x4d5257, 0x5a5f63];
const NAVE = [0x8d8f8c, 0x9a8a72];

function area(p) { let a = 0; for (let i = 0; i < p.length; i++) { const [x1, z1] = p[i], [x2, z2] = p[(i + 1) % p.length]; a += x1 * z2 - x2 * z1; } return a / 2; }

// rectángulo de menor área que contiene la huella (probando la dirección de cada lado)
function caja(p) {
  let best = null;
  for (let i = 0; i < p.length; i++) {
    const [x1, z1] = p[i], [x2, z2] = p[(i + 1) % p.length], L = Math.hypot(x2 - x1, z2 - z1); if (L < 0.5) continue;
    const ux = (x2 - x1) / L, uz = (z2 - z1) / L;
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const [x, z] of p) { const a = x * ux + z * uz, b = -x * uz + z * ux; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    const s = (a1 - a0) * (b1 - b0); if (!best || s < best.s) best = { s, ux, uz, a0, a1, b0, b1 };
  }
  return best;
}

export function crearCasas(datos, relieve, iglesia) {
  const pos = [], nor = [], col = [], c = new THREE.Color();
  const tri = (a, b, d, color) => { // triángulo con normal plana
    const e1 = new THREE.Vector3().subVectors(b, a), e2 = new THREE.Vector3().subVectors(d, a), n = e1.cross(e2).normalize();
    for (const v of [a, b, d]) { pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); col.push(color.r, color.g, color.b); }
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const segs = new Map(); // rejilla -> lados de paredes
  const addSeg = (s) => {
    for (let i = Math.floor((Math.min(s[0], s[2]) - 1) / CELDA); i <= Math.floor((Math.max(s[0], s[2]) + 1) / CELDA); i++)
      for (let j = Math.floor((Math.min(s[1], s[3]) - 1) / CELDA); j <= Math.floor((Math.max(s[1], s[3]) + 1) / CELDA); j++) {
        const k = i * 4096 + j; if (!segs.has(k)) segs.set(k, []); segs.get(k).push(s);
      }
  };

  for (const b of datos) {
    let p = b.p; if (p.length < 3) continue;
    if (area(p) < 0) p = p.slice().reverse(); // sentido fijo para que las normales miren afuera
    const rnd = semilla(b.id || String(p[0]));
    const esIglesia = b.id === iglesia, agr = b.u === 'agr';
    let gMin = 1e9, gMax = -1e9;
    for (const [x, z] of p) { const g = relieve.altura(x, z); gMin = Math.min(gMin, g); gMax = Math.max(gMax, g); }
    const alto = esIglesia ? 9 : agr ? 3.2 + rnd() * 0.8 : b.f * PLANTA + 0.4;
    const y0 = gMin - 1, y1 = gMax + alto;
    const piedra = agr || rnd() < 0.55;
    c.setHex(agr ? (rnd() < 0.5 ? PIEDRA : NAVE)[Math.floor(rnd() * 2)] : piedra ? PIEDRA[Math.floor(rnd() * 4)] : REVOCO[Math.floor(rnd() * 4)]);
    const pared = c.clone();
    // paredes (área positiva en x-z con z al sur = sentido horario visto desde arriba)
    for (let i = 0; i < p.length; i++) {
      const [x1, z1] = p[i], [x2, z2] = p[(i + 1) % p.length];
      // huella en sentido antihorario (área > 0): la normal hacia fuera del lado (dx, dz) es (dz, -dx)
      const L = Math.hypot(x2 - x1, z2 - z1) || 1, nx = (z2 - z1) / L, nz = -(x2 - x1) / L;
      // el orden de los vértices tiene que dar esa misma normal (cara delantera hacia fuera)
      const A = V(x1, y0, z1), B = V(x2, y0, z2), C = V(x2, y1, z2), Dd = V(x1, y1, z1);
      const gn = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A)), ok = gn.x * nx + gn.z * nz > 0;
      for (const q of ok ? [A, B, C, A, C, Dd] : [A, C, B, A, Dd, C]) { pos.push(q.x, q.y, q.z); nor.push(nx, 0, nz); col.push(pared.r, pared.g, pared.b); }
      addSeg([x1, z1, x2, z2]);
    }
    // tejado
    const bx = caja(p), relleno = bx ? Math.abs(area(p)) / bx.s : 0;
    c.setHex(agr ? (rnd() < 0.6 ? 0x7b6f63 : TEJA[0]) : rnd() < 0.7 ? TEJA[Math.floor(rnd() * 3)] : PIZARRA[Math.floor(rnd() * 2)]);
    const tej = c.clone();
    if (bx && relleno > 0.82) {
      const o = 0.35; // alero
      let { ux, uz, a0, a1, b0, b1 } = bx; a0 -= o; a1 += o; b0 -= o; b1 += o;
      // eje largo = u
      if (b1 - b0 > a1 - a0) { [ux, uz] = [-uz, ux]; [a0, a1, b0, b1] = [b0, b1, -a1, -a0]; }
      const L = a1 - a0, W = b1 - b0, sube = Math.min(3.2, W * 0.5 * (agr ? 0.3 : 0.45)), m = W / 2;
      const P = (a, bb, y) => V(a * ux - bb * uz, y, a * uz + bb * ux);
      const yE = y1 - 0.05, bm = (b0 + b1) / 2, r0 = a0 + Math.min(m, L / 2), r1 = a1 - Math.min(m, L / 2);
      const c00 = P(a0, b0, yE), c10 = P(a1, b0, yE), c11 = P(a1, b1, yE), c01 = P(a0, b1, yE), R0 = P(r0, bm, yE + sube), R1 = P(r1, bm, yE + sube);
      // el orden de los vértices da la normal hacia arriba
      const up = (a, b2, d) => { const n = new THREE.Vector3().subVectors(b2, a).cross(new THREE.Vector3().subVectors(d, a)); return n.y > 0 ? tri(a, b2, d, tej) : tri(a, d, b2, tej); };
      up(c00, c10, R1); up(c00, R1, R0);
      up(c11, c01, R0); up(c11, R0, R1);
      up(c10, c11, R1); up(c01, c00, R0);
      // parte de abajo del alero
      const ab = tej.clone().multiplyScalar(0.55); const dn = (a, b2, d) => { const n = new THREE.Vector3().subVectors(b2, a).cross(new THREE.Vector3().subVectors(d, a)); return n.y < 0 ? tri(a, b2, d, ab) : tri(a, d, b2, ab); };
      dn(c00, c10, c11); dn(c00, c11, c01);
    } else {
      const forma = new THREE.Shape(p.map(([x, z]) => new THREE.Vector2(x, z)));
      const tris = THREE.ShapeUtils.triangulateShape(forma.getPoints(), []);
      const techo = tej.clone().lerp(new THREE.Color(0x777068), 0.5);
      for (const [a, bb, d] of tris) {
        const A = V(p[a][0], y1, p[a][1]), B = V(p[bb][0], y1, p[bb][1]), D = V(p[d][0], y1, p[d][1]);
        const n = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(D, A));
        n.y > 0 ? tri(A, B, D, techo) : tri(A, D, B, techo);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  const malla = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }));
  malla.castShadow = true; malla.receiveShadow = true;
  return { malla, choques: new Choques(segs) };
}

// empuja un círculo (x, z, radio) fuera de las paredes
class Choques {
  constructor(segs) { this.segs = segs; this.circ = new Map(); }
  // troncos de árbol y demás postes: círculos fijos
  circulo(x, z, r) { const k = Math.floor(x / CELDA) * 4096 + Math.floor(z / CELDA); let l = this.circ.get(k); if (!l) this.circ.set(k, l = []); l.push(x, z, r); }
  resolver(p, r) {
    // círculos de las celdas vecinas
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const l = this.circ.get((Math.floor(p.x / CELDA) + di) * 4096 + Math.floor(p.z / CELDA) + dj); if (!l) continue;
      for (let k = 0; k < l.length; k += 3) {
        const ex = p.x - l[k], ez = p.z - l[k + 1], d = Math.hypot(ex, ez), m = r + l[k + 2];
        if (d < m && d > 1e-6) { p.x += ex / d * (m - d); p.z += ez / d * (m - d); }
      }
    }
    for (let it = 0; it < 3; it++) {
      const l = this.segs.get(Math.floor(p.x / CELDA) * 4096 + Math.floor(p.z / CELDA)); if (!l) return;
      let mov = false;
      for (const [x1, z1, x2, z2] of l) {
        const dx = x2 - x1, dz = z2 - z1, L2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((p.x - x1) * dx + (p.z - z1) * dz) / L2));
        const qx = x1 + dx * t, qz = z1 + dz * t, ex = p.x - qx, ez = p.z - qz, d = Math.hypot(ex, ez);
        if (d < r && d > 1e-6) { const k = (r - d) / d; p.x += ex * k; p.z += ez * k; mov = true; }
      }
      if (!mov) return;
    }
  }
}
