// Tu granja (pedido de Darío, 1.47): fincas en venta junto a los pueblos, semillas en la tienda agrícola de Valde,
// siembra y cosecha con el tractor, y la cooperativa de Rionegro del Puente que compra el grano.
// El cultivo crece con el tiempo de verdad (se guarda la hora de siembra), aunque cierres el juego.
import * as THREE from 'three';
import { textTex } from './models.js';
import { beam } from './missions.js';
import { CULTIVOS } from './campos.js';
import { BoxGrid, bbox } from './spatial.js';
import { act } from './actividad.js';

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
  { id: 'arado', name: 'Arado de vertedera', icon: '⛏️', precio: 250, desc: 'Ara la finca antes de sembrar: +25 % de cosecha' },
  { id: 'sembradora', name: 'Sembradora', icon: '🌱', precio: 400, desc: 'Para sembrar con el tractor' },
  { id: 'cosechadora', name: 'Cabezal de cosecha', icon: '🌾', precio: 900, desc: 'Se engancha al tractor para segar y recoger el grano' },
  { id: 'dron', name: 'Dron agrícola', icon: '🛸', precio: 1200, desc: 'Fumiga campos cercanos (encargos aquí, en Agro Valde). Se saca con B o 🛸' },
];
const APERO = { arar: 'arado', siembra: 'sembradora', cosecha: 'cosechadora' };
const LABOR = { arar: ['⛏️ Arado', 'arar'], siembra: ['🌱 Siembra', 'sembrar'], cosecha: ['🌾 Cosecha', 'cosechar'] };
const CELL = 4, SWATH = 3.6, DONE = 0.9;
const inPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const xi = p[i][0], zi = p[i][1], xj = p[j][0], zj = p[j][1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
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
  constructor({ scene, world, campos, roads, houses, villages, villageName, saved, toast, sound, wallet, center, spawnVehicle, fumiga, plano }) {
    Object.assign(this, { scene, world, campos, toast, sound, wallet, villageName, spawnVehicle, fumiga });
    this.state = { own: {}, seeds: {}, grano: {}, aperos: {} };
    try { const s = saved || JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.own) this.state = { own: s.own, seeds: s.seeds || {}, grano: s.grano || {}, aperos: s.aperos || {} }; } catch (_) {}
    this.offers = [];
    this.offer = null; this.hint = ''; this.work = null; this.cells = new Map();
    // fincas en venta: unas pocas cerca de cada pueblo, junto a un camino o carretera
    const R = roads.filter(r => r.k !== 'path' && r.k !== 'footway');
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
    this.coop = s2 && { ...nave(scene, world, s2, '🌾 COOPERATIVA DEL TERA', '#7a4a12', '#fff3d0', true), site: s2 };
    this.t = 0;
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch (_) {} this.onChange?.(); }
  mine(f) { return !!this.state.own[f.id]; }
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
    const T = this.world.terrain, [x, z, h] = f.gate, g = new THREE.Group(), mine = this.mine(f);
    const post = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.9 });
    for (const sx of [-0.7, 0.7]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2, 0.1), post); p.position.set(sx, 1, 0); p.castShadow = true; g.add(p); }
    const c = document.createElement('canvas'); c.width = 256; c.height = 140; const k = c.getContext('2d');
    k.fillStyle = mine ? '#2f6b2a' : '#c8261e'; k.fillRect(0, 0, 256, 140); k.fillStyle = '#fff'; k.fillRect(6, 6, 244, 128);
    k.fillStyle = mine ? '#2f6b2a' : '#c8261e'; k.textAlign = 'center'; k.font = 'bold 40px Valde, system-ui, sans-serif'; k.fillText(mine ? 'TU FINCA' : 'SE VENDE', 128, 50);
    k.fillStyle = '#222'; k.font = 'bold 26px Valde, system-ui, sans-serif'; k.fillText(mine ? ha(f.a) : `Finca ${ha(f.a)}`, 128, 88); if (!mine) k.fillText(eur(f.price), 128, 122);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const b = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.88), new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, side: THREE.DoubleSide })); b.position.y = 1.75; b.castShadow = true; g.add(b);
    g.position.set(x, T.height(x, z), z); g.rotation.y = h; this.scene.add(g); f.sign = g;
  }
  // lo que se ve en tus fincas: sembrado (por cuadros de 4 m), creciendo según la hora de siembra, y lo ya segado
  #look(f) {
    const o = this.state.own[f.id]; if (!o) return null;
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
  get flags() {
    const out = this.sale.map(f => [f.gate[0], f.gate[1], this.mine(f) ? 'finca' : 'fincav']);
    if (this.shop) out.push([this.shop.spot[0], this.shop.spot[1], 'agro']); if (this.coop) out.push([this.coop.spot[0], this.coop.spot[1], 'coop']);
    return out;
  }
  // la línea de arriba mientras siembras o cosechas
  line() {
    const w = this.work; if (!w) return '';
    const pc = Math.round(w.n / w.total * 100);
    return `${LABOR[w.kind][0]}${w.crop ? ' ' + CULTIVOS[w.crop].name.toLowerCase() : ''} con el tractor · <b>${pc} %</b> de ${Math.round(DONE * 100)} %`;
  }
  #buy(f) {
    if (this.wallet.money < f.price) { this.toast('🏷️ Finca', `Cuesta ${eur(f.price)} y tienes ${eur(this.wallet.money)}`); this.sound?.('fail'); return; }
    this.wallet.money -= f.price; this.state.own[f.id] = { crop: null }; act('compra', 'una finca para cultivar'); this.save(); this.#sign(f); this.campos.refresh(f); this.sound?.('ok');
    this.toast('🌾 ¡Finca comprada!', `${ha(f.a)} en ${f.name}. En Agro Valde (en Valde) tienes semillas, tractor y aperos: sembradora para sembrar y cabezal para cosechar`);
  }
  #start(kind, f, car) {
    const o = this.state.own[f.id], cells = this.#cells(f);
    if (!this.state.aperos[APERO[kind]]) { const m = MAQUINAS.find(q => q.id === APERO[kind]); this.toast(LABOR[kind][0], `Para ${LABOR[kind][1]} necesitas ${m.name.toLowerCase()} (${m.precio} € en Agro Valde)`); this.sound?.('fail'); return; }
    if (kind === 'arar') {
      this.work = { kind, f, crop: null, car, done: new Set(), n: 0, total: cells.list.length };
      this.toast('⛏️ A arar', 'Pasa con el tractor por toda la finca. Arada da un 25 % más de cosecha');
    } else if (kind === 'siembra') {
      const need = f.a / 10000, crop = Object.keys(SEMILLAS).find(k => (this.state.seeds[k] || 0) >= need - 1e-6);
      if (!crop) { this.toast('🌱 Sin semilla', `Para esta finca hace falta semilla para ${ha(f.a)}. Cómprala en Agro Valde`); return; }
      this.state.seeds[crop] = +((this.state.seeds[crop] || 0) - need).toFixed(3);
      Object.assign(o, { crop, t: 0, sown: [], cut: [], full: false, rastrojo: false, arada: o.arada }); this.save();
      this.work = { kind, f, crop, car, done: new Set(), n: 0, total: cells.list.length };
      this.toast('🌱 A sembrar', `${CULTIVOS[crop].name}: pasa con el tractor por toda la finca, como si la araras`);
    } else {
      this.work = { kind, f, crop: o.crop, car, done: new Set(o.cut || []), n: (o.cut || []).length, total: cells.list.length };
      this.toast('🌾 A cosechar', 'Pasa con el tractor por toda la finca para segarla');
    }
    this.#tool(car, kind); this.campos.refresh(f);
  }
  // el apero enganchado al tractor mientras trabaja
  #tool(car, kind) {
    if (car.toolMesh) { car.mesh.remove(car.toolMesh); car.toolMesh = null; }
    if (!kind) return;
    const g = new THREE.Group(), m = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, metalness: 0.3 }), add = (w, h, d, mt, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mt); o.position.set(x, y, z); o.castShadow = true; g.add(o); };
    if (kind === 'arar') { add(1.8, 0.15, 1.6, m(0xb3261e), 0, 0.7, -2.6); for (let k = -1; k <= 1; k++) add(0.12, 0.7, 0.5, m(0x777777), k * 0.6, 0.35, -2.8 + k * 0.4); }
    else if (kind === 'siembra') { add(2.6, 0.8, 1, m(0x1d4fa3), 0, 1.0, -2.6); add(2.8, 0.12, 0.3, m(0x333333), 0, 0.25, -2.9); }
    else { add(3.4, 0.7, 1.1, m(0xf2c230), 0, 0.6, 2.7); add(3.2, 0.12, 0.5, m(0x444444), 0, 0.25, 3.3); }
    const k = 1 / (car.mesh.scale.x || 1); g.scale.setScalar(k); car.mesh.add(g); car.toolMesh = g;
  }
  #step(w, p) {
    const o = this.state.own[w.f.id], cells = this.#cells(w.f), R2 = SWATH * SWATH; let got = 0;
    for (const [i, x, z] of cells.list) if (!w.done.has(i)) { const dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz < R2) { w.done.add(i); got++; } }
    if (!got) return;
    w.n += got; if (w.kind === 'siembra') o.sown = [...w.done]; else if (w.kind === 'cosecha') o.cut = [...w.done];
    this.dirtyT = this.dirtyT || 0.25;
    if (w.n / w.total >= DONE) {
      if (w.kind === 'arar') { o.arada = true; o.rastrojo = false; this.toast('⛏️ ¡Arada!', 'Ahora siémbrala: la cosecha saldrá un 25 % mayor'); }
      else if (w.kind === 'siembra') { o.full = true; o.sown = []; o.t = Date.now(); this.toast('🌱 ¡Sembrado!', `El ${CULTIVOS[w.crop].name.toLowerCase()} estará listo para cosechar en unos ${SEMILLAS[w.crop].min} minutos (cuenta aunque cierres el juego)`); }
      else {
        const s = SEMILLAS[w.crop], kg = Math.round(w.f.a / 10000 * s.kg * (o.arada ? 1.25 : 1)); this.state.grano[w.crop] = (this.state.grano[w.crop] || 0) + kg;
        Object.assign(o, { crop: null, t: 0, sown: [], cut: [], full: false, rastrojo: true, arada: false });
        this.toast('🌾 ¡Cosecha recogida!', `${kg.toLocaleString('es-ES')} kg de ${CULTIVOS[w.crop].name.toLowerCase()} a tu almacén. Véndelos en la Cooperativa del Tera (Rionegro del Puente)`);
      }
      this.sound?.('ok'); this.#tool(w.car, null); this.work = null; this.campos.refresh(w.f);
    }
    this.save();
  }
  update(dt, driving, player) {
    this.offer = null; this.offers = []; this.hint = ''; this.t += dt;
    const pos = driving ? driving.pos : player.pos;
    // los campos que crecen: rehacer de vez en cuando lo que se ve
    if ((this.tg = (this.tg || 0) - dt) <= 0) { this.tg = 20; for (const id in this.state.own) { const o = this.state.own[id]; if (o.crop && o.t && this.stage(o) < 1.0001) { const f = this.campos.list.find(q => q.id === id); if (f && Math.hypot(f.c[0] - pos.x, f.c[1] - pos.z) < 400) this.campos.refresh(f); } } }
    if (this.dirtyT > 0 && (this.dirtyT -= dt) <= 0) { this.dirtyT = 0; if (this.work) this.campos.refresh(this.work.f); }
    for (const b of [this.shop?.beam, this.coop?.beam]) if (b) b.userData.col.material.opacity = 0.2 + 0.08 * Math.sin(performance.now() / 330);
    // trabajo con el tractor
    const w = this.work;
    if (w) {
      if (driving !== w.car) { this.#tool(w.car, null); this.toast(w.kind === 'siembra' ? '🌱 Siembra a medias' : '🌾 Cosecha a medias', 'Vuelve con el tractor cuando quieras para acabar'); this.work = null; this.save(); return ''; }
      if (this.campos.at(pos.x, pos.z) === w.f) this.#step(w, pos);
      return '';
    }
    // tiendas
    const near = (s) => s && Math.hypot(pos.x - s.spot[0], pos.z - s.spot[1]) < 7;
    if (near(this.shop)) { if (driving && Math.abs(driving.speed) > 1.5) return '🌱 Para en Agro Valde'; this.offer = { id: 'agro', text: '🌱 Agro Valde: semillas', go: () => this.showShop() }; return ''; }
    if (near(this.coop)) { if (driving && Math.abs(driving.speed) > 1.5) return '🌾 Para en la cooperativa'; this.offer = { id: 'coop', text: '🌾 Cooperativa: vender la cosecha', go: () => this.showCoop() }; return ''; }
    // carteles de las fincas
    for (const f of this.sale) {
      if (Math.abs(f.gate[0] - pos.x) > 9 || Math.abs(f.gate[1] - pos.z) > 9 || Math.hypot(f.gate[0] - pos.x, f.gate[1] - pos.z) > 7) continue;
      if (!this.mine(f)) { this.offer = { id: 'finca' + f.id, text: `🏷️ Comprar la finca (${ha(f.a)}) por ${eur(f.price)}`, go: () => this.#buy(f) }; return ''; }
    }
    // en tu finca, con el tractor
    const f = this.campos.at(pos.x, pos.z);
    if (f && this.mine(f)) {
      const o = this.state.own[f.id], tractor = driving?.kind === 'tractor';
      if (!o.crop) {
        if (!tractor) return '🚜 Para trabajar tu finca trae un tractor (Agro Valde o el concesionario)';
        if (Math.abs(driving.speed) > 2) return '';
        if (!o.arada && this.state.aperos.arado) this.offers.push({ id: 'arar' + f.id, text: '⛏️ Arar tu finca (+25 % de cosecha)', go: () => this.#start('arar', f, driving) });
        this.offers.push({ id: 'sembrar' + f.id, text: '🌱 Sembrar tu finca', go: () => this.#start('siembra', f, driving) });
        this.offer = this.offers[0];
      } else if (!o.full) {
        if (tractor) this.offer = { id: 'sembrar2' + f.id, text: '🌱 Seguir sembrando', go: () => { this.work = { kind: 'siembra', f, crop: o.crop, car: driving, done: new Set(o.sown || []), n: (o.sown || []).length, total: this.#cells(f).list.length }; this.#tool(driving, 'siembra'); } };
        else return '🚜 Siembra a medias: vuelve con el tractor';
      } else {
        const st = this.stage(o);
        if (st < 1) return `🌱 ${CULTIVOS[o.crop].name}: ${Math.round(st * 100)} % crecido (faltan ${Math.ceil((1 - st) * SEMILLAS[o.crop].min)} min)`;
        if (!tractor) return `🌾 ${CULTIVOS[o.crop].name} listo para cosechar: trae un tractor`;
        this.offer = { id: 'cosecha' + f.id, text: `🌾 Cosechar el ${CULTIVOS[o.crop].name.toLowerCase()}`, go: () => this.#start('cosecha', f, driving) };
      }
    }
    return '';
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
    const ids = Object.keys(this.state.own); if (!ids.length) return '<p>Aún no tienes fincas. Busca los carteles rojos de «SE VENDE» en los campos de los pueblos (salen en el mapa).</p>';
    return '<div class="it">' + ids.map(id => { const f = this.campos.list.find(q => q.id === id), o = this.state.own[id]; if (!f) return '';
      const st = o.crop && o.full ? this.stage(o) : 0, what = !o.crop ? (o.rastrojo ? 'Segada, lista para sembrar' : 'Sin sembrar') : !o.full ? `${CULTIVOS[o.crop].name}: siembra a medias` : st >= 1 ? `${CULTIVOS[o.crop].name}: ¡lista para cosechar!` : `${CULTIVOS[o.crop].name}: ${Math.round(st * 100)} % crecido`;
      return `<div class="ii"><i>🌾</i><div><b>${esc(f.name || this.villageName(f.c[0], f.c[1]))} · ${ha(f.a)}</b><small>${what}</small></div></div>`; }).join('') + '</div>';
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
      <h4>Tus fincas</h4>${this.#mineList()}`,
    (box, draw) => {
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
  showCoop() {
    const total = () => Object.entries(this.state.grano).reduce((a, [k, kg]) => a + kg * (SEMILLAS[k]?.eur || 0), 0);
    this.#box(() => { const g = Object.entries(this.state.grano).filter(([, kg]) => kg > 0);
      return `<div class="rkh"><b>🌾 Cooperativa del Tera</b><button data-r="x">✕</button></div>
      <p>Compramos toda tu cosecha al precio del día.</p>
      ${g.length ? `<div class="it">${g.map(([k, kg]) => `<div class="ii"><i>🌾</i><div><b>${CULTIVOS[k].name}</b><small>${kg.toLocaleString('es-ES')} kg × ${SEMILLAS[k].eur.toFixed(2).replace('.', ',')} €/kg</small></div><span>${eur(kg * SEMILLAS[k].eur)}</span></div>`).join('')}</div>
        <p><button data-sell>Vender todo · ${eur(total())}</button></p>` : '<p>No tienes nada en el almacén. Cosecha tus fincas con el tractor y vuelve.</p>'}
      <h4>Tus fincas</h4>${this.#mineList()}`; },
    (box, draw) => box.querySelector('[data-sell]')?.addEventListener('click', () => {
      const v = Math.round(total()); if (!v) return; this.wallet.money += v; this.state.grano = {}; this.save(); this.sound?.('ok');
      this.toast('🌾 Cosecha vendida', `+${eur(v)}`); draw(); }));
  }
}
