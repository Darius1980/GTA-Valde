// Marcas de pintura del taller de Otero (pedido de Darío, 1.48): franjas, calavera, llamas, número, estrella o rayo, en el
// color que elijas. Se pegan a la carrocería buscando su superficie con rayos, así valen para turismo, todoterreno,
// tractor y moto sin medir cada modelo a mano.
import * as THREE from 'three';

export const DECOS = [
  { t: 'franja', name: 'Franjas de carreras', icon: '🏁' },
  { t: 'lateral', name: 'Franja lateral', icon: '➖' },
  { t: 'calavera', name: 'Calavera', icon: '💀' },
  { t: 'llamas', name: 'Llamas', icon: '🔥' },
  { t: 'rayo', name: 'Rayo', icon: '⚡' },
  { t: 'estrella', name: 'Estrella', icon: '⭐' },
  { t: 'numero', name: 'Número', icon: '🔢' },
];
export const DECO_COLORS = [['Blanco', 0xf4f4f2], ['Negro', 0x121314], ['Rojo', 0xc8161d], ['Amarillo', 0xf2c230], ['Naranja', 0xe8641a], ['Azul', 0x1d58c4], ['Verde', 0x2e9a46], ['Plata', 0xb9c0cb]];
const css = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0');
const light = (n) => ((n >> 16 & 255) * 0.3 + (n >> 8 & 255) * 0.59 + (n & 255) * 0.11) > 150;

// ---------- texturas (una por marca y color) ----------
const texCache = new Map();
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(key, draw) {
  if (texCache.has(key)) return texCache.get(key);
  const c = draw(), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache.set(key, t); return t;
}
function skull(col) {
  const [c, g] = canvas(256, 256); g.fillStyle = col;
  g.beginPath(); g.ellipse(128, 104, 84, 82, 0, 0, Math.PI * 2); g.fill(); // cráneo
  g.beginPath(); g.roundRect(78, 140, 100, 70, 18); g.fill(); // mandíbula
  g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.ellipse(94, 116, 25, 28, 0.15, 0, Math.PI * 2); g.ellipse(162, 116, 25, 28, -0.15, 0, Math.PI * 2); g.fill(); // ojos
  g.beginPath(); g.moveTo(128, 146); g.lineTo(114, 170); g.lineTo(142, 170); g.closePath(); g.fill(); // nariz
  for (let i = 0; i < 4; i++) g.fillRect(93 + i * 22, 186, 6, 26); // dientes
  g.fillRect(78, 182, 100, 4);
  return c;
}
function star(col) {
  const [c, g] = canvas(256, 256); g.strokeStyle = col; g.lineWidth = 14; g.beginPath(); g.arc(128, 128, 112, 0, Math.PI * 2); g.stroke();
  g.fillStyle = col; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 40 : 96; g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); }
  g.closePath(); g.fill(); return c;
}
function number(col, n) {
  const [c, g] = canvas(256, 256); g.fillStyle = col; g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2); g.fill();
  g.fillStyle = light(parseInt(col.slice(1), 16)) ? '#111' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `900 ${String(n).length > 1 ? 150 : 180}px Valde, system-ui, sans-serif`; g.fillText(String(n), 128, 140); return c;
}
// llamas: nacen a la izquierda (delante del coche) y lamen hacia la derecha (atrás)
function flames(col) {
  // [grosor en la base, largo, altura (0-1), cuánto sube la punta]
  const [c, g] = canvas(512, 192), tongues = [[20, 500, 0.52, 34], [16, 420, 0.33, 26], [17, 450, 0.7, 30], [12, 330, 0.18, 20], [12, 340, 0.84, 18], [14, 280, 0.43, 14], [13, 300, 0.61, 22]];
  const draw = (k, fill) => {
    g.fillStyle = fill;
    for (const [w, L0, y, up] of tongues) {
      const cy = 192 * y, h = w * k, L = L0 * (0.35 + 0.65 * k);
      g.beginPath(); g.moveTo(0, cy - h);
      g.quadraticCurveTo(L * 0.45, cy - h * 0.7, L, cy - up * k); // punta, un poco hacia arriba
      g.quadraticCurveTo(L * 0.55, cy + h * 1.5, 0, cy + h); g.closePath(); g.fill();
    }
  };
  draw(1, col);
  const n = parseInt(col.slice(1), 16), lt = (v) => Math.min(255, v + 90);
  draw(0.45, `rgb(${lt(n >> 16 & 255)},${lt(n >> 8 & 255)},${lt(n & 255)})`); // el centro de la llama más claro
  return c;
}
function bolt(col) {
  const [c, g] = canvas(512, 128); g.fillStyle = col; g.beginPath();
  for (const [x, y] of [[0, 52], [200, 30], [180, 58], [360, 34], [340, 64], [512, 60], [300, 98], [322, 70], [150, 96], [170, 70], [0, 76]]) g.lineTo(x, y);
  g.closePath(); g.fill(); return c;
}
function decoTex(t, color, n) {
  const col = css(color);
  if (t === 'calavera') return tex('s' + col, () => skull(col));
  if (t === 'estrella') return tex('e' + col, () => star(col));
  if (t === 'numero') return tex('n' + col + n, () => number(col, n));
  if (t === 'llamas') return tex('l' + col, () => flames(col));
  if (t === 'rayo') return tex('r' + col, () => bolt(col));
  return null;
}

// ---------- colocación ----------
const ray = new THREE.Raycaster(), V = (x, y, z) => new THREE.Vector3(x, y, z);
function bodyMeshes(body, rider) { const out = []; body.traverse(o => { if (o.isMesh) out.push(o); }); return out.filter(m => { for (let o = m; o && o !== body; o = o.parent) if (o === rider || o.userData.deco) return false; return true; }); }
function hit(meshes, paint, o, d) { ray.set(o, d); ray.far = 20; const h = ray.intersectObjects(meshes, false)[0]; return h && h.object.material === paint ? h : null; }
// cinta pegada a la superficie: muestras a lo largo de z; se corta donde no hay chapa (cristales, huecos)
function ribbon(meshes, paint, mat, samples, maxStep = 0.12) {
  const pos = [], idx = []; let prev = null;
  for (const s of samples) {
    const h = hit(meshes, paint, s.o, s.d);
    if (!h) { prev = null; continue; }
    const p = h.point.clone().addScaledVector(s.d, -0.008), a = p.clone().add(s.a), b = p.clone().sub(s.a);
    if (prev && prev.distanceTo(p) > maxStep) prev = null;
    const i = pos.length / 3; pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
    if (prev) idx.push(i - 2, i - 1, i, i - 1, i + 1, i);
    prev = p;
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.userData.noDent = true; m.receiveShadow = true; return m;
}
// pegatina plana en el punto de la chapa que toca el rayo
function sticker(meshes, paint, map, o, d, w, h, up, flip = false) {
  const hh = hit(meshes, paint, o, d); if (!hh) return null;
  const n = hh.face.normal.clone().transformDirection(hh.object.matrixWorld);
  const g = new THREE.PlaneGeometry(w, h);
  if (flip) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, roughness: 0.35, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  m.position.copy(hh.point).addScaledVector(n, 0.01); if (up) m.up.copy(up); m.lookAt(m.position.clone().add(n));
  m.userData.noDent = true; m.receiveShadow = true; return m;
}

// medidas de cada tipo de vehículo (local, sin escala): dónde van las cintas y las pegatinas
function layout(kind, u) {
  if (kind === 'tractor') return { top: [-0.2, 1.8], tx: 0.14, tw: 0.09, side: { y: 1.2, z: [-0.2, 1.75], h: 0.07 }, door: { y: 1.02, z: 0.8, s: 0.5 }, long: { y: 1.05, z: 0.8, w: 1.7, h: 0.55 }, hood: null };
  if (kind === 'moto') return { top: [-0.05, 0.85], tx: 0.035, tw: 0.035, side: { y: 0.84, z: [-0.03, 0.82], h: 0.04 }, door: { y: 0.8, z: 0.2, s: 0.2 }, long: { y: 0.74, z: 0.45, w: 0.75, h: 0.26 }, hood: null };
  const b = u.cab?.belt ?? 1, suv = u.cab?.suv;
  return { top: [-2.3, 2.3], tx: 0.17, tw: 0.11, side: { y: b - 0.22, z: [-2.2, 2.2], h: 0.09 }, door: { y: (0.45 + b) / 2 + (suv ? 0.04 : 0), z: -0.38, s: 0.5 },
    long: { y: (0.4 + b) / 2, z: 0.15, w: 3.5, h: 0.62 }, hood: { z: suv ? 1.62 : 1.6, s: 0.72 }, back: { x: 0, y: b - 0.13, s: 0.23 } };
}

// pone (o quita, con deco null) las marcas en el vehículo; deco = { t, c, n }
export function applyDeco(root, kind, deco) {
  const u = root.userData, body = u.body; if (!body) return;
  for (const o of [...body.children]) if (o.userData.deco) { body.remove(o); o.traverse(m => { m.geometry?.dispose(); if (m.material && !m.material.map) m.material.dispose(); }); }
  if (!deco || !deco.t) return;
  // las medidas se toman con el vehículo quieto en el origen (sin escala, giro ni inclinación)
  const saved = [root.position.clone(), root.quaternion.clone(), root.scale.clone(), body.rotation.clone()];
  root.position.set(0, 0, 0); root.quaternion.identity(); root.scale.setScalar(1); body.rotation.set(0, 0, 0); root.updateMatrixWorld(true);
  const meshes = bodyMeshes(body, u.rider), paint = u.paint, L = layout(kind, u), grp = new THREE.Group(); grp.userData.deco = true;
  const mat = new THREE.MeshStandardMaterial({ color: deco.c, roughness: 0.35, metalness: 0.15, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const add = (m) => { if (m) grp.add(m); };
  const zs = (a, b, st = 0.04) => { const o = []; for (let z = a; z <= b; z += st) o.push(z); return o; };
  if (deco.t === 'franja') for (const x of [-L.tx, L.tx]) add(ribbon(meshes, paint, mat, zs(L.top[0], L.top[1]).map(z => ({ o: V(x, 6, z), d: V(0, -1, 0), a: V(L.tw / 2, 0, 0) }))));
  if (deco.t === 'lateral') for (const s of [-1, 1]) for (const [dy, hh] of [[0, L.side.h], [-L.side.h * 1.6, L.side.h * 0.35]])
    add(ribbon(meshes, paint, mat, zs(L.side.z[0], L.side.z[1]).map(z => ({ o: V(4 * s, L.side.y + dy, z), d: V(-s, 0, 0), a: V(0, hh / 2, 0) })), 0.2));
  const map = decoTex(deco.t, deco.c, deco.n || 7);
  if (map && (deco.t === 'llamas' || deco.t === 'rayo')) { // a lo largo del costado, de delante hacia atrás
    const { y, z, w, h } = L.long, hk = deco.t === 'rayo' ? 0.55 : 1;
    for (const s of [-1, 1]) add(sticker(meshes, paint, map, V(4 * s, y, z), V(-s, 0, 0), w, h * hk, null, s < 0));
  } else if (map) {
    const { y, z, s: sz } = L.door;
    for (const s of [-1, 1]) add(sticker(meshes, paint, map, V(4 * s, y, z), V(-s, 0, 0), sz, sz, null));
    if (L.hood) add(sticker(meshes, paint, map, V(0, 6, L.hood.z), V(0, -1, 0), L.hood.s, L.hood.s, V(0, 0, 1)));
    if (L.back) add(sticker(meshes, paint, map, V(L.back.x, L.back.y, -6), V(0, 0, 1), L.back.s, L.back.s, null)); // detrás, que es lo que se ve al conducir
  }
  body.add(grp);
  [root.position, root.quaternion, root.scale].forEach((v, i) => v.copy(saved[i])); body.rotation.copy(saved[3]); root.updateMatrixWorld(true);
}
