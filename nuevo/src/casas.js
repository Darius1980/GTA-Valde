// Casas del Catastro hechas con geometría procedural: la huella real de cada edificio levantada con sus plantas,
// paredes de mampostería de piedra (casa de pueblo) o de revoco / hormigón pintado con zócalo de piedra, ventanas con
// marco, cruceta, alféizar y a veces contraventanas, puerta en la fachada más larga, tejado a cuatro aguas o a dos
// aguas con alero (teja árabe o pizarra) y chimenea; azotea con pretil donde la planta no es casi rectangular.
// Materiales PBR hechos en el shader (pbr.js): color, relieve, rugosidad y brillo sin imágenes; cristales con reflejo del cielo.
// Las paredes no se atraviesan (Choques).
import * as THREE from 'three';
import { pbr } from './pbr.js';

const PLANTA = 2.9; // m por planta
const CELDA = 16;   // rejilla de choques
const V3 = THREE.Vector3;

// número pseudoaleatorio fijo por casa (la misma casa sale siempre igual)
function semilla(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296; }
const elige = (r, l) => l[Math.floor(r() * l.length)];

// tintes (multiplican la textura)
const T_PIEDRA = [0xffffff, 0xf2ece2, 0xe6e2da, 0xfff4e6];
const T_REVOCO = [0xffffff, 0xf6efdc, 0xf3e3c0, 0xead2a8, 0xf0d8c8, 0xfaf6ee];   // blanco, crema, ocre claro, salmón
const T_HORMIGON = [0xf4f2ec, 0xeeeadc, 0xdfe3e0, 0xe2e6d6, 0xf2e6cf, 0xc9c6c0]; // blanco, hueso, gris claro, verde pálido, amarillo, gris
const C_MARCO = [0xf0eee8, 0xf0eee8, 0x8a6240, 0x7a5636, 0xa8a8a2];
const C_CONTRA = [0x2f4f3a, 0x5a3a24, 0x3d4f66, 0x6b2f22, 0x7a6a4a];
const C_PUERTA = [0x5c3d24, 0x4a2f1c, 0x6b4a2a, 0x3a3f44, 0x6e2a1e];
const VIDRIO = new THREE.Color(0x34404a);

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

// acumulador de una malla por material
class Lote {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; }
  // triángulo con la cara delantera hacia n (si no se da, la de su orden); uv por vértice
  tri(a, b, c, color, uvs, n) {
    const g = new V3().subVectors(b, a).cross(new V3().subVectors(c, a)); if (g.lengthSq() < 1e-10) return;
    if (n && g.dot(n) < 0) { [b, c] = [c, b]; if (uvs) uvs = [uvs[0], uvs[2], uvs[1]]; g.negate(); }
    const nn = n ? n.clone().normalize() : g.normalize();
    [a, b, c].forEach((v, k) => { this.pos.push(v.x, v.y, v.z); this.nor.push(nn.x, nn.y, nn.z); this.col.push(color.r, color.g, color.b); const t = uvs ? uvs[k] : [0, 0]; this.uv.push(t[0], t[1]); });
  }
  quad(a, b, c, d, color, uvs, n) { this.tri(a, b, c, color, uvs && [uvs[0], uvs[1], uvs[2]], n); this.tri(a, c, d, color, uvs && [uvs[0], uvs[2], uvs[3]], n); }
  malla(mat) {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
  }
}

export function crearCasas(datos, relieve, iglesia, envMap) {
  const L = { piedra: new Lote(), revoco: new Lote(), hormigon: new Lote(), teja: new Lote(), pizarra: new Lote(), azotea: new Lote(), liso: new Lote(), vidrio: new Lote() };
  const ESC = { piedra: 2.5, revoco: 3, hormigon: 3 }; // m por repetición de cada textura de pared
  const segs = new Map(), C = (h) => new THREE.Color(h);
  const addSeg = (s) => {
    for (let i = Math.floor((Math.min(s[0], s[2]) - 1) / CELDA); i <= Math.floor((Math.max(s[0], s[2]) + 1) / CELDA); i++)
      for (let j = Math.floor((Math.min(s[1], s[3]) - 1) / CELDA); j <= Math.floor((Math.max(s[1], s[3]) + 1) / CELDA); j++) {
        const k = i * 4096 + j; if (!segs.has(k)) segs.set(k, []); segs.get(k).push(s);
      }
  };
  // rectángulo vertical sobre una pared: centro a lo largo (t) desde el punto A en dirección u, de y0 a y1, ancho w, separado o
  const panel = (lote, A, u, n, t, w, y0, y1, o, color) => {
    const cx = A.x + u.x * t + n.x * o, cz = A.z + u.z * t + n.z * o, hx = u.x * w / 2, hz = u.z * w / 2;
    lote.quad(new V3(cx - hx, y0, cz - hz), new V3(cx + hx, y0, cz + hz), new V3(cx + hx, y1, cz + hz), new V3(cx - hx, y1, cz - hz), color, null, n);
  };
  const losa = (lote, A, u, n, t, w, y, fondo, o, color) => { // pieza horizontal (alféizar, escalón, balcón)
    const cx = A.x + u.x * t + n.x * o, cz = A.z + u.z * t + n.z * o, hx = u.x * w / 2, hz = u.z * w / 2, fx = n.x * fondo, fz = n.z * fondo;
    lote.quad(new V3(cx - hx, y, cz - hz), new V3(cx + hx, y, cz + hz), new V3(cx + hx + fx, y, cz + hz + fz), new V3(cx - hx + fx, y, cz - hz + fz), color, null, new V3(0, 1, 0));
    lote.quad(new V3(cx - hx + fx, y - 0.07, cz - hz + fz), new V3(cx + hx + fx, y - 0.07, cz + hz + fz), new V3(cx + hx + fx, y, cz + hz + fz), new V3(cx - hx + fx, y, cz - hz + fz), color, null, n);
  };

  for (const b of datos) {
    let p = b.p; if (p.length < 3) continue;
    if (area(p) < 0) p = p.slice().reverse(); // antihorario (área > 0): la normal hacia fuera del lado (dx, dz) es (dz, -dx)
    const rnd = semilla(b.id || String(p[0]));
    const esIglesia = b.id === iglesia, agr = b.u === 'agr', pub = b.u === 'pub';
    let gMin = 1e9, gMax = -1e9;
    for (const [x, z] of p) { const g = relieve.altura(x, z); gMin = Math.min(gMin, g); gMax = Math.max(gMax, g); }
    const plantas = esIglesia ? 3 : agr ? 1 : b.f;
    const alto = esIglesia ? 9 : agr ? 3.2 + rnd() * 0.8 : b.f * PLANTA + 0.35;
    const y0 = gMin - 1, y1 = gMax + alto;
    // tipo de pared: casas de pueblo de piedra, revocadas u hormigón pintado
    const q = rnd();
    const mat = esIglesia ? 'piedra' : agr ? (q < 0.65 ? 'piedra' : 'hormigon') : pub ? (q < 0.5 ? 'revoco' : 'hormigon') : q < 0.5 ? 'piedra' : q < 0.78 ? 'revoco' : 'hormigon';
    const tinte = C(mat === 'piedra' ? elige(rnd, T_PIEDRA) : mat === 'revoco' ? elige(rnd, T_REVOCO) : agr ? 0xc9c6c0 : elige(rnd, T_HORMIGON));
    const blanco = C(0xffffff), marco = C(elige(rnd, C_MARCO)), contra = rnd() < 0.5 ? C(elige(rnd, C_CONTRA)) : null, puertaC = C(elige(rnd, C_PUERTA));
    // la fachada más larga lleva la puerta
    let largo = 0, iPuerta = 0;
    p.forEach(([x1, z1], i) => { const [x2, z2] = p[(i + 1) % p.length], l = Math.hypot(x2 - x1, z2 - z1); if (l > largo) { largo = l; iPuerta = i; } });

    let per = 0; // distancia acumulada a lo largo del perímetro (para que la textura siga de una pared a otra)
    for (let i = 0; i < p.length; i++) {
      const [x1, z1] = p[i], [x2, z2] = p[(i + 1) % p.length], Lw = Math.hypot(x2 - x1, z2 - z1) || 1;
      const u = new V3((x2 - x1) / Lw, 0, (z2 - z1) / Lw), n = new V3(u.z, 0, -u.x), A = new V3(x1, 0, z1);
      const ge = Math.min(relieve.altura(x1, z1), relieve.altura(x2, z2));
      const pared = (lote, ya, yb, s) => lote.quad(new V3(x1, ya, z1), new V3(x2, ya, z2), new V3(x2, yb, z2), new V3(x1, yb, z1), lote === L.piedra && mat !== 'piedra' ? blanco : tinte,
        [[per / s, ya / s], [(per + Lw) / s, ya / s], [(per + Lw) / s, yb / s], [per / s, yb / s]], n);
      if (mat === 'piedra') pared(L.piedra, y0, y1, ESC.piedra);
      else { const yz = Math.min(y1 - 0.5, ge + 0.85); pared(L.piedra, y0, yz, ESC.piedra); pared(L[mat], yz, y1, ESC[mat]); } // zócalo de piedra
      addSeg([x1, z1, x2, z2]);
      // huecos
      if (!esIglesia && Lw >= 2.2) {
        if (agr) {
          if (i === iPuerta && Lw > 3.5) { // portón de la nave
            const t = Lw / 2, w = Math.min(3.2, Lw - 1), yb = relieve.altura(A.x + u.x * t, A.z + u.z * t);
            panel(L.liso, A, u, n, t, w + 0.2, yb, yb + 2.9, 0.025, marco); panel(L.liso, A, u, n, t, w, yb, yb + 2.8, 0.04, puertaC);
            panel(L.liso, A, u, n, t, 0.05, yb, yb + 2.8, 0.05, C(0x222222));
          } else if (rnd() < 0.4) { const t = Lw * (0.3 + 0.4 * rnd()); panel(L.liso, A, u, n, t, 0.7, gMax + 1.9, gMax + 2.5, 0.03, marco); panel(L.vidrio, A, u, n, t, 0.55, gMax + 1.97, gMax + 2.43, 0.04, VIDRIO); }
        } else {
          const nv = Math.max(1, Math.floor((Lw - 0.6) / 2.7));
          const tPuerta = i === iPuerta ? (nv % 2 ? (Math.floor(nv / 2) + 0.5) / nv * Lw : Lw / 2) : -1;
          for (let k = 0; k < plantas; k++) for (let v = 0; v < nv; v++) {
            const t = (v + 0.5) / nv * Lw, gl = relieve.altura(A.x + u.x * t, A.z + u.z * t);
            if (k === 0 && tPuerta >= 0 && Math.abs(t - tPuerta) < 0.8) continue;
            const ws = 0.85 + (k ? 0 : 0.1), hs = 1.15, ys = gMax + k * PLANTA + 0.95;
            if (ys < gl + 0.55 || ys + hs > y1 - 0.25) continue; // enterrada o bajo el alero
            panel(L.liso, A, u, n, t, ws + 0.16, ys - 0.08, ys + hs + 0.08, 0.03, marco);    // marco
            panel(L.vidrio, A, u, n, t, ws, ys, ys + hs, 0.045, VIDRIO);                     // cristal
            panel(L.liso, A, u, n, t, 0.05, ys, ys + hs, 0.05, marco);                     // cruceta
            panel(L.liso, A, u, n, t, ws, ys + hs * 0.62, ys + hs * 0.62 + 0.05, 0.05, marco);
            losa(L.liso, A, u, n, t, ws + 0.3, ys - 0.08, 0.1, 0.03, C(mat === 'piedra' ? 0x9a948a : 0xd8d4cc)); // alféizar
            if (contra) { panel(L.liso, A, u, n, t - ws * 0.75, ws / 2, ys - 0.05, ys + hs + 0.05, 0.035, contra); panel(L.liso, A, u, n, t + ws * 0.75, ws / 2, ys - 0.05, ys + hs + 0.05, 0.035, contra); }
            if (k > 0 && rnd() < 0.18) { losa(L.liso, A, u, n, t, ws + 0.7, ys - 0.12, 0.6, 0.0, C(0x8f8a82)); const hierro = C(0x2a2a2a), bw = ws + 0.7; // balcón: losa y barandilla de barrotes
              panel(L.liso, A, u, n, t, bw, ys + 0.78, ys + 0.83, 0.6, hierro); panel(L.liso, A, u, n, t, bw, ys - 0.1, ys - 0.06, 0.6, hierro);
              for (let bb = 0; bb <= 8; bb++) panel(L.liso, A, u, n, t - bw / 2 + bb * bw / 8, 0.025, ys - 0.1, ys + 0.8, 0.6, hierro); }
          }
          if (tPuerta >= 0) {
            const yb = relieve.altura(A.x + u.x * tPuerta, A.z + u.z * tPuerta) + 0.02;
            panel(L.liso, A, u, n, tPuerta, 1.22, yb, yb + 2.26, 0.025, mat === 'piedra' ? C(0xb5ab98) : marco); // jambas
            panel(L.liso, A, u, n, tPuerta, 1.0, yb, yb + 2.12, 0.04, puertaC);
            panel(L.liso, A, u, n, tPuerta + 0.36, 0.06, yb + 1.0, yb + 1.06, 0.06, C(0xb8a060)); // pomo
            losa(L.liso, A, u, n, tPuerta, 1.4, yb + 0.12, 0.35, 0.0, C(0x8e887e)); // escalón
          }
        }
      }
      per += Lw;
    }

    // tejado
    const bx = caja(p), relleno = bx ? Math.abs(area(p)) / bx.s : 0;
    const pizarra = esIglesia ? false : rnd() < (agr ? 0.2 : 0.38), lt = pizarra ? L.pizarra : agr && rnd() < 0.4 ? L.azotea : L.teja;
    const ct = C(lt === L.azotea ? 0xb8b4ac : elige(rnd, [0xffffff, 0xf0e8e0, 0xe8e0d8]));
    if (bx && relleno > 0.8) {
      const o = 0.45; // alero
      let { ux, uz, a0, a1, b0, b1 } = bx;
      if (b1 - b0 > a1 - a0) { [ux, uz] = [-uz, ux]; [a0, a1, b0, b1] = [b0, b1, -a1, -a0]; } // eje largo = a
      const W = b1 - b0, pend = agr ? 0.32 : 0.48 + rnd() * 0.08;
      const P = (a, bb, y) => new V3(a * ux - bb * uz, y, a * uz + bb * ux);
      const dosAguas = agr || rnd() < 0.45, bm = (b0 + b1) / 2, yE = y1 - o * pend, yR = y1 + (W / 2) * pend;
      const A0 = a0 - o, A1 = a1 + o, B0 = b0 - o, B1 = b1 + o;
      const r0 = dosAguas ? A0 : a0 + W / 2, r1 = dosAguas ? A1 : a1 - W / 2;
      const R0 = P(Math.min(r0, (a0 + a1) / 2), bm, yR), R1 = P(Math.max(r1, (a0 + a1) / 2), bm, yR);
      const c00 = P(A0, B0, yE), c10 = P(A1, B0, yE), c11 = P(A1, B1, yE), c01 = P(A0, B1, yE);
      // uv de una cara inclinada: u a lo ancho de la cara, v cuesta abajo medido sobre la pendiente (1 m por repetición)
      const cara = (vs) => {
        const nrm = new V3().subVectors(vs[1], vs[0]).cross(new V3().subVectors(vs[2], vs[0])); if (nrm.y < 0) nrm.negate();
        const d = new V3(nrm.x, 0, nrm.z); if (d.lengthSq() < 1e-8) d.set(1, 0, 0); d.normalize(); const ac = new V3(-d.z, 0, d.x), k = Math.hypot(1, pend);
        const uv = vs.map(v => [v.x * ac.x + v.z * ac.z, -(v.x * d.x + v.z * d.z) * k]);
        if (vs.length === 3) lt.tri(vs[0], vs[1], vs[2], ct, uv, nrm); else lt.quad(vs[0], vs[1], vs[2], vs[3], ct, uv, nrm);
      };
      cara([c00, c10, R1, R0]); cara([c11, c01, R0, R1]);
      if (!dosAguas) { cara([c10, c11, R1]); cara([c01, c00, R0]); }
      else { // hastiales: triángulos de pared bajo el tejado en los dos extremos
        for (const [aa, sg] of [[a0, -1], [a1, 1]]) {
          const e0 = P(aa, b0, y1), e1 = P(aa, b1, y1), top = P(aa, bm, yR - 0.05), nn = new V3(ux * sg, 0, uz * sg), s = ESC[mat] || 2.5;
          const lo = mat === 'piedra' ? L.piedra : L[mat];
          lo.tri(e0, e1, top, tinte, [[b0 / s, y1 / s], [b1 / s, y1 / s], [bm / s, (yR - 0.05) / s]], nn);
        }
      }
      // cara de abajo del alero y tabica
      const ab = C(0x6b5a48), dn = new V3(0, -1, 0);
      L.liso.quad(c00, c10, c11, c01, ab, null, dn);
      for (const [a, bq] of [[c00, c10], [c10, c11], [c11, c01], [c01, c00]]) L.liso.quad(a, bq, bq.clone().setY(bq.y - 0.12), a.clone().setY(a.y - 0.12), ab, null, null);
      // chimenea
      if (!agr && !esIglesia && rnd() < 0.65) {
        const ta = a0 + (a1 - a0) * (0.2 + 0.6 * rnd()), tb = bm + (rnd() - 0.5) * W * 0.3, ch = 0.25;
        const yt = yR + 0.9, sc = mat === 'piedra' ? L.piedra : L[mat];
        const e = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i2, j2]) => P(ta + i2 * ch, tb + j2 * ch, 0));
        const cen = P(ta, tb, 0);
        for (let k = 0; k < 4; k++) {
          const a = e[k], bq = e[(k + 1) % 4], mid = new V3((a.x + bq.x) / 2 - cen.x, 0, (a.z + bq.z) / 2 - cen.z).normalize();
          sc.quad(a.clone().setY(y1 - 0.5), bq.clone().setY(y1 - 0.5), bq.clone().setY(yt), a.clone().setY(yt), tinte, [[0, 0], [0.2, 0], [0.2, 0.5], [0, 0.5]], mid);
        }
        const tapa = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i2, j2]) => P(ta + i2 * (ch + 0.08), tb + j2 * (ch + 0.08), yt + 0.06));
        L.liso.quad(tapa[0], tapa[1], tapa[2], tapa[3], C(0x8a857c), null, new V3(0, 1, 0));
      }
    } else {
      // azotea con pretil
      const forma = p.map(([x, z]) => new THREE.Vector2(x, z)), s4 = 4;
      for (const [a, bb, d] of THREE.ShapeUtils.triangulateShape(forma, [])) {
        L.azotea.tri(new V3(p[a][0], y1, p[a][1]), new V3(p[bb][0], y1, p[bb][1]), new V3(p[d][0], y1, p[d][1]), C(0xd0ccc4), [[p[a][0] / s4, p[a][1] / s4], [p[bb][0] / s4, p[bb][1] / s4], [p[d][0] / s4, p[d][1] / s4]], new V3(0, 1, 0));
      }
      const lo = mat === 'piedra' ? L.piedra : L[mat], s = ESC[mat] || 2.5; let per2 = 0;
      for (let i = 0; i < p.length; i++) {
        const [x1, z1] = p[i], [x2, z2] = p[(i + 1) % p.length], Lw = Math.hypot(x2 - x1, z2 - z1) || 1, n = new V3((z2 - z1) / Lw, 0, -(x2 - x1) / Lw);
        lo.quad(new V3(x1, y1, z1), new V3(x2, y1, z2), new V3(x2, y1 + 0.45, z2), new V3(x1, y1 + 0.45, z1), tinte, [[per2 / s, y1 / s], [(per2 + Lw) / s, y1 / s], [(per2 + Lw) / s, (y1 + 0.45) / s], [per2 / s, (y1 + 0.45) / s]], n);
        L.liso.quad(new V3(x1, y1 + 0.45, z1), new V3(x2, y1 + 0.45, z2), new V3(x2 - n.x * 0.2, y1 + 0.45, z2 - n.z * 0.2), new V3(x1 - n.x * 0.2, y1 + 0.45, z1 - n.z * 0.2), C(0xa8a49c), null, new V3(0, 1, 0));
        per2 += Lw;
      }
    }
  }

  const M = (tipo, esc, rel, extra = {}) => pbr(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, ...extra }), tipo, esc, rel);
  const mats = {
    piedra: M('mamposteria', ESC.piedra, 2.2), revoco: M('revoco', ESC.revoco, 0.6), hormigon: M('hormigon', ESC.hormigon, 0.5),
    teja: M('tejaArabe', 1, 2.5), pizarra: M('pizarra', 1, 1.2), azotea: M('azotea', 4, 0.6),
    liso: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 }),
    vidrio: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.04, metalness: 0.2, envMap, envMapIntensity: 1.2 }),
  };
  const grupo = new THREE.Group();
  for (const k in L) { const m = L[k].malla(mats[k]); if (m) grupo.add(m); }
  return { malla: grupo, choques: new Choques(segs) };
}

// empuja un círculo (x, z, radio) fuera de las paredes y de los troncos
class Choques {
  constructor(segs) { this.segs = segs; this.circ = new Map(); }
  // troncos de árbol y demás postes: círculos fijos
  circulo(x, z, r) { const k = Math.floor(x / CELDA) * 4096 + Math.floor(z / CELDA); let l = this.circ.get(k); if (!l) this.circ.set(k, l = []); l.push(x, z, r); }
  resolver(p, r) {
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
