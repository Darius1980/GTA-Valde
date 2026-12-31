// Tu granja (pedido de Darío, 1.47): fincas en venta junto a los pueblos, semillas en la tienda agrícola de Valde,
// siembra y cosecha con el tractor, y la cooperativa de Rionegro del Puente que compra el grano.
// El cultivo crece con el tiempo de verdad (se guarda la hora de siembra), aunque cierres el juego.
import * as THREE from 'three';
import { translucir } from './translucido.js';
import { textTex } from './models.js';
import { beam } from './missions.js';
import { CULTIVOS } from './campos.js';
import { BoxGrid, bbox } from './spatial.js';
import { act } from './actividad.js';
import { apero } from './aperos.js';
import { PRODUCTOS, COMPRAN, precio } from './caza.js';
import { finca, decode } from './parcelas.js';
import { TREE_SP, TREE_FADE, treeParts } from './world.js';

const KEY = 'valde.granja';
// semilla €/ha, minutos hasta madurar, kg/ha, €/kg
export const SEMILLAS = {
  trigo: { precio: 120, min: 40, kg: 2800, eur: 0.25 },
  centeno: { precio: 80, min: 45, kg: 2400, eur: 0.24 },
  cebada: { precio: 100, min: 35, kg: 3000, eur: 0.21 },
  patata: { precio: 300, min: 55, kg: 6000, eur: 0.18 },
  alfalfa: { precio: 60, min: 25, kg: 4000, eur: 0.12 },
};
// (1.48, Darío) maquinaria y aperos de Agro Valde
export const MAQUINAS = [
  { id: 'tractor', name: 'Tractor', icon: '🚜', precio: 300, desc: 'Te lo dejan en la puerta. Hace falta para todas las labores' },
  { id: 'motosierra', name: 'Motosierra', icon: '🪚', precio: 120, desc: 'A pie: tala uno a uno los árboles de tus parcelas (dan leña)' },
  { id: 'pala', name: 'Pala forestal', icon: '🪓', precio: 350, desc: 'Se engancha delante del tractor: tala y quita los árboles que invaden tu finca' },
  { id: 'arado', name: 'Arado de vertedera', icon: '⛏️', precio: 250, desc: 'Ara la finca antes de sembrar: +25 % de cosecha' },
  { id: 'sembradora', name: 'Sembradora', icon: '🌱', precio: 400, desc: 'Para sembrar con el tractor' },
  { id: 'pulverizador', name: 'Pulverizador', icon: '💧', precio: 450, desc: 'Fumiga lo sembrado mientras crece: +15 % de cosecha' },
  { id: 'plantadora', name: 'Plantadora de árboles', icon: '🌳', precio: 500, desc: 'Planta en filas los plantones que compres (cooperativas y aquí): para repoblar hectáreas' },
  { id: 'cosechadora', name: 'Cabezal de cosecha', icon: '🌾', precio: 900, desc: 'Se engancha al tractor para segar y recoger el grano' },
  { id: 'dron', name: 'Dron agrícola', icon: '🛸', precio: 1200, desc: 'Fumiga campos cercanos (encargos aquí, en Agro Valde). Se saca con B o 🛸' },
];
const APERO = { plantar: 'plantadora', limpiar: 'pala', arar: 'arado', siembra: 'sembradora', fumigar: 'pulverizador', cosecha: 'cosechadora' };
const LABOR = { limpiar: ['🪓 Limpieza', 'limpiar'], arar: ['⛏️ Arado', 'arar'], siembra: ['🌱 Siembra', 'sembrar'], fumigar: ['💧 Fumigado', 'fumigar'], cosecha: ['🌾 Cosecha', 'cosechar'], plantar: ['🌳 Plantación', 'plantar árboles en filas'] };
// base: forma de árbol del mapa que usa (TREE_SP de world.js) · tono: color de la hoja [h, s, l] de los frutales
// (3.3.52, Darío) plantones para repoblar: se compran en las cooperativas y en Agro Valde y se plantan en tus fincas,
// uno a uno a pie (el dibujo que quieras) o en filas con la plantadora. Crecen con el tiempo de verdad; ya grandes se talan para leña.
export const ARBOLES = {
  pino: { name: 'Pino', icon: '🌲', precio: 2, min: 60, h: 9, crown: 'cono', hoja: 0x2c5527, base: 'pino' },
  encina: { name: 'Encina', icon: '🌳', precio: 3, min: 120, h: 6, crown: 'bola', hoja: 0x4a5f2c, base: 'encina' },
  roble: { name: 'Roble', icon: '🌳', precio: 3, min: 100, h: 9, crown: 'bola', hoja: 0x557a2e, base: 'roble' },
  chopo: { name: 'Chopo', icon: '🌿', precio: 2.5, min: 40, h: 14, crown: 'alto', hoja: 0x6f9e3c, base: 'chopo' },
  castano: { name: 'Castaño', icon: '🌰', precio: 4, min: 90, h: 10, crown: 'bola', hoja: 0x3f6e28, fruto: 'castana', base: 'castano' },
  // (3.3.67, Darío) frutales: además de leña dan fruta, de la normal y de cáscara dura, que se recoge a pie y se vende
  manzano: { name: 'Manzano', icon: '🍎', precio: 6, min: 70, h: 5, crown: 'bola', hoja: 0x4f7d2f, fruto: 'manzana', base: 'encina', tono: [0.23, 0.42, 0.44] },
  peral: { name: 'Peral', icon: '🍐', precio: 6, min: 70, h: 6.5, crown: 'bola', hoja: 0x46702c, fruto: 'pera', base: 'fresno', tono: [0.22, 0.38, 0.42] },
  cerezo: { name: 'Cerezo', icon: '🍒', precio: 7, min: 80, h: 7, crown: 'bola', hoja: 0x3f6b2a, fruto: 'cereza', base: 'roble', tono: [0.24, 0.36, 0.4] },
  ciruelo: { name: 'Ciruelo', icon: '🫐', precio: 5, min: 60, h: 5, crown: 'bola', hoja: 0x4c6e2d, fruto: 'ciruela', base: 'encina', tono: [0.22, 0.34, 0.38] },
  nogal: { name: 'Nogal', icon: '🌳', precio: 8, min: 110, h: 11, crown: 'bola', hoja: 0x52782f, fruto: 'nuez', base: 'castano', tono: [0.2, 0.4, 0.45] },
  almendro: { name: 'Almendro', icon: '🌸', precio: 5, min: 80, h: 5, crown: 'bola', hoja: 0x6a8a3c, fruto: 'almendra', base: 'roble', tono: [0.21, 0.28, 0.48] },
  avellano: { name: 'Avellano', icon: '🌰', precio: 4, min: 50, h: 4, crown: 'bola', hoja: 0x5a7f33, fruto: 'avellana', base: 'encina', tono: [0.24, 0.44, 0.44] },
};
// la fruta de cada frutal: kg por árbol adulto y cosecha, €/kg en la cooperativa, cada cuántos minutos vuelve a dar,
// su temporada de verdad (mes, día; fuera de ella da mucha menos) y el color con que se ve en la copa
export const FRUTOS = {
  manzana: { name: 'Manzanas', icon: '🍎', kg: 60, eur: 0.45, cada: 30, temp: [[8, 15], [11, 15]], color: 0xc62a24, r: 0.15, n: 22 },
  pera: { name: 'Peras', icon: '🍐', kg: 50, eur: 0.55, cada: 30, temp: [[7, 15], [10, 15]], color: 0xc2c447, r: 0.15, n: 18 },
  cereza: { name: 'Cerezas', icon: '🍒', kg: 20, eur: 2.2, cada: 35, temp: [[5, 15], [7, 15]], color: 0x9b0d1c, r: 0.08, n: 26 },
  ciruela: { name: 'Ciruelas', icon: '🫐', kg: 35, eur: 0.9, cada: 30, temp: [[7, 1], [9, 15]], color: 0x5a2a6e, r: 0.1, n: 18 },
  nuez: { name: 'Nueces', icon: '🥜', kg: 25, eur: 2.5, cada: 45, temp: [[9, 15], [11, 15]], color: 0x6f8f36, r: 0.13, n: 18, dura: true },
  almendra: { name: 'Almendras', icon: '🥜', kg: 8, eur: 4.5, cada: 40, temp: [[8, 1], [9, 30]], color: 0x9fb064, r: 0.09, n: 20, dura: true },
  avellana: { name: 'Avellanas', icon: '🌰', kg: 4, eur: 3, cada: 35, temp: [[8, 15], [10, 15]], color: 0x9a7a3c, r: 0.08, n: 18, dura: true },
  castana: { name: 'Castañas', icon: '🌰', kg: 40, eur: 2, cada: 45, temp: [[10, 1], [12, 15]], color: 0xb9b347, r: 0.16, n: 20, dura: true }, // el erizo, verde amarillento
};
const FUERA = 0.4, CUADRILLA = 0.12; // fuera de temporada da el 40 %; recoger toda la finca de una vez: la cuadrilla se lleva el 12 %
const md = (d) => (d.getMonth() + 1) * 100 + d.getDate();
export const enTemporada = (k, d = new Date()) => { const [[m0, d0], [m1, d1]] = FRUTOS[k].temp, x = md(d); return x >= m0 * 100 + d0 && x <= m1 * 100 + d1; };
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const tempTxt = (k) => { const [[m0, d0], [m1, d1]] = FRUTOS[k].temp; return `del ${d0} de ${MESES[m0 - 1]} al ${d1} de ${MESES[m1 - 1]}`; };
const SP = Object.keys(ARBOLES), MARCOS = [4, 6, 8], PACKS = [10, 50, 250], PLANT_MIN = 2.5;
const CELL = 4, SWATH = 3.6, DONE = 0.9;
// (3.3.47) tractor con GPS: pasadas a 6 m (la labor cubre 7,2), a 5 m/s (18 km/h); talar, a menos de 5 m del árbol
const ROW_W = 6, VGPS = 5, TALA = 5, NEAR = 15;
// (3.3.51, Darío) leña de los árboles talados: kg por árbol según su tamaño, y lo que pagan por ella
const LENA_KG = 450, LENA_EUR = 0.06;
// (3.3.64, Darío) cualquier parcela de alrededor de los pueblos se compra: €/ha de campo de cultivo y de monte o prado, y lo que vale cada árbol
const HA_CAMPO = 1800, HA_MONTE = 1100, EUR_ARBOL = 6, MONTE = 1 / 900; // más de un árbol por cada 900 m²: es monte, hay que limpiarla para sembrar
// (3.3.51, Darío) más cooperativas por la comarca, además de la del Tera en Rionegro
const COOPS = ['Mombuey', 'Puebla de Sanabria', 'Alcañices', 'Ferreras de Abajo', 'Tábara', 'Camarzana de Tera', 'Santibáñez de Vidriales', 'Carbajales de Alba', 'Benavente', 'Zamora'];
// y comercios del pueblo que compran parte de lo tuyo (más caro que la cooperativa, pero poca cantidad: kg por visita, y luego un rato sin comprar)
export const COMPRAN_GRANJA = {
  panaderia: { trigo: 1.25, centeno: 1.25, lena: 1.1, max: 800 },
  restaurante: { patata: 1.3, lena: 1.15, max: 500 },
  tienda: { patata: 1.15, cebada: 1.05, lena: 1.1, max: 600 },
  bar: { lena: 1.1, max: 400 },
  carniceria: { alfalfa: 1.1, cebada: 1.1, max: 700 },
};
// (3.3.67) y la fruta: las tiendas y fruterías toda, los restaurantes y bares la de temporada, las panaderías la de cáscara para los dulces
Object.assign(COMPRAN_GRANJA.tienda, { manzana: 1.3, pera: 1.3, cereza: 1.3, ciruela: 1.3, castana: 1.2, nuez: 1.2, almendra: 1.2, avellana: 1.2 });
Object.assign(COMPRAN_GRANJA.restaurante, { manzana: 1.2, cereza: 1.25, castana: 1.3, nuez: 1.15 });
Object.assign(COMPRAN_GRANJA.panaderia, { almendra: 1.35, nuez: 1.3, avellana: 1.3, manzana: 1.15 });
Object.assign(COMPRAN_GRANJA.bar, { castana: 1.2, nuez: 1.1, almendra: 1.1 });
const LENA_NAME = 'Leña';
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const tkey = (x, z) => Math.round(x * 10) + ',' + Math.round(z * 10);
// distancia de (x, z) a la linde
const toEdge = (x, z, p) => { let d = Infinity; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [ax, az] = p[j], [bx, bz] = p[i], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)); d = Math.min(d, Math.hypot(ax + dx * t - x, az + dz * t - z)); } return d; };
const inPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const xi = p[i][0], zi = p[i][1], xj = p[j][0], zj = p[j][1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const kgs = (v) => Math.round(v).toLocaleString('es-ES') + ' kg';
const eur = (v) => Math.round(v).toLocaleString('es-ES') + ' €';
const ha = (a) => (a / 10000).toFixed(2).replace('.', ',') + ' ha';
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// sitio junto a una carretera principal cerca de (cx, cz), sin casas encima
export function siteNear(cx, cz, roads, houses, avoid = [], maxD = 700) {
  const MAIN = ['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'trunk'];
  const freeAt = (x, z) => !houses.some(c => Math.abs(c[0] - x) < 15 && Math.abs(c[1] - z) < 15) && !avoid.some(a => Math.hypot(a[0] - x, a[1] - z) < 60);
  let best = null, bd = Infinity;
  for (const r of roads) if (MAIN.includes(r.k) && !r.bridge) for (let i = 0; i < r.p.length - 1; i++) {
    const p = r.p[i], q = r.p[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 14) continue;
    const d = Math.hypot(p[0] - cx, p[1] - cz); if (d < 60 || d > maxD || d >= bd) continue;
    const dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L, off = (r.w || 6) / 2 + 9;
    for (const side of [1, -1]) {
      const x = p[0] + dx * 7 - dz * off * side, z = p[1] + dz * 7 + dx * off * side;
      if (freeAt(x, z)) { bd = d; best = { x, z, h: Math.atan2(dz * side, -dx * side) }; break; }
    }
  }
  return best;
}

// nave agrícola con letrero, abierta por delante (+z local, hacia la carretera)
function nave(scene, world, site, label, bg, fg, silo) {
  const T = world.terrain, g = new THREE.Group(), y = T.height(site.x, site.z);
  g.position.set(site.x, y, site.z); g.rotation.y = site.h;
  const wall = new THREE.MeshStandardMaterial({ color: 0xcfc6b2, roughness: 0.9 }), roof = new THREE.MeshStandardMaterial({ color: 0x7b8a6a, roughness: 0.6, metalness: 0.4 }), dark = new THREE.MeshStandardMaterial({ color: 0x5b5146, roughness: 0.95 });
  const box = (w, h, d, m, x, yy, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, yy, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  let low = 0; const W = (lx, lz) => [site.x + Math.cos(site.h) * lx + Math.sin(site.h) * lz, site.z - Math.sin(site.h) * lx + Math.cos(site.h) * lz];
  for (let lx = -7; lx <= 7; lx += 3.5) for (let lz = -5; lz <= 5; lz += 2.5) low = Math.min(low, T.height(...W(lx, lz)) - y);
  box(0.35, 6 - low, 11, wall, -7, (6 + low) / 2, 0); box(0.35, 6 - low, 11, wall, 7, (6 + low) / 2, 0); box(14.3, 6 - low, 0.35, wall, 0, (6 + low) / 2, -5.5);
  box(15, 0.3, 12, roof, 0, 6.15, 0.2);
  box(4, 1.2, 1.4, dark, -3.5, 0.6, -4.3); box(4, 1.2, 1.4, dark, 2.5, 0.6, -4.3); // sacos, palés
  const s = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.3), new THREE.MeshStandardMaterial({ map: textTex(label, bg, fg, 1024, 148), roughness: 0.6 }));
  s.position.set(0, 5.2, 5.75); g.add(s);
  if (silo) { const sm = new THREE.MeshStandardMaterial({ color: 0xb8bcc0, roughness: 0.4, metalness: 0.6 });
    for (const sx of [-10.5, -15]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(2, 2, 11, 18), sm); c.position.set(sx, 5.5 + low, -2); c.castShadow = true; g.add(c);
      const k = new THREE.Mesh(new THREE.ConeGeometry(2.1, 1.6, 18), sm); k.position.set(sx, 11.8 + low, -2); g.add(k); } }
  scene.add(g);
  const C = world.colliders;
  for (const [a, b] of [[[-7, -5.5], [-7, 5.5]], [[7, -5.5], [7, 5.5]], [[-7, -5.5], [7, -5.5]]]) C?.addSegment(...W(...a), ...W(...b), 'wall');
  if (silo) for (const sx of [-10.5, -15]) { const [x, z] = W(sx, -2); C?.addSegment(x - 1.6, z, x + 1.6, z, 'wall'); C?.addSegment(x, z - 1.6, x, z + 1.6, 'wall'); }
  const spot = W(0, 2); const m = beam(0xd9a640); m.scale.set(1.6, 0.12, 1.6); m.position.set(spot[0], T.height(...spot), spot[1]); m.visible = true; scene.add(m);
  return { spot, beam: m };
}

export class Granja {
  constructor({ scene, world, campos, roads, houses, villages, villageName, saved, toast, sound, wallet, center, spawnVehicle, fumiga, plano, trees, outer, parcelas }) {
    const places = outer?.places || villages; // (3.3.51) también las ciudades, para las cooperativas
    Object.assign(this, { scene, world, campos, toast, sound, wallet, villageName, spawnVehicle, fumiga, trees, outer, parcelas });
    this.auto = null; this.route = null; this.falling = [];
    this.state = { own: {}, seeds: {}, grano: {}, aperos: {}, madera: 0, plantones: {}, fruta: {} };
    try { const s = saved || JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.own) this.state = { own: s.own, seeds: s.seeds || {}, grano: s.grano || {}, aperos: s.aperos || {}, madera: s.madera || 0, plantones: s.plantones || {}, fruta: s.fruta || {} }; } catch (_) {}
    this.bosques = new Map(); this.marco = 6; this.plantSp = null; this.shared = new Map(); this.mundo = null;
    this.offers = [];
    this.offer = null; this.hint = ''; this.work = null; this.cells = new Map();
    // fincas en venta: unas pocas cerca de cada pueblo, junto a un camino o carretera
    const R = this.R = roads.filter(r => r.k !== 'path' && r.k !== 'footway');
    const byV = new Map();
    for (const f of campos.list) {
      if (f.a < 2500 || f.a > 30000 || f.crop === 'patata' || f.noFarm) continue;
      let vi = -1, vd = 1700; for (let k = 0; k < villages.length; k++) { const d = Math.hypot(villages[k].c[0] - f.c[0], villages[k].c[1] - f.c[1]); if (d < vd) { vd = d; vi = k; } }
      if (vi < 0 || vd < 200) continue; (byV.get(vi) || byV.set(vi, []).get(vi)).push(f);
    }
    this.sale = [];
    for (const [vi, fs] of byV) {
      const r = rng(hash(villages[vi].name)); fs.sort((a, b) => hash(a.id) - hash(b.id));
      let n = 0;
      for (const f of fs) {
        if (n >= (vi === 0 ? 5 : 3)) break; if (r() < 0.3) continue;
        const gate = this.#gate(f, R); if (!gate) continue;
        f.name = villages[vi].name; f.price = Math.round((f.a / 10000 * 1800 + 350) / 50) * 50; f.gate = gate; this.sale.push(f); n++;
      }
    }
    // (3.3.64) las parcelas compradas que no eran campos (montes, prados…): su forma va en la partida
    for (const id in this.state.own) { const o = this.state.own[id]; if (o.p && !campos.list.some(q => q.id === id)) campos.add(finca(id, o.a, decode(o.p))); }
    for (const id in this.state.own) { const f = campos.list.find(o => o.id === id); if (f && !this.sale.includes(f)) { f.gate = this.#gate(f, R) || [f.c[0], f.c[1], 0]; f.name = villageName(f.c[0], f.c[1]); f.price = 0; this.sale.push(f); } }
    this.roadGrid = null; // (solo para buscar las puertas)
    for (const f of this.sale) this.#sign(f);
    campos.override = (f) => this.#look(f);
    // tienda agrícola en Valde y cooperativa en Rionegro del Puente
    const rion = villages.find(v => v.name === 'Rionegro del Puente') || villages[1];
    // (1.73, Darío) se pueden poner en el plano como negocio de tipo «agro» o «cooperativa»: la nave va donde se marcó, con la puerta hacia el camino más cercano
    const marked = (tipo) => { const sx = plano?.sitios?.[tipo], n = Array.isArray(sx) ? { xy: sx } : (plano?.negocios || []).find(q => q.tipo === tipo && Array.isArray(q.xy)); if (!n) return null; if (Array.isArray(sx) && typeof sx[2] === 'number') return { x: sx[0], z: sx[1], h: sx[2] }; // (3.1.18) o movida (y girada, 3.1.19) en el plano
      const [x, z] = n.xy; let best = null, bd = Infinity;
      for (const r of roads) { if (Math.abs(r.p[0][0] - x) > 3000 || Math.abs(r.p[0][1] - z) > 3000) continue;
        for (let i = 0; i < r.p.length - 1; i++) { const a = r.p[i], b = r.p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
          const d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z); if (d < bd) { bd = d; best = [a[0] + dx * t, a[1] + dz * t]; } } }
      if (!best || bd < 0.5) return { x, z, h: 0 };
      const h = Math.atan2(best[0] - x, best[1] - z), back = Math.max(0, 10 - bd); // que la nave no pise el camino
      return { x: x - Math.sin(h) * back, z: z - Math.cos(h) * back, h };
    };
    const s1 = marked('agro') || siteNear(center[0], center[1], roads, houses), s2 = marked('cooperativa') || (rion && siteNear(rion.c[0], rion.c[1], roads, houses));
    this.shop = s1 && { ...nave(scene, world, s1, '🌱 AGRO VALDE · SEMILLAS', '#2f5d22', '#f3e7b0', false), site: s1 };
    this.coop = s2 && { ...nave(scene, world, s2, '🌾 COOPERATIVA DEL TERA', '#7a4a12', '#fff3d0', true), site: s2, name: 'Cooperativa del Tera' };
    this.coops = this.coop ? [this.coop] : [];
    const used = [s1, s2].filter(Boolean).map(q => [q.x, q.z]);
    for (const n of COOPS) { const v = places.find(q => q.name === n); if (!v) continue;
      const st = siteNear(v.c[0], v.c[1], roads, houses, used, 900); if (!st) continue; used.push([st.x, st.z]);
      const short = n.replace(/ de (Sanabria|Tera|Vidriales|Alba|Abajo)$/, '');
      this.coops.push({ ...nave(scene, world, st, `🌾 COOPERATIVA ${short.toUpperCase()}`, '#7a4a12', '#fff3d0', true), site: st, name: `Cooperativa de ${n}` }); }
    this.sold = new Map(); // (3.3.51) lo que ya ha comprado cada comercio en este rato
    this.t = 0;
    // (3.3.47) lo ya talado en tus fincas no vuelve a salir
    if (outer) outer.treeGone = (x, z) => this.treeGone(x, z);
    for (const id in this.state.own) { const o = this.state.own[id]; if (!o.limpia && !o.talados?.length) continue; const f = campos.list.find(q => q.id === id); if (f) for (const t of this.#treesOf(f, true)) if (t.i !== -2 && this.treeGone(t.x, t.z)) this.#hideTree(t); }
    for (const id in this.state.own) if (this.state.own[id].arb?.length) { const f = campos.list.find(q => q.id === id); if (f) this.#forest(f); }
  }
  // ---------- (3.3.47, Darío) árboles que invaden tu finca: se talan con la pala forestal ----------
  treeGone(x, z) {
    const f = this.campos.at(x, z), o = f && this.#rec(f); if (!o) return false;
    return !!(o.limpia || o.talados?.includes(tkey(x, z)));
  }
  // árboles dentro de la finca (los del pueblo y las encinas de fuera); sin los ya talados, salvo all
  #treesOf(f, all = false) {
    const out = [], T = this.trees, inF = (x, z) => x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1 && inPoly(x, z, f.p);
    if (T) for (let i = 0; i < T.list.length; i++) { const [x, z, sc] = T.list[i]; if (inF(x, z) && (all || !T.gone[i])) out.push({ x, z, sc: sc || 1, i }); }
    for (const [x, z, sc] of this.outer?.treesIn(f.x0, f.z0, f.x1, f.z1) || []) if (inF(x, z) && (all || !this.treeGone(x, z))) out.push({ x, z, sc: sc || 1, i: -1 });
    for (const a of this.#rec(f)?.arb || []) if (this.#arbStage(a) >= 1) out.push({ x: a[0], z: a[1], sc: ARBOLES[SP[a[2]]].h / 12, i: -2, a, f }); // los que plantaste, ya grandes
    return out;
  }
  #hideTree(t) { if (t.i === -2) { const o = this.state.own[t.f.id]; if (o?.arb) { o.arb = o.arb.filter(a => a !== t.a); this.#forest(t.f); } return; } if (t.i >= 0) this.trees.hide(t.i, this.world.colliders); else this.outer?.fell(t.x, t.z); }
  #fell(w, t, from) {
    const o = this.state.own[w.f.id]; if (t.i !== -2) (o.talados = o.talados || []).push(tkey(t.x, t.z)); this.#hideTree(t);
    const kg = Math.round(LENA_KG * Math.max(0.5, Math.min(2, t.sc)) ** 2); this.state.madera = (this.state.madera || 0) + kg; w.kg = (w.kg || 0) + kg;
    // cae hacia el lado contrario al tractor y luego se lo lleva (se hunde)
    const g = new THREE.Group(), y = this.world.terrain.height(t.x, t.z), s = t.sc;
    const bark = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 }), leaf = translucir(new THREE.MeshStandardMaterial({ color: 0x4f6b2e, roughness: 1, flatShading: true }), 'copa');
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.26 * s, 3.2 * s, 7), bark); tr.position.y = 1.6 * s; tr.castShadow = true; g.add(tr);
    const cr = new THREE.Mesh(new THREE.IcosahedronGeometry(1.9 * s, 1), leaf); cr.position.y = 3.9 * s; cr.scale.y = 0.75; cr.castShadow = true; g.add(cr);
    g.position.set(t.x, y, t.z); g.rotation.order = 'YXZ'; g.rotation.y = Math.atan2(t.x - from.x, t.z - from.z); this.scene.add(g);
    this.falling.push({ g, t: 0, y }); this.sound?.('tala');
  }
  #fallStep(dt) {
    for (const a of this.falling) { a.t += dt;
      a.g.rotation.x = Math.min(Math.PI / 2 - 0.08, (a.t / 1.4) ** 2 * (Math.PI / 2));
      if (a.t > 2.4) a.g.position.y = a.y - (a.t - 2.4) * 1.6; }
    for (const a of this.falling.filter(q => q.t > 5)) { this.scene.remove(a.g); a.g.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); }); }
    this.falling = this.falling.filter(q => q.t <= 5);
  }
  // ---------- (3.3.52, Darío) árboles que plantas tú: repoblar tus fincas ----------
  #arbStage(a) { return Math.max(0, Math.min(1, (Date.now() - a[3]) / (ARBOLES[SP[a[2]]].min * 60000))); }
  // ---------- (3.3.67, Darío) la fruta de los frutales: madura cada rato desde que el árbol es grande o desde que la recogiste (a[4]) ----------
  #fruitAt(a) { const S = ARBOLES[SP[a[2]]]; if (!S.fruto) return Infinity; return Math.max(a[3] + S.min * 60000, a[4] || 0) + FRUTOS[S.fruto].cada * 60000; } // cuándo está madura (ms)
  #ripe(a) { return this.#fruitAt(a) <= Date.now(); }
  #fruitKg(a) { const k = ARBOLES[SP[a[2]]].fruto; return FRUTOS[k].kg * (enTemporada(k) ? 1 : FUERA); }
  // los frutales de tu finca con la fruta madura
  #ripeIn(f) { return (this.#rec(f)?.arb || []).filter(a => this.#ripe(a)); }
  #fruitNear(f, pos) { let best = null, bd = 4; for (const a of this.#ripeIn(f)) { const d = Math.hypot(a[0] - pos.x, a[1] - pos.z); if (d < bd) { bd = d; best = a; } } return best; }
  // recoger la fruta de unos árboles: al almacén; con cuadrilla (toda la finca de una vez) se lleva su parte
  #pick(f, L, cuadrilla) {
    if (!L.length) return; const got = {}, now = Date.now();
    for (const a of L) { const k = ARBOLES[SP[a[2]]].fruto; got[k] = (got[k] || 0) + this.#fruitKg(a) * (cuadrilla ? 1 - CUADRILLA : 1); a[4] = now; }
    for (const k in got) { got[k] = Math.round(got[k] * 10) / 10; this.state.fruta[k] = Math.round(((this.state.fruta[k] || 0) + got[k]) * 10) / 10; }
    this.save(); this.#forest(f); this.sound?.('ok');
    const ks = Object.keys(got), txt = ks.map(k => `${FRUTOS[k].icon} ${kgs(got[k])} de ${FRUTOS[k].name.toLowerCase()}`).join(', '), fuera = ks.filter(k => !enTemporada(k));
    const next = Math.min(...L.map(a => FRUTOS[ARBOLES[SP[a[2]]].fruto].cada));
    this.toast(L.length > 1 ? `🧺 Fruta recogida de ${L.length} árboles` : `${FRUTOS[ks[0]].icon} ¡${FRUTOS[ks[0]].name} recogidas!`,
      `${txt} a tu almacén${cuadrilla ? ` (la cuadrilla se ha llevado el ${Math.round(CUADRILLA * 100)} %)` : ''}. Volverán a madurar en unos ${next} min${fuera.length ? `. Fuera de temporada dan poco: ${fuera.map(k => `${FRUTOS[k].name.toLowerCase()} ${tempTxt(k)}`).join('; ')}` : ''}. Véndela en tiendas, fruterías, restaurantes, panaderías, Agro Valde o las cooperativas`);
    act('trabajo', `recoger fruta (${txt})`);
  }
  // (3.3.90, Darío: «que no sean tan planos, del mismo estilo que los árboles estándar pero con sus frutos») los plantados
  // usan los modelos de los árboles del mapa (world.js Trees): de cerca, tronco con ramas, núcleo y tarjetas de hojas;
  // más lejos, la copa sencilla. Cada especie toma la forma de una del mapa (BASE) y su propio tono de hoja.
  #arbGeo() {
    if (this.arbGeo) return this.arbGeo;
    const tubo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); tubo.translate(0, 0.5, 0);
    const trunk = new THREE.CylinderGeometry(0.12, 0.2, 2, 6); trunk.translate(0, 1, 0); // el de los árboles lejanos del mapa
    return this.arbGeo = { tubo, trunk, fruit: new THREE.IcosahedronGeometry(1, 1), fruitM: {},
      tubeM: translucir(new THREE.MeshStandardMaterial({ color: 0xcfd8b0, roughness: 0.7, side: THREE.DoubleSide }), 'tela') };
  }
  // tronco y copa (matrices) y color del árbol plantado a, del tamaño que tenga ahora
  #arbParts(a, y) {
    const S = ARBOLES[SP[a[2]]], B = TREE_SP[S.base], st = this.#arbStage(a), H = S.h * (0.05 + 0.95 * st ** 0.8), sc = H / (B.y + 0.9 * B.c[1]);
    const [mt, mc, col, fam] = treeParts(a[0], y, a[1], sc, S.base);
    if (S.tono) { const f = (hash(tkey(a[0], a[1])) % 1000) / 1000; col.setHSL(S.tono[0] + (f - 0.5) * 0.02, S.tono[1], S.tono[2] + (f - 0.5) * 0.05); }
    return { mt, mc, col, fam, st, H, sc };
  }
  // ¿de cerca (modelo detallado) o de lejos? como los árboles del mapa
  #arbLod(f) { const P = this.lastP; if (!P) return 'hi'; const Z = TREE_FADE.value.z, R = Z > 0 ? Z : this.trees?.hiR ?? (this.trees?.lite ? 60 : 170), dx = Math.max(f.x0 - P.x, 0, P.x - f.x1), dz = Math.max(f.z0 - P.z, 0, P.z - f.z1); return Math.hypot(dx, dz) < R + 10 ? 'hi' : 'mid'; }
  // los árboles plantados de una finca (instanciados, por forma de copa), su fruta madura y el tubo protector de los pequeños
  #forest(f) {
    const o = this.#rec(f), prev = this.bosques.get(f.id), C = this.world.colliders, TR = this.trees;
    if (prev) { this.scene.remove(prev.g); prev.g.traverse(m => m.isInstancedMesh && m.dispose()); for (const [x, z] of prev.cols) C?.removeNear(x, z, 0.6, 'plantado'); this.bosques.delete(f.id); }
    const A = o?.arb; if (!A?.length || !TR) return;
    const G = this.#arbGeo(), g = new THREE.Group(), cols = [], T = this.world.terrain, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const lod = this.#arbLod(f), hi = lod === 'hi', P = A.map(a => this.#arbParts(a, T.height(a[0], a[1]))); let growing = false;
    const fams = [0, 1, 2].map(k => P.map((p, i) => i).filter(i => P[i].fam === k));
    const add = (geo, mat, list, which, color, depth) => { if (!list.length) return; const m = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((i, k) => { m.setMatrixAt(k, P[i][which]); if (color) m.setColorAt(k, color(P[i])); });
      m.castShadow = true; m.receiveShadow = which === 'mt' || !!depth; if (depth) m.customDepthMaterial = depth; m.computeBoundingSphere(); g.add(m); };
    const dark = new THREE.Color();
    for (let k = 0; k < 3; k++) { const L = fams[k]; if (!L.length) continue;
      if (hi) { add(k === 2 ? TR.hiTrunkP.geometry : TR.hiTrunk.geometry, TR.hiTrunk.material, L, 'mt');
        add(TR.hiCrown[k].geometry, TR.hiCrown[k].material, L, 'mc', p => dark.copy(p.col).multiplyScalar(0.85));
        add(TR.hiLeaves[k].geometry, TR.hiLeaves[k].material, L, 'mc', p => p.col, TR.hiLeaves[k].customDepthMaterial); }
      else add(G.trunk, TR.hiTrunk.material, L, 'mt');
      // la copa sencilla también de cerca: los materiales del mapa se funden por distancia (3.3.90, TREE_FADE), cada píxel
      // es del detallado o del sencillo, así que llevando los dos el cambio es suave, como en los árboles del mapa
      add(TR.fams[k][1], TR.farMat, L, 'mc', p => p.col); }
    P.forEach((p, i) => { const a = A[i]; if (p.st < 1) growing = true;
      if (p.st >= 0.4) { const R = Math.max(0.22, 0.2 * p.sc * TREE_SP[ARBOLES[SP[a[2]]].base].t[0]); C?.addSegment(a[0] - R, a[1], a[0] + R, a[1], 'plantado'); C?.addSegment(a[0], a[1] - R, a[0], a[1] + R, 'plantado'); cols.push([a[0], a[1]]); } });
    // (3.3.67) la fruta madura: bolitas repartidas por la superficie de la copa (en su espacio, como las hojas), algunas metidas entre ellas
    let next = Infinity;
    for (const k in FRUTOS) {
      const L = A.map((a, i) => i).filter(i => ARBOLES[SP[A[i][2]]].fruto === k && P[i].st >= 1); if (!L.length) continue;
      const R = L.filter(i => this.#ripe(A[i])); for (const i of L) if (!this.#ripe(A[i])) next = Math.min(next, this.#fruitAt(A[i])); if (!R.length) continue;
      const F = FRUTOS[k], n = (F.n || 14) * (hi ? 1.4 : 0.6) | 0, m = new THREE.InstancedMesh(G.fruit, G.fruitM[k] ||= new THREE.MeshStandardMaterial({ color: F.color, roughness: 0.55 }), R.length * n);
      R.forEach((i, ri) => { const a = A[i], mc = P[i].mc, rr = rng(hash(tkey(a[0], a[1])) + 7);
        for (let j = 0; j < n; j++) { const th = rr() * Math.PI * 2, ph = -0.55 + rr() * 1.25, c = Math.cos(ph), d = (hi ? 1.0 : 0.97) + rr() * 0.12; // de cerca, por fuera de las hojas para que se vean
          v.set(Math.cos(th) * c * d, Math.sin(ph) * 0.84 * d - 0.05, Math.sin(th) * c * d).applyMatrix4(mc);
          m4.compose(v, q.identity(), sc.setScalar(F.r * (hi ? 1 : 1.6))); m.setMatrixAt(ri * n + j, m4); } });
      m.castShadow = hi; m.computeBoundingSphere(); g.add(m);
    }
    const small = A.filter(a => this.#arbStage(a) < 0.35);
    if (small.length) { const t = new THREE.InstancedMesh(G.tubo, G.tubeM, small.length);
      small.forEach((a, k) => { m4.compose(v.set(a[0], T.height(a[0], a[1]), a[1]), q.identity(), sc.set(0.07, 0.6, 0.07)); t.setMatrixAt(k, m4); }); t.computeBoundingSphere(); g.add(t); }
    this.scene.add(g); this.bosques.set(f.id, { g, cols, growing, next, lod });
  }
  #axis(f) { let best = 0, a = 0; for (let i = 0, j = f.p.length - 1; i < f.p.length; j = i++) { const L = Math.hypot(f.p[i][0] - f.p[j][0], f.p[i][1] - f.p[j][1]); if (L > best) { best = L; a = Math.atan2(f.p[i][1] - f.p[j][1], f.p[i][0] - f.p[j][0]); } }
    const dx = Math.cos(a), dz = Math.sin(a); return { dx, dz, nx: -dz, nz: dx }; }
  // los hoyos de la plantación: una malla de «marco» m en filas paralelas al lado largo, sin pisar árboles que ya hay
  #plantPts(f, gap) {
    const { dx, dz, nx, nz } = this.#axis(f), o = this.state.own[f.id]; let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of f.p) { const u = x * dx + z * dz, v = x * nx + z * nz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const busy = [...(o.arb || []).map(a => [a[0], a[1], gap * 0.6]), ...this.#treesOf(f).filter(t => t.i !== -2).map(t => [t.x, t.z, 2.5])], out = [];
    for (let v = v0 + gap / 2; v < v1; v += gap) for (let u = u0 + gap / 2; u < u1; u += gap) {
      const x = dx * u + nx * v, z = dz * u + nz * v; if (!inPoly(x, z, f.p) || toEdge(x, z, f.p) < 1.5) continue;
      if (busy.some(([bx, bz, r]) => Math.abs(bx - x) < r && Math.abs(bz - z) < r && Math.hypot(bx - x, bz - z) < r)) continue;
      out.push([out.length, x, z]); }
    return out;
  }
  #plantones() { return SP.reduce((n, k) => n + (this.state.plantones[k] || 0), 0); }
  #spNow() { const P = this.state.plantones; return P[this.plantSp] > 0 ? this.plantSp : SP.find(k => P[k] > 0) || null; }
  #plantAt(f, x, z, sp) {
    const o = this.state.own[f.id]; if (!(this.state.plantones[sp] > 0)) return false;
    (o.arb = o.arb || []).push([Math.round(x * 100) / 100, Math.round(z * 100) / 100, SP.indexOf(sp), Date.now()]); this.state.plantones[sp]--; return true;
  }
  // a pie: uno donde estás (así se hace el dibujo que quieras)
  #plantHere(f, pos, sp) {
    const o = this.state.own[f.id];
    if (!inPoly(pos.x, pos.z, f.p)) { this.toast('🌳 Plantar', 'Métete dentro de la finca'); return; }
    if ((o.arb || []).some(a => Math.hypot(a[0] - pos.x, a[1] - pos.z) < PLANT_MIN) || this.#treesOf(f).some(t => t.i !== -2 && Math.hypot(t.x - pos.x, t.z - pos.z) < 2)) { this.toast('🌳 Muy pegado', `Sepáralo al menos ${String(PLANT_MIN).replace('.', ',')} m de otro árbol`); this.sound?.('fail'); return; }
    if (!this.#plantAt(f, pos.x, pos.z, sp)) return;
    this.plantSp = sp; this.save(); this.#forest(f); this.sound?.('ok');
    const S = ARBOLES[sp], n = this.state.plantones[sp] || 0;
    this.toast(`${S.icon} ${S.name} plantado`, `Será grande en unos ${S.min} min (cuenta aunque cierres el juego). ${n ? `Te quedan ${n}` : 'Era el último de esta especie'}`);
  }
  // los plantones a la venta (cooperativas y Agro Valde)
  #viveroHtml() {
    const P = this.state.plantones, m = this.wallet.money;
    return `<h4>🌳 Plantones para repoblar</h4><p><small>Plántalos en tus fincas: a pie, uno a uno donde quieras (para hacer el dibujo que te guste), o en filas con el tractor y la plantadora (${eur(MAQUINAS.find(q => q.id === 'plantadora').precio)} en Agro Valde). Crecen con el tiempo; ya grandes, se pueden talar para leña.</small></p>
      ${[['', SP.filter(k => !ARBOLES[k].fruto)], ['<h4>🍎 Frutales</h4><p><small>Además de leña dan fruta: ya grandes, cada rato tienen la fruta madura (se ve en la copa). Ponte a su lado a pie y recógela, o toda la finca de una vez con una cuadrilla. En su temporada de verdad dan la cosecha entera; fuera de ella, poca.</small></p>', SP.filter(k => ARBOLES[k].fruto)]].map(([h, L]) => h + `<div class="it">${L.map(k => { const S = ARBOLES[k], has = P[k] || 0, F = S.fruto && FRUTOS[S.fruto];
        return `<div class="ii"><i>${S.icon}</i><div><b>${S.name}</b><small>${S.precio.toFixed(2).replace('.', ',')} € el plantón · grande en ${S.min} min · unos ${S.h} m${F ? ` · ${F.icon} ${F.kg} kg de ${F.name.toLowerCase()}${F.dura ? ' (de cáscara)' : ''} a ${F.eur.toFixed(2).replace('.', ',')} €/kg cada ${F.cada} min · temporada ${tempTxt(S.fruto)}${enTemporada(S.fruto) ? ' (¡ahora!)' : ''}` : ''}${has ? ` · tienes ${has}` : ''}</small></div>${PACKS.map(n => `<button data-pl="${k}" data-pn="${n}" ${m < S.precio * n ? 'disabled' : ''}>${n} · ${eur(S.precio * n)}</button>`).join('')}</div>`; }).join('')}</div>`).join('')}`;
  }
  #bindVivero(box, draw) {
    for (const b of box.querySelectorAll('[data-pl]')) b.addEventListener('click', () => {
      const k = b.dataset.pl, n = +b.dataset.pn, S = ARBOLES[k], cost = Math.round(S.precio * n); if (this.wallet.money < cost) return;
      this.wallet.money -= cost; this.state.plantones[k] = (this.state.plantones[k] || 0) + n; this.plantSp = k; this.save(); this.sound?.('ok');
      this.toast(`${S.icon} Plantones comprados`, `${n} de ${S.name.toLowerCase()}: -${eur(cost)}. Llévalos a tu finca y plántalos`); draw(); });
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch (_) {} this.onChange?.(); }
  mine(f) { return !!this.state.own[f.id]; }
  // ---------- (3.3.70, Darío) las parcelas son de un jugador para todos: mundo.php guarda de quién es cada una ----------
  // lo de una finca: la mía (partida) o la de otro jugador (lo que él comparte: se ve, pero no se toca)
  #rec(f) { return this.state.own[f.id] || f.remote?.o || null; }
  pidOf(f) { return `f_${f.id}_${Math.round(f.c[0])}_${Math.round(f.c[1])}`; }
  // lo que ven los demás de mi finca: forma (si no es un campo), cultivo, árboles plantados y talados
  #shareOf(f, o) {
    const m = (v) => v ? Math.round(v / 60000) : 0;
    const l = { a: f.a, c: o.crop || 0, t: m(o.t), fl: o.full ? 1 : 0, lim: o.limpia ? 1 : 0, tal: (o.talados || []).slice(-400), arb: (o.arb || []).map(a => [Math.round(a[0] * 2), Math.round(a[1] * 2), a[2], m(a[3]), m(a[4])]) };
    if (o.p) l.fp = o.p;
    while (JSON.stringify(l).length > 23000 && (l.arb.length || l.tal.length)) { if (l.arb.length > l.tal.length) l.arb.length = Math.floor(l.arb.length * 0.8); else l.tal.length = Math.floor(l.tal.length * 0.8); }
    return l;
  }
  #fromShare(l) { const ms = (v) => v ? v * 60000 : 0; return { crop: l.c || null, t: ms(l.t), full: !!l.fl, limpia: !!l.lim, talados: Array.isArray(l.tal) ? l.tal : [], arb: (Array.isArray(l.arb) ? l.arb : []).map(a => [a[0] / 2, a[1] / 2, a[2] | 0, ms(a[3]), ms(a[4])]).filter(a => SP[a[2]]) }; }
  // el estado del servidor: de quién es cada parcela. Las mías que no estén, se reclaman; las de otros, se ven como suyas
  setOwners(P, me, mundo) {
    this.mundo = mundo; this.me = me; const seen = new Set();
    for (const [pid, e] of Object.entries(P || {})) {
      const m = /^f_(.+)_(-?\d+)_(-?\d+)$/.exec(pid); if (!m) continue;
      const [, id, cx, cz] = m, near = (q) => q.id === id && Math.abs(q.c[0] - cx) < 3 && Math.abs(q.c[1] - cz) < 3;
      if (e.o === me) continue;
      let f = this.campos.list.find(near);
      if (!f && e.l?.fp) { try { f = this.campos.add(finca(id, e.l.a, decode(e.l.fp))); } catch (_) { continue; } }
      if (!f) continue; seen.add(f);
      if (this.state.own[f.id]) { // la compré sin conexión y otro llegó antes: es suya; me devuelven lo que pagué
        const back = this.#priceOf(f); delete this.state.own[f.id]; this.wallet.money += back; this.save();
        this.toast('🏷️ Parcela de otro jugador', `${e.n || 'Otro jugador'} la compró antes que tú (${ha(f.a)} en ${this.villageName(f.c[0], f.c[1])}). Te devuelven ${eur(back)}`); }
      const key = JSON.stringify(e.l || null);
      if (f.remote?.key === key && f.remote.n === e.n) continue;
      f.remote = { n: e.n || 'otro jugador', o: e.l ? this.#fromShare(e.l) : { crop: null, arb: [] }, key, pid };
      this.campos.refresh(f); if (f.remote.o.arb.length || this.bosques.has(f.id)) this.#forest(f);
      for (const t of this.#treesOf(f, true)) if (t.i !== -2 && this.treeGone(t.x, t.z)) this.#hideTree(t);
      if (f.sign) this.#sign(f);
    }
    for (const f of this.campos.list) if (f.remote && !seen.has(f)) { f.remote = null; this.campos.refresh(f); if (this.bosques.has(f.id)) this.#forest(f); if (f.sign) this.#sign(f); } // la vendió
    // las mías que el servidor aún no tiene (compradas antes de 3.3.70 o sin conexión): se reclaman
    if (mundo?.on) for (const id in this.state.own) { const f = this.campos.list.find(q => q.id === id); if (!f) continue; const pid = this.pidOf(f); if (!P?.[pid]) { mundo.push({ op: 'buy', pid }); this.shared.delete(pid); } }
  }
  // cada rato, lo que ha cambiado en mis fincas se manda para que lo vean los demás
  #shareTick(dt) {
    const M = this.mundo; if (!M?.on || !M.ready || (this.shT = (this.shT || 0) - dt) > 0) return; this.shT = 6;
    for (const id in this.state.own) { const f = this.campos.list.find(q => q.id === id); if (!f) continue; const pid = this.pidOf(f);
      if (M.p?.[pid]?.o !== this.me) continue; const l = this.#shareOf(f, this.state.own[id]), j = JSON.stringify(l);
      if (this.shared.get(pid) === j) continue; this.shared.set(pid, j); M.push({ op: 'look', pid, l }); }
  }
  // punto de la linde más cercano a un camino: ahí va el cartel
  #gate(f, roads) {
    let best = null, bd = 30;
    // (3.3.10) solo las calles cuya caja toca la de la finca (antes, todas las del mapa por cada esquina: ~3 s de carga)
    if (!this.roadGrid || this.roadGrid.src !== roads) { this.roadGrid = new BoxGrid(250); this.roadGrid.src = roads; for (const r of roads) if (r.p.length > 1) this.roadGrid.add(r, bbox(r.p)); }
    const near = [...this.roadGrid.inBox(bbox(f.p, 31))];
    for (const [x, z] of f.p) for (const r of near) {
      for (let i = 0; i < r.p.length - 1; i++) { const a = r.p[i], b = r.p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
        const d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z); if (d < bd && d > (r.w || 4) / 2 + 0.5) { bd = d; best = [x, z, Math.atan2(a[0] + dx * t - x, a[1] + dz * t - z)]; } }
    }
    return best;
  }
  #sign(f) {
    if (f.sign) { this.scene.remove(f.sign); f.sign = null; }
    const T = this.world.terrain, [x, z, h] = f.gate, g = new THREE.Group(), mine = this.mine(f), other = !mine && f.remote?.n; // (3.3.70) vendida a otro jugador
    const post = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.9 });
    for (const sx of [-0.7, 0.7]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2, 0.1), post); p.position.set(sx, 1, 0); p.castShadow = true; g.add(p); }
    const c = document.createElement('canvas'); c.width = 256; c.height = 140; const k = c.getContext('2d');
    k.fillStyle = mine ? '#2f6b2a' : '#c8261e'; k.fillRect(0, 0, 256, 140); k.fillStyle = '#fff'; k.fillRect(6, 6, 244, 128);
    k.fillStyle = mine ? '#2f6b2a' : '#c8261e'; k.textAlign = 'center'; k.font = 'bold 40px Valde, system-ui, sans-serif'; k.fillText(mine ? 'TU FINCA' : other ? 'VENDIDA' : 'SE VENDE', 128, 50);
    k.fillStyle = '#222'; k.font = 'bold 26px Valde, system-ui, sans-serif'; k.fillText(mine ? ha(f.a) : `Finca ${ha(f.a)}`, 128, 88); if (other) { k.font = 'bold 22px Valde, system-ui, sans-serif'; k.fillText(String(other).slice(0, 18), 128, 122); } else if (!mine) k.fillText(eur(f.price), 128, 122);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const b = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.88), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, side: THREE.DoubleSide })); b.position.y = 1.75; b.castShadow = true; g.add(b);
    g.position.set(x, T.height(x, z), z); g.rotation.y = h; this.scene.add(g); f.sign = g;
  }
  // lo que se ve en tus fincas: sembrado (por cuadros de 4 m), creciendo según la hora de siembra, y lo ya segado
  #look(f) {
    const o = this.#rec(f); if (!o) return null;
    if (!o.crop) return { crop: o.rastrojo ? 'rastrojo' : 'barbecho', stage: 1 };
    const st = this.stage(o), cells = this.#cells(f), sown = o.full ? null : new Set(o.sown || []), cut = new Set(o.cut || []);
    const idx = (x, z) => Math.floor((x - f.x0) / CELL) + Math.floor((z - f.z0) / CELL) * cells.nx;
    return { crop: o.crop, stage: st, mask: (x, z) => { const i = idx(x, z); return (!sown || sown.has(i)) && !cut.has(i); } };
  }
  stage(o) { const s = SEMILLAS[o.crop]; return o.t ? Math.min(1, (Date.now() - o.t) / (s.min * 60000)) : 0.03; }
  #cells(f) {
    let c = this.cells.get(f.id); if (c) return c;
    const nx = Math.ceil((f.x1 - f.x0) / CELL), list = [];
    for (let i = 0; i < nx; i++) for (let j = 0; j < Math.ceil((f.z1 - f.z0) / CELL); j++) { const x = f.x0 + (i + 0.5) * CELL, z = f.z0 + (j + 0.5) * CELL; if (inPoly(x, z, f.p)) list.push([i + j * nx, x, z]); }
    this.cells.set(f.id, c = { nx, list }); return c;
  }
  // (3.3.70, Darío) mis parcelas, con su área, en el minimapa y en el mapa de la pausa
  get areas() { const k = Object.keys(this.state.own).join(); if (this.areasK !== k) { this.areasK = k; this.areasL = []; for (const id in this.state.own) { const f = this.campos.list.find(q => q.id === id); if (f) this.areasL.push(f.p); } } return this.areasL; }
  get flags() {
    const out = this.sale.filter(f => this.mine(f) || !f.remote).map(f => [f.gate[0], f.gate[1], this.mine(f) ? 'finca' : 'fincav', this.mine(f) ? `🌾 Tu finca (${ha(f.a)})` : `🏷️ Finca en venta: ${ha(f.a)} por ${eur(f.price)}`]);
    if (this.shop) out.push([this.shop.spot[0], this.shop.spot[1], 'agro', '🌱 Agro Valde: semillas y maquinaria; compra grano y leña']); for (const c of this.coops) out.push([c.spot[0], c.spot[1], 'coop', `🌾 ${c.name}: compra tu grano y tu leña; vende plantones`]);
    return out;
  }
  // la línea de arriba mientras siembras o cosechas
  line() {
    const w = this.work; if (!w) return '';
    const gps = this.auto ? ' · 🛰️ GPS (toca la dirección para conducir tú)' : '';
    if (w.kind === 'plantar') { const S = ARBOLES[w.sp]; return `${S.icon} Plantando ${S.name.toLowerCase()} a ${w.gap} m · <b>${w.n}</b> de ${w.total} · te quedan ${this.state.plantones[w.sp] || 0} plantones${gps}`; }
    if (w.kind === 'limpiar') { const left = w.trees.filter(t => !t.gone).length; return `🪓 Limpiando la finca · quedan <b>${left}</b> ${left === 1 ? 'árbol' : 'árboles'}${w.kg ? ` · 🪵 ${kgs(w.kg)} de leña` : ''}${gps}`; }
    const pc = Math.round(w.n / w.total * 100);
    return `${LABOR[w.kind][0]}${w.crop ? ' ' + CULTIVOS[w.crop].name.toLowerCase() : ''} con el tractor · <b>${pc} %</b> de ${Math.round(DONE * 100)} %${gps}`;
  }
  async #buy(f) {
    const price = f.price || this.#priceOf(f);
    if (this.wallet.money < price) { this.toast('🏷️ Finca', `Cuesta ${eur(price)} y tienes ${eur(this.wallet.money)}`); this.sound?.('fail'); return; }
    if (this.buying) return;
    if (this.mundo?.on && this.mundo.ready) { // (3.3.70) la compra la apunta el servidor (sin conexión se compra aquí y se reclama al conectar): si otro jugador llegó antes, es suya
      this.buying = true; const r = await this.mundo.now({ op: 'buy', pid: this.pidOf(f) }); this.buying = false;
      if (r?.taken) { this.toast('🏷️ Ya tiene dueño', `Esta parcela es de ${r.taken}`); this.sound?.('fail'); f.remote = f.remote || { n: r.taken, o: { crop: null, arb: [] }, key: '', pid: this.pidOf(f) }; return; }
      if (!r?.ok) { this.toast('🏷️ Sin conexión', 'No se ha podido apuntar la compra. Prueba otra vez en un momento'); this.sound?.('fail'); return; }
      if (this.wallet.money < price) return; }
    const nT = this.#treesOf(f).length;
    this.wallet.money -= price; this.state.own[f.id] = { crop: null };
    // (3.3.64) una parcela de cualquier sitio: si no era campo, su forma se guarda en la partida y entra en los campos (para ver lo que siembres)
    if (f.extra) { const o = this.state.own[f.id]; o.a = f.a; o.p = []; let px = 0, pz = 0; for (const [x, z] of f.p) { const qx = Math.round(x * 2), qz = Math.round(z * 2); o.p.push(qx - px, qz - pz); px = qx; pz = qz; } f = this.campos.add(f); }
    if (!this.sale.includes(f)) { f.gate = this.#gate(f, this.R) || [f.c[0], f.c[1], 0]; f.name = f.name || this.villageName(f.c[0], f.c[1]); this.sale.push(f); }
    act('compra', f.extra ? 'una parcela' : 'una finca para cultivar'); this.save(); this.#sign(f); this.campos.refresh(f); this.parcelas?.outline(null); this.sound?.('ok');
    this.toast('🌾 ¡Parcela comprada!', `${ha(f.a)} en ${f.name}${nT ? `, con ${nT} ${nT === 1 ? 'árbol' : 'árboles'} que ahora son tuyos (tálalos con la motosierra a pie o con la pala forestal del tractor; dan leña)` : ''}. En Agro Valde (en Valde) tienes semillas, tractor y aperos. Al lado de la linde, para el tractor y te sale el menú de la finca`);
  }
  // (3.3.64) lo que cuesta una parcela cualquiera: por hectárea (campo o monte) y por árbol
  #priceOf(f) {
    if (f.price) return f.price;
    const nT = this.#treesOf(f).length, monte = f.extra || f.crop === 'prado';
    return f.price = Math.round((f.a / 10000 * (monte ? HA_MONTE : HA_CAMPO) + 350 + nT * EUR_ARBOL) / 50) * 50;
  }
  // de qué es la parcela, en pocas palabras
  #kindOf(f) {
    const nT = this.#treesOf(f).length, L = this.campos.look(f), crop = CULTIVOS[L.crop];
    const what = nT > f.a * MONTE ? `monte con ${nT} árboles` : f.extra ? (nT ? `tierra con ${nT} ${nT === 1 ? 'árbol' : 'árboles'}` : 'tierra sin árboles') : crop ? `campo de ${crop.name.toLowerCase()}` : L.crop === 'barbecho' ? 'tierra en barbecho' : 'prado';
    return what;
  }
  #start(kind, f, car, { gps = false, crop: want = null } = {}) {
    const o = this.state.own[f.id], cells = this.#cells(f);
    if (!this.state.aperos[APERO[kind]]) { const m = MAQUINAS.find(q => q.id === APERO[kind]); this.toast(LABOR[kind][0], `Para ${LABOR[kind][1]} necesitas ${m.name.toLowerCase()} (${m.precio} € en Agro Valde)`); this.sound?.('fail'); return; }
    const how = gps ? 'El tractor va solo con el GPS: toca la dirección para conducir tú' : 'Sigue la línea del mapa';
    if (kind === 'limpiar') {
      const trees = this.#treesOf(f); if (!trees.length) { o.limpia = true; this.save(); this.toast('🪓 Finca limpia', 'No queda ningún árbol dentro'); return; }
      this.work = { kind, f, car, trees, n: 0, total: trees.length };
      this.toast('🪓 A limpiar', `${trees.length} ${trees.length === 1 ? 'árbol' : 'árboles'} dentro de la finca: acércate con la pala y se talan y se retiran. ${how}`);
    } else if (kind === 'plantar') {
      const sp = want && this.state.plantones[want] > 0 ? want : this.#spNow(); if (!sp) { this.toast('🌳 Sin plantones', 'Cómpralos en una cooperativa o en Agro Valde'); return; }
      const gap = this.marco || 6, pts = this.#plantPts(f, gap); if (!pts.length) { this.toast('🌳 Plantar', 'Ya no queda sitio libre en la finca con ese marco'); return; }
      this.plantSp = sp; this.work = { kind, f, sp, gap, car, pts, done: new Set(), n: 0, total: pts.length };
      const S = ARBOLES[sp], have = this.state.plantones[sp];
      this.toast(`🌳 A plantar ${S.name.toLowerCase()}`, `${pts.length} hoyos a ${gap} m (tienes ${have} plantones${have < pts.length ? ': se planta hasta que se acaben' : ''}). ${how}`);
    } else if (kind === 'arar' || kind === 'fumigar') {
      this.work = { kind, f, crop: kind === 'fumigar' ? o.crop : null, car, done: new Set(), n: 0, total: cells.list.length };
      this.toast(LABOR[kind][0], (kind === 'arar' ? 'Arada da un 25 % más de cosecha. ' : 'Fumigado da un 15 % más de cosecha. ') + how);
    } else if (kind === 'siembra' && o.crop && !o.full) { // a medias: se sigue
      this.work = { kind, f, crop: o.crop, car, done: new Set(o.sown || []), n: (o.sown || []).length, total: cells.list.length };
      this.toast('🌱 Seguir sembrando', how);
    } else if (kind === 'siembra') {
      const need = f.a / 10000, ok = (k) => (this.state.seeds[k] || 0) >= need - 1e-6, crop = want && ok(want) ? want : Object.keys(SEMILLAS).find(ok);
      if (!crop) { this.toast('🌱 Sin semilla', `Para esta finca hace falta semilla para ${ha(f.a)}. Cómprala en Agro Valde`); return; }
      this.state.seeds[crop] = +((this.state.seeds[crop] || 0) - need).toFixed(3);
      Object.assign(o, { crop, t: 0, sown: [], cut: [], full: false, rastrojo: false, arada: o.arada, fumigada: false }); this.save();
      this.work = { kind, f, crop, car, done: new Set(), n: 0, total: cells.list.length };
      this.toast('🌱 A sembrar', `${CULTIVOS[crop].name}. ${how}`);
    } else {
      this.work = { kind, f, crop: o.crop, car, done: new Set(o.cut || []), n: (o.cut || []).length, total: cells.list.length };
      this.toast('🌾 A cosechar', how);
    }
    const w = this.work; w.path = this.#plan(w, car.pos); w.gi = 0; w.passes = 0;
    this.auto = gps ? { car, w, s: 0, v: 0, cum: this.#cum(w.path) } : null;
    this.#tool(car, kind); this.campos.refresh(f);
  }
  // ---------- (3.3.47) recorrido del GPS: pasadas paralelas al lado más largo de la finca, ida y vuelta ----------
  #plan(w, from) {
    const P = [[from.x, from.z]];
    if (w.kind === 'limpiar') { // de árbol en árbol, el más cercano cada vez
      const left = w.trees.slice(); let x = from.x, z = from.z;
      while (left.length) { let bi = 0, bd = Infinity; left.forEach((t, i) => { const d = Math.hypot(t.x - x, t.z - z); if (d < bd) { bd = d; bi = i; } }); const t = left.splice(bi, 1)[0]; P.push([t.x, t.z]); x = t.x; z = t.z; }
      return P;
    }
    const f = w.f, cells = (w.pts || this.#cells(f).list).filter(([i]) => !w.done.has(i)); if (!cells.length) return P;
    const { dx, dz, nx, nz } = this.#axis(f), rows = new Map(), ROW = w.gap || ROW_W; // (3.3.52) plantando, una pasada por cada fila de hoyos
    let v0 = Infinity; for (const [, x, z] of cells) v0 = Math.min(v0, x * nx + z * nz); if (w.pts) v0 -= ROW / 2;
    for (const [, x, z] of cells) { const u = x * dx + z * dz, k = Math.round((x * nx + z * nz - v0 - ROW / 2) / ROW); const r = rows.get(k); if (r) { r[0] = Math.min(r[0], u); r[1] = Math.max(r[1], u); } else rows.set(k, [u, u]); }
    const ks = [...rows.keys()].sort((p, q) => p - q), W = (u, v) => [dx * u + nx * v, dz * u + nz * v];
    // cuatro maneras de empezar (por cada esquina): la más cercana al tractor
    let plan = null, pd = Infinity;
    for (const rev of [false, true]) for (const flip of [false, true]) {
      const order = rev ? ks.slice().reverse() : ks, out = [];
      order.forEach((k, n) => { const [u0, u1] = rows.get(k), v = v0 + ROW / 2 + k * ROW, fwd = (n % 2 === 0) !== flip;
        const A = fwd ? u0 - 1 : u1 + 1, B = fwd ? u1 + 1 : u0 - 1, s = fwd ? 1 : -1;
        if (n) out.push(W(A - s * 3, v)); out.push(W(A, v), W(B, v), W(B + s * 3, v)); });
      const d = Math.hypot(out[0][0] - from.x, out[0][1] - from.z); if (d < pd) { pd = d; plan = out; }
    }
    return P.concat(plan);
  }
  // ---------- (3.3.49, Darío) cuadro grande a la izquierda con la finca: por dónde has pasado, lo que falta y el tractor ----------
  #panelOff() { this.panelEl?.remove(); this.panelEl = null; }
  #panel(w) {
    if (!this.panelEl) {
      const el = this.panelEl = document.createElement('div'); el.id = 'fincamap'; el.innerHTML = '<b></b><canvas></canvas><small></small>'; document.body.appendChild(el);
    }
    const f = w.f;
    // girado para que el lado largo de la finca quede en horizontal (las pasadas van a lo ancho), del tamaño justo
    if (!f.view) { let best = 0, a = 0; for (let i = 0, j = f.p.length - 1; i < f.p.length; j = i++) { const L = Math.hypot(f.p[i][0] - f.p[j][0], f.p[i][1] - f.p[j][1]); if (L > best) { best = L; a = Math.atan2(f.p[i][1] - f.p[j][1], f.p[i][0] - f.p[j][0]); } }
      const ca = Math.cos(a), sa = Math.sin(a); let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const [x, z] of f.p) { const u = x * ca + z * sa, v = -x * sa + z * ca; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      f.view = { a, ca, sa, u: (u0 + u1) / 2, v: (v0 + v1) / 2, w: u1 - u0 || 1, h: v1 - v0 || 1 }; }
    const V = f.view, el = this.panelEl, cv = el.querySelector('canvas'), dpr = Math.min(2, devicePixelRatio || 1), CW = matchMedia('(pointer: coarse), (max-height: 520px)').matches ? 180 : 260;
    const CH = Math.round(Math.max(CW * 0.42, Math.min(CW, CW * V.h / V.w)));
    if (cv.width !== Math.round(CW * dpr) || cv.height !== Math.round(CH * dpr)) { cv.width = Math.round(CW * dpr); cv.height = Math.round(CH * dpr); cv.style.width = CW + 'px'; cv.style.height = CH + 'px'; }
    const g = cv.getContext("2d"), c = w.car, M = 10, k = Math.min((CW - 2 * M) / V.w, (CH - 2 * M) / V.h) * dpr;
    const X = (x, z) => cv.width / 2 + ((x * V.ca + z * V.sa) - V.u) * k, Y = (x, z) => cv.height / 2 + ((-x * V.sa + z * V.ca) - V.v) * k;
    g.clearRect(0, 0, cv.width, cv.height);
    const poly = () => { g.beginPath(); f.p.forEach(([x, z], i) => i ? g.lineTo(X(x, z), Y(x, z)) : g.moveTo(X(x, z), Y(x, z))); g.closePath(); };
    // colores: lo que falta / lo hecho, según la labor
    const COL = { limpiar: ['#55703a', '#7a6542'], arar: ['#8d8a52', '#4e3826'], siembra: ['#6e5233', '#5c9a3a'], fumigar: ['#5c9a3a', '#3f8fb0'], cosecha: ['#d2b04a', '#a59a72'], plantar: ['#8d7a52', '#2f8a2a'] }[w.kind];
    g.save(); poly(); g.fillStyle = COL[w.kind === 'limpiar' && !w.trees.some(t => !t.gone) ? 1 : 0]; g.fill(); g.clip();
    if (w.pts) { // plantando: los árboles que ya había, los hoyos que faltan y los recién plantados
      g.fillStyle = '#1f4a1a'; for (const a of this.state.own[f.id].arb || []) { g.beginPath(); g.arc(X(a[0], a[1]), Y(a[0], a[1]), 2.4 * dpr, 0, 7); g.fill(); }
      for (const [i, x, z] of w.pts) { const d = w.done.has(i); g.beginPath(); g.arc(X(x, z), Y(x, z), (d ? 3 : 1.6) * dpr, 0, 7); g.fillStyle = d ? '#7fd35a' : 'rgba(255,255,255,.55)'; g.fill(); } }
    else if (w.done) { g.fillStyle = COL[1]; const sz = CELL * k + 0.6; for (const [i, x, z] of this.#cells(f).list) if (w.done.has(i)) { g.beginPath(); g.arc(X(x, z), Y(x, z), sz * 0.72, 0, 7); g.fill(); } }
    g.restore();
    poly(); g.lineWidth = 2 * dpr; g.strokeStyle = '#fff'; g.stroke();
    // lo que queda por recorrer
    let P = w.path || [], from = w.gi || 0;
    if (this.auto?.w === w) { const cum = this.auto.cum; from = 1; while (from < P.length && cum[from] < this.auto.s) from++; }
    if (w.kind !== 'limpiar' && P.length > from) {
      g.setLineDash([5 * dpr, 4 * dpr]); g.lineWidth = 1.6 * dpr; g.strokeStyle = '#f5c542'; g.beginPath(); g.moveTo(X(c.pos.x, c.pos.z), Y(c.pos.x, c.pos.z));
      for (let i = from; i < P.length; i++) g.lineTo(X(P[i][0], P[i][1]), Y(P[i][0], P[i][1])); g.stroke(); g.setLineDash([]);
    }
    if (w.kind === 'limpiar') for (const t of w.trees) { g.beginPath(); g.arc(X(t.x, t.z), Y(t.x, t.z), (t.gone ? 2 : 4) * dpr, 0, 7); g.fillStyle = t.gone ? '#3b2a1a' : '#1f5a1a'; g.fill(); if (!t.gone) { g.lineWidth = 1.5 * dpr; g.strokeStyle = '#cfe8a8'; g.stroke(); } }
    // norte
    { const nx = 0 * V.ca + -1 * V.sa, ny = -0 * V.sa + -1 * V.ca, bx = cv.width - 16 * dpr, by = 16 * dpr; g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 1.5 * dpr; g.beginPath(); g.moveTo(bx - nx * 8 * dpr, by - ny * 8 * dpr); g.lineTo(bx + nx * 8 * dpr, by + ny * 8 * dpr); g.stroke(); g.font = `700 ${10 * dpr}px Valde, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', bx + nx * 13 * dpr, by + ny * 13 * dpr); }
    // el tractor
    g.save(); g.translate(X(c.pos.x, c.pos.z), Y(c.pos.x, c.pos.z)); { const hx = Math.sin(c.heading), hz = Math.cos(c.heading); g.rotate(Math.atan2(hx * V.ca + hz * V.sa, -(-hx * V.sa + hz * V.ca))); } const a = 9 * dpr;
    g.fillStyle = '#f5c542'; g.strokeStyle = '#000'; g.lineWidth = 2 * dpr; g.beginPath(); g.moveTo(0, -a); g.lineTo(a * 0.75, a * 0.75); g.lineTo(0, a * 0.33); g.lineTo(-a * 0.75, a * 0.75); g.closePath(); g.fill(); g.stroke(); g.restore();
    const left = w.kind === 'limpiar' ? w.trees.filter(t => !t.gone).length : 0;
    el.querySelector('b').textContent = `${LABOR[w.kind][0]} · ${ha(f.a)}${this.auto?.w === w ? ' · 🛰️ GPS' : ''}`;
    el.querySelector('small').textContent = w.kind === 'plantar' ? `Plantados ${w.n} de ${w.total} · amarillo: lo que falta` : w.kind === 'limpiar' ? `Quedan ${left} ${left === 1 ? 'árbol' : 'árboles'}` : `Hecho ${Math.round(w.n / w.total * 100)} % de ${Math.round(DONE * 100)} % · amarillo: lo que falta`;
  }
  #cum(P) { const c = [0]; for (let k = 1; k < P.length; k++) c.push(c[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1])); return c; }
  #at(P, cum, s) {
    if (s <= 0) return P[0]; const N = P.length; if (s >= cum[N - 1]) return P[N - 1];
    let k = 1; while (cum[k] < s) k++; const f = (s - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1);
    return [P[k - 1][0] + (P[k][0] - P[k - 1][0]) * f, P[k - 1][1] + (P[k][1] - P[k - 1][1]) * f];
  }
  // el tractor con GPS: main.js lo llama en lugar de car.update mientras va solo
  drive(dt, input) {
    const a = this.auto, c = a.car, w = a.w, ax = input?.axes?.() || { x: 0, y: 0 };
    if (Math.abs(ax.x) > 0.5 || ax.y < -0.5) { this.auto = null; this.toast('🕹️ Conduces tú', 'El GPS se aparta. Sigue la línea del mapa; para volver a ponerlo, para y abre el menú de la finca'); c.update(dt, input); return; }
    const P = w.path, L = a.cum[P.length - 1], [x, z] = this.#at(P, a.cum, a.s), [lx, lz] = this.#at(P, a.cum, a.s + 3.5);
    const want = Math.hypot(lx - x, lz - z) > 0.2 ? Math.atan2(lx - x, lz - z) : c.heading, err = wrap(want - c.heading);
    const h = c.heading + Math.max(-1.4 * dt, Math.min(1.4 * dt, err)), vT = a.s >= L ? 0 : VGPS * Math.max(0.15, Math.cos(Math.min(1.5, Math.abs(err))));
    a.v += Math.max(-3 * dt, Math.min(1.5 * dt, vT - a.v)); a.s += a.v * dt;
    c.glide(dt, x, z, h, a.v, Math.max(-0.5, Math.min(0.5, err * 1.5)));
    if (a.s >= L && this.work === w) { // acabó el recorrido y aún queda: otra pasada por lo que falta (como mucho tres)
      if (++w.passes > 3 || (w.kind !== 'limpiar' && w.kind !== 'plantar' && w.n / w.total >= DONE * 0.97) || (w.kind === 'plantar' && w.n >= w.total)) { this.#finish(w); return; }
      if (w.kind === 'limpiar') w.trees = w.trees.filter(t => !this.treeGone(t.x, t.z));
      w.path = this.#plan(w, c.pos); a.cum = this.#cum(w.path); a.s = 0;
      if (w.path.length < 2) this.#finish(w);
    }
  }
  // el apero enganchado al tractor mientras trabaja (3.3.50: modelos de aperos.js, en las medidas del tractor)
  #tool(car, kind) {
    if (car.toolMesh) { car.mesh.remove(car.toolMesh); car.toolMesh.traverse(o => o.geometry?.dispose()); car.toolMesh = null; }
    if (!kind) return;
    const g = apero(kind); if (!g) return; car.mesh.add(g); car.toolMesh = g;
  }
  #step(w, p) {
    const o = this.state.own[w.f.id]; let got = 0;
    if (w.kind === 'limpiar') {
      for (const t of w.trees) if (!t.gone && Math.hypot(t.x - p.x, t.z - p.z) < TALA) { t.gone = true; this.#fell(w, t, p); got++; }
      if (!got) return; w.n += got; if (w.trees.every(t => t.gone)) this.#finish(w); else this.save(); return;
    }
    if (w.kind === 'plantar') { // (3.3.52) un plantón en cada hoyo por el que pasa la plantadora
      for (const [i, x, z] of w.pts) if (!w.done.has(i) && Math.hypot(x - p.x, z - p.z) < 2.2) { if (!this.#plantAt(w.f, x, z, w.sp)) { this.#finish(w, true); return; } w.done.add(i); got++; }
      if (!got) return; w.n += got; this.forestT = this.forestT || 0.5; if (w.n >= w.total) this.#finish(w); else this.save(); return;
    }
    const cells = this.#cells(w.f), R2 = SWATH * SWATH;
    for (const [i, x, z] of cells.list) if (!w.done.has(i)) { const dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz < R2) { w.done.add(i); got++; } }
    if (!got) return;
    w.n += got; if (w.kind === 'siembra') o.sown = [...w.done]; else if (w.kind === 'cosecha') o.cut = [...w.done];
    this.dirtyT = this.dirtyT || 0.25;
    if (w.n / w.total >= DONE) this.#finish(w); else this.save();
  }
  #finish(w, out = false) {
    const o = this.state.own[w.f.id];
    if (w.kind === 'plantar') { const S = ARBOLES[w.sp], left = this.state.plantones[w.sp] || 0; this.#forest(w.f);
      this.toast(out ? `${S.icon} Se acabaron los plantones` : `${S.icon} ¡Plantación hecha!`, `${w.n} ${S.name.toLowerCase()}${w.n === 1 ? '' : 's'} plantados. Serán grandes en unos ${S.min} min (cuenta aunque cierres el juego)${out ? '. Compra más en una cooperativa o en Agro Valde y sigue' : left ? `. Te quedan ${left}` : ''}`); }
    else if (w.kind === 'limpiar') { o.limpia = true; o.talados = []; for (const t of w.trees) if (!t.gone) this.#hideTree(t); this.toast('🪓 ¡Finca limpia!', `Árboles talados y retirados${w.kg ? `: ${kgs(w.kg)} de leña a tu almacén (la compran Agro Valde y la cooperativa)` : ''}. Ahora, a arar y sembrar`); }
    else if (w.kind === 'arar') { o.arada = true; o.rastrojo = false; this.toast('⛏️ ¡Arada!', 'Ahora siémbrala: la cosecha saldrá un 25 % mayor'); }
    else if (w.kind === 'fumigar') { o.fumigada = true; this.toast('💧 ¡Fumigada!', `El ${CULTIVOS[w.crop].name.toLowerCase()} dará un 15 % más. Ahora, a esperar que crezca`); }
    else if (w.kind === 'siembra') { o.full = true; o.sown = []; o.t = Date.now(); this.toast('🌱 ¡Sembrado!', `El ${CULTIVOS[w.crop].name.toLowerCase()} estará listo para cosechar en unos ${SEMILLAS[w.crop].min} minutos (cuenta aunque cierres el juego). Mientras crece, puedes fumigarlo`); }
    else {
      const s = SEMILLAS[w.crop], kg = Math.round(w.f.a / 10000 * s.kg * (o.arada ? 1.25 : 1) * (o.fumigada ? 1.15 : 1)); this.state.grano[w.crop] = (this.state.grano[w.crop] || 0) + kg;
      Object.assign(o, { crop: null, t: 0, sown: [], cut: [], full: false, rastrojo: true, arada: false, fumigada: false });
      this.toast('🌾 ¡Cosecha recogida!', `${kg.toLocaleString('es-ES')} kg de ${CULTIVOS[w.crop].name.toLowerCase()} a tu almacén. Véndelos en la Cooperativa del Tera (Rionegro del Puente)`);
    }
    this.sound?.('ok'); this.#tool(w.car, null); this.work = null; this.auto = null; this.route = null; this.#panelOff(); this.campos.refresh(w.f); this.save();
  }
  update(dt, driving, player) {
    const P = driving ? driving.pos : player.pos; this.pfShow = null; this.pfOther = null; this.pfColor = 0xffd23a; this.parcelas?.tick(P); this.#shareTick(dt);
    // (3.3.64) parado un segundo: solo entonces se ofrece la parcela en la que estás (andando por el campo no salta a cada paso)
    this.still = this.lastP && Math.hypot(P.x - this.lastP.x, P.z - this.lastP.z) < Math.max(0.01, dt * 0.6) ? (this.still || 0) + dt : 0; this.lastP = { x: P.x, z: P.z };
    this.buyable = null;
    const r = this.#update(dt, driving, player); this.parcelas?.outline(this.pfShow, this.pfColor); this.#buyBtn(); return r;
  }
  #update(dt, driving, player) {
    this.offer = null; this.offers = []; this.hint = ''; this.t += dt;
    const pos = driving ? driving.pos : player.pos;
    // los campos que crecen: rehacer de vez en cuando lo que se ve
    if ((this.tg = (this.tg || 0) - dt) <= 0) { this.tg = 20; for (const id in this.state.own) { const o = this.state.own[id]; if (o.crop && o.t && this.stage(o) < 1.0001) { const f = this.campos.list.find(q => q.id === id); if (f && Math.hypot(f.c[0] - pos.x, f.c[1] - pos.z) < 400) this.campos.refresh(f); } } }
    if ((this.tb = (this.tb || 0) - dt) <= 0) { this.tb = 20; for (const [id, b] of [...this.bosques]) if (b.growing || b.next <= Date.now()) { const f = this.campos.list.find(q => q.id === id); if (f && Math.hypot(f.c[0] - pos.x, f.c[1] - pos.z) < 700) this.#forest(f); } }
    if ((this.tl = (this.tl || 0) - dt) <= 0) { this.tl = 1.5; for (const [id, b] of [...this.bosques]) { const f = this.campos.list.find(q => q.id === id); if (f && this.#arbLod(f) !== b.lod) this.#forest(f); } } // (3.3.90) de cerca, el modelo detallado
    if (this.forestT > 0 && (this.forestT -= dt) <= 0) { this.forestT = 0; if (this.work?.pts) this.#forest(this.work.f); }
    if (this.dirtyT > 0 && (this.dirtyT -= dt) <= 0) { this.dirtyT = 0; if (this.work) this.campos.refresh(this.work.f); }
    for (const b of [this.shop?.beam, ...this.coops.map(c => c.beam)]) if (b) b.userData.col.material.opacity = 0.2 + 0.08 * Math.sin(performance.now() / 330);
    if (this.falling.length) this.#fallStep(dt);
    // trabajo con el tractor
    const w = this.work;
    if (w) {
      if (driving !== w.car) { this.#tool(w.car, null); this.toast(`${LABOR[w.kind][0]} a medias`, 'Vuelve con el tractor cuando quieras para acabar (menú de la finca)'); this.work = null; this.auto = null; this.route = null; this.#panelOff(); this.save(); return ''; }
      if (w.kind === 'limpiar' || this.campos.at(pos.x, pos.z) === w.f) this.#step(w, pos);
      w.car.toolMesh?.userData.anim?.(dt, Math.abs(w.car.speed || 0), this.t);
      if (this.work === w && (this.pT = (this.pT || 0) - dt) <= 0) { this.pT = 0.16; this.#panel(w); }
      // la guía en el mapa: lo que queda del recorrido desde donde vas
      if (this.work === w && w.path) {
        if (w.kind === 'limpiar') { const t = w.trees.filter(q => !q.gone).sort((p, q) => Math.hypot(p.x - pos.x, p.z - pos.z) - Math.hypot(q.x - pos.x, q.z - pos.z))[0]; this.route = t ? [[pos.x, pos.z], [t.x, t.z]] : null; }
        else { const P = w.path; for (let k = w.gi; k < Math.min(P.length, w.gi + 12); k++) if (Math.hypot(P[k][0] - pos.x, P[k][1] - pos.z) < 5) w.gi = k + 1; this.route = [[pos.x, pos.z], ...P.slice(w.gi, w.gi + 40)]; }
      }
      return '';
    }
    this.route = null;
    if (this.droneOn) return ''; // (3.3.95, Darío) volando el dron no se ofrece comprar parcelas ni fincas (ni nada de la granja a pie)
    // tiendas
    const near = (s) => s && Math.hypot(pos.x - s.spot[0], pos.z - s.spot[1]) < 7;
    if (near(this.shop)) { if (driving && Math.abs(driving.speed) > 1.5) return '🌱 Para en Agro Valde'; this.offer = { id: 'agro', text: this.#stockTotal() >= 1 ? '🌱 Agro Valde: semillas, maquinaria y vender' : '🌱 Agro Valde: semillas y maquinaria', go: () => this.showShop() }; return ''; }
    for (const c of this.coops) if (near(c)) { if (driving && Math.abs(driving.speed) > 1.5) return '🌾 Para en la cooperativa'; this.offer = { id: 'coop' + c.name, text: `🌾 ${c.name}: vender cosecha y leña, comprar plantones`, go: () => this.showCoop(c) }; return ''; }
    // carteles de las fincas
    for (const f of this.sale) {
      if (Math.abs(f.gate[0] - pos.x) > 9 || Math.abs(f.gate[1] - pos.z) > 9 || Math.hypot(f.gate[0] - pos.x, f.gate[1] - pos.z) > 7) continue;
      if (f.remote) return `🔒 Finca de ${f.remote.n}`;
      if (!this.mine(f)) { this.buyable = { f, text: `Comprar la finca (${ha(f.a)}) por ${eur(f.price)}` }; return `🏷️ Finca en venta: ${ha(f.a)} por ${eur(f.price)}`; } // (3.3.82) con su propio botón, no con la acción
    }
    // (3.3.47, Darío) en tu finca o en su linde, parado con el tractor: «¿qué quieres hacer?»
    const f = this.#ownNear(pos);
    if (f) {
      const o = this.state.own[f.id], tractor = driving?.kind === 'tractor', st = o.crop && o.full ? this.stage(o) : 0;
      const what = !o.crop ? '' : !o.full ? '🌱 Siembra a medias' : st < 1 ? `🌱 ${CULTIVOS[o.crop].name}: ${Math.round(st * 100)} % crecido (faltan ${Math.ceil((1 - st) * SEMILLAS[o.crop].min)} min)` : `🌾 ${CULTIVOS[o.crop].name} listo para cosechar`;
      const fr = !driving && inPoly(pos.x, pos.z, f.p) ? this.#fruitNear(f, pos) : null;
      if (!fr && !driving && !this.#plantones() && inPoly(pos.x, pos.z, f.p)) { const all = this.#ripeIn(f); if (all.length) // lejos de los frutales: la cuadrilla
        this.offers.push({ id: `frutaall${f.id}:${all.length}`, text: `🧺 Recoger la fruta madura de la finca con una cuadrilla (${all.length} ${all.length === 1 ? 'árbol' : 'árboles'}, ${kgs(all.reduce((t, a) => t + this.#fruitKg(a), 0) * (1 - CUADRILLA))})`, go: () => this.#pick(f, this.#ripeIn(f), true) }); }
      if (fr) { // (3.3.67, Darío) a pie, junto a un frutal tuyo con la fruta madura: recogerla
        const S = ARBOLES[SP[fr[2]]], F = FRUTOS[S.fruto], all = this.#ripeIn(f), kgAll = all.reduce((t, a) => t + this.#fruitKg(a), 0);
        this.offers.push({ id: `fruta${tkey(fr[0], fr[1])}:${fr[4] || 0}`, text: `${F.icon} Recoger ${F.name.toLowerCase()} de este ${S.name.toLowerCase()} (unos ${kgs(this.#fruitKg(fr))})`, go: () => { this.tn = 0; this.#pick(f, [fr], false); } });
        if (all.length > 1) this.offers.push({ id: `frutaall${f.id}:${all.length}`, text: `🧺 Recoger toda la fruta madura de la finca con una cuadrilla (${all.length} árboles, ${kgs(kgAll * (1 - CUADRILLA))})`, go: () => this.#pick(f, this.#ripeIn(f), true) });
        return `${F.icon} ${S.name} con ${F.name.toLowerCase()} maduras${enTemporada(S.fruto) ? '' : ' (fuera de temporada: pocas)'}${all.length > 1 ? ` · ${all.length} frutales listos en la finca` : ''}`;
      }
      if (!driving && this.#plantones() && inPoly(pos.x, pos.z, f.p)) { // (3.3.52) a pie, con plantones: plantar uno aquí
        const sp = this.#spNow(), S = ARBOLES[sp], others = SP.filter(k => k !== sp && this.state.plantones[k] > 0);
        this.offers.push({ id: `plantar${f.id}:${sp}:${(o.arb || []).length}`, text: `${S.icon} Plantar aquí un ${S.name.toLowerCase()} (te quedan ${this.state.plantones[sp]})`, go: () => this.#plantHere(f, pos, sp) });
        if (others.length) this.offers.push({ id: `plantsp${sp}`, text: `🔁 Plantar otra especie: ${ARBOLES[others[0]].name.toLowerCase()}`, go: () => { this.plantSp = others[0]; } });
        return `🌳 ${(o.arb || []).length} árboles plantados${what ? ' · ' + what : ''}`;
      }
      if (!driving) { const t = this.#treeNear(f, pos); if (t) { // (3.3.64) a pie, junto a un árbol de tu parcela: talarlo con la motosierra
        if (!this.state.aperos.motosierra) return `🪚 Este árbol es tuyo: con una motosierra (${eur(MAQUINAS.find(q => q.id === 'motosierra').precio)} en Agro Valde) lo talas a pie`;
        this.offers.push({ id: `motosierra${tkey(t.x, t.z)}`, text: '🪚 Talar este árbol (es tuyo)', go: () => this.#saw(f, t, pos) }); return `🪚 Árbol de tu parcela${what ? ' · ' + what : ''}`; } }
      if (!tractor) return what ? `${what} · trae un tractor para trabajarla` : '🚜 Para trabajar tu finca trae un tractor (Agro Valde o el concesionario)';
      if (Math.abs(driving.speed) > 2) return '🚜 Para el tractor para ver qué hacer en tu finca';
      this.offer = { id: 'fincamenu' + f.id, text: '🚜 Tu finca: ¿qué quieres hacer?', go: () => this.showFinca(f, driving) };
      return what;
    }
    // (3.3.64, Darío: «poder adquirirlos, cualquiera») la parcela en la que estás, si no es tuya: a pie o parado, se compra
    const pf = Math.abs(pos.y - this.world.terrain.height(pos.x, pos.z)) < 4 && (driving || !player.inCar) ? this.#forSale(pos, driving) : null; // ni volando ni en la lancha
    this.pfShow = pf;
    if (!pf && this.pfOther) { const o = this.pfOther; this.pfShow = o; this.pfColor = 0xe0503a; return `🔒 Parcela de ${o.remote.n} · ${ha(o.a)}: lo que hay dentro es suyo`; }
    if (pf) { const price = this.#priceOf(pf);
      this.buyable = { f: pf, text: `Comprar esta parcela por ${eur(price)}` }; // (3.3.82, Darío: con E se compraban sin querer) botón propio: K, 🏷️ en pantalla o mantener A
      return `🏷️ Parcela de ${ha(pf.a)} · ${this.#kindOf(pf)} · ${eur(price)}`; }
    return '';
  }
  // (3.3.82) el botón de comprar terreno: aparte del de acción, para no comprar sin querer
  #buyBtn() {
    const B = this.buyable;
    if (!this.buyEl) { const el = this.buyEl = document.createElement('div'); el.id = 'parcelab'; el.innerHTML = '<b></b><small></small>'; document.body.appendChild(el);
      const go = (e) => { e.preventDefault(); e.stopPropagation(); this.wantBuy = true; }; el.addEventListener('click', go); el.addEventListener('touchstart', go, { passive: false }); }
    if (this.wantBuy) { this.wantBuy = false; if (B) this.#buy(B.f); }
    const el = this.buyEl, k = B ? B.f.id + B.text : '';
    if (k === this.buyK) return; this.buyK = k; el.classList.toggle('on', !!B); if (!B) return;
    el.querySelector('b').textContent = '🏷️ ' + B.text; el.querySelector('small').textContent = document.body.classList.contains('pad') ? 'mantén A' : document.body.classList.contains('touch') ? 'toca aquí' : 'tecla K';
  }
  buyNow() { this.wantBuy = true; }
  #forSale(pos, driving) {
    if (this.still < 1 || driving && (Math.abs(driving.speed) > 1 || driving.kind === 'plane' || driving.kind === 'heli')) return null;
    const f = this.campos.at(pos.x, pos.z) || this.parcelas?.at(pos.x, pos.z);
    if (!f || f.noFarm || this.mine(f) || f.a > 600000) return null;
    if (!f.remote) { const e = this.mundo?.p?.[this.pidOf(f)]; if (e && e.o !== this.me) f.remote = { n: e.n || 'otro jugador', o: e.l ? this.#fromShare(e.l) : { crop: null, arb: [] }, key: '', pid: this.pidOf(f) }; } // (3.3.71) aunque aún no se haya cargado su forma
    if (f.remote) { this.pfOther = f; return null; } // (3.3.70) de otro jugador: no se vende
    if (this.outer?.waterAt?.(f.c[0], f.c[1]) != null && this.outer.waterAt(pos.x, pos.z) != null) return null; // bajo un embalse
    return f;
  }
  // el árbol de tu finca más cerca de ti (a menos de 3,5 m)
  #treeNear(f, pos) {
    if ((this.tn = (this.tn || 0) - 1) > 0 && this.tnF === f) return this.tnT && Math.hypot(this.tnT.x - pos.x, this.tnT.z - pos.z) < 3.5 && !this.tnT.gone ? this.tnT : null;
    this.tn = 10; this.tnF = f; let best = null, bd = 3.5;
    for (const t of this.#treesOf(f)) { const d = Math.hypot(t.x - pos.x, t.z - pos.z); if (d < bd) { bd = d; best = t; } }
    return this.tnT = best;
  }
  #saw(f, t, pos) {
    const w = { f, kg: 0 }; t.gone = true; this.#fell(w, t, pos); this.tn = 0; this.save();
    const left = this.#treesOf(f).length;
    this.toast('🪚 ¡Árbol talado!', `${kgs(w.kg)} de leña a tu almacén (la compran Agro Valde, las cooperativas y algunos comercios). ${left ? `Quedan ${left} en esta parcela` : 'Ya no quedan árboles en esta parcela'}`);
  }
  // tu finca en la que estás, o junto a cuya linde estás (a menos de NEAR m)
  #ownNear(pos) {
    const f = this.campos.at(pos.x, pos.z); if (f && this.mine(f)) return f;
    for (const id in this.state.own) { const g = this.sale.find(q => q.id === id); if (!g || pos.x < g.x0 - NEAR || pos.x > g.x1 + NEAR || pos.z < g.z0 - NEAR || pos.z > g.z1 + NEAR) continue; if (toEdge(pos.x, pos.z, g.p) < NEAR) return g; }
    return null;
  }
  // el menú de la finca: las labores en orden, cada una conduciendo tú o con el GPS
  showFinca(f, car) {
    this.#box(() => {
      const o = this.state.own[f.id], A = this.state.aperos, st = o.crop && o.full ? this.stage(o) : 0, nT = this.#treesOf(f).length, monte = !o.crop && nT > f.a * MONTE; // (3.3.64) en un monte no se siembra hasta quitar los árboles
      const need = f.a / 10000, seeds = Object.keys(SEMILLAS).filter(k => (this.state.seeds[k] || 0) >= need - 1e-6);
      const falta = (k) => { const m = MAQUINAS.find(q => q.id === APERO[k]); return !m || A[APERO[k]] ? '' : `Te falta: ${m.icon} ${m.name.toLowerCase()} (${eur(m.precio)} en Agro Valde)`; };
      const btns = (k, extra = '') => falta(k) ? '' : `<div class="fb"><button data-go="${k}" data-m="man"${extra}>🕹️ Conduzco yo</button><button data-go="${k}" data-m="gps"${extra}>🛰️ Automático (GPS)</button></div>`;
      const row = (ico, name, state, k, can, extra) => `<div class="ii ${state.startsWith('✔') ? 'got' : ''}"><i>${ico}</i><div><b>${name}</b><small>${state}${can && falta(k) ? ' · ' + falta(k) : ''}</small>${can ? (extra ?? btns(k)) : ''}</div></div>`;
      const sow = !o.crop ? (seeds.length ? (falta('siembra') ? '' : seeds.map(k => `<div class="fb"><b>${CULTIVOS[k].name}</b><button data-go="siembra" data-m="man" data-c="${k}">🕹️ Yo</button><button data-go="siembra" data-m="gps" data-c="${k}">🛰️ GPS</button></div>`).join('')) : '') : null;
      const arb = o.arb || [], grandes = arb.filter(a => this.#arbStage(a) >= 1).length, plantados = this.#treesOf(f).filter(t => t.i === -2).length, pSp = SP.filter(k => this.state.plantones[k] > 0);
      const plantEx = falta('plantar') ? '' : pSp.length ? `<div class="fb"><b>Marco</b>${MARCOS.map(m => `<button data-marco="${m}"${this.marco === m ? ' class="on"' : ''}>${this.marco === m ? '✔ ' : ''}${m} m</button>`).join('')}</div>`
        + pSp.map(k => `<div class="fb"><b>${ARBOLES[k].icon} ${ARBOLES[k].name} (${this.state.plantones[k]})</b><button data-go="plantar" data-m="man" data-c="${k}">🕹️ Yo</button><button data-go="plantar" data-m="gps" data-c="${k}">🛰️ GPS</button></div>`).join('') : '';
      const fru = arb.filter(a => ARBOLES[SP[a[2]]].fruto), ripe = this.#ripeIn(f), soon = fru.filter(a => this.#arbStage(a) >= 1 && !this.#ripe(a)).map(a => this.#fruitAt(a));
      const fruSt = fru.length ? (ripe.length ? `${ripe.length} ${ripe.length === 1 ? 'frutal tiene' : 'frutales tienen'} la fruta madura (${kgs(ripe.reduce((t, a) => t + this.#fruitKg(a), 0))}): a pie, ponte a su lado para recogerla tú, o que la recoja una cuadrilla` : soon.length ? `${fru.length} frutales: la próxima fruta madura en ${Math.max(1, Math.ceil((Math.min(...soon) - Date.now()) / 60000))} min` : `${fru.length} frutales plantados: darán fruta cuando sean grandes`) : '';
      const plantSt = `${arb.length ? `${arb.length} plantados${grandes ? ` (${grandes} ya grandes)` : ''} · ` : ''}${pSp.length ? `Elige la distancia entre árboles (marco) y la especie: a ${this.marco} m caben unos ${Math.round(f.a / (this.marco * this.marco))}` : 'Compra plantones en una cooperativa o en Agro Valde'} · A pie, con plantones, los plantas uno a uno donde quieras`;
      return `<div class="rkh"><b>🚜 Tu finca · ${ha(f.a)}</b><button data-r="x">✕</button></div>
      <p>¿Qué quieres hacer? Elige la labor y si llevas tú el tractor (con la guía en el mapa) o va solo con el GPS; tocando la dirección tomas el control.</p>
      <div class="it">
        ${row('🪓', 'Limpiar el terreno', nT ? `Hay ${nT} ${nT === 1 ? 'árbol' : 'árboles'} dentro${plantados ? ` (${plantados} plantados por ti, ya grandes)` : ''}: se talan y se retiran (dan leña)` : '✔ Sin árboles dentro', 'limpiar', nT > 0)}
        ${monte ? row('⛏️', 'Arar y sembrar', `Es monte (${nT} árboles): primero límpiala con la pala o tala los árboles a pie con la motosierra; luego podrás ararla y sembrar cereal`, 'arar', false) : `${row('⛏️', 'Arar', o.arada ? '✔ Arada (+25 % de cosecha)' : o.crop ? 'Ya está sembrada' : 'Opcional: +25 % de cosecha', 'arar', !o.crop && !o.arada)}
        ${row('🌱', 'Sembrar', o.crop ? (o.full ? `✔ Sembrada de ${CULTIVOS[o.crop].name.toLowerCase()}` : `${CULTIVOS[o.crop].name}: siembra a medias`) : seeds.length ? 'Elige qué sembrar' : `No tienes semilla para ${ha(f.a)}: cómprala en Agro Valde`, 'siembra', !o.crop ? seeds.length > 0 : !o.full, o.crop ? undefined : sow)}`}
        ${row('💧', 'Fumigar', o.fumigada ? '✔ Fumigada (+15 % de cosecha)' : o.crop && o.full && st < 1 ? 'Mientras crece: +15 % de cosecha' : 'Después de sembrar, mientras crece', 'fumigar', !!(o.crop && o.full && st < 1 && !o.fumigada))}
        ${row('🌾', 'Cosechar', o.crop && o.full ? (st < 1 ? `${CULTIVOS[o.crop].name}: ${Math.round(st * 100)} % crecido, faltan ${Math.ceil((1 - st) * SEMILLAS[o.crop].min)} min` : '¡Lista para cosechar!') : 'Cuando haya crecido lo sembrado', 'cosecha', !!(o.crop && o.full && st >= 1))}
        ${row('🌳', 'Plantar árboles', plantSt, 'plantar', pSp.length > 0, plantEx)}
        ${fruSt ? row('🧺', 'Recoger la fruta', fruSt, 'fruta', ripe.length > 0, `<div class="fb"><button data-fruta>🧺 Con una cuadrilla (se lleva el ${Math.round(CUADRILLA * 100)} %)</button></div>`) : ''}
      </div>`;
    }, (box, draw) => {
      for (const b of box.querySelectorAll('[data-marco]')) b.addEventListener('click', () => { this.marco = +b.dataset.marco; draw(); });
      box.querySelector('[data-fruta]')?.addEventListener('click', () => { this.#pick(f, this.#ripeIn(f), true); draw(); });
      for (const b of box.querySelectorAll('[data-go]')) b.addEventListener('click', () => { box.remove(); this.#start(b.dataset.go, f, car, { gps: b.dataset.m === 'gps', crop: b.dataset.c || null }); });
    });
  }
  #box(html, bind) {
    document.getElementById('rankbox')?.remove();
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox';
    const draw = () => { box.innerHTML = `<div class="rk">${html()}</div>`; box.querySelector('[data-r=x]').addEventListener('click', () => box.remove()); bind(box, draw); };
    draw(); document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  }
  #mineList() {
    const ids = Object.keys(this.state.own); if (!ids.length) return '<p>Aún no tienes fincas. Cualquier parcela de alrededor de los pueblos se compra: métete en ella a pie (o para el coche dentro) y verás su linde en amarillo y lo que cuesta. También hay carteles rojos de «SE VENDE» (salen en el mapa).</p>';
    return '<div class="it">' + ids.map(id => { const f = this.campos.list.find(q => q.id === id), o = this.state.own[id]; if (!f) return '';
      const st = o.crop && o.full ? this.stage(o) : 0, what = !o.crop ? (o.rastrojo ? 'Segada, lista para sembrar' : 'Sin sembrar') : !o.full ? `${CULTIVOS[o.crop].name}: siembra a medias` : st >= 1 ? `${CULTIVOS[o.crop].name}: ¡lista para cosechar!` : `${CULTIVOS[o.crop].name}: ${Math.round(st * 100)} % crecido`;
      const rp = this.#ripeIn(f).length, arb = o.arb?.length ? ` · 🌳 ${o.arb.length} árboles plantados (${o.arb.filter(a => this.#arbStage(a) >= 1).length} grandes)${rp ? ` · 🧺 ${rp} con fruta madura` : ''}` : '';
      return `<div class="ii"><i>🌾</i><div><b>${esc(f.name || this.villageName(f.c[0], f.c[1]))} · ${ha(f.a)}</b><small>${what}${arb}</small></div></div>`; }).join('') + '</div>';
  }
  showShop() {
    const need = Object.keys(this.state.own).map(id => this.campos.list.find(q => q.id === id)?.a || 0);
    this.#box(() => `<div class="rkh"><b>🌱 Agro Valde · semillas</b><button data-r="x">✕</button></div>
      <p>Tienes <b>${eur(this.wallet.money)}</b>. La semilla se vende por hectáreas: compra la que necesite tu finca y siémbrala con un tractor.</p>
      <h4>Semillas</h4><div class="it">${Object.entries(SEMILLAS).map(([k, s]) => { const has = this.state.seeds[k] || 0;
        return `<div class="ii"><i>${k === 'patata' ? '🥔' : k === 'alfalfa' ? '☘️' : '🌾'}</i><div><b>${CULTIVOS[k].name}</b><small>${s.precio} €/ha · madura en ${s.min} min · ${s.kg.toLocaleString('es-ES')} kg/ha a ${s.eur.toFixed(2).replace('.', ',')} €/kg${has ? ` · tienes para ${has.toFixed(2).replace('.', ',')} ha` : ''}</small></div>
          ${[...new Set(need.filter(a => a > 0).map(a => Math.ceil(a / 2500) / 4))].slice(0, 3).map(h => `<button data-k="${k}" data-h="${h}" ${this.wallet.money < s.precio * h ? 'disabled' : ''}>${String(h).replace('.', ',')} ha · ${eur(s.precio * h)}</button>`).join('') || `<button data-k="${k}" data-h="1" ${this.wallet.money < s.precio ? 'disabled' : ''}>1 ha · ${eur(s.precio)}</button>`}</div>`; }).join('')}</div>
      <h4>Maquinaria y aperos</h4><div class="it">${MAQUINAS.map(q => { const has = q.id !== 'tractor' && this.state.aperos[q.id];
        return `<div class="ii ${has ? 'got' : ''}"><i>${q.icon}</i><div><b>${q.name}</b><small>${q.desc}</small></div>${has ? '<span>✔ Tuyo</span>' : `<button data-m="${q.id}" ${this.wallet.money < q.precio ? 'disabled' : ''}>Comprar · ${eur(q.precio)}</button>`}</div>`; }).join('')}</div>
      ${this.state.aperos.dron ? `<h4>Fumigar con el dron</h4>${this.fumiga?.active ? '<p>Ya tienes un encargo de fumigación en marcha.</p>' : '<p><button data-fd>🛸 Pedir un encargo de fumigación cerca</button></p>'}` : ''}
      ${this.#viveroHtml()}
      <h4>Vender tu cosecha y tu leña</h4>${this.#stockHtml('Aquí también te compramos el grano que coseches y la leña de los árboles que tales, al mismo precio que las cooperativas.')}
      <h4>Tus fincas</h4>${this.#mineList()}`,
    (box, draw) => {
      box.querySelector('[data-sell]')?.addEventListener('click', () => this.#sellAll(draw)); this.#bindVivero(box, draw);
      for (const b of box.querySelectorAll('[data-m]')) b.addEventListener('click', () => {
        const q = MAQUINAS.find(m => m.id === b.dataset.m); if (!q || this.wallet.money < q.precio) return;
        if (q.id === 'tractor') { const s = this.shop.site, x = s.x + Math.sin(s.h) * 12, z = s.z + Math.cos(s.h) * 12; const c = this.spawnVehicle?.('tractor', 0x2f7d32, x, z, s.h + Math.PI / 2); if (!c) return; c.owned = true; c.papeles = true; }
        else this.state.aperos[q.id] = true;
        this.wallet.money -= q.precio; act('compra', `${q.icon} ${q.name.toLowerCase()}`); this.save(); this.sound?.('ok'); this.toast(`${q.icon} ${q.name}`, q.id === 'tractor' ? `Te espera en la puerta: -${eur(q.precio)}` : `Comprado: -${eur(q.precio)}`); this.onBuy?.(q.id); draw(); });
      box.querySelector('[data-fd]')?.addEventListener('click', () => { const p = this.shop.site; if (this.fumiga?.beginDrone({ x: p.x, z: p.z })) { box.remove(); } else this.toast('🛸 Fumigación', 'Ahora no hay campos para fumigar cerca'); });
      for (const b of box.querySelectorAll('[data-k]')) b.addEventListener('click', () => {
      const k = b.dataset.k, h = +b.dataset.h, cost = Math.round(SEMILLAS[k].precio * h); if (this.wallet.money < cost) return;
      this.wallet.money -= cost; this.state.seeds[k] = +((this.state.seeds[k] || 0) + h).toFixed(3); this.save(); this.sound?.('ok');
      this.toast('🌱 Semilla comprada', `${CULTIVOS[k].name} para ${String(h).replace('.', ',')} ha: -${eur(cost)}`); draw(); }); });
  }
  // (3.3.51) lo que tienes en el almacén (grano y leña) y su venta: en la cooperativa y también en Agro Valde
  #stockTotal() { return Object.entries(this.state.grano).reduce((a, [k, kg]) => a + kg * (SEMILLAS[k]?.eur || 0), 0) + (this.state.madera || 0) * LENA_EUR + Object.entries(this.state.fruta).reduce((a, [k, kg]) => a + kg * (FRUTOS[k]?.eur || 0), 0); }
  // (3.3.67) lo que hay de cada cosa (grano, fruta o leña), su precio, su nombre y su icono
  #have(k) { return k === 'lena' ? this.state.madera || 0 : FRUTOS[k] ? this.state.fruta[k] || 0 : this.state.grano[k] || 0; }
  #take(k, kg) { if (k === 'lena') this.state.madera -= kg; else if (FRUTOS[k]) this.state.fruta[k] = Math.round((this.state.fruta[k] - kg) * 10) / 10; else this.state.grano[k] -= kg; }
  #eurKg(k) { return k === 'lena' ? LENA_EUR : FRUTOS[k] ? FRUTOS[k].eur : SEMILLAS[k].eur; }
  #label(k) { return k === 'lena' ? LENA_NAME : FRUTOS[k] ? FRUTOS[k].name : CULTIVOS[k].name; }
  #icon(k) { return k === 'lena' ? '🪵' : FRUTOS[k] ? FRUTOS[k].icon : k === 'patata' ? '🥔' : '🌾'; }
  #stockHtml(empty) {
    const g = Object.entries(this.state.grano).filter(([, kg]) => kg > 0), m = this.state.madera || 0, fr = Object.entries(this.state.fruta).filter(([, kg]) => kg > 0);
    if (!g.length && !m && !fr.length) return `<p>${empty}</p>`;
    return `<div class="it">${g.map(([k, kg]) => `<div class="ii"><i>🌾</i><div><b>${CULTIVOS[k].name}</b><small>${kgs(kg)} × ${SEMILLAS[k].eur.toFixed(2).replace('.', ',')} €/kg</small></div><span>${eur(kg * SEMILLAS[k].eur)}</span></div>`).join('')}
      ${fr.map(([k, kg]) => `<div class="ii"><i>${FRUTOS[k].icon}</i><div><b>${FRUTOS[k].name}</b><small>${kgs(kg)} × ${FRUTOS[k].eur.toFixed(2).replace('.', ',')} €/kg</small></div><span>${eur(kg * FRUTOS[k].eur)}</span></div>`).join('')}
      ${m ? `<div class="ii"><i>🪵</i><div><b>Leña</b><small>${kgs(m)} × ${LENA_EUR.toFixed(2).replace('.', ',')} €/kg</small></div><span>${eur(m * LENA_EUR)}</span></div>` : ''}</div>
      <p><button data-sell>Vender todo · ${eur(this.#stockTotal())}</button></p>`;
  }
  #sellAll(draw) {
    const v = Math.round(this.#stockTotal()); if (!v) return; const m = this.state.madera || 0, fr = Object.values(this.state.fruta).some(kg => kg > 0);
    this.wallet.money += v; this.state.grano = {}; this.state.madera = 0; this.state.fruta = {}; this.save(); this.sound?.('ok');
    this.toast(fr ? '🧺 Todo vendido' : m ? '🌾 Cosecha y leña vendidas' : '🌾 Cosecha vendida', `+${eur(v)}`); draw();
  }
  // ---------- (3.3.51, Darío) vender a restaurantes y comercios: lo que usan, algo más caro, en poca cantidad ----------
  buysFrom(tipo) { const B = COMPRAN_GRANJA[tipo]; if (!B) return false; return Object.keys(B).some(k => k !== 'max' && this.#have(k) > 0); }
  sellTo(r, next) {
    const B = COMPRAN_GRANJA[r.tipo], key = r.name + '@' + (r.door?.[0] | 0), title = `${r.icon || '🏪'} ${esc(r.name)}`;
    const left = () => { const q = this.sold.get(key); return q && performance.now() - q.t < 20 * 60e3 ? Math.max(0, B.max - q.kg) : B.max; };
    const offer = () => { let cap = left(); const out = [];
      for (const k of Object.keys(B)) { if (k === 'max' || cap <= 0) continue; const have = this.#have(k); if (have <= 0) continue;
        const kg = Math.min(have, cap), pr = this.#eurKg(k) * B[k]; cap -= kg; out.push({ k, kg, pr, eur: Math.round(kg * pr) }); }
      return out; };
    this.#box(() => { const o = offer(), tot = o.reduce((a, q) => a + q.eur, 0), what = Object.keys(B).filter(k => k !== 'max').map(k => this.#label(k).toLowerCase()).join(', ');
      return `<div class="rkh"><b>${title}</b><button data-r="x">✕</button></div>
      <p>Te compran ${what}, algo mejor pagado que en la cooperativa, pero solo para lo que gastan: hasta ${kgs(B.max)} cada vez.</p>
      ${o.length ? `<div class="it">${o.map(q => `<div class="ii"><i>${this.#icon(q.k)}</i><div><b>${this.#label(q.k)}</b><small>${kgs(q.kg)} × ${q.pr.toFixed(3).replace(/0$/, '').replace('.', ',')} €/kg</small></div><span>${eur(q.eur)}</span></div>`).join('')}</div>
        <p><button data-sellb>Vendérselo · ${eur(tot)}</button></p>` : `<p>${left() <= 0 ? 'Por ahora ya no necesitan más: vuelve dentro de un rato.' : 'No tienes nada de lo que compran aquí.'}</p>`}
      <p><button data-next>${r.tipo === 'restaurante' || r.tipo === 'bar' ? '🍽️ Tomar algo' : '🛒 Comprar algo'}</button></p>`; },
    (box, draw) => {
      box.querySelector('[data-next]')?.addEventListener('click', () => { box.remove(); next?.(); });
      box.querySelector('[data-sellb]')?.addEventListener('click', () => { const o = offer(); if (!o.length) return; let v = 0, kgT = 0;
        for (const q of o) { this.#take(q.k, q.kg); v += q.eur; kgT += q.kg; }
        const prev = this.sold.get(key), fresh = !prev || performance.now() - prev.t >= 20 * 60e3; this.sold.set(key, { t: fresh ? performance.now() : prev.t, kg: (fresh ? 0 : prev.kg) + kgT });
        this.wallet.money += v; this.save(); this.sound?.('ok'); this.toast('💶 Vendido', `${kgs(kgT)} a ${r.name}: +${eur(v)}`); draw(); });
    });
  }
  // ---------- (3.3.51, Darío) tu almacén: todo lo que tienes y dónde se vende ----------
  showAlmacen(caza) {
    const kgT = (kg) => kg < 10 ? kg.toFixed(1).replace('.', ',') : String(Math.round(kg));
    const quien = (k) => Object.entries(COMPRAN_GRANJA).filter(([, B]) => B[k]).map(([t]) => ({ panaderia: 'panaderías', restaurante: 'restaurantes', tienda: 'tiendas y fruterías', bar: 'bares', carniceria: 'carnicerías' })[t]).join(', ');
    const best = (it) => { let b = 0, w = ''; for (const t in COMPRAN) { if (t === 'pescaderia') continue; const v = precio(it, t); if ((COMPRAN[t] || {})[PRODUCTOS[it.k]?.cat] && v > b) { b = v; w = t; } } return [b, w]; };
    const TN = { carniceria: 'carnicería', restaurante: 'restaurante', tienda: 'tienda', pescaderia: 'pescadería' };
    this.#box(() => {
      const g = Object.entries(this.state.grano).filter(([, kg]) => kg > 0), m = this.state.madera || 0, sd = Object.entries(this.state.seeds).filter(([, h]) => h > 0.001), fr = Object.entries(this.state.fruta).filter(([, kg]) => kg > 0);
      const items = caza?.s?.items || [], ap = MAQUINAS.filter(q => q.id !== 'tractor' && this.state.aperos[q.id]);
      const coopN = this.coops.map(c => c.name.replace('Cooperativa de ', '').replace('Cooperativa del ', 'del ')).join(', ');
      return `<div class="rkh"><b>📦 Tu almacén</b><button data-r="x">✕</button></div>
      <p>Tienes <b>${eur(this.wallet.money)}</b>.</p>
      <h4>🌾 Cosecha y leña</h4>${g.length || m ? `<div class="it">${g.map(([k, kg]) => `<div class="ii"><i>${k === 'patata' ? '🥔' : '🌾'}</i><div><b>${CULTIVOS[k].name} · ${kgs(kg)}</b><small>En la cooperativa ${eur(kg * SEMILLAS[k].eur)}${quien(k) ? ` · algo más en ${quien(k)} (poco cada vez)` : ''}</small></div></div>`).join('')}
        ${m ? `<div class="ii"><i>🪵</i><div><b>Leña · ${kgs(m)}</b><small>En la cooperativa ${eur(m * LENA_EUR)} · algo más en ${quien('lena')} (poco cada vez)</small></div></div>` : ''}</div>
        <p><small>Compran todo: Agro Valde (en Valde) y las cooperativas (${esc(coopN)}). Están en el mapa.</small></p>` : '<p>Vacío. Cosecha tus fincas o limpia sus árboles (dan leña).</p>'}
      ${fr.length ? `<h4>🧺 Fruta</h4><div class="it">${fr.map(([k, kg]) => `<div class="ii"><i>${FRUTOS[k].icon}</i><div><b>${FRUTOS[k].name} · ${kgs(kg)}</b><small>En la cooperativa ${eur(kg * FRUTOS[k].eur)}${quien(k) ? ` · algo más en ${quien(k)} (poco cada vez)` : ''}</small></div></div>`).join('')}</div>` : ''}
      <h4>🦌 Caza y pesca (${items.length})</h4>${items.length ? `<div class="it">${items.map(it => { const P = PRODUCTOS[it.k], [v, w] = best(it); return `<div class="ii"><i>${P.icon}</i><div><b>${P.name} · ${kgT(it.kg)} kg</b><small>${v ? `Hasta ${v} € en ${TN[w] || w}` : ''}</small></div></div>`; }).join('')}</div>
        <p><small>La caza, en la carnicería y los restaurantes; el pescado, en restaurantes, tiendas y pescaderías.</small></p>` : '<p>Nada. Con licencia y escopeta o caña (Armería El Tera, en Valde) puedes cazar y pescar.</p>'}
      ${sd.length ? `<h4>🌱 Semillas</h4><div class="rl">${sd.map(([k, h]) => `<span>${CULTIVOS[k].name}: para ${String(+h.toFixed(2)).replace('.', ',')} ha</span>`).join('')}</div>` : ''}
      ${this.#plantones() ? `<h4>🌳 Plantones</h4><div class="rl">${SP.filter(k => this.state.plantones[k] > 0).map(k => `<span>${ARBOLES[k].icon} ${ARBOLES[k].name}: ${this.state.plantones[k]}</span>`).join('')}</div>` : ''}
      ${ap.length ? `<h4>🚜 Aperos</h4><div class="rl">${ap.map(q => `<span>${q.icon} ${q.name}</span>`).join('')}</div>` : ''}
      <h4>🌾 Tus fincas</h4>${this.#mineList()}`; }, () => {});
  }
  showCoop(c = this.coop) {
    this.#box(() => `<div class="rkh"><b>🌾 ${esc(c?.name || 'Cooperativa')}</b><button data-r="x">✕</button></div>
      <p>Compramos toda tu cosecha y la leña al precio del día. Y tenemos plantones para repoblar.</p>
      ${this.#stockHtml('No tienes nada en el almacén. Cosecha tus fincas con el tractor (o limpia los árboles: dan leña) y vuelve.')}
      ${this.#viveroHtml()}
      <h4>Tus fincas</h4>${this.#mineList()}`,
    (box, draw) => { box.querySelector('[data-sell]')?.addEventListener('click', () => this.#sellAll(draw)); this.#bindVivero(box, draw); });
  }
}
