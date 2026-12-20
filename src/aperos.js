// (3.3.50, Darío: «que se parezcan más a los reales») aperos de labranza que se enganchan al tractor mientras trabajas
// tu finca: pala forestal con garra delante, arado de vertedera reversible, sembradora de discos con tolva, pulverizador
// suspendido con barras abiertas y cabezal de cosecha con molinete. Medidas en unidades del modelo del tractor
// (models.js makeTractor: morro en z = 1,8, ruedas traseras en z = -0,75 con radio 0,78, enganche atrás en z ≈ -1,5).
// Cada apero trae userData.anim(dt, v): gira lo que gira (molinete, rodillo, discos) y echa el chorro al pulverizar.
import * as THREE from 'three';

const M = (color, rough = 0.6, metal = 0.3) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const MAT = {
  rojo: M(0xb3261e, 0.45, 0.35), azul: M(0x1d4fa3, 0.45, 0.3), amarillo: M(0xe9b51f, 0.45, 0.3), verde: M(0x2f6d2a, 0.5, 0.3),
  gris: M(0x3d3f42, 0.6, 0.5), negro: M(0x161616, 0.8, 0.2), acero: M(0xc9ced4, 0.3, 0.45), galv: M(0xa9b2b7, 0.45, 0.35),
  blanco: M(0xeeeeea, 0.35, 0.1), naranja: M(0xd8601e, 0.5, 0.2), goma: M(0x1a1a1a, 0.95, 0),
};
function kit(g) {
  const sh = (o) => { o.castShadow = true; return o; };
  const box = (w, h, d, m, x, y, z, rx = 0, ry = 0, rz = 0, p = g) => { const o = sh(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); p.add(o); return o; };
  const cyl = (r1, r2, L, m, x, y, z, axis = 'y', seg = 12, p = g) => { const o = sh(new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, L, seg), m)); o.position.set(x, y, z); if (axis === 'x') o.rotation.z = Math.PI / 2; else if (axis === 'z') o.rotation.x = Math.PI / 2; p.add(o); return o; };
  // tubo recto de a a b
  const tube = (a, b, r, m, p = g) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B); const o = sh(new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 8), m)); o.position.copy(A).add(B).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); p.add(o); return o; };
  const wheel = (R, W, x, y, z, p = g) => { const w = new THREE.Group(); w.position.set(x, y, z); cyl(R, R, W, MAT.goma, 0, 0, 0, 'x', 18, w); cyl(R * 0.6, R * 0.6, W + 0.02, MAT.amarillo, 0, 0, 0, 'x', 12, w); for (let i = 0; i < 6; i++) box(W + 0.03, 0.05, R * 0.25, MAT.goma, 0, Math.cos(i) * R * 0.97, Math.sin(i) * R * 0.97, i, 0, 0, w); p.add(w); return w; };
  // enganche tripuntal: dos brazos inferiores y el tercer punto
  const hitch = (z1, y1) => { for (const s of [-1, 1]) tube([0.42 * s, 0.55, -1.42], [0.5 * s, y1 - 0.1, z1], 0.045, MAT.negro); tube([0, 1.2, -1.4], [0, y1 + 0.55, z1], 0.04, MAT.gris); };
  return { box, cyl, tube, wheel, hitch };
}

// ---------- pala forestal (cargador frontal con cazo de garras y garfio) ----------
function pala() {
  const g = new THREE.Group(), { box, cyl, tube } = kit(g);
  for (const s of [-1, 1]) {
    box(0.12, 0.7, 0.35, MAT.gris, 0.62 * s, 1.15, 0.35);                     // torre de enganche al chasis
    tube([0.62 * s, 1.45, 0.4], [0.72 * s, 1.55, 1.6], 0.075, MAT.verde);      // brazo: tramo recto
    tube([0.72 * s, 1.55, 1.6], [0.82 * s, 0.75, 2.45], 0.075, MAT.verde);     // brazo: codo hacia abajo
    tube([0.62 * s, 1.0, 0.55], [0.75 * s, 1.35, 1.75], 0.05, MAT.acero);      // cilindro hidráulico
    tube([0.62 * s, 1.0, 0.55], [0.66 * s, 1.13, 1.0], 0.065, MAT.negro);      //   (su camisa)
  }
  tube([-0.75, 1.45, 1.55], [0.75, 1.45, 1.55], 0.05, MAT.verde);              // travesaño
  const cazo = new THREE.Group(); cazo.position.set(0, 0.42, 2.55); g.add(cazo); const K = kit(cazo);
  K.box(2.2, 0.06, 0.75, MAT.amarillo, 0, 0, 0.25); K.box(2.2, 0.65, 0.06, MAT.amarillo, 0, 0.3, -0.1); for (const s of [-1, 1]) K.box(0.06, 0.55, 0.75, MAT.amarillo, 1.1 * s, 0.25, 0.22);
  for (let i = 0; i < 9; i++) K.cyl(0.0, 0.045, 0.35, MAT.acero, -1.0 + i * 0.25, 0.0, 0.75, 'z', 6).rotation.x = Math.PI / 2; // dientes
  // garfio de arriba: dos garras curvas
  for (const s of [-0.55, 0.55]) for (let k = 0; k < 4; k++) { const a = k * 0.38; K.box(0.08, 0.07, 0.34, MAT.amarillo, s, 0.65 + Math.sin(a) * 0.3, 0.05 + (1 - Math.cos(a)) * 0.3 + k * 0.12, -a); }
  K.tube([-0.55, 0.62, -0.1], [0.55, 0.62, -0.1], 0.05, MAT.gris);
  g.userData.anim = (dt, v, t) => { cazo.rotation.x = Math.sin(t * 2.2) * 0.05 * Math.min(1, v); };
  return g;
}

// ---------- arado de vertedera reversible, 3 cuerpos ----------
function arado() {
  const g = new THREE.Group(), { box, cyl, tube, wheel, hitch } = kit(g);
  hitch(-1.75, 0.65);
  box(0.95, 0.55, 0.22, MAT.rojo, 0, 0.85, -1.8);                            // cabezal (con el cilindro de volteo)
  cyl(0.11, 0.11, 0.5, MAT.acero, 0, 0.85, -1.95, 'z');
  // viga principal en diagonal hacia la derecha
  const A = [0.05, 0.95, -1.95], B = [1.25, 0.95, -4.35], discs = []; tube(A, B, 0.1, MAT.rojo);
  for (let i = 0; i < 3; i++) {
    const t = 0.2 + i * 0.35, x = A[0] + (B[0] - A[0]) * t, z = A[2] + (B[2] - A[2]) * t;
    for (const up of [1, -1]) { // reversible: cuerpos abajo (trabajando) y arriba (los del otro lado)
      const b = new THREE.Group(); b.position.set(x, 0.95, z); if (up < 0) b.rotation.z = Math.PI; g.add(b); const K = kit(b);
      K.box(0.09, 0.75, 0.16, MAT.rojo, 0, -0.38, 0);                          // brazo (con su ballesta)
      K.box(0.1, 0.1, 0.42, MAT.negro, 0.02, -0.1, 0.1);
      // vertedera: la chapa curvada y retorcida, en tiras
      for (let k = 0; k < 5; k++) K.box(0.62 - k * 0.04, 0.09, 0.03, MAT.acero, 0.18 + k * 0.045, -0.82 + k * 0.08, -0.12 + k * 0.03, -0.25 + k * 0.12, -0.55 - k * 0.12, 0);
      K.box(0.42, 0.04, 0.18, MAT.negro, 0.05, -0.9, 0.2, 0, -0.5, 0);           // reja (punta)
      K.box(0.04, 0.22, 0.5, MAT.acero, -0.1, -0.84, -0.12);                     // talón
      if (up > 0) discs.push(K.cyl(0.24, 0.24, 0.02, MAT.acero, -0.05, -0.65, 0.55, 'x', 20)); // cuchilla circular
    }
  }
  const rueda = wheel(0.3, 0.18, 1.55, 0.3, -4.3); tube([1.25, 0.95, -4.25], [1.5, 0.45, -4.3], 0.05, MAT.rojo);
  g.userData.anim = (dt, v) => { rueda.rotation.x += v * dt / 0.3; for (const d of discs) d.rotation.x += v * dt / 0.24; };
  return g;
}

// ---------- sembradora de discos (3 m, tolva de 1.000 l) ----------
function sembradora() {
  const g = new THREE.Group(), { box, cyl, tube } = kit(g);
  kit(g).hitch(-1.8, 0.6);
  box(3.0, 0.14, 0.14, MAT.gris, 0, 0.6, -1.85); box(3.0, 0.14, 0.14, MAT.gris, 0, 0.6, -2.7);   // bastidor
  for (const x of [-1.4, 0, 1.4]) box(0.12, 0.12, 0.95, MAT.gris, x, 0.6, -2.28);
  // tolva: lados inclinados (trapecio extruido a lo ancho) y tapa
  const sh = new THREE.Shape(); sh.moveTo(-0.32, 0); sh.lineTo(0.32, 0); sh.lineTo(0.55, 0.75); sh.lineTo(-0.55, 0.75); sh.closePath();
  const tg = new THREE.ExtrudeGeometry(sh, { depth: 2.9, bevelEnabled: false }); tg.rotateY(Math.PI / 2); tg.translate(-1.45, 0, 0);
  const tolva = new THREE.Mesh(tg, MAT.azul); tolva.position.set(0, 0.85, -2.25); tolva.castShadow = true; g.add(tolva);
  box(3.0, 0.08, 1.18, M(0x16407f, 0.4, 0.3), 0, 1.64, -2.25); box(0.6, 0.06, 0.06, MAT.negro, 0, 1.7, -1.7); // tapa y asa
  box(0.5, 0.3, 0.02, MAT.blanco, -0.9, 1.25, -1.62);                         // pegatina
  // escalerilla
  for (const s of [-1, 1]) tube([1.52, 0.2, -2.1 + s * 0.15], [1.52, 1.45, -2.1 + s * 0.15], 0.02, MAT.galv); for (let k = 0; k < 4; k++) box(0.04, 0.03, 0.32, MAT.galv, 1.52, 0.35 + k * 0.32, -2.1);
  // fila de discos con su tubo de bajada y rueda de presión
  const discs = [];
  for (let i = 0; i < 12; i++) { const x = -1.375 + i * 0.25, z = i % 2 ? -2.55 : -2.35;
    tube([x, 0.85, -2.25], [x, 0.3, z + 0.05], 0.018, MAT.negro);
    tube([x, 0.6, -2.0], [x, 0.25, z], 0.03, MAT.gris);
    const d = cyl(0.2, 0.2, 0.02, MAT.acero, x + 0.03, 0.2, z, 'x', 18); d.rotation.y = 0.08; discs.push([d, 0.2]);
    const p = cyl(0.13, 0.13, 0.07, MAT.goma, x, 0.13, z - 0.32, 'x', 14); discs.push([p, 0.13]); }
  // rodillo trasero y marcadores plegados
  const rod = cyl(0.24, 0.24, 2.95, MAT.gris, 0, 0.24, -3.05, 'x', 16); discs.push([rod, 0.24]);
  for (const s of [-1, 1]) { tube([1.5 * s, 0.6, -2.7], [1.55 * s, 1.95, -2.75], 0.03, MAT.amarillo); cyl(0.12, 0.12, 0.02, MAT.acero, 1.55 * s, 2.0, -2.75, 'x', 14); }
  g.userData.anim = (dt, v) => { for (const [o, R] of discs) o.rotation.x += v * dt / R; };
  return g;
}

// ---------- pulverizador suspendido (1.000 l, barras de 12 m) ----------
function pulverizador() {
  const g = new THREE.Group(), { box, cyl, tube } = kit(g);
  kit(g).hitch(-1.75, 0.65);
  box(1.3, 0.1, 1.05, MAT.galv, 0, 0.6, -2.25); for (const s of [-1, 1]) box(0.08, 1.4, 0.08, MAT.galv, 0.6 * s, 1.25, -1.8);
  const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.52, 0.55, 6, 16), MAT.blanco); tank.rotation.z = Math.PI / 2; tank.scale.set(1, 1, 1.15); tank.position.set(0, 1.25, -2.25); tank.castShadow = true; g.add(tank);
  cyl(0.16, 0.16, 0.1, MAT.negro, 0, 1.82, -2.25); box(0.02, 0.5, 0.04, M(0x2266aa, 0.3, 0.1), 0.62, 1.2, -1.75); // tapa y nivel
  box(0.35, 0.3, 0.25, MAT.rojo, 0.35, 0.72, -1.82); cyl(0.12, 0.12, 0.2, MAT.negro, -0.3, 0.75, -1.8, 'z');      // bomba y filtro
  // barras abiertas: tubo de arriba y de abajo con diagonales, a cada lado
  const zb = -2.95, yb = 0.75, cones = [];
  box(1.3, 0.9, 0.08, MAT.galv, 0, 1.05, zb + 0.1);
  for (const s of [-1, 1]) {
    tube([0.65 * s, yb + 0.45, zb], [6.0 * s, yb + 0.18, zb], 0.035, MAT.galv); tube([0.65 * s, yb, zb], [6.0 * s, yb, zb], 0.04, MAT.galv);
    for (let k = 0; k < 8; k++) { const x0 = 0.65 + k * 0.67, x1 = x0 + 0.67; tube([x0 * s, yb, zb], [x1 * s, yb + 0.45 - (x1 - 0.65) / 5.35 * 0.27, zb], 0.018, MAT.galv); }
    cyl(0.0, 0.06, 0.4, MAT.naranja, 6.0 * s, yb - 0.15, zb, 'y', 6);                                                   // protector de punta
  }
  tube([-6, yb - 0.08, zb + 0.06], [6, yb - 0.08, zb + 0.06], 0.012, MAT.negro);                                       // tubería de las boquillas
  const mist = new THREE.MeshBasicMaterial({ color: 0xdfeefa, transparent: true, opacity: 0.22, depthWrite: false });
  for (let k = 0; k < 24; k++) { const x = -5.75 + k * 0.5; cyl(0.02, 0.02, 0.07, MAT.negro, x, yb - 0.13, zb + 0.06);
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.55, 10, 1, true), mist); c.position.set(x, yb - 0.45, zb + 0.06); c.visible = false; g.add(c); cones.push(c); }
  g.userData.anim = (dt, v, t) => { const on = v > 0.5; for (const [i, c] of cones.entries()) { c.visible = on; if (on) c.scale.set(1 + 0.12 * Math.sin(t * 9 + i), 1, 1 + 0.12 * Math.cos(t * 7 + i)); } };
  return g;
}

// ---------- cabezal de cosecha delante: molinete, barra de corte y sinfín ----------
function cabezal() {
  const g = new THREE.Group(), { box, cyl, tube } = kit(g);
  const z0 = 2.15, W = 3.6;
  for (const s of [-1, 1]) tube([0.45 * s, 0.75, 1.55], [0.5 * s, 0.6, z0 - 0.05], 0.06, MAT.gris);                 // soportes al chasis
  box(W, 0.75, 0.06, MAT.amarillo, 0, 0.62, z0);                               // pared de atrás
  box(W, 0.05, 0.95, MAT.amarillo, 0, 0.26, z0 + 0.48, -0.08);                 // fondo
  box(1.0, 0.55, 0.5, MAT.amarillo, 0, 0.55, z0 - 0.25);                       // boca (canal de alimentación)
  for (const s of [-1, 1]) { box(0.05, 0.8, 1.1, MAT.amarillo, (W / 2) * s, 0.6, z0 + 0.5);                       // laterales
    const d = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.75, 4), MAT.amarillo); d.rotation.x = Math.PI / 2; d.position.set((W / 2) * s, 0.3, z0 + 1.35); d.castShadow = true; g.add(d); } // divisores en punta
  // barra de corte con sus dedos
  box(W, 0.04, 0.08, MAT.negro, 0, 0.2, z0 + 0.98);
  for (let i = 0; i < 46; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.16, 4), MAT.acero); f.rotation.x = Math.PI / 2; f.position.set(-W / 2 + 0.05 + i * (W - 0.1) / 45, 0.2, z0 + 1.08); g.add(f); }
  // sinfín con sus espiras
  const auger = new THREE.Group(); auger.position.set(0, 0.48, z0 + 0.3); g.add(auger); const A = kit(auger);
  A.cyl(0.14, 0.14, W - 0.15, MAT.amarillo, 0, 0, 0, 'x', 14);
  for (let k = 0; k < 28; k++) { const x = -W / 2 + 0.15 + k * 0.12, s = x < 0 ? 1 : -1; A.box(0.02, 0.36, 0.06, MAT.acero, x, 0, 0, k * 0.9 * s, 0, 0.25 * s); }
  // molinete: eje, cruces y 6 listones con púas
  const reel = new THREE.Group(); reel.position.set(0, 1.0, z0 + 0.85); g.add(reel); const R = kit(reel), RR = 0.55;
  R.cyl(0.05, 0.05, W - 0.1, MAT.negro, 0, 0, 0, 'x', 10);
  for (const x of [-1.6, -0.55, 0.55, 1.6]) for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; R.tube([x, 0, 0], [x, Math.cos(a) * RR, Math.sin(a) * RR], 0.02, MAT.naranja); }
  for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, y = Math.cos(a) * RR, z = Math.sin(a) * RR;
    R.box(W - 0.2, 0.05, 0.05, MAT.naranja, 0, y, z);
    for (let i = 0; i < 16; i++) R.tube([-1.65 + i * 0.22, y, z], [-1.65 + i * 0.22, y - Math.cos(a) * 0.2, z - Math.sin(a) * 0.2], 0.008, MAT.negro); }
  for (const s of [-1, 1]) tube([1.7 * s, 1.15, z0 - 0.05], [1.75 * s, 1.0, z0 + 0.85], 0.04, MAT.amarillo);       // brazos del molinete
  g.userData.anim = (dt, v) => { reel.rotation.x += (0.6 + v * 0.45) * dt; auger.rotation.x -= (v > 0.3 ? 6 : 1.5) * dt; };
  return g;
}


// ---------- (3.3.52) plantadora de árboles: reja que abre el surco, disco, ruedas que aprietan y bandeja de plantones ----------
function plantadora() {
  const g = new THREE.Group(), { box, cyl, tube } = kit(g);
  kit(g).hitch(-1.8, 0.6);
  box(1.9, 0.14, 0.14, MAT.verde, 0, 0.62, -1.85); box(0.14, 0.14, 1.5, MAT.verde, 0, 0.62, -2.55);   // bastidor en T
  const disc = cyl(0.32, 0.32, 0.02, MAT.acero, 0, 0.3, -2.05, 'x', 20); tube([0, 0.62, -1.95], [0, 0.3, -2.05], 0.03, MAT.gris);   // disco cortador
  tube([0, 0.62, -2.35], [0, 0.05, -2.45], 0.05, MAT.gris); box(0.06, 0.12, 0.3, MAT.acero, 0, 0.05, -2.5);                     // reja
  const press = [];
  for (const s of [-1, 1]) { const w = cyl(0.26, 0.26, 0.1, MAT.goma, 0.2 * s, 0.26, -2.95, 'x', 16); w.rotation.y = 0.35 * s; press.push(w); tube([0.2 * s, 0.26, -2.95], [0.12 * s, 0.62, -2.75], 0.03, MAT.gris); }
  box(0.42, 0.06, 0.38, MAT.negro, 0, 1.0, -3.15); box(0.42, 0.4, 0.06, MAT.negro, 0, 1.2, -3.36); tube([0, 0.62, -3.05], [0, 0.98, -3.15], 0.04, MAT.gris); // asiento del plantador
  for (const s of [-1, 1]) { box(0.08, 0.04, 0.3, MAT.negro, 0.22 * s, 0.45, -2.95); }   // reposapiés
  // bandeja con los plantones
  box(1.2, 0.05, 0.55, MAT.galv, 0, 1.15, -2.35); for (const s of [-1, 1]) tube([0.5 * s, 0.62, -2.35], [0.5 * s, 1.13, -2.35], 0.025, MAT.galv);
  const hoja = M(0x3f8a2e, 0.8, 0), tallo = M(0x6b4a2b, 0.9, 0);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) { const x = -0.48 + i * 0.24, z = -2.47 + j * 0.24;
    box(0.14, 0.12, 0.14, M(0x2a2a2a, 0.9, 0), x, 1.24, z); cyl(0.012, 0.015, 0.2, tallo, x, 1.38, z, 'y', 5);
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 7), hoja); c.position.set(x, 1.52, z); c.castShadow = true; g.add(c); }
  g.userData.anim = (dt, v) => { disc.rotation.x += v * dt / 0.32; for (const w of press) w.rotation.x += v * dt / 0.26; };
  return g;
}

const MAKERS = { plantar: plantadora, limpiar: pala, arar: arado, siembra: sembradora, fumigar: pulverizador, cosecha: cabezal };
export function apero(kind) { const f = MAKERS[kind]; return f ? f() : null; }
