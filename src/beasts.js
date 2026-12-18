// Modelos de la fauna del monte con sus rasgos propios: zorro y lobo (cánidos: hocico largo y fino, orejas de
// punta, cola poblada), jabalí (cabeza en cuña con jeta, cerdas en el lomo, colmillos) y corzo (con el culero blanco).
import * as THREE from 'three';
import { mat, part, ell, leg, merge, quadruped } from './animals.js';

function cone(r, h, m, x, y, z, parent, seg = 8) { return part(new THREE.ConeGeometry(r, h, seg), m, x, y, z, parent); }

// cánido: o = { len, h, legLen, head, snout, ear, tail, tailR, color, belly, back, legs, ears, tip, eye, ruff }
export function canid(o) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const m = mat(o.color), mb = mat(o.belly), mk = mat(o.back ?? o.color), ml = mat(o.legs ?? o.color), me = mat(o.ears ?? o.color), dark = mat(0x111111, 0.4), foot = mat(0x1e1814, 0.6);
  const { len, h, legLen } = o, y0 = legLen + h / 2;
  const torso = part(new THREE.CapsuleGeometry(h / 2, len - h, 4, 12), m, 0, y0, 0, body); torso.rotation.x = Math.PI / 2; torso.scale.set(0.78, 1, 1);
  ell(h * 0.56, m, 0, y0 + h * 0.06, len / 2 - h * 0.4, 0.8, 1.06, 1, body); // pecho
  ell(h * 0.5, m, 0, y0 + h * 0.02, -len / 2 + h * 0.4, 0.82, 1, 1, body); // grupa
  ell(h * 0.5, mk, 0, y0 + h * 0.18, -len * 0.05, 0.7, 0.55, (len - h) / h * 0.9, body); // lomo más oscuro
  ell(h * 0.42, mb, 0, y0 - h * 0.2, len / 2 - h * 0.45, 0.72, 0.75, 0.9, body); // pecho claro
  ell(h * 0.38, mb, 0, y0 - h * 0.25, -len * 0.05, 0.7, 0.45, (len - h) / h, body); // vientre
  merge(body);
  // cuello hacia arriba y adelante; el lobo con la gorguera de pelo
  const neckG = new THREE.Group(); neckG.position.set(0, y0 + h * 0.2, len / 2 - h * 0.15); body.add(neckG);
  const nk = part(new THREE.CapsuleGeometry(h * 0.27, h * 0.55, 4, 10), m, 0, h * 0.28, h * 0.16, neckG); nk.rotation.x = 0.55;
  if (o.ruff) ell(h * 0.42, m, 0, h * 0.2, h * 0.1, 1, 1.1, 0.9, neckG);
  ell(h * 0.25, mb, 0, h * 0.1, h * 0.3, 0.9, 1.1, 0.8, neckG); // garganta
  const headG = new THREE.Group(); headG.position.set(0, h * 0.62, h * 0.42); neckG.add(headG);
  const r = o.head;
  ell(r, m, 0, 0, 0, 0.95, 0.82, 1, headG, 14); // cráneo
  ell(r * 0.62, mb, 0, -r * 0.42, r * 0.45, 1.25, 0.62, 1.15, headG); // carrillos
  const sn = cone(r * 0.45, o.snout, m, 0, -r * 0.18, r * 0.62 + o.snout / 2, headG, 10); sn.rotation.x = Math.PI / 2; sn.scale.set(1, 1, 0.8);
  ell(r * 0.3, mb, 0, -r * 0.42, r * 0.55 + o.snout * 0.35, 0.8, 0.45, 1.6, headG); // mandíbula clara
  ell(r * 0.16, dark, 0, -r * 0.16, r * 0.6 + o.snout, 1.1, 0.9, 0.9, headG, 8); // trufa
  for (const s of [-1, 1]) {
    ell(r * 0.13, mat(o.eye ?? 0xc89020, 0.2), s * r * 0.42, r * 0.12, r * 0.62, 1, 0.75, 0.6, headG, 8);
    ell(r * 0.065, dark, s * r * 0.45, r * 0.12, r * 0.7, 1, 1, 0.6, headG, 6);
    const e = cone(o.ear * 0.42, o.ear, me, s * r * 0.5, r * 0.62 + o.ear * 0.38, -r * 0.12, headG, 3);
    e.rotation.set(-0.15, 0, -s * 0.22); e.scale.z = 0.45;
    if (o.earIn != null) { const ei = cone(o.ear * 0.3, o.ear * 0.75, mat(o.earIn), s * r * 0.5, r * 0.6 + o.ear * 0.32, -r * 0.08, headG, 3); ei.rotation.set(-0.15, 0, -s * 0.22); ei.scale.z = 0.3; }
  }
  merge(headG);
  // patas finas (el zorro con "calcetines" oscuros)
  const legs = [];
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const hip = new THREE.Group(); hip.position.set(x * h * 0.26, legLen + h * 0.12, z * (len / 2 - h * 0.38)); body.add(hip);
    const knee = leg(hip, legLen + h * 0.12, Math.max(0.018, legLen * (z > 0 ? 0.085 : 0.1)), ml, foot);
    legs.push({ hip, knee, front: z > 0, side: x });
  }
  // cola poblada, caída hacia atrás, con la punta de otro color
  const tailG = new THREE.Group(); tailG.position.set(0, y0 + h * 0.2, -len / 2 + h * 0.1); body.add(tailG);
  const tl = o.tail, tr = o.tailR;
  ell(tr * 0.55, m, 0, 0, -tl * 0.15, 1, 1, 1.6, tailG); ell(tr, m, 0, 0, -tl * 0.48, 1, 1, 1.9, tailG); ell(tr * 0.75, mat(o.tip ?? o.color), 0, 0, -tl * 0.85, 1, 1, 1.5, tailG);
  tailG.rotation.x = -(o.tailDown ?? 0.7);
  root.userData = { legs, headG, neckG, tailG, body, phase: Math.random() * 6, legLen };
  return root;
}

export const fox = () => canid({ len: 0.62, h: 0.21, legLen: 0.25, head: 0.072, snout: 0.115, ear: 0.085, tail: 0.44, tailR: 0.075, tailDown: 0.45,
  color: 0xc4621f, back: 0xb0541a, belly: 0xf3ece2, legs: 0x2a1c14, ears: 0x2a1a12, earIn: 0xe8dccb, tip: 0xf6f2ea, eye: 0xd09020 });
export const wolf = () => canid({ len: 1.02, h: 0.36, legLen: 0.46, head: 0.14, snout: 0.2, ear: 0.1, tail: 0.46, tailR: 0.085, tailDown: 0.95, ruff: true,
  color: 0x6e6457, back: 0x3a342e, belly: 0xd2c8b6, legs: 0x8a8174, ears: 0x5a544b, tip: 0x2a2622, eye: 0xc8a030 });

// jabalí: cuerpo macizo con la cruz alta, cerdas en el lomo, cabeza en cuña con jeta y colmillos, patas cortas
export function boar(young = false) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const col = young ? 0x7a573a : 0x54463a, m = mat(col, 0.95), dark = mat(0x2c241e, 0.95), snoutM = mat(0x5e4c44, 0.7), tusk = mat(0xeee6d4, 0.4), foot = mat(0x141110, 0.6);
  const len = 1.05, h = 0.52, legLen = 0.32, y0 = legLen + h / 2;
  ell(h / 2, m, 0, y0, -0.05, 0.78, 1, len / h * 0.95, body, 14); // tronco
  ell(h * 0.46, m, 0, y0 + h * 0.12, len * 0.22, 0.82, 1.08, 1.05, body); // cruz alta
  ell(h * 0.4, m, 0, y0 - h * 0.05, -len * 0.33, 0.8, 0.9, 0.95, body); // grupa más baja
  for (let k = 0; k < 9; k++) { const z = len * 0.32 - k * 0.07, c = cone(0.025, 0.07 - k * 0.004, dark, 0, y0 + h * 0.52 - k * 0.012, z, body, 4); c.rotation.x = -0.35; } // crin de cerdas
  if (young) for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) ell(0.02, mat(0xc9a77a), sx * h * 0.37, y0 + 0.05 - k * 0.06, -0.05, 0.4, 0.3, 6, body, 6); // rayas de jabato
  merge(body);
  const neckG = new THREE.Group(); neckG.position.set(0, y0 + h * 0.02, len / 2 - 0.08); body.add(neckG);
  const headG = new THREE.Group(); headG.position.set(0, 0, 0.06); neckG.add(headG);
  const w = cone(h * 0.32, 0.44, m, 0, -0.03, 0.2, headG, 10); w.rotation.x = Math.PI / 2 + 0.22; w.scale.set(0.8, 1, 1.1); // cuña
  const disc = part(new THREE.CylinderGeometry(0.055, 0.06, 0.035, 12), snoutM, 0, -0.08, 0.41, headG); disc.rotation.x = Math.PI / 2 + 0.22; // jeta
  for (const s of [-1, 1]) {
    const t = cone(0.012, 0.07, tusk, s * 0.06, -0.06, 0.33, headG, 5); t.rotation.set(-0.4, 0, -s * 0.5); // colmillos
    ell(0.018, mat(0x0a0a0a, 0.3), s * 0.1, 0.06, 0.12, 1, 0.8, 0.8, headG, 6); // ojos pequeños
    const e = cone(0.045, 0.1, dark, s * 0.1, 0.15, 0.02, headG, 4); e.rotation.set(-0.3, 0, -s * 0.35); e.scale.z = 0.5; // orejas cortas
  }
  merge(headG);
  const legs = [];
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const hip = new THREE.Group(); hip.position.set(x * h * 0.24, legLen + h * 0.15, z * (len / 2 - 0.2)); body.add(hip);
    legs.push({ hip, knee: leg(hip, legLen + h * 0.15, 0.04, dark, foot), front: z > 0, side: x });
  }
  const tailG = new THREE.Group(); tailG.position.set(0, y0 + h * 0.15, -len / 2 + 0.02); body.add(tailG);
  part(new THREE.CapsuleGeometry(0.012, 0.16, 3, 5), m, 0, -0.08, 0, tailG); ell(0.03, dark, 0, -0.17, 0, 0.7, 1.4, 0.7, tailG, 6);
  tailG.rotation.x = 0.35;
  root.userData = { legs, headG, neckG, tailG, body, phase: Math.random() * 6, legLen };
  if (young) root.scale.setScalar(0.6);
  return root;
}

// corzo: esbelto, orejas grandes, hocico negro, cuernas cortas en el macho y el culero blanco
export function roe(male) {
  const q = quadruped({ len: 0.92, h: 0.36, w: 0.27, legLen: 0.64, color: 0x8b5a32, belly: 0xd8c6a8, head: 0.11, neck: 0.38, tail: 0.04, ears: 'deer', antlers: false });
  const u = q.userData, len = 0.92, h = 0.36, legLen = 0.64;
  ell(h * 0.34, mat(0xf2eee6), 0, legLen + h * 0.55, -len / 2 + h * 0.12, 0.85, 1, 0.45, u.body, 10); // culero blanco
  const hg = u.headG;
  ell(0.03, mat(0x111111, 0.3), 0, -0.04, 0.17, 1.3, 1, 0.8, hg, 8); // hocico negro
  ell(0.04, mat(0xf2eee6), 0, -0.07, 0.12, 1.2, 0.7, 1, hg, 8); // mentón blanco
  if (male) for (const s of [-1, 1]) { // cuernas cortas de tres puntas
    const mt = mat(0x5e4a34, 0.8), b = part(new THREE.CylinderGeometry(0.008, 0.014, 0.2, 5), mt, s * 0.04, 0.17, -0.01, hg); b.rotation.set(-0.15, 0, -s * 0.15);
    for (const [y, rz] of [[0.12, 0.7], [0.2, -0.6]]) { const t = part(new THREE.CylinderGeometry(0.004, 0.007, 0.06, 4), mt, s * (0.04 + y * 0.12), 0.08 + y, 0, hg); t.rotation.set(-0.5, 0, -s * rz); }
  }
  return q;
}

// (2.0, Darío: más animales) ciervo (venado) con cuerna grande, liebre, tejón, gato montés, perdiz roja y águila
export function stag(male) {
  const q = quadruped({ len: 1.35, h: 0.52, w: 0.4, legLen: 0.88, color: 0x7a4a28, belly: 0xcdb48c, head: 0.15, neck: 0.58, tail: 0.08, ears: 'deer', antlers: false });
  const u = q.userData, hg = u.headG;
  ell(0.2, mat(0xe8dcc4), 0, 0.88 + 0.3, -0.62, 0.9, 1, 0.5, u.body, 10); // culero claro
  ell(0.05, mat(0x1a1410, 0.3), 0, -0.05, 0.22, 1.2, 1, 0.8, hg, 8); // morro
  if (male) { ell(0.16, mat(0x5a3a22), 0, -0.16, 0.02, 1, 1.2, 1.1, hg, 10); // collar de pelo largo
    const mt = mat(0x6b5640, 0.8);
    for (const s of [-1, 1]) { // cuerna: vara que sube y se abre hacia atrás con varias puntas
      const b = part(new THREE.CylinderGeometry(0.014, 0.026, 0.62, 6), mt, s * 0.08, 0.36, -0.06, hg); b.rotation.set(-0.45, 0, -s * 0.45);
      for (const [t, len, ax] of [[0.12, 0.2, 1.1], [0.3, 0.18, 0.9], [0.48, 0.16, 0.6], [0.6, 0.14, -0.3]]) {
        const tip = part(new THREE.CylinderGeometry(0.006, 0.012, len, 4), mt, s * (0.08 + t * 0.42), 0.1 + t * 0.55, -0.06 - t * 0.27, hg); tip.rotation.set(-ax, 0, -s * 0.3);
      }
    }
  }
  return q;
}
export function badger() {
  const q = quadruped({ len: 0.62, h: 0.26, w: 0.32, legLen: 0.11, color: 0x8d8b86, belly: 0x262626, head: 0.085, neck: 0.04, tail: 0.1, ears: 'cat' });
  const hg = q.userData.headG, w = mat(0xf2f0ea), k = mat(0x1a1a1a);
  ell(0.07, w, 0, 0, 0.03, 0.9, 0.85, 1.6, hg, 10); for (const s of [-1, 1]) ell(0.03, k, s * 0.04, 0.01, 0.05, 0.6, 0.7, 2.2, hg, 8); // cara blanca con dos franjas negras
  return q;
}
export function wildcat() {
  const q = quadruped({ len: 0.58, h: 0.24, w: 0.2, legLen: 0.3, color: 0x8a7a62, belly: 0xc4b79c, head: 0.09, neck: 0.12, tail: 0.32, ears: 'cat' });
  // (3.3.42, Darío) cola gorda y peluda, colgando hacia atrás, con las anillas y la punta negra pegadas a ella
  // (antes las anillas iban sueltas en el cuerpo, a la altura de la grupa, y parecían flotar)
  const tg = q.userData.tailG, fur = mat(0x8a7a62), k = mat(0x2a241c), L = 0.3;
  tg.clear(); tg.position.y -= 0.03; tg.rotation.x = -2.05;
  part(new THREE.CapsuleGeometry(0.034, L, 3, 8), fur, 0, L / 2 + 0.02, 0, tg);
  for (let i = 0; i < 3; i++) part(new THREE.CylinderGeometry(0.038, 0.038, 0.03, 8), k, 0, 0.1 + i * 0.07, 0, tg);
  ell(0.04, k, 0, L + 0.03, 0, 1, 1.3, 1, tg, 8); // punta negra y roma
  return q;
}
export function partridge() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const m = mat(0x8e8577), red = mat(0xc0301e), wht = mat(0xf2eee4), blk = mat(0x1c1a18), rufo = mat(0xb06a3a);
  ell(0.1, m, 0, 0.16, 0, 0.9, 0.85, 1.25, body, 10); ell(0.06, rufo, 0, 0.12, 0.02, 1.05, 0.7, 1.2, body, 8); // cuerpo y flancos
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) ell(0.012, wht, s * 0.085, 0.15, -0.04 + i * 0.03, 0.3, 1.4, 0.5, body, 5); // listas de los flancos
  const head = new THREE.Group(); head.position.set(0, 0.25, 0.1); body.add(head);
  ell(0.045, m, 0, 0, 0, 1, 1, 1.1, head, 8); ell(0.035, wht, 0, -0.02, 0.025, 1, 0.9, 0.8, head, 8); ell(0.04, blk, 0, -0.035, 0.015, 1.05, 0.35, 0.9, head, 8); // garganta y collar
  part(new THREE.ConeGeometry(0.012, 0.03, 5), red, 0, 0, 0.055, head).rotation.x = Math.PI / 2;
  const tail = part(new THREE.ConeGeometry(0.04, 0.08, 5), m, 0, 0.17, -0.12, body); tail.rotation.x = -1.7;
  const legs = []; for (const s of [-1, 1]) { const hip = new THREE.Group(); hip.position.set(s * 0.03, 0.1, 0); body.add(hip); part(new THREE.CylinderGeometry(0.006, 0.006, 0.1, 4), red, 0, -0.05, 0, hip); legs.push({ hip, front: s > 0, side: s }); }
  root.userData = { legs, headG: head, neckG: head, tailG: new THREE.Group(), body, phase: Math.random() * 6, legLen: 0.1 };
  return root;
}
