// (3.2.20, Darío: «si un local lo ponemos como establecimiento, que lo parezca y no parezca una casa; un taller no puede
// parecer una vivienda») frente de negocio pegado a la fachada: planta baja pintada, escaparates, puerta de cristal y
// toldo del color del negocio; el taller lleva un portón metálico y la granja un portalón de madera.
import * as THREE from 'three';
import { translucir } from './translucido.js';
import { localPhoto } from './interiors.js';

const TONE = { ropa: ['#5b3d6e', '#f1e9f2'], bar: ['#7a3b1e', '#efe2c8'], restaurante: ['#6b2a5a', '#efe0d8'], tienda: ['#1f5f8b', '#e4ecf2'], panaderia: ['#a8682a', '#f3e6cc'], carniceria: ['#8b1f2a', '#f1e4e0'], farmacia: ['#1f7a4a', '#e6f1ea'], foto: ['#2a2a40', '#e4e4ea'], armeria: ['#3d4a2a', '#e6e8dc'], pescaderia: ['#1f5a7a', '#e2eef2'], ferreteria: ['#6a4a1a', '#ece4d4'], otro: ['#4a4a4a', '#e8e6e0'], taller: ['#3a4a55', '#c9ccce'], granja: ['#4a6b2a', '#e6dcc4'] };
const cache = new Map();
const tex = (key, w, h, draw, rep) => {
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) { t.wrapS = THREE.RepeatWrapping; } cache.set(key, t); return t;
};
const mat = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
const std = (color, r = 0.8, m = 0) => new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m });
const PO = { polygonOffset: true, polygonOffsetFactor: -1 };

// rayas del toldo
const awningTex = col => tex('aw' + col, 64, 8, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f4efe4' : col; g.fillRect(i * 8, 0, 8, h); } }, true);
// escaparate: cristal oscuro con estantes y luz cálida dentro
const glassTex = col => tex('gl' + col, 128, 96, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3a4a55'); gr.addColorStop(1, '#1c2228'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,214,150,0.35)'; g.fillRect(6, 10, w - 12, h - 20);
  for (const y of [34, 62]) { g.fillStyle = '#5a4630'; g.fillRect(8, y, w - 16, 3); for (let x = 12; x < w - 14; x += 11) { g.fillStyle = ['#c0392b', '#e8c25a', '#2e86c1', '#27ae60', '#e67e22', col][(x + y) % 6]; g.fillRect(x, y - 10, 7, 10); } }
  g.fillStyle = 'rgba(255,255,255,0.18)'; g.beginPath(); g.moveTo(10, h); g.lineTo(40, 0); g.lineTo(58, 0); g.lineTo(28, h); g.fill();
});
// portón metálico (taller)
const shutterTex = () => tex('sh', 64, 128, (g, w, h) => { for (let y = 0; y < h; y += 8) { g.fillStyle = '#9aa2a8'; g.fillRect(0, y, w, 6); g.fillStyle = '#6c757c'; g.fillRect(0, y + 6, w, 2); } });
// portalón de madera (granja)
const barnTex = () => tex('bn', 128, 128, (g, w, h) => { g.fillStyle = '#7a4a26'; g.fillRect(0, 0, w, h); g.strokeStyle = '#4e2e16'; g.lineWidth = 3; for (let x = 0; x <= w; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } g.lineWidth = 7; g.strokeStyle = '#e8dcc0'; g.strokeRect(4, 4, w - 8, h - 8); g.beginPath(); g.moveTo(4, 4); g.lineTo(w - 4, h - 4); g.moveTo(w - 4, 4); g.lineTo(4, h - 4); g.stroke(); });

// door = [x, z, h] (h: hacia fuera), wall = [ax, az, bx, bz] tramo de pared, off = distancia de la puerta a la pared
export function storefront(tipo, door, wall, terrain, off) {
  const [x, z, h] = door, nx = Math.sin(h), nz = Math.cos(h), tx = Math.cos(h), tz = -Math.sin(h), cx = x - nx * off, cz = z - nz * off;
  let L = 2.6, R = 2.6;
  if (wall) { const a = (wall[0] - cx) * tx + (wall[1] - cz) * tz, b = (wall[2] - cx) * tx + (wall[3] - cz) * tz; R = Math.min(2.6, Math.max(a, b) - 0.15); L = Math.min(2.6, -Math.min(a, b) - 0.15); }
  if (L < 0.7 || R < 0.7) { const m = Math.max(0.7, Math.min(L, R)); L = R = m; } // pared rara: centrado en la puerta
  // (3.3.62, reporte de Darío en Benavente) tipo null = local comprado y aún sin negocio: puerta y escaparates vacíos, sin toldo
  const empty = !tipo; if (empty) tipo = 'otro';
  const [dark, light] = TONE[tipo] || TONE.otro, g = new THREE.Group(), W = L + R, mid = (R - L) / 2;
  const add = (geo, m, px, py, pz) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); g.add(o); return o; };
  const frameM = mat('fr', () => std(0x2a2a2a, 0.5, 0.3));
  if (tipo === 'taller') {
    add(new THREE.PlaneGeometry(W, 2.75), mat('zt', () => new THREE.MeshStandardMaterial({ color: 0xb8bcbf, roughness: 0.9, ...PO })), mid, 1.375, 0.02);
    const sw = Math.min(3.4, W - 0.4), sx = Math.max(-L + 0.2 + sw / 2, Math.min(R - 0.2 - sw / 2, 0));
    // (3.2.57, Darío: «que no parezca cerrado, es un negocio y está abierto») persiana subida: se ve el taller por dentro
    add(new THREE.PlaneGeometry(sw, 2.4), mat('shOpen', () => { const t = localPhoto('esc', 'taller'); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.6, ...PO }); }), sx, 1.2, 0.04);
    add(new THREE.BoxGeometry(sw + 0.2, 0.18, 0.12), frameM, sx, 2.49, 0.07); // cajón de la persiana
    for (const k of [-1, 1]) add(new THREE.BoxGeometry(0.08, 2.4, 0.08), frameM, sx + k * (sw / 2 + 0.04), 1.2, 0.05); // guías
    add(new THREE.PlaneGeometry(W, 0.12), mat('ty', () => new THREE.MeshBasicMaterial({ color: 0xe0b020, ...PO })), mid, 2.64, 0.03); // franja amarilla
  } else if (tipo === 'granja') {
    const sw = Math.min(3.0, W - 0.4), sx = Math.max(-L + 0.2 + sw / 2, Math.min(R - 0.2 - sw / 2, 0));
    add(new THREE.PlaneGeometry(sw, 2.5), mat('bn', () => new THREE.MeshStandardMaterial({ map: barnTex(), roughness: 0.85, ...PO })), sx, 1.25, 0.04);
    add(new THREE.BoxGeometry(sw + 0.24, 0.14, 0.14), std(0x4e2e16, 0.9), sx, 2.55, 0.07);
  } else {
    add(new THREE.PlaneGeometry(W, 2.45), mat('z' + tipo, () => new THREE.MeshStandardMaterial({ color: light, roughness: 0.9, ...PO })), mid, 1.225, 0.02); // planta baja pintada
    add(new THREE.PlaneGeometry(W, 0.45), mat('zb' + tipo, () => new THREE.MeshStandardMaterial({ color: dark, roughness: 0.8, ...PO })), mid, 0.225, 0.03); // zócalo
    const glass = mat('gl' + tipo, () => new THREE.MeshStandardMaterial({ map: glassTex(dark), roughness: 0.15, metalness: 0.2, emissive: 0xffffff, emissiveIntensity: 0.12, ...PO }));
    glass.emissiveMap = glass.map;
    // puerta de cristal y escaparates a los lados, si caben
    add(new THREE.PlaneGeometry(0.95, 2.15), glass, 0, 1.075, 0.04); add(new THREE.BoxGeometry(1.07, 0.06, 0.08), frameM, 0, 2.18, 0.05);
    for (const k of [-1, 1]) add(new THREE.BoxGeometry(0.06, 2.15, 0.08), frameM, k * 0.505, 1.075, 0.05);
    // (3.2.50, Darío) escaparates con la foto de lo que vende cada negocio (public/locales/esc_*.jpg, hechas con Magnific)
    const shop = empty ? glass : mat('esc' + tipo, () => { const t = localPhoto('esc', tipo); return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.25, metalness: 0.1, ...PO }); });
    for (const [a, b] of [[-L + 0.2, -0.7], [0.7, R - 0.2]]) if (b - a > 0.6) {
      const w = b - a, c = (a + b) / 2; add(new THREE.PlaneGeometry(w, 1.45), shop, c, 1.25, 0.04);
      add(new THREE.BoxGeometry(w + 0.1, 0.07, 0.09), frameM, c, 2.0, 0.05); add(new THREE.BoxGeometry(w + 0.1, 0.07, 0.12), frameM, c, 0.5, 0.06);
    }
    // toldo inclinado
    if (!empty) { const ag = new THREE.PlaneGeometry(W + 0.1, 0.8), uv = ag.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * Math.max(1, Math.round(W * 0.8)));
    const aw = add(ag, mat('aw' + tipo, () => translucir(new THREE.MeshStandardMaterial({ map: awningTex(dark), roughness: 0.9, side: THREE.DoubleSide }), 'tela')), mid, 2.3, 0.37);
    aw.rotation.x = -1.05; }
    if (tipo === 'farmacia') { const crossM = mat('cr', () => new THREE.MeshBasicMaterial({ color: 0x2ecc71 })); for (const [w, hh] of [[0.5, 0.16], [0.16, 0.5]]) add(new THREE.BoxGeometry(w, hh, 0.1), crossM, Math.min(R - 0.35, 1.6), 2.85, 0.1); }
  }
  const y = Math.max(terrain.height(cx, cz), terrain.height(x, z));
  g.position.set(cx, y, cz); g.rotation.y = h;
  return g;
}
