// Modelos procedurales: personaje y coche.
import { contorno } from './contorno.js';
import * as THREE from 'three';
import { translucir } from './translucido.js';
import { reflejar } from './reflejos.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const std = (color, rough = 0.8, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });

function box(w, h, d, mat, x = 0, y = 0, z = 0, r = 0.02) {
  const g = r > 0 ? roundedBox(w, h, d, r) : new THREE.BoxGeometry(w, h, d);
  const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m;
}
function roundedBox(w, h, d, r) {
  // caja con cantos suavizados empujando vértices hacia una esfera interior
  const g = new THREE.BoxGeometry(w, h, d, 4, 4, 4), p = g.attributes.position, v = new THREE.Vector3();
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const c = new THREE.Vector3(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
    const n = v.clone().sub(c); if (n.lengthSq() > 0) { n.setLength(r); v.copy(c).add(n); }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}
function limb(len, r0, r1, mat) {
  // cilindro con el pivote arriba
  const g = new THREE.CapsuleGeometry((r0 + r1) / 2, len - (r0 + r1), 4, 10); g.translate(0, -len / 2, 0);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; return m;
}

// junta en una sola malla las piezas de un mismo grupo que comparten material (menos llamadas de dibujo por persona)
function mergeChildren(g) {
  const by = new Map();
  for (const o of [...g.children]) if (o.isMesh && !o.userData.keep) { (by.get(o.material) || by.set(o.material, []).get(o.material)).push(o); }
  for (const [m, list] of by) {
    if (list.length < 2) continue;
    const geos = list.map(o => { o.updateMatrix(); const q = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()); q.applyMatrix4(o.matrix); for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; });
    const mg = mergeGeometries(geos); if (!mg) continue;
    for (const o of list) g.remove(o);
    const mm = new THREE.Mesh(mg, m); mm.castShadow = true; mm.receiveShadow = true; g.add(mm);
  }
}
const _cmat = new Map(); // materiales compartidos por color
const cmat = (c, r) => { const k = c + '/' + r; let m = _cmat.get(k); if (!m) _cmat.set(k, m = std(c, r)); return m; };
function sph(r, mat, x, y, z, sx = 1, sy = 1, sz = 1, seg = 14) { const o = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.7 | 0)), mat); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; return o; }
// tronco torneado: cintura estrecha, pecho y hombros anchos (sección ovalada)
function torsoGeo(w, d) {
  const P = [[0.0, 0.135], [0.08, 0.15], [0.2, 0.165], [0.34, 0.185], [0.46, 0.19], [0.53, 0.17], [0.58, 0.11], [0.6, 0.06]];
  const g = new THREE.LatheGeometry(P.map(([y, r]) => new THREE.Vector2(r, y)), 18); g.scale(w, 1, d); return g;
}

// Persona con algo de volumen: tronco con forma, hombros, cara con mandíbula, orejas, cejas y boca,
// brazos y piernas más gruesos y manos de verdad. Los grupos articulados (parts) son los mismos que antes.
// (3.2.51, Darío: personajes más realistas, editor y tiendas de ropa) texturas de tela (cuadros, vaquero, punto) por color
const _cloth = new Map();
function clothTex(kind, color) {
  const key = kind + color; if (_cloth.has(key)) return _cloth.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), col = new THREE.Color(color), hex = '#' + col.getHexString();
  const sh = (k) => '#' + col.clone().multiplyScalar(k).getHexString();
  g.fillStyle = hex; g.fillRect(0, 0, 64, 64);
  if (kind === 'cuadros') { g.globalAlpha = 0.45; g.fillStyle = sh(0.45); for (let i = 0; i < 64; i += 16) { g.fillRect(i, 0, 6, 64); g.fillRect(0, i, 64, 6); } g.globalAlpha = 0.5; g.fillStyle = '#f0e6d0'; for (let i = 8; i < 64; i += 16) { g.fillRect(i, 0, 1, 64); g.fillRect(0, i, 64, 1); } }
  else if (kind === 'vaquero') { for (let i = 0; i < 900; i++) { g.fillStyle = Math.random() < 0.5 ? sh(1.25) : sh(0.8); g.fillRect(Math.random() * 64 | 0, Math.random() * 64 | 0, 2, 1); } g.strokeStyle = sh(1.4); g.globalAlpha = 0.25; for (let i = -64; i < 64; i += 4) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke(); } }
  else if (kind === 'punto') { g.strokeStyle = sh(0.75); g.lineWidth = 1.5; for (let y = 0; y < 64; y += 6) for (let x = 0; x < 64; x += 6) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3, y + 5); g.lineTo(x + 6, y); g.stroke(); } }
  else if (kind === 'pana') { for (let x = 0; x < 64; x += 4) { g.fillStyle = sh(0.78); g.fillRect(x, 0, 1, 64); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); _cloth.set(key, t); return t;
}
const _tmat = new Map();
const tmat = (kind, color, r = 0.9) => { const k = kind + color + r; let m = _tmat.get(k); if (!m) _tmat.set(k, m = contorno(translucir(new THREE.MeshStandardMaterial({ map: clothTex(kind, color), roughness: r }), 'tela'))); return m; }; // (3.3.83) luz de contorno
// (3.3.75) tela lisa y piel, con luz que las atraviesa (materiales aparte de cmat, que comparten también coches y casas)
const _smat = new Map();
const smat = (c, r, tipo) => { const k = c + '/' + r + tipo; let m = _smat.get(k); if (!m) _smat.set(k, m = contorno(translucir(std(c, r), tipo))); return m; };
// prendas: tela, manga larga y cómo se pintan (ropa.js tiene el catálogo con nombres y precios)
const TOPS = { camiseta: {}, valde: { print: true }, polo: { collar: 1 }, camisa: { tex: 'cuadros', long: 1, collar: 1 }, sudadera: { long: 1, hood: 1 }, jersey: { tex: 'punto', long: 1 },
  cazadora: { tex: 'vaquero', long: 1, open: 0xe8e4da, collar: 1 }, chaqueta: { long: 1, open: 0x2a2a2a, rough: 0.45, collar: 1 }, chaleco: { vest: 1 }, traje: { long: 1, open: 0xf2f2f0, tie: 1, collar: 1 } };
const BOTS = { vaqueros: { tex: 'vaquero' }, chinos: {}, cortos: { short: 1 }, falda: { skirt: 1 }, chandal: { stripe: 1 }, pana: { tex: 'pana' } };
// (3.2.57) logo de la camiseta GTA Valde: «GTA» grande con degradado y contorno, y «VALDE» en una banda roja
let _logo = null;
function valdeLogo() {
  if (_logo) return _logo;
  const c = document.createElement('canvas'); c.width = 320; c.height = 240; const g = c.getContext('2d');
  g.lineJoin = 'round'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '900 150px "Valde Titulo", Valde, system-ui, sans-serif';
  const gr = g.createLinearGradient(0, 20, 0, 160); gr.addColorStop(0, '#ffe066'); gr.addColorStop(0.55, '#ff9a1f'); gr.addColorStop(1, '#e8431a');
  g.lineWidth = 16; g.strokeStyle = '#111'; g.strokeText('GTA', 160, 92); g.fillStyle = gr; g.fillText('GTA', 160, 92);
  g.lineWidth = 3; g.strokeStyle = '#fff6'; g.strokeText('GTA', 160, 92);
  g.save(); g.translate(160, 190); g.rotate(-0.05); g.fillStyle = '#111'; g.fillRect(-142, -34, 284, 68); g.fillStyle = '#d62828'; g.fillRect(-136, -28, 272, 56);
  g.font = '900 54px "Valde Titulo", Valde, system-ui, sans-serif'; g.fillStyle = '#fff'; g.fillText('VALDE', 0, 3); g.restore();
  _logo = new THREE.CanvasTexture(c); _logo.colorSpace = THREE.SRGBColorSpace; _logo.anisotropy = 4; return _logo;
}
export function makeCharacter(opts = {}) {
  const L = opts.look || null;
  const fem = L ? L.b === 'f' : false;
  const skinC = L ? L.sk : opts.skin ?? 0xc89a7a, hairC = L ? L.hc : opts.hair ?? 0x2a1e16;
  const top = L ? TOPS[L.top?.[0]] || {} : {}, bot = L ? BOTS[L.bot?.[0]] || {} : {};
  const topC = L ? L.top?.[1] ?? 0x2f4f6f : opts.shirt ?? 0x2f4f6f, botC = L ? L.bot?.[1] ?? 0x2b3140 : opts.pants ?? 0x2b3140;
  const skin = smat(skinC, 0.65, 'piel'), shirt = top.tex ? tmat(top.tex, topC) : (top.rough ?? 0.85) < 0.6 ? cmat(topC, top.rough) : smat(topC, top.rough ?? 0.85, 'tela'), pants = bot.tex ? tmat(bot.tex, botC) : smat(botC, 0.9, 'tela');
  const shoeId = L?.sh?.[0], shoeC = L?.sh?.[1] ?? 0x1c1a18;
  const shoe = cmat(shoeId === 'deportivas' ? 0xf2f2f0 : shoeC, shoeId === 'zapatos' ? 0.3 : 0.55), hair = cmat(hairC, 0.95), dark = cmat(0x161210, 0.4), white = cmat(0xf2efe8, 0.3), lip = cmat(fem ? 0xa8505a : 0x8a4a42, 0.6);
  const sleeve = shirt, hs = L ? L.hs : null, longHair = L ? (hs === 'largo' || hs === 'media') : opts.long ?? Math.random() < 0.35;
  const longSleeve = L ? !!top.long : opts.longSleeve;
  const root = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = 0.95; root.add(hips);
  const torso = new THREE.Group(); hips.add(torso);
  const shW = fem ? 0.19 : 0.21;
  // pelvis, cinturón y tronco
  hips.add(box(fem ? 0.35 : 0.33, 0.2, 0.21, pants, 0, 0.0, 0, 0.08));
  if (!bot.skirt) torso.add(box(0.335, 0.05, 0.215, cmat(0x2a2018, 0.5), 0, 0.1, 0, 0.02));
  const ch = new THREE.Mesh(torsoGeo(fem ? 0.97 : 1.05, 0.66), shirt); ch.position.y = 0.06; ch.castShadow = true; torso.add(ch);
  if (fem) for (const s of [-1, 1]) torso.add(sph(0.058, shirt, 0.07 * s, 0.4, 0.085, 1, 0.9, 0.8)); // pecho
  for (const s of [-1, 1]) torso.add(sph(0.075, shirt, (shW - 0.015) * s, 0.53, 0, 1, 0.9, 1)); // hombros
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.065, top.collar ? 0.024 : 0.018, 6, 14), shirt); collar.rotation.x = Math.PI / 2; collar.position.y = 0.63; torso.add(collar);
  if (top.open) { torso.add(box(0.1, 0.42, 0.02, cmat(top.open, 0.8), 0, 0.38, 0.118, 0.008)); } // la camisa o camiseta de debajo, por la abertura
  if (top.tie) { const t = box(0.035, 0.3, 0.012, cmat(0x7a1a22, 0.5), 0, 0.42, 0.13, 0.005); torso.add(t); }
  if (top.hood) torso.add(sph(0.11, shirt, 0, 0.6, -0.1, 1.1, 0.55, 0.7));
  if (top.vest) { const v = new THREE.Mesh(torsoGeo(1.1, 0.72), cmat(L.top[1] ?? 0x5a6a3a, 0.85)); v.position.y = 0.12; v.scale.y = 0.92; torso.add(v); for (const s of [-1, 1]) torso.add(box(0.08, 0.07, 0.02, cmat(0x3a4428, 0.85), 0.09 * s, 0.3, 0.132, 0.01)); }
  if (top.print) { const pr = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.21), new THREE.MeshBasicMaterial({ map: valdeLogo(), transparent: true })); pr.position.set(0, 0.4, fem ? 0.15 : 0.131); pr.userData.keep = true; torso.add(pr); } // (3.2.57, Darío: «más vistoso y grande»)
  const neck = limb(0.13, 0.058, 0.052, skin); neck.position.y = 0.73; torso.add(neck);
  // cabeza
  const head = new THREE.Group(); head.position.y = 0.68; torso.add(head);
  head.add(sph(0.108, skin, 0, 0.13, 0, fem ? 0.88 : 0.92, 1.1, 1.02, 18)); // cráneo
  head.add(sph(0.08, skin, 0, 0.065, 0.025, fem ? 0.85 : 0.95, 0.8, 1)); // mandíbula
  const eyeM = cmat(L?.ey ?? 0x161210, 0.4);
  for (const s of [-1, 1]) {
    head.add(sph(0.026, skin, 0.1 * s, 0.12, -0.005, 0.5, 1, 0.8, 8)); // orejas
    head.add(sph(0.016, white, 0.037 * s, 0.14, 0.094, 1, 0.75, 0.6, 8)); // ojos
    const ir = sph(0.009, L ? eyeM : dark, 0.037 * s, 0.14, 0.104, 1, 1, 0.5, 6); ir.userData.keep = false; head.add(ir);
    const br = box(0.042, fem ? 0.006 : 0.009, 0.012, hair, 0.039 * s, 0.168, 0.1, 0); br.rotation.z = -0.12 * s; head.add(br); // cejas
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.055, 6), skin); nose.rotation.x = Math.PI / 2.3; nose.position.set(0, 0.11, 0.11); head.add(nose);
  head.add(box(0.04, fem ? 0.012 : 0.009, 0.01, lip, 0, 0.068, 0.098, 0)); // boca
  // pelo: casquete y nuca; a veces melena (3.2.51: o el peinado que elijas)
  if (hs !== 'calvo') { const cap = new THREE.Mesh(new THREE.SphereGeometry(0.117, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), hair); cap.position.set(0, 0.145, -0.008); cap.scale.set(hs === 'rizado' ? 1.12 : 0.98, hs === 'rizado' ? 1.25 : 1.05, hs === 'rizado' ? 1.15 : 1.08); head.add(cap); }
  else for (const s of [-1, 1]) head.add(sph(0.05, hair, 0.085 * s, 0.12, -0.04, 0.5, 0.8, 1.2)); // calvo: pelo a los lados
  if (hs !== 'calvo') head.add(sph(0.1, hair, 0, 0.11, -0.04, 1.02, longHair ? 1.5 : 0.95, 0.9));
  if (longHair && hs !== 'media') head.add(sph(0.09, hair, 0, 0.0, -0.06, 1.15, 1.2, 0.7));
  if (hs === 'media') head.add(sph(0.11, hair, 0, 0.07, -0.02, 1.1, 0.95, 0.95));
  if (hs === 'coleta') { head.add(sph(0.045, hair, 0, 0.1, -0.13, 0.8, 1.6, 0.8)); }
  if (hs === 'rizado') for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; head.add(sph(0.04, hair, Math.sin(a) * 0.1, 0.2 + Math.cos(a * 2) * 0.02, Math.cos(a) * 0.09 - 0.02, 1, 1, 1, 8)); }
  // barba, bigote o perilla
  if (L?.fb === 1) head.add(sph(0.085, hair, 0, 0.06, 0.03, 0.98, 0.7, 1.02));
  if (L?.fb === 2 || L?.fb === 1) head.add(box(0.05, 0.014, 0.014, hair, 0, 0.085, 0.104, 0.005));
  if (L?.fb === 3) head.add(sph(0.025, hair, 0, 0.035, 0.085, 1, 1.2, 0.8));
  // gorros y sombreros
  const hat = L?.hat?.[0], hatM = hat ? cmat(L.hat[1] ?? 0x2a2a2a, 0.8) : null;
  if (hat === 'gorra') { const c = new THREE.Mesh(new THREE.SphereGeometry(0.122, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), hatM); c.position.set(0, 0.16, -0.005); c.scale.set(1, 0.85, 1.05); head.add(c); const v = box(0.17, 0.012, 0.1, hatM, 0, 0.165, 0.12, 0.004); v.rotation.x = 0.12; head.add(v); }
  if (hat === 'boina') { const c = sph(0.13, hatM, 0.015, 0.205, -0.005, 1.05, 0.35, 1.05); c.rotation.z = -0.15; head.add(c); }
  if (hat === 'sombrero') { const cr = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 0.1, 16), hatM); cr.position.set(0, 0.24, -0.005); head.add(cr); const br = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.012, 20), hatM); br.position.set(0, 0.195, -0.005); head.add(br); }
  if (hat === 'lana') { head.add(sph(0.122, hatM, 0, 0.17, -0.01, 1, 0.85, 1.05)); head.add(sph(0.035, cmat(0xf2f2f0, 0.9), 0, 0.28, -0.01)); }
  // gafas
  if (L?.gl) { const fr = cmat(0x141414, 0.4), lens = L.gl === 'sol' ? cmat(0x101820, 0.1) : new THREE.MeshStandardMaterial({ color: 0xdfeef5, transparent: true, opacity: 0.35, roughness: 0.05 });
    for (const s of [-1, 1]) { const l = box(0.034, 0.024, 0.004, lens, 0.037 * s, 0.14, 0.113, 0.003); l.userData.keep = true; head.add(l); head.add(box(0.04, 0.004, 0.004, fr, 0.037 * s, 0.153, 0.114, 0)); head.add(box(0.004, 0.004, 0.09, fr, 0.058 * s, 0.15, 0.07, 0)); }
    head.add(box(0.016, 0.004, 0.004, fr, 0, 0.145, 0.115, 0)); }
  mergeChildren(head); mergeChildren(torso); mergeChildren(hips); head.scale.setScalar(1.1);

  const parts = { hips, torso, head };
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(shW * s, 0.53, 0); torso.add(sh);
    sh.add(limb(0.3, fem ? 0.057 : 0.063, 0.05, sleeve));
    if (top.vest) sh.add(sph(0.07, cmat(L.top[1] ?? 0x5a6a3a, 0.85), 0, -0.02, 0, 1, 0.7, 1));
    const el = new THREE.Group(); el.position.y = -0.3; sh.add(el);
    el.add(limb(0.26, 0.05, 0.04, longSleeve ? sleeve : skin));
    const hand = box(0.075, 0.1, 0.04, skin, 0, -0.3, 0.005, 0.018); el.add(hand);
    const th = box(0.024, 0.05, 0.024, skin, -0.04 * s, -0.27, 0.02, 0.01); th.rotation.z = 0.5 * s; el.add(th);
    mergeChildren(el);
    const hip = new THREE.Group(); hip.position.set(0.095 * s, -0.04, 0); hips.add(hip);
    hip.add(limb(0.46, 0.09, 0.07, bot.skirt ? skin : pants));
    if (bot.stripe) hip.add(box(0.012, 0.44, 0.03, cmat(0xf2f2f0, 0.8), 0.085 * s, -0.23, 0, 0));
    const kn = new THREE.Group(); kn.position.y = -0.45; hip.add(kn);
    kn.add(limb(0.44, 0.068, 0.05, bot.short || bot.skirt ? skin : pants));
    if (bot.stripe) kn.add(box(0.012, 0.42, 0.03, cmat(0xf2f2f0, 0.8), 0.066 * s, -0.22, 0, 0));
    // calzado
    if (shoeId === 'botas' || shoeId === 'agua') { kn.add(box(0.12, shoeId === 'agua' ? 0.3 : 0.17, 0.15, shoe, 0, shoeId === 'agua' ? -0.33 : -0.4, 0.0, 0.04)); kn.add(box(0.115, 0.085, 0.27, shoe, 0, -0.455, 0.055, 0.04)); }
    else kn.add(box(0.11, 0.085, 0.27, shoe, 0, -0.455, 0.055, 0.04));
    if (shoeId === 'deportivas') kn.add(box(0.112, 0.04, 0.2, cmat(shoeC, 0.6), 0, -0.43, 0.04, 0.015));
    if (shoeId) kn.add(box(0.115, 0.025, 0.28, cmat(shoeId === 'deportivas' ? 0xe8e8e8 : 0x1a1410, 0.8), 0, -0.49, 0.055, 0.008)); // suela
    mergeChildren(kn);
    parts[s < 0 ? 'lShoulder' : 'rShoulder'] = sh; parts[s < 0 ? 'lElbow' : 'rElbow'] = el;
    parts[s < 0 ? 'lHip' : 'rHip'] = hip; parts[s < 0 ? 'lKnee' : 'rKnee'] = kn;
  }
  if (bot.skirt) { const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.27, 0.44, 18, 1, true), translucir(new THREE.MeshStandardMaterial({ color: botC, roughness: 0.9, side: THREE.DoubleSide }), 'tela')); sk.position.y = -0.2; sk.castShadow = true; hips.add(sk); }
  root.userData.parts = parts;
  root.userData.phase = 0;
  root.userData.eye = 0.95 + 0.68 + 0.15; // altura de los ojos (sin escalar)
  return root;
}

// Animación de paso: speed en m/s
export function animateCharacter(ch, speed, dt, airborne = false) {
  const p = ch.userData.parts;
  const amt = Math.min(1, speed / 2.2), run = Math.max(0, Math.min(1, (speed - 2.5) / 3));
  ch.userData.phase += dt * (2.2 + speed * 1.55);
  const ph = ch.userData.phase, s = Math.sin(ph), c = Math.cos(ph);
  const swing = (0.5 + 0.35 * run) * amt;
  p.lHip.rotation.x = s * swing; p.rHip.rotation.x = -s * swing;
  p.lKnee.rotation.x = Math.max(0, -c) * (0.4 + 0.9 * run) * amt + 0.05;
  p.rKnee.rotation.x = Math.max(0, c) * (0.4 + 0.9 * run) * amt + 0.05;
  p.lShoulder.rotation.x = -s * swing * 0.9; p.rShoulder.rotation.x = s * swing * 0.9;
  p.lElbow.rotation.x = -(0.15 + 0.9 * run) * Math.max(amt, 0.2); p.rElbow.rotation.x = p.lElbow.rotation.x;
  p.lShoulder.rotation.z = -0.08; p.rShoulder.rotation.z = 0.08;
  p.hips.position.y = 0.95 + Math.abs(c) * 0.05 * amt - 0.03 * run;
  p.torso.rotation.x = 0.12 * run; p.torso.rotation.y = s * 0.08 * amt;
  if (airborne) { p.lHip.rotation.x = -0.5; p.rHip.rotation.x = 0.3; p.lKnee.rotation.x = 0.8; p.rKnee.rotation.x = 0.4; }
  if (amt < 0.05 && !airborne) { // respiración en reposo
    const b = Math.sin(performance.now() / 700) * 0.01;
    p.torso.rotation.x = b; for (const k of ['lHip', 'rHip', 'lKnee', 'rKnee', 'lShoulder', 'rShoulder']) p[k].rotation.x *= 0.8;
  }
}

function extrudeProfile(points, width, mat, bevel = 0.06) {
  // perfil lateral (z, y) extruido a lo ancho (x)
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(-z, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 3, curveSegments: 6 });
  g.rotateY(Math.PI / 2); g.translate(-(width - bevel * 2) / 2, 0, 0); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
}

// Coches: turismo compacto o todoterreno. Medidas aprox. 4,2 x 1,8 m.
export function makeCar(color = 0xb7beca, kind = 'sedan') {
  const root = new THREE.Group();
  const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.32, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.12 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0d151c, roughness: 0.04, metalness: 0.4, clearcoat: 1 });
  const black = std(0x141414, 0.65), chrome = std(0xdddddd, 0.2, 1), tyre = std(0x1a1a1a, 0.95), rim = std(0xa9adb3, 0.3, 0.9);
  const light = new THREE.MeshStandardMaterial({ color: 0xffffee, emissive: 0xfff2c0, emissiveIntensity: 0.5, roughness: 0.1 });
  const rear = new THREE.MeshStandardMaterial({ color: 0x8a0a0a, emissive: 0x500000, emissiveIntensity: 0.6, roughness: 0.2 });
  const plate = std(0xf2f2f2, 0.5);
  // (1.50) además: deportivo (bajo, dos puertas, alerón), furgoneta (alta, caja cerrada) y pickup (cabina y caja abierta)
  const sport = kind === 'sport', van = kind === 'van', pick = kind === 'pickup';
  // (1.93, Darío) eléctrico: berlina baja de morro liso (sin rejilla), techo de cristal, línea de luces y llantas aerodinámicas
  const ev = kind === 'ev';
  const cop = kind === 'police' || kind === 'policia' || kind === 'local', suv = kind === 'suv' || cop || kind === '4x4' || pick, lift = suv ? 0.16 : van ? 0.06 : 0, belt = sport ? 0.8 : 1.0 + lift;
  const body = new THREE.Group(); root.add(body);
  const lower = ev ? [[-2.12, 0.3], [-2.17, 0.66], [-2.02, belt - 0.04], [-1.7, belt], [1.2, belt], [1.95, belt - 0.2], [2.24, belt - 0.5], [2.17, 0.3], [1.9, 0.26]]
    : sport ? [[-2.1, 0.28], [-2.18, 0.62], [-2.02, belt], [1.3, belt + 0.02], [2.02, belt - 0.16], [2.22, belt - 0.4], [2.14, 0.3], [1.9, 0.26]]
    : van ? [[-2.28, 0.36], [-2.3, belt], [1.45, belt], [2.12, belt - 0.2], [2.24, belt - 0.5], [2.18, 0.38], [1.95, 0.34]]
    : suv
    ? [[-2.05, 0.38], [-2.1, 0.7], [-2.08, belt], [1.25, belt], [1.95, belt - 0.1], [2.12, belt - 0.32], [2.1, 0.42], [1.9, 0.36]]
    : [[-2.08, 0.32], [-2.14, 0.72], [-1.98, belt - 0.02], [1.2, belt], [1.98, belt - 0.15], [2.14, belt - 0.42], [2.08, 0.34], [1.9, 0.3]];
  body.add(extrudeProfile(lower.map(([z, y]) => [z, y + (y < 0.5 ? lift * 0.5 : 0)]), van ? 1.84 : 1.78, paint, 0.09));
  const top = belt + (van ? 1.0 : suv ? 0.62 : sport ? 0.4 : ev ? 0.47 : 0.46);
  const cabin = ev ? [[-1.98, belt - 0.02], [-1.2, top - 0.03], [0.28, top], [1.32, belt - 0.02]]
    : sport ? [[-1.75, belt - 0.02], [-0.85, top - 0.02], [0.15, top], [1.25, belt - 0.02]]
    : van ? [[0.7, belt - 0.02], [0.7, top - 0.04], [0.95, top - 0.04], [1.5, belt - 0.02]]
    : pick ? [[-0.55, belt - 0.02], [-0.55, top - 0.04], [0.55, top], [1.25, belt - 0.02]]
    : suv
    ? [[-2.0, belt - 0.02], [-1.98, top - 0.04], [0.55, top], [1.25, belt - 0.02]]
    : [[-1.92, belt - 0.02], [-1.5, top - 0.03], [0.35, top], [1.2, belt - 0.02]];
  body.add(extrudeProfile(cabin, van ? 1.7 : 1.6, glass, 0.07));
  // techo y pilares en el color de la carrocería
  const roofP = sport ? [[-0.85, top - 0.05], [-0.82, top + 0.02], [0.12, top + 0.03], [0.22, top - 0.02]]
    : van ? [[-2.28, belt - 0.02], [-2.28, top + 0.04], [0.75, top + 0.04], [0.75, belt - 0.02]]
    : pick ? [[-0.55, top - 0.06], [-0.55, top + 0.03], [0.5, top + 0.05], [0.58, top - 0.02]]
    : suv ? [[-1.98, top - 0.06], [-1.96, top + 0.03], [0.5, top + 0.05], [0.58, top - 0.02]] : [[-1.5, top - 0.06], [-1.46, top + 0.03], [0.3, top + 0.04], [0.4, top - 0.02]];
  if (ev) { // techo entero de cristal con dos filos del color de la carrocería
    body.add(extrudeProfile([[-1.2, top - 0.05], [-1.16, top + 0.02], [0.24, top + 0.03], [0.32, top - 0.02]], 1.5, glass, 0.04));
    for (const s of [-1, 1]) { const r = box(0.06, 0.05, 1.62, paint, 0.77 * s, top - 0.02, -0.45, 0.02); r.rotation.x = 0.02; body.add(r); }
  } else body.add(extrudeProfile(roofP, van ? 1.84 : 1.56, paint, 0.04));
  if (van) for (const s of [-1, 1]) { const w = box(0.02, 0.42, 0.55, glass, 0.93 * s, belt + 0.42, 0.42, 0); w.userData.noDent = true; body.add(w); } // ventanillas de las puertas
  if (sport) { // alerón
    for (const s of [-1, 1]) body.add(box(0.06, 0.16, 0.08, black, 0.62 * s, belt + 0.1, -1.95, 0.01));
    body.add(box(1.6, 0.04, 0.3, paint, 0, belt + 0.2, -1.98, 0.02));
  }
  if (pick) { // caja: suelo oscuro, laterales y portón
    const bed = box(1.6, 0.03, 1.45, black, 0, belt + 0.1, -1.33, 0); bed.userData.noDent = true; body.add(bed);
    for (const s of [-1, 1]) body.add(box(0.1, 0.34, 1.52, paint, 0.85 * s, belt + 0.22, -1.33, 0.02));
    body.add(box(1.8, 0.34, 0.1, paint, 0, belt + 0.22, -2.1, 0.02)); body.add(box(1.8, 0.34, 0.08, paint, 0, belt + 0.22, -0.58, 0.02));
  }
  const pil = (a, b) => { // pilar entre dos puntos del perfil, a ambos lados
    for (const s of [-1, 1]) {
      const dz = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dz, dy);
      const m = box(0.05, L, 0.09, paint, 0.79 * s, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2, 0); m.rotation.x = -Math.atan2(dz, dy); body.add(m);
    }
  };
  if (!van && !sport && !pick && !ev) pil([suv ? -0.6 : -0.45, belt], [suv ? -0.6 : -0.45, top]);
  if (suv && !cop && !pick) { body.add(box(1.3, 0.04, 1.8, black, 0, top + 0.1, -0.7, 0.01)); } // baca
  if (kind === '4x4') { body.add(box(0.7, 0.7, 0.25, tyre, 0, belt - 0.1, -2.25, 0.2)); body.add(box(1.9, 0.12, 0.2, black, 0, 0.55, 2.25, 0.04)); } // rueda de repuesto y defensa
  const zf = van ? 0.06 : sport ? 0.07 : 0, zr = van ? -0.14 : sport ? -0.05 : 0;
  body.add(box(1.82, 0.16, 0.16, black, 0, 0.45 + lift * 0.5, 2.06 + zf, 0.05)); body.add(box(1.82, 0.16, 0.16, black, 0, 0.45 + lift * 0.5, -2.04 + zr, 0.05));
  body.add(box(1.82, 0.08, 3.0, black, 0, 0.38 + lift * 0.5, 0.05, 0.03)); // faldones
  if (ev) body.add(box(1.0, 0.07, 0.04, black, 0, 0.56, 2.15, 0.02)); // toma de aire baja (no lleva rejilla)
  else body.add(box(0.9, 0.16, 0.04, black, 0, belt - 0.33, 2.16 + zf, 0.02)); // rejilla
  body.add(box(0.52, 0.11, 0.02, plate, 0, 0.47 + lift * 0.5, 2.17 + zf, 0.01)); body.add(box(0.52, 0.11, 0.02, plate, 0, belt - 0.32, -2.19 + zr, 0.01));
  if (ev) body.add(box(1.5, 0.06, 0.05, rear, 0, belt - 0.1, -2.04, 0.02)); // línea de luz de lado a lado
  for (const s of [-1, 1]) {
    if (ev) { // faros finos y rasgados; pilotos que rodean la esquina
      const f = box(0.42, 0.06, 0.06, light, 0.6 * s, belt - 0.3, 2.06, 0.02); f.rotation.y = -0.25 * s; body.add(f);
      body.add(box(0.34, 0.1, 0.06, rear, 0.66 * s, belt - 0.13, -2.03, 0.03));
      body.add(box(0.07, 0.07, 0.17, paint, 0.93 * s, belt + 0.06, 1.0, 0.03)); // retrovisor (las manetas van enrasadas)
      continue;
    }
    body.add(box(0.34, 0.11, 0.06, light, 0.62 * s, belt - 0.25, 2.16 + zf, 0.03));
    body.add(box(0.3, 0.13, 0.06, rear, 0.66 * s, belt - 0.2, -2.17 + zr, 0.03));
    body.add(box(0.07, 0.07, 0.17, paint, 0.93 * s, belt + 0.06, 1.05, 0.03)); // retrovisor
    body.add(box(0.02, 0.03, 0.17, chrome, 0.9 * s, belt - 0.12, 0.15, 0.01)); // maneta
    body.add(box(0.02, 0.03, 0.17, chrome, 0.9 * s, belt - 0.12, -0.9, 0.01));
  }
  const wheels = [];
  const R = kind === '4x4' || pick ? 0.42 : suv ? 0.38 : van ? 0.35 : ev ? 0.35 : 0.33;
  const aero = ev ? std(0x3b3f45, 0.35, 0.7) : null;
  const wg = new THREE.CylinderGeometry(R, R, 0.23, 24); wg.rotateZ(Math.PI / 2);
  const tg = new THREE.TorusGeometry(R - 0.06, 0.06, 8, 24); tg.rotateY(Math.PI / 2);
  const rg = new THREE.CylinderGeometry(R * 0.62, R * 0.62, 0.24, 16); rg.rotateZ(Math.PI / 2);
  const wz = van ? [1.45, -1.5] : [1.32, -1.3], wx = van ? 0.83 : 0.8;
  for (const [x, z] of [[-wx, wz[0]], [wx, wz[0]], [-wx, wz[1]], [wx, wz[1]]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, R, z);
    const spin = new THREE.Group(); pivot.add(spin);
    const t = new THREE.Mesh(wg, tyre); t.castShadow = true; spin.add(t);
    for (const sx of [-0.1, 0.1]) { const tt = new THREE.Mesh(tg, tyre); tt.position.x = sx; spin.add(tt); }
    spin.add(new THREE.Mesh(rg, aero || rim));
    if (ev) { spin.add(box(0.25, R * 0.3, R * 0.3, rim, 0, 0, 0, 0.04)); } // llanta lisa con el buje claro
    else for (let k = 0; k < 5; k++) { const sp = box(0.25, 0.05, R * 1.1, rim, 0, 0, 0, 0); sp.rotation.x = k * Math.PI * 2 / 5; spin.add(sp); }
    root.add(pivot); wheels.push({ pivot, spin, front: z > 0, R });
  }
  // limpiaparabrisas: pivotan en la base del parabrisas
  const wipers = [];
  {
    const fz = van ? 1.5 : suv ? 1.25 : 1.2, rz = van ? 0.95 : suv ? 0.55 : sport ? 0.15 : 0.35, slope = Math.atan2(top - belt, fz - rz);
    for (const x of [-0.42, 0.28]) {
      const piv = new THREE.Group(); piv.position.set(x, belt + 0.03, fz - 0.04); piv.rotation.x = slope; body.add(piv); // eje Y = normal del cristal
      const arm = new THREE.Group(); piv.add(arm);
      const blade = box(0.58, 0.018, 0.022, black, 0.29, 0.015, 0, 0); blade.userData.noDent = true; arm.add(blade);
      wipers.push(arm);
    }
  }
  if (cop) { // Guardia Civil: franja verde, rótulo y puente de luces (3.2.48: Policía Nacional azul, Policía Local azul y amarilla)
    const LV = { police: [0x1f6b3a, 'GUARDIA CIVIL', '#1f6b3a'], policia: [0x163e8c, 'POLICÍA', '#163e8c'], local: [0x1b4f9c, 'POLICÍA LOCAL', '#1b4f9c'] }[kind];
    const green = std(LV[0], 0.5, 0.2);
    for (const s of [-1, 1]) { const st = box(0.02, 0.16, 3.4, green, 0.9 * s, belt - 0.2, -0.05, 0); st.userData.noDent = true; body.add(st); }
    if (kind === 'local') { const yel = std(0xf2c230, 0.5, 0.1); for (const s of [-1, 1]) { const st = box(0.02, 0.08, 3.4, yel, 0.905 * s, belt - 0.06, -0.05, 0); st.userData.noDent = true; body.add(st); } }
    const bar = box(1.1, 0.1, 0.28, black, 0, top + 0.08, -0.4, 0.03); body.add(bar);
    const blueA = new THREE.MeshStandardMaterial({ color: 0x1030ff, emissive: 0x1a40ff, emissiveIntensity: 0, roughness: 0.2 });
    const blueB = new THREE.MeshStandardMaterial({ color: 0x1030ff, emissive: 0x1a40ff, emissiveIntensity: 0, roughness: 0.2 });
    body.add(box(0.42, 0.12, 0.24, blueA, -0.3, top + 0.16, -0.4, 0.03)); body.add(box(0.42, 0.12, 0.24, blueB, 0.3, top + 0.16, -0.4, 0.03));
    root.userData.siren = [blueA, blueB];
    const label = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.2), new THREE.MeshBasicMaterial({ map: textTex(LV[1], LV[2], '#ffffff'), transparent: true }));
    for (const s of [-1, 1]) { const l = label.clone(); l.position.set(0.915 * s, belt - 0.42, -0.2); l.rotation.y = s * Math.PI / 2; body.add(l); }
  }
  // sombra de contacto suave
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 4.6), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false, alphaMap: contactShadow() }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; root.add(sh);
  root.userData = { ...root.userData, wheels, body, lightMat: light, rearMat: rear, paint, wipers, seat: [0.37, belt + (suv || van ? 0.4 : sport ? 0.22 : 0.3), van ? 0.55 : suv ? 0.42 : 0.22], cab: { belt, top, suv: suv || van, fz: van ? 1.5 : suv ? 1.25 : 1.2, rz: van ? 0.95 : suv ? 0.55 : sport ? 0.15 : 0.35, back: van ? -0.2 : pick ? -0.5 : suv ? -1.95 : sport ? -1.2 : -1.5 } };
  return root;
}

let _cs;
function contactShadow() {
  if (_cs) return _cs;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 64, 4, 32, 64, 62); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#000');
  g.fillStyle = gr; g.save(); g.scale(1, 2); g.fillRect(0, 0, 64, 64); g.restore();
  return (_cs = new THREE.CanvasTexture(c));
}

// (1.69) el texto siempre cabe: baja la letra hasta que entra a lo ancho y, si quedaría muy pequeña, lo parte en dos líneas
export function fitText(g, text, x, y, maxW, maxH, weight = 'bold', family = 'Valde, system-ui, sans-serif') {
  const font = (px) => `${weight} ${px}px ${family}`;
  const fit = (t, px) => { g.font = font(px); const w = g.measureText(t).width; return w > maxW ? Math.max(8, Math.floor(px * maxW / w)) : px; };
  let one = fit(text, Math.round(maxH * 0.86));
  const words = text.split(' ');
  if (one < maxH * 0.5 && words.length > 1) {
    let best = null;
    for (let i = 1; i < words.length; i++) {
      const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
      const px = Math.min(fit(a, Math.round(maxH * 0.44)), fit(b, Math.round(maxH * 0.44)));
      if (!best || px > best.px) best = { px, a, b };
    }
    if (best && best.px > one * 1.15) {
      g.font = font(best.px); g.textBaseline = 'middle';
      g.fillText(best.a, x, y - best.px * 0.56); g.fillText(best.b, x, y + best.px * 0.56); return best.px;
    }
  }
  g.font = font(one); g.textBaseline = 'middle'; g.fillText(text, x, y); return one;
}

export function textTex(text, bg, fg, w = 512, h = 72) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  g.fillStyle = fg; g.textAlign = 'center';
  fitText(g, text, w / 2, h / 2 + 2, w * 0.92, h * 0.78);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function wheel(R, width, tyre, rim, spokes = 5) {
  const spin = new THREE.Group();
  const wg = new THREE.CylinderGeometry(R, R, width, 24); wg.rotateZ(Math.PI / 2);
  const t = new THREE.Mesh(wg, tyre); t.castShadow = true; spin.add(t);
  const rg = new THREE.CylinderGeometry(R * 0.6, R * 0.6, width + 0.01, 16); rg.rotateZ(Math.PI / 2); spin.add(new THREE.Mesh(rg, rim));
  for (let k = 0; k < spokes; k++) { const sp = box(width + 0.02, 0.05, R * 1.1, rim, 0, 0, 0, 0); sp.rotation.x = k * Math.PI * 2 / spokes; spin.add(sp); }
  // tacos del neumático (se ve girar)
  for (let k = 0; k < 10; k++) { const lug = box(width, 0.04, 0.08, tyre, 0, 0, 0, 0); const a = k * Math.PI / 5; lug.position.set(0, Math.cos(a) * R, Math.sin(a) * R); lug.rotation.x = -a; spin.add(lug); }
  return spin;
}
function lightsMats() {
  return {
    light: new THREE.MeshStandardMaterial({ color: 0xffffee, emissive: 0xfff2c0, emissiveIntensity: 0.5, roughness: 0.1 }),
    rear: new THREE.MeshStandardMaterial({ color: 0x8a0a0a, emissive: 0x500000, emissiveIntensity: 0.6, roughness: 0.2 }),
  };
}

// (2.0, Darío: más variedad de tráfico) camión de caja y autobús de línea: cajas grandes, ventanillas, ruedas
// dobles detrás, espejos y luces. Mismas piezas que los demás vehículos (ruedas, luces, pintura) para que el resto
// del juego (daños, faros, conducir) funcione igual
export function makeBig(color = 0xd8d8d8, bus = false) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.4, metalness: 0.25, clearcoat: 0.6 });
  const black = std(0x161616, 0.7), tyre = std(0x1a1a1a, 0.95), rim = std(0xbfc4c8, 0.4, 0.6), chrome = std(0xd0d4d8, 0.25, 0.9), white = std(0xeeeeea, 0.6);
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x15232c, roughness: 0.05, metalness: 0.3 });
  const { light, rear } = lightsMats(); const W = bus ? 2.5 : 2.4, wheels = [];
  const gl = (o) => { o.userData.noDent = true; body.add(o); return o; };
  if (bus) {
    const L = 11, z0 = -L / 2;
    body.add(box(W, 2.35, L, paint, 0, 1.95, 0, 0.12)); // carrocería
    body.add(box(W + 0.02, 0.35, L - 0.2, white, 0, 0.95, 0, 0.04)); // faldón
    for (const sd of [-1, 1]) gl(box(0.02, 0.95, L - 2.6, glass, (W / 2 + 0.005) * sd, 2.45, -0.4, 0)); // ventanillas
    gl(box(W - 0.2, 1.3, 0.03, glass, 0, 2.3, L / 2 + 0.005, 0)); gl(box(W - 0.4, 0.7, 0.03, glass, 0, 2.6, z0 - 0.005, 0));
    gl(box(0.03, 1.9, 1.0, glass, W / 2 + 0.01, 1.85, L / 2 - 1.4, 0)); // puerta delantera (lado derecho)
    gl(box(0.03, 1.9, 1.0, glass, W / 2 + 0.01, 1.85, -0.8, 0)); // puerta central
    body.add(box(W - 0.3, 0.25, 0.04, black, 0, 3.0, L / 2 + 0.01, 0.02)); // letrero de línea
    for (const sd of [-1, 1]) { body.add(box(0.22, 0.14, 0.05, light, 0.85 * sd, 1.15, L / 2 + 0.02, 0.02)); body.add(box(0.18, 0.3, 0.05, rear, 0.95 * sd, 1.3, z0 - 0.02, 0.02)); }
    for (const sd of [-1, 1]) { const m = box(0.05, 0.4, 0.15, black, (W / 2 + 0.25) * sd, 2.7, L / 2 - 0.1, 0); body.add(m); }
    for (const [z, dual] of [[L / 2 - 2.2, false], [-L / 2 + 2.9, true]]) for (const sd of [-1, 1]) {
      const pivot = new THREE.Group(); pivot.position.set((W / 2 - (dual ? 0.38 : 0.25)) * sd, 0.52, z); const spin = wheel(0.52, dual ? 0.5 : 0.3, tyre, rim, 8); pivot.add(spin); root.add(pivot);
      wheels.push({ pivot, spin, front: z > 0, R: 0.52 });
    }
    root.userData = { wheels, body, lightMat: light, rearMat: rear, paint, wipers: [], seat: [0.6, 2.0, L / 2 - 1.1] };
  } else {
    // cabina delante, caja detrás (lona o chapa)
    const cabZ = 2.9;
    body.add(box(W, 1.9, 1.9, paint, 0, 2.0, cabZ, 0.1)); body.add(box(W, 0.5, 0.6, paint, 0, 1.25, cabZ + 1.15, 0.08)); // cabina y morro
    gl(box(W - 0.25, 0.85, 0.03, glass, 0, 2.45, cabZ + 0.96, 0)); for (const sd of [-1, 1]) gl(box(0.02, 0.7, 0.8, glass, (W / 2 + 0.005) * sd, 2.45, cabZ + 0.3, 0));
    body.add(box(W - 0.3, 0.35, 0.05, chrome, 0, 1.3, cabZ + 1.46, 0.02)); // calandra
    body.add(box(W + 0.05, 0.2, 6.2, black, 0, 0.95, -0.9, 0.02)); // chasis
    const cargo = std(color === 0xd8d8d8 ? 0xe8e8e4 : 0xdedbd2, 0.85); body.add(box(W + 0.05, 2.7, 5.8, cargo, 0, 2.45, -1.05, 0.05));
    body.add(box(W + 0.07, 0.12, 5.82, paint, 0, 1.15, -1.05, 0.02)); // franja
    for (const sd of [-1, 1]) { body.add(box(0.25, 0.15, 0.05, light, 0.85 * sd, 1.35, cabZ + 1.47, 0.02)); body.add(box(0.15, 0.28, 0.05, rear, 1.0 * sd, 1.15, -3.97, 0.02)); }
    for (const sd of [-1, 1]) body.add(box(0.05, 0.45, 0.15, black, (W / 2 + 0.25) * sd, 2.6, cabZ + 0.85, 0));
    for (const [z, dual] of [[cabZ + 0.3, false], [-2.3, true], [-3.3, true]]) for (const sd of [-1, 1]) {
      const pivot = new THREE.Group(); pivot.position.set((W / 2 - (dual ? 0.38 : 0.25)) * sd, 0.5, z); const spin = wheel(0.5, dual ? 0.5 : 0.3, tyre, rim, 8); pivot.add(spin); root.add(pivot);
      wheels.push({ pivot, spin, front: z > 0, R: 0.5 });
    }
    root.userData = { wheels, body, lightMat: light, rearMat: rear, paint, wipers: [], seat: [0.55, 2.3, cabZ + 0.2] };
  }
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.6, bus ? 11.8 : 8.6), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false, alphaMap: contactShadow() }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; root.add(sh);
  return root;
}

// Tractor: ruedas traseras grandes, capó largo y cabina acristalada
export function makeTractor(color = 0x2f7d32) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.45, metalness: 0.3, clearcoat: 0.5 });
  const black = std(0x161616, 0.7), tyre = std(0x1a1a1a, 0.95), rim = std(0xe8c22a, 0.5, 0.3), glass = new THREE.MeshPhysicalMaterial({ color: 0x15232c, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.55 });
  const { light, rear } = lightsMats();
  body.add(box(0.9, 0.7, 2.0, paint, 0, 1.05, 0.75, 0.06));          // capó
  body.add(box(0.5, 0.18, 0.1, black, 0, 1.0, 1.77, 0.02));            // rejilla
  body.add(box(1.0, 0.25, 1.4, black, 0, 0.75, -0.5, 0.03));           // chasis
  body.add(box(1.5, 0.1, 1.2, paint, 0, 1.35, -0.75, 0.03));           // guardabarros
  // cabina
  for (const [x, z] of [[-0.68, -0.2], [0.68, -0.2], [-0.68, -1.3], [0.68, -1.3]]) body.add(box(0.06, 1.35, 0.06, black, x, 2.05, z, 0));
  body.add(box(1.5, 0.08, 1.3, paint, 0, 2.75, -0.75, 0.03));
  const g1 = box(1.36, 1.2, 0.02, glass, 0, 2.05, -0.2, 0); g1.userData.noDent = true; body.add(g1);
  for (const s of [-1, 1]) { const g = box(0.02, 1.2, 1.05, glass, 0.68 * s, 2.05, -0.75, 0); g.userData.noDent = true; body.add(g); }
  body.add(box(0.5, 0.08, 0.5, black, 0, 1.55, -0.85, 0.03)); // asiento
  body.add(box(0.08, 0.7, 0.08, black, 0.25, 1.9, 1.35, 0)); // escape
  for (const s of [-1, 1]) { body.add(box(0.16, 0.12, 0.06, light, 0.3 * s, 1.25, 1.78, 0.02)); body.add(box(0.12, 0.1, 0.05, rear, 0.7 * s, 1.5, -1.37, 0.02)); }
  const wheels = [];
  for (const [x, z, R, wdt] of [[-0.6, 1.35, 0.45, 0.25], [0.6, 1.35, 0.45, 0.25], [-0.92, -0.75, 0.78, 0.42], [0.92, -0.75, 0.78, 0.42]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, R, z); const spin = wheel(R, wdt, tyre, rim, 6); pivot.add(spin); root.add(pivot);
    wheels.push({ pivot, spin, front: z > 0, R });
  }
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 4.0), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false, alphaMap: contactShadow() }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; root.add(sh);
  root.userData = { wheels, body, lightMat: light, rearMat: rear, paint, wipers: [], seat: [0, 2.15, -0.75] };
  return root;
}

// Moto de carretera con su piloto (el piloto solo se ve cuando la conduces)
export function makeMoto(color = 0xc0392b) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const paint = new THREE.MeshPhysicalMaterial({ color, roughness: 0.3, metalness: 0.5, clearcoat: 1 });
  const black = std(0x141414, 0.6), chrome = std(0xdddddd, 0.2, 1), tyre = std(0x1a1a1a, 0.95), rim = std(0x333333, 0.4, 0.6);
  const { light, rear } = lightsMats();
  body.add(box(0.12, 0.22, 1.0, black, 0, 0.55, 0, 0.04));            // cuadro
  body.add(box(0.34, 0.24, 0.5, paint, 0, 0.82, 0.2, 0.1));            // depósito
  body.add(box(0.28, 0.1, 0.55, black, 0, 0.8, -0.3, 0.04));           // asiento
  body.add(box(0.3, 0.3, 0.42, paint, 0, 0.68, 0.62, 0.1));            // carenado
  body.add(box(0.26, 0.2, 0.05, std(0x223344, 0.05, 0.3), 0, 0.92, 0.82, 0.02)); // cúpula
  body.add(box(0.36, 0.28, 0.3, std(0x444444, 0.5, 0.6), 0, 0.45, 0.1, 0.06)); // motor
  const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.7, 10), chrome); ex.rotation.x = Math.PI / 2 - 0.15; ex.position.set(0.16, 0.42, -0.45); body.add(ex);
  body.add(box(0.62, 0.03, 0.03, black, 0, 0.95, 0.58, 0)); // manillar
  body.add(box(0.12, 0.1, 0.05, light, 0, 0.72, 0.86, 0.02)); body.add(box(0.12, 0.06, 0.05, rear, 0, 0.82, -0.6, 0.02));
  for (const z of [0.6, -0.65]) { const fork = box(0.05, 0.5, 0.05, chrome, 0.07, 0.5, z * 0.98, 0); body.add(fork); const fork2 = fork.clone(); fork2.position.x = -0.07; body.add(fork2); }
  const wheels = [];
  for (const z of [0.68, -0.68]) {
    const R = 0.31, pivot = new THREE.Group(); pivot.position.set(0, R, z); const spin = wheel(R, 0.13, tyre, rim, 5); pivot.add(spin); root.add(pivot);
    wheels.push({ pivot, spin, front: z > 0, R });
  }
  // piloto con casco
  const rider = makeCharacter({ shirt: 0x202020, pants: 0x1b2533 }); const p = rider.userData.parts;
  rider.position.set(0, -0.15, -0.28);
  p.lHip.rotation.x = p.rHip.rotation.x = -1.25; p.lKnee.rotation.x = p.rKnee.rotation.x = 1.6; p.lHip.rotation.z = -0.25; p.rHip.rotation.z = 0.25;
  p.torso.rotation.x = 0.55; p.lShoulder.rotation.x = p.rShoulder.rotation.x = -1.1; p.lElbow.rotation.x = p.rElbow.rotation.x = -0.3;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 12), paint); helmet.position.y = 0.13; p.head.add(helmet);
  rider.visible = false; body.add(rider);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 2.0), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.35, depthWrite: false, alphaMap: contactShadow() }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.03; root.add(sh);
  root.userData = { wheels, body, lightMat: light, rearMat: rear, paint, wipers: [], rider, seat: [0, 1.5, 0.05] };
  return root;
}

export function makeVehicle(kind, color) { return reflejar(makeVehicle0(kind, color)); } // (3.3.77) reflejos
function makeVehicle0(kind, color) {
  if (kind === 'camion') return makeBig(color, false);
  if (kind === 'bus') return makeBig(color, true);
  if (kind === 'tractor') return makeTractor(color);
  if (kind === 'moto') return makeMoto(color);
  return makeCar(color, kind);
}

// Interior del coche para la vista desde dentro: salpicadero con relojes, volante, montantes, techo, puertas y asientos.
// Se crea solo cuando hace falta; desde fuera no se ve porque los cristales son opacos.
// (3.2.48, Darío: «mejor vista interior») cabina vista desde el asiento: salpicadero que tapa el capó de cerca, cuadro con
// relojes de verdad (números y agujas), consola central con pantalla y rejillas, palanca de cambios, volante de cuero,
// asientos con reposacabezas, puertas tapizadas, parasoles y retrovisor (con reflejo en ordenador: main.js lo pinta)
let _dials = null, _screen = null;
function dialsTex() {
  if (_dials) return _dials;
  const c = document.createElement('canvas'); c.width = 512; c.height = 192; const g = c.getContext('2d');
  g.fillStyle = '#0d0f12'; g.fillRect(0, 0, 512, 192);
  const dial = (cx, max, step, lab, red) => {
    const R = 82; g.fillStyle = '#16191e'; g.beginPath(); g.arc(cx, 96, R + 6, 0, 7); g.fill();
    g.strokeStyle = '#3a4048'; g.lineWidth = 3; g.beginPath(); g.arc(cx, 96, R + 4, 0, 7); g.stroke();
    for (let v = 0; v <= max + 1e-6; v += step / 2) {
      const a = 2.2 - v / max * 4.4, dx = -Math.sin(a), dy = -Math.cos(a), big = Math.abs(v / step - Math.round(v / step)) < 1e-6;
      g.strokeStyle = red && v >= red ? '#e0402a' : '#e9eef2'; g.lineWidth = big ? 3 : 1.5;
      g.beginPath(); g.moveTo(cx + dx * R, 96 + dy * R); g.lineTo(cx + dx * (R - (big ? 13 : 7)), 96 + dy * (R - (big ? 13 : 7))); g.stroke();
      if (big) { g.fillStyle = '#e9eef2'; g.font = 'bold 15px Valde, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(v), cx + dx * (R - 27), 96 + dy * (R - 27)); }
    }
    g.fillStyle = '#8fa0ad'; g.font = '12px Valde, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(lab, cx, 140);
  };
  dial(112, 180, 20, 'km/h'); dial(400, 7, 1, 'x1000 rpm', 6);
  // centro: testigos y combustible
  g.fillStyle = '#1b222a'; g.fillRect(214, 52, 84, 88); g.fillStyle = '#56d36a'; g.font = 'bold 13px Valde, system-ui, sans-serif'; g.textAlign = 'center'; g.fillText('D', 256, 74);
  g.fillStyle = '#9fb3c4'; g.font = '11px Valde, system-ui, sans-serif'; g.fillText('⛽', 236, 118); g.fillStyle = '#f0b43a'; g.fillRect(246, 112, 36, 6);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return (_dials = t);
}
function screenTex() {
  if (_screen) return _screen;
  const c = document.createElement('canvas'); c.width = 256; c.height = 144; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 144); gr.addColorStop(0, '#13314a'); gr.addColorStop(1, '#0a1622'); g.fillStyle = gr; g.fillRect(0, 0, 256, 144);
  g.strokeStyle = '#2f6e9a'; g.lineWidth = 6; g.beginPath(); g.moveTo(20, 120); g.bezierCurveTo(80, 100, 90, 50, 150, 44); g.lineTo(236, 30); g.stroke(); // la ruta
  g.strokeStyle = '#ff8a2a'; g.lineWidth = 4; g.beginPath(); g.moveTo(20, 120); g.bezierCurveTo(80, 100, 90, 50, 150, 44); g.stroke();
  g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(20, 108); g.lineTo(28, 126); g.lineTo(12, 126); g.fill();
  g.fillStyle = '#d7e6f2'; g.font = 'bold 15px Valde, system-ui, sans-serif'; g.fillText('📻 Radio Valde', 12, 22); g.font = '12px Valde, system-ui, sans-serif'; g.fillStyle = '#9fb3c4'; g.fillText('GTA Valde · 21 °C', 140, 136);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (_screen = t);
}
export function makeCabin(car) {
  const u = car.userData, c = u.cab; if (!c) return null;
  const g = new THREE.Group(), plast = std(0x1b1d20, 0.75), plast2 = std(0x2b2e33, 0.6), soft = std(0x3b3e44, 0.95), liner = std(0xc4bfb4, 0.95);
  const seatM = std(0x2a2c31, 0.95), leather = std(0x121314, 0.55), chrome = std(0xc0c4c8, 0.25, 0.85), black = new THREE.MeshBasicMaterial({ color: 0x050607 });
  const { belt, top, fz, rz, back } = c, S = u.seat || [0.37, belt + 0.3, 0.2], sx = S[0], sy = S[1], sz = S[2];
  const zb = Math.min(fz - 0.2, sz + 0.74), dt = Math.min(0.23, sy - belt - 0.1); // borde trasero y altura del salpicadero (por debajo de los ojos)
  // salpicadero: perfil (z, y) extruido a lo ancho; por arriba llega al parabrisas y tapa el capó de cerca
  { const sh = new THREE.Shape(); const P = [[fz + 0.04, belt + 0.06], [fz - 0.18, belt + dt - 0.03], [zb, belt + dt], [zb - 0.07, belt + dt - 0.05], [zb - 0.07, belt - 0.06], [zb - 0.02, belt - 0.36], [fz, belt - 0.36]];
    sh.moveTo(P[0][0], P[0][1]); for (const q of P.slice(1)) sh.lineTo(q[0], q[1]);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 1.58, bevelEnabled: false }); geo.rotateY(-Math.PI / 2); geo.translate(0.79, 0, 0);
    const m = new THREE.Mesh(geo, plast); g.add(m); }
  // suelo y tapizado a la altura de la cintura: tapa la cara de arriba de la carrocería (desde dentro se veía de su color)
  g.add(box(1.58, 0.012, zb - back - 0.1, std(0x1a1b1e, 1), 0, belt + 0.095, (zb + back) / 2 - 0.05, 0)); // la carrocería sube 9 cm con su bisel
  // cuadro de relojes delante del conductor, con su visera
  const cz0 = zb - 0.075, cy0 = belt + dt - 0.1;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.15), new THREE.MeshBasicMaterial({ map: dialsTex(), toneMapped: false }));
  face.position.set(sx, cy0, cz0 - 0.002); face.rotation.y = Math.PI; g.add(face);
  g.add(box(0.46, 0.035, 0.12, plast, sx, belt + dt + 0.005, cz0 - 0.04, 0.015));
  const needle = new THREE.MeshBasicMaterial({ color: 0xff5a1e, toneMapped: false });
  for (const [k, dx] of [[0, 0.1125], [1, -0.1125]]) { // agujas: velocímetro a la izquierda, cuentarrevoluciones a la derecha
    const piv = new THREE.Group(); piv.position.set(sx + dx, cy0, cz0 - 0.006); piv.rotation.set(0, Math.PI, 2.2); g.add(piv);
    const n = new THREE.Mesh(new THREE.PlaneGeometry(0.005, 0.055), needle); n.position.y = 0.022; piv.add(n);
    const hub = new THREE.Mesh(new THREE.CircleGeometry(0.008, 12), plast2); hub.position.z = 0.001; piv.add(hub);
    u['needle' + k] = piv;
  }
  // consola central: pantalla, rejillas, mandos del clima; entre los asientos, palanca de cambios y freno de mano
  g.add(box(0.36, 0.3, 0.1, plast2, 0, belt + dt - 0.2, zb - 0.02, 0.02));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.135), new THREE.MeshBasicMaterial({ map: screenTex(), toneMapped: false }));
  scr.position.set(0, belt + dt - 0.14, zb - 0.075); scr.rotation.set(-0.12, Math.PI, 0); g.add(scr);
  for (const x of [-0.13, 0.13]) for (const y of [belt + dt - 0.07]) { g.add(box(0.09, 0.05, 0.02, plast, x, y, zb - 0.072, 0.01)); for (let i = 0; i < 3; i++) g.add(box(0.08, 0.005, 0.01, chrome, x, y - 0.015 + i * 0.015, zb - 0.083, 0)); }
  for (const x of [-0.06, 0, 0.06]) { const k = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.02, 14), chrome); k.rotation.x = Math.PI / 2; k.position.set(x, belt + dt - 0.27, zb - 0.075); g.add(k); }
  for (const x of [0.6 * Math.sign(sx || 1), -0.6 * Math.sign(sx || 1)]) { g.add(box(0.12, 0.05, 0.02, plast2, x, belt + dt - 0.08, zb - 0.06, 0.01)); } // aireadores de los lados
  g.add(box(0.24, 0.09, Math.max(0.3, zb - (sz - 0.45)), plast, 0, belt + 0.13, (zb + sz - 0.45) / 2, 0.03)); // túnel entre los asientos
  g.add(box(0.1, 0.012, 0.1, leather, 0, belt + 0.18, sz + 0.2, 0.01));
  rodC(g, [0, belt + 0.18, sz + 0.2], [0, belt + 0.28, sz + 0.16], 0.01, chrome);
  { const kn = new THREE.Mesh(new THREE.SphereGeometry(0.028, 14, 10), leather); kn.scale.set(1, 1.25, 1); kn.position.set(0, belt + 0.3, sz + 0.155); g.add(kn); }
  { const hb = box(0.045, 0.035, 0.22, leather, 0, belt + 0.19, sz - 0.12, 0.015); hb.rotation.x = 0.2; g.add(hb); }
  // volante de cuero (gira con la dirección: u.wheelMesh), con su columna
  const wz = sz + 0.47, wy = Math.max(belt + dt - 0.22, sy - 0.33), sw = new THREE.Group(); sw.position.set(sx, wy, wz); sw.rotation.x = -0.38; g.add(sw);
  sw.add(new THREE.Mesh(new THREE.TorusGeometry(0.165, 0.02, 10, 36), leather));
  { const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, 0.05, 18), plast); pad.rotation.x = Math.PI / 2; sw.add(pad);
    const logo = new THREE.Mesh(new THREE.CircleGeometry(0.018, 14), chrome); logo.position.z = -0.026; logo.rotation.y = Math.PI; sw.add(logo); }
  for (const a of [Math.PI / 2, -Math.PI / 2, 0]) { const sp = box(0.03, 0.12, 0.02, plast, 0, 0, 0, 0); sp.position.set(-Math.sin(a) * 0.1, -Math.cos(a) * 0.1, 0); sp.rotation.z = a; sw.add(sp); }
  rodC(g, [sx, wy + 0.02, wz + 0.04], [sx, wy + 0.06, zb - 0.06], 0.035, plast);
  // el volante va por debajo de la cara de arriba de la carrocería (el coche es de juguete: la cintura queda alta para los ojos):
  // se pinta siempre por encima, que es donde está de verdad
  { let o = 10; sw.traverse(k => { if (k.isMesh) { k.material = k.material.clone(); k.material.depthTest = false; k.renderOrder = o++; } }); }
  u.wheelMesh = sw;
  // montantes, techo, parasoles y retrovisor
  for (const sd of [-1, 1]) rodC(g, [0.79 * sd, belt + 0.02, fz + 0.02], [0.74 * sd, top - 0.04, rz + 0.02], 0.032, plast2);
  g.add(box(1.5, 0.03, rz - back - 0.1, liner, 0, top - 0.05, (rz + back) / 2, 0.01));
  for (const x of [sx, -sx]) { const v = box(0.4, 0.02, 0.17, liner, x, top - 0.08, rz - 0.12, 0.008); v.rotation.x = 0.12; g.add(v); }
  const mBody = box(0.26, 0.075, 0.03, plast, 0, top - 0.15, rz - 0.07, 0.012); g.add(mBody);
  const mirror = new THREE.Mesh(new THREE.PlaneGeometry(0.235, 0.06), new THREE.MeshStandardMaterial({ color: 0x8c96a0, roughness: 0.15, metalness: 0.9 }));
  mirror.position.set(0, top - 0.15, rz - 0.086); mirror.rotation.y = Math.PI; g.add(mirror); u.mirror = mirror;
  rodC(g, [0, top - 0.05, rz - 0.06], [0, top - 0.115, rz - 0.07], 0.008, plast);
  // puertas por dentro (tapizado, reposabrazos, tirador) y asientos con reposacabezas
  for (const sd of [-1, 1]) {
    g.add(box(0.04, 0.44, 2.6, soft, 0.8 * sd, belt - 0.2, -0.2, 0.01));
    g.add(box(0.06, 0.05, 0.6, plast2, 0.76 * sd, belt + 0.14, sz + 0.05, 0.015));
    g.add(box(0.015, 0.03, 0.1, chrome, 0.775 * sd, belt + 0.16, sz + 0.42, 0.006));
    g.add(box(0.05, 0.05, 2.6, plast, 0.78 * sd, belt + 0.1, -0.2, 0.01)); // moldura bajo la ventanilla
    const x = 0.37 * sd;
    g.add(box(0.5, 0.06, 0.4, seatM, x, belt + 0.12, sz - 0.2, 0.03)); // el asiento asoma por encima de la cintura
    const bk = box(0.5, 0.5, 0.13, seatM, x, belt + 0.34, sz - 0.44, 0.05); bk.rotation.x = -0.2; g.add(bk);
    const hr = box(0.26, 0.17, 0.09, seatM, x, belt + 0.7, sz - 0.53, 0.04); hr.rotation.x = -0.2; g.add(hr);
  }
  // parabrisas: un velo de cristal apenas tintado
  { const ga = new THREE.Vector3(0.77, belt + 0.03, fz + 0.03), gb = new THREE.Vector3(0.72, top - 0.04, rz + 0.03);
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-ga.x, ga.y, ga.z), ga, gb, new THREE.Vector3(-gb.x, gb.y, gb.z)]); geo.setIndex([0, 1, 2, 0, 2, 3]);
    const gl = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x9fc3d6, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide })); gl.renderOrder = 3; g.add(gl); }
  for (const o of g.children) { o.castShadow = false; o.traverse?.(k => { k.castShadow = false; }); }
  u.body.add(g); u.cabin = g; return g;
}
function rodC(g, a, b, r, m) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 8), m); o.position.copy(A).add(B).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); g.add(o); return o;
}
