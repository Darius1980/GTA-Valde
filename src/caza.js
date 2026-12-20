// (1.64) Caza y pesca. Con licencia y escopeta se cazan jabalíes, corzos, conejos y zorros de la fauna del monte
// (wildlife.js), cada uno en su temporada (según la fecha de verdad, como en Castilla y León); el lobo está protegido.
// Con licencia y caña se pesca en los embalses (desde la orilla o desde la lancha) y en los ríos. Lo que cazas y
// pescas va a la despensa y se vende en la carnicería, los restaurantes y las tiendas.
// Se guarda en localStorage valde.caza (y va con la partida de la cuenta, ranking.js PARTIDA).
import { saleHtml, bindSale } from './carta.js';
import * as THREE from 'three';
import { act } from './actividad.js';

const KEY = 'valde.caza';
const MAX = 40; // piezas en la despensa
// lo que se vende: cat 'caza' o 'pesca'; eur por kg (o por pieza si porPieza)
export const PRODUCTOS = {
  jabali: { name: 'Jabalí', icon: '🐗', cat: 'caza', eur: 3.5, kg: [35, 85] },
  corzo: { name: 'Corzo', icon: '🦌', cat: 'caza', eur: 8, kg: [16, 27] },
  conejo: { name: 'Conejo', icon: '🐇', cat: 'caza', eur: 6, kg: [1, 1.7] },
  venado: { name: 'Venado', icon: '🦌', cat: 'caza', eur: 7, kg: [80, 150] },
  liebre: { name: 'Liebre', icon: '🐇', cat: 'caza', eur: 7, kg: [2.8, 4.8] },
  perdiz: { name: 'Perdiz', icon: '🐦', cat: 'caza', eur: 22, kg: [0.38, 0.55] },
  carpa: { name: 'Carpa', icon: '🐟', cat: 'pesca', eur: 2.5, kg: [0.8, 9] },
  barbo: { name: 'Barbo', icon: '🐟', cat: 'pesca', eur: 3, kg: [0.4, 3.5] },
  blackbass: { name: 'Black bass', icon: '🐟', cat: 'pesca', eur: 6, kg: [0.4, 2.6] },
  lucio: { name: 'Lucio', icon: '🐊', cat: 'pesca', eur: 5, kg: [1.2, 8] },
  tenca: { name: 'Tenca', icon: '🐟', cat: 'pesca', eur: 7, kg: [0.3, 1.6] },
  trucha: { name: 'Trucha', icon: '🐠', cat: 'pesca', eur: 11, kg: [0.25, 1.8] },
  boga: { name: 'Boga', icon: '🐟', cat: 'pesca', eur: 4, kg: [0.1, 0.5] },
};
// quién compra qué y a qué parte del precio
export const COMPRAN = {
  carniceria: { caza: 1 },
  restaurante: { pesca: 1, caza: 0.8 },
  tienda: { pesca: 0.7, caza: 0.6 },
  armeria: {},
  pescaderia: { pesca: 1.1 }, // (2.3) las de los jugadores
};
export const precio = (it, tipo) => Math.max(1, Math.round((PRODUCTOS[it.k]?.eur || 0) * it.kg * ((COMPRAN[tipo] || {})[PRODUCTOS[it.k]?.cat] || 0)));

// armería en Valde, junto a la plaza: escopeta, caña, cartuchos y licencias
export const ARMERIA = { xy: [-19.9, 68.3], name: 'Armería El Tera', tipo: 'armeria' };

// temporadas (mes 1-12, día): de [m, d] a [m, d], pueden cruzar el año
const SEASON = {
  conejo: [[[10, 12], [1, 31]], [[8, 15], [9, 15]]], // caza menor y media veda
  zorro: [[[10, 12], [1, 31]], [[8, 15], [9, 15]]],
  jabali: 'all', // en batida o en aguardo, todo el año
  corzo: [[[4, 1], [8, 1]], [[9, 1], [10, 12]]], // rececho
  venado: [[[9, 1], [2, 28]]], liebre: [[[10, 12], [1, 31]]], perdiz: [[[10, 12], [1, 31]]], // (2.0)
  lobo: null, buitre: null, tejon: null, gatomontes: null, aguila: null, // protegidos
};
const RANGO = { conejo: 45, zorro: 45, jabali: 140, corzo: 160, lobo: 140, venado: 180, liebre: 50, perdiz: 45 };
const md = (d) => (d.getMonth() + 1) * 100 + d.getDate();
export function enTemporada(kind, d = new Date()) {
  const s = SEASON[kind]; if (s === 'all') return true; if (!s) return false;
  const x = md(d);
  return s.some(([[m0, d0], [m1, d1]]) => { const a = m0 * 100 + d0, b = m1 * 100 + d1; return a <= b ? x >= a && x <= b : x >= a || x <= b; });
}
const SEASON_TXT = { venado: 'del 1 de septiembre al 28 de febrero (la berrea, en septiembre)', liebre: 'como el conejo, sin media veda', perdiz: 'del 12 de octubre al 31 de enero', conejo: 'del 12 de octubre al 31 de enero, y en la media veda (15 de agosto a 15 de septiembre)', zorro: 'como el conejo', jabali: 'todo el año', corzo: 'del 1 de abril al 1 de agosto y del 1 de septiembre al 12 de octubre', lobo: 'protegido: no se caza' };
const TROUT = (d = new Date()) => { const x = md(d); return x >= 401 && x <= 1015; };

// (3.3.42, Darío) reclamos: se compran una vez en la armería y se usan a pie en el monte (R · 📯 · Y en el mando).
// Los de esa especie que lo oyen vienen hacia ti y se quedan a unos metros, mirando; en celo (corzo) o en la
// berrea (venado) se oyen más lejos. Sirven también para las fotos del álbum, aunque la especie esté en veda.
function RECLAMOS() { return [
  { k: 'corzo', name: 'Reclamo de corzo', price: 35, icon: '🦌', desc: 'Chifla que imita a la corza. Al amanecer y al atardecer; en el celo (del 15 de julio al 15 de agosto) se oye mucho más lejos', celo: [[7, 15], [8, 15]] },
  { k: 'venado', name: 'Bramador de ciervo', price: 60, icon: '🦌', desc: 'Imita la berrea del macho. Al amanecer y al anochecer; en la berrea (septiembre y octubre) contestan desde lejos', celo: [[9, 1], [10, 15]] },
  { k: 'jabali', name: 'Reclamo de jabalí', price: 30, icon: '🐗', desc: 'Gruñidos de la piara. De noche y al anochecer, en el monte' },
  { k: 'perdiz', name: 'Reclamo de perdiz', price: 25, icon: '🐦', desc: 'El canto del macho. De día, en los cultivos y los bordes de los caminos' },
  { k: 'zorro', name: 'Chilla para zorro', price: 15, icon: '🦊', desc: 'Imita a un conejo herido: el zorro acude a por él. Al caer la tarde y de noche' },
]; }
const REC = Object.fromEntries(RECLAMOS().map(r => [r.k, r]));
const enCelo = (k, d = new Date()) => { const c = REC[k]?.celo; if (!c) return false; const x = md(d), [[m0, d0], [m1, d1]] = c; return x >= m0 * 100 + d0 && x <= m1 * 100 + d1; };
const HORAS = { corzo: 'al amanecer (6 a 11) y al atardecer (17 a 22)', venado: 'al amanecer (6 a 10) y al anochecer (18 a 23)', jabali: 'de noche (19 a 7:30)', perdiz: 'de día (7 a 20)', zorro: 'al caer la tarde y de noche (17 a 10)' };
export const ITEMS = [
  { id: 'lcaza', icon: '📜', name: 'Licencia de caza', desc: 'De Castilla y León. Sin ella no se puede salir a cazar', price: 60, has: s => s.lic.caza, buy: s => { s.lic.caza = true; } },
  { id: 'lpesca', icon: '📜', name: 'Licencia de pesca', desc: 'Para pescar en ríos y embalses', price: 15, has: s => s.lic.pesca, buy: s => { s.lic.pesca = true; } },
  { id: 'escopeta', icon: '🎯', name: 'Escopeta con visor', desc: 'Con perdigón para el conejo y el zorro (45 m) y con bala para el jabalí y el corzo (hasta 150 m). Tecla H o 🎯', price: 450, has: s => s.gear.escopeta, buy: s => { s.gear.escopeta = true; } },
  { id: 'cana', icon: '🎣', name: 'Caña de pescar', desc: 'Con carrete, sedal y cebo. En la orilla o parado en la lancha: tecla T o 🎣', price: 40, has: s => s.gear.cana, buy: s => { s.gear.cana = true; } },
  { id: 'miranv', icon: '🌙', name: 'Mira de visión nocturna', desc: 'Para el aguardo del jabalí: de noche, al mirar por el visor, se ve en verde como de día', price: 900, has: s => s.gear.nv, buy: s => { s.gear.nv = true; } },
  { id: 'miraloc', icon: '📡', name: 'Mira con telémetro y localizador', desc: 'Marca en el visor los animales que hay delante, con su distancia y si se pueden cazar (verde) o no (rojo)', price: 650, has: s => s.gear.loc, buy: s => { s.gear.loc = true; } },
  ...RECLAMOS().map(r => ({ id: 'r' + r.k, icon: '📯', name: r.name, desc: r.desc, price: r.price, has: s => !!s.gear.rec?.[r.k], buy: s => { (s.gear.rec ||= {})[r.k] = true; } })),
  { id: 'cart', icon: '🧨', name: 'Caja de 25 cartuchos', desc: 'Cada disparo gasta uno', price: 12, has: () => false, buy: s => { s.ammo += 25; }, count: s => `Llevas ${s.ammo}` },
];
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const REST = ['El cocinero de un asador', 'Un mesón de Puebla de Sanabria', 'Un restaurante de Zamora', 'La casa de comidas de Benavente', 'Un restaurante de la comarca'];
const art = (k) => ['perdiz', 'liebre', 'carpa', 'tenca', 'trucha', 'boga'].includes(k) ? 'una' : 'un';
const kgTxt = (kg) => kg < 10 ? kg.toFixed(1).replace('.', ',') : String(Math.round(kg));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (list) => { let r = Math.random() * list.reduce((s, x) => s + x[1], 0); for (const x of list) if ((r -= x[1]) <= 0) return x[0]; return list[0][0]; };
// pesos: casi siempre piezas medianas, alguna vez una grande
const weight = (k) => { const [a, b] = PRODUCTOS[k].kg; return Math.round((a + (b - a) * Math.random() ** 2.2) * 100) / 100; };

function gunModel() {
  const g = new THREE.Group(), m = (c, r = 0.5, me = 0.2) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: me });
  const steel = m(0x22262b, 0.35, 0.8), wood = m(0x6b4226, 0.6, 0);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.75, 10), steel); barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0, -0.42); g.add(barrel);
  const b2 = barrel.clone(); b2.position.x = 0.026; g.add(b2);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.2), steel); body.position.set(0.013, -0.02, -0.02); g.add(body);
  const fore = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 0.26), wood); fore.position.set(0.013, -0.03, -0.25); g.add(fore);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.09, 0.32), wood); stock.position.set(0.013, -0.07, 0.2); stock.rotation.x = 0.18; g.add(stock);
  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.26, 10), steel); scope.rotation.x = Math.PI / 2; scope.position.set(0.013, 0.05, -0.08); g.add(scope);
  g.traverse(o => { if (o.isMesh) { o.renderOrder = 10; o.material.depthTest = true; } });
  return g;
}
function bobber() {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe0281e, roughness: 0.4, emissive: 0x400000 }));
  const bot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.4 }));
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 5), top.material); stick.position.y = 0.1;
  g.add(top, bot, stick); return g;
}

const MAGS = [2, 4, 8]; // aumentos del visor (1.75)
export class Caza {
  constructor({ scene, camera, canvas, terrain, outer, wildlife, region, colliders, input, toast, sound, ambient, money, personScale = 1 }) {
    Object.assign(this, { scene, camera, canvas, terrain, outer, wildlife, region, colliders, input, toast, sound, ambient, money, personScale });
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {}
    this.s = Object.assign({ lic: { caza: false, pesca: false }, gear: { escopeta: false, cana: false }, ammo: 0, items: [], stats: { caza: 0, pesca: 0, kg: 0, best: null } }, d && typeof d === 'object' ? d : {});
    this.mode = null; // 'hunt' | 'fish'
    this.fish = null; // estado de la pesca
    this.zoom = false; this.mag = 4; this.spin = { a: null, w: 0 }; this.kick = 0; this.hint = ''; this.pickT = null; this.waterCache = { t: 0, v: null };
    this.hold = false; // botón del ratón pulsado
    canvas.addEventListener('mousedown', e => { if (e.button === 0 && document.pointerLockElement === canvas) { this.hold = true; this.click = true; } if (e.button === 2 && this.mode === 'hunt') this.zoom = true; });
    addEventListener('mouseup', e => { if (e.button === 0) this.hold = false; if (e.button === 2 && this.mode === 'hunt') this.zoom = false; });
    canvas.addEventListener('contextmenu', e => { if (this.mode) e.preventDefault(); });
    // (1.75) rueda del ratón: aumentos del visor
    canvas.addEventListener('wheel', e => { if (this.mode !== 'hunt') return; e.preventDefault(); this.#magStep(e.deltaY < 0 ? 1 : -1, true); }, { passive: false });
    // visor y punto de mira
    const ui = this.ui = document.createElement('div'); ui.id = 'caza';
    ui.innerHTML = `<div class="cross"></div><div class="scope"></div><div class="reel"><div class="rh"><b></b><span></span></div><div class="bar"><i></i><em></em></div><small></small></div><div class="ammo"></div><div class="mag"></div><canvas class="mk"></canvas>`;
    document.body.appendChild(ui);
    // botones en la barra de arriba (🎯 escopeta · 🎣 caña) y, en el móvil, uno grande para disparar o recoger sedal
    const row = document.querySelector('.toprow'), ref = document.getElementById('viewb');
    this.huntB = this.#pill('🎯', 'Escopeta (H)', () => { this.wantHunt = true; }); this.fishB = this.#pill('🎣', 'Pescar (T)', () => { this.wantFish = true; });
    this.callB = this.#pill('📯', 'Reclamo (R)', () => { this.wantCall = true; }); // (3.3.42)
    if (row) { row.insertBefore(this.huntB, ref); row.insertBefore(this.callB, ref); row.insertBefore(this.fishB, ref); }
    this.fireB = document.querySelector('[data-btn="fire"]'); this.zoomB = document.querySelector('[data-btn="zoomb"]');
    this.zoomB?.addEventListener('touchstart', () => { this.#magCycle(); }, { passive: true }); // (1.75) cada toque: 2x · 4x · 8x · sin visor
    // escopeta en las manos (primera persona)
    this.gun = gunModel(); this.gun.position.set(0.16, -0.17, -0.32); this.gun.visible = false; camera.add(this.gun);
    if (!camera.parent) scene.add(camera);
    // corcho, sedal y caña
    this.bob = bobber(); this.bob.visible = false; scene.add(this.bob);
    this.lineGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
    this.line = new THREE.Line(this.lineGeo, new THREE.LineBasicMaterial({ color: 0xe8e8e8, transparent: true, opacity: 0.7 })); this.line.frustumCulled = false; this.line.visible = false; scene.add(this.line);
    this.rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.02, 1, 6), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.4 })); this.rod.visible = false; scene.add(this.rod);
    this.#rivers();
    this.#pills();
  }
  #pill(t, title, f) { const b = document.createElement('div'); b.className = 'cazab'; b.textContent = t; b.title = title; b.style.display = 'none'; b.addEventListener('click', f); b.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); f(); }, { passive: false }); return b; }
  #pills() { this.huntB.style.display = this.s.gear.escopeta ? '' : 'none'; }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch (_) {} this.#pills(); }
  get items() { return this.s.items; }

  // ---- agua: embalses (la misma prueba que la lancha: dentro del embalse y con el fondo bajo la lámina) y ríos
  #rivers() {
    this.rcell = new Map(); const C = 40;
    for (const r of this.outer?.data?.water?.rivers || []) if (r.k === 'river') for (let i = 0; i < r.p.length - 1; i++) {
      const a = r.p[i], b = r.p[i + 1], seg = [a, b, r.w];
      const x0 = Math.floor(Math.min(a[0], b[0]) / C), x1 = Math.floor(Math.max(a[0], b[0]) / C), z0 = Math.floor(Math.min(a[1], b[1]) / C), z1 = Math.floor(Math.max(a[1], b[1]) / C);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = x * 100003 + z; if (!this.rcell.has(k)) this.rcell.set(k, []); this.rcell.get(k).push(seg); }
    }
  }
  pond(x, z) { const wy = this.outer?.waterAt(x, z); return wy != null && this.terrain.height(x, z) < wy - 0.45 ? wy : null; }
  river(x, z) {
    const segs = this.rcell.get(Math.floor(x / 40) * 100003 + Math.floor(z / 40)); if (!segs) return null;
    for (const [a, b, w] of segs) {
      const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L));
      const qx = a[0] + dx * t, qz = a[1] + dz * t;
      if (Math.hypot(x - qx, z - qz) < w / 2 - 0.5) { const n = Math.hypot(dx, dz) || 1, nx = -dz / n * w / 2, nz = dx / n * w / 2, g = (u, v) => this.terrain.ground ? this.terrain.ground(u, v) : this.terrain.height(u, v); return Math.min(g(qx + nx, qz + nz), g(qx - nx, qz - nz), g(qx, qz)) + 0.25; }
    }
    return null;
  }
  // ¿se puede pescar desde aquí? el punto del agua donde cae el corcho
  spot(player, boat, yaw) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    if (boat) {
      if (Math.abs(boat.speed) > 0.8) return null;
      for (const d of [9, 7, 5, 11, 4]) for (const a of [0, 0.5, -0.5, 1, -1]) { const ux = fx * Math.cos(a) - fz * Math.sin(a), uz = fz * Math.cos(a) + fx * Math.sin(a), x = boat.pos.x + ux * d, z = boat.pos.z + uz * d, y = this.pond(x, z); if (y != null) return { x, z, y, where: 'embalse', boat: true }; }
      return null;
    }
    const p = player.pos; if (this.pond(p.x, p.z) != null) return null;
    for (const a of [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1]) {
      const ux = fx * Math.cos(a) - fz * Math.sin(a), uz = fz * Math.cos(a) + fx * Math.sin(a);
      for (let d = 2; d <= 16; d += 1) {
        const x = p.x + ux * d, z = p.z + uz * d; let y = this.pond(x, z), where = 'embalse';
        if (y == null) { y = this.river(x, z); where = 'rio'; }
        if (y != null) { if (where === 'embalse') { let k = d; while (k < d + 8 && this.pond(p.x + ux * (k + 1), p.z + uz * (k + 1)) != null) k++; const e = Math.min(k, d + 6); return { x: p.x + ux * e, z: p.z + uz * e, y, where }; } return { x, z, y, where }; }
      }
    }
    return null;
  }

  // ---- cada fotograma. ctx: { player, driving, flying, busy (foto, dron, dentro de un local, taxi...), yaw, night, hour, rain, setView, fp }
  // (3.3.8, Darío) encargos de los restaurantes: piden una pieza de caza o pesca que esté en temporada y pagan un
  // extra al venderla en cualquier restaurante. Solo con licencia; salen en el botón 📋 Encargos.
  #reqTick(dt) {
    const s = this.s; if (s.req || (!s.lic.caza && !s.lic.pesca)) return;
    if ((this.reqT ??= 120 + Math.random() * 120) > 0) { this.reqT -= dt; return; }
    this.reqT = 240 + Math.random() * 240;
    const caza = s.lic.caza && s.gear.escopeta ? ['jabali', 'corzo', 'conejo', 'venado', 'liebre', 'perdiz'].filter(k => enTemporada(k)) : [];
    const pesca = s.lic.pesca && s.gear.cana ? (TROUT() ? ['trucha', 'trucha', 'tenca', 'barbo'] : ['carpa', 'tenca', 'barbo', 'blackbass', 'lucio']) : [];
    const pool = [...caza, ...pesca]; if (!pool.length) return;
    const k = pool[Math.random() * pool.length | 0], P = PRODUCTOS[k], kg = (P.kg[0] + P.kg[1]) / 2;
    const pay = Math.max(30, Math.round((P.eur * kg * 0.5 + 25) / 10) * 10), who = REST[Math.random() * REST.length | 0];
    s.req = { k, pay, who }; this.save();
    this.toast(`🍽️ Encargo: ${P.icon} ${P.name.toLowerCase()}`, `${who} pide ${art(k)} ${P.name.toLowerCase()}: ${pay} € de más al vendérselo en cualquier restaurante`);
  }
  encargo() { const r = this.s.req, P = r && PRODUCTOS[r.k]; return P ? { id: 'rest:' + r.k, icon: '🍽️', title: `${P.icon} ${P.name} para un restaurante`, sub: `${r.who} lo pide: véndeselo en cualquier restaurante y te pagan el extra`, pay: r.pay } : null; }
  update(dt, ctx) {
    this.#reqTick(dt);
    const inp = this.input, { player, driving, busy } = ctx, boat = driving?.boat ? driving : null, onFoot = !driving && !ctx.flying;
    this.hint = ''; this.lock = false;
    const wantHunt = this.wantHunt || inp.wasPressed('KeyH') || (onFoot && inp.wasPressed('pad:left')); this.wantHunt = false;
    const wantFish = this.wantFish || inp.wasPressed('KeyT') || (onFoot && inp.wasPressed('pad:right')); this.wantFish = false;
    // ¿hay agua delante? (cada 0,4 s, no cada fotograma)
    this.waterCache.t -= dt;
    if (this.waterCache.t <= 0) { this.waterCache.t = 0.4; this.waterCache.v = (onFoot || boat) && !busy ? this.spot(player, boat, ctx.yaw) : null; }
    const canFish = !!this.waterCache.v;
    this.fishB.style.display = canFish || this.mode === 'fish' ? '' : 'none';
    this.huntB.style.display = this.s.gear.escopeta && onFoot && !busy || this.mode === 'hunt' ? '' : 'none';
    this.callB.style.display = this.hasRec && onFoot && !busy && this.mode !== 'fish' ? '' : 'none';
    if (this.wantCall) { this.wantCall = false; if (onFoot && !busy && this.mode !== 'fish') this.#call(ctx); }
    this.huntB.classList.toggle('on', this.mode === 'hunt'); this.fishB.classList.toggle('on', this.mode === 'fish');
    if (busy || ctx.flying || (driving && !boat)) { if (this.mode) this.stop(ctx); }
    else if (wantHunt) { if (this.mode === 'hunt') this.stop(ctx); else this.#startHunt(ctx, onFoot); }
    else if (wantFish) { if (this.mode === 'fish' && (!this.fish || this.fish.st === 'wait' || this.fish.st === 'done')) this.stop(ctx); else if (!this.mode || this.mode === 'hunt') this.#startFish(ctx, boat); }
    if (this.mode === 'hunt') this.#hunt(dt, ctx);
    else if (this.mode === 'fish') this.#fish(dt, ctx, boat);
    // piezas abatidas que se pueden recoger
    this.pickT = null;
    if (onFoot && !busy) for (const a of this.wildlife.list) if (a.shot?.legal && a.dead !== undefined && a.dead > 0 && Math.hypot(a.pos.x - player.pos.x, a.pos.z - player.pos.z) < 3.2) { this.pickT = a; break; }
    if (this.pickT && !this.hint) { const P = PRODUCTOS[this.pickT.kind]; this.hint = P ? `✋ ${inp.touch ? 'Pulsa ✋' : 'E'} para cargar el ${P.name.toLowerCase()} (${kgTxt(this.pickT.shot.kg)} kg)` : `✋ ${inp.touch ? 'Pulsa ✋' : 'E'}: el zorro no se vende; se queda en el monte`; }
    if (!this.mode && !this.hint && canFish && onFoot && this.s.gear.cana) this.hint = `🎣 ${inp.pad ? 'Pulsa ▶ en la cruceta' : inp.touch ? 'Toca 🎣' : 'T'} para echar la caña`;
    this.kick *= Math.exp(-dt * 10);
    this.fireB?.classList.toggle('off', !(this.mode === 'hunt' || (this.mode === 'fish' && this.fish && this.fish.st !== 'done')));
    if (this.fireB) { const ic = this.mode === 'hunt' ? '💥' : '🎣'; if (this.fireB.textContent !== ic) this.fireB.textContent = ic; }
    this.zoomB?.classList.toggle('off', this.mode !== 'hunt');
    this.click = false;
  }
  // (2.0, Darío) miras de la armería: visión nocturna (se enciende sola de noche con el visor) y localizador de objetivos
  get nv() { return this.mode === 'hunt' && !!this._z && !!this.s.gear.nv && (this.night || 0) > 0.25; }
  drawMarks(cam, targets) {
    const cv = this.ui.querySelector('.mk'), on = this.mode === 'hunt' && this._z && this.s.gear.loc;
    if (!on) { if (cv.width) { cv.width = 0; } return; }
    const W = innerWidth, H = innerHeight; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext('2d'); g.clearRect(0, 0, W, H);
    const v = new THREE.Vector3(), cp = cam.position, tanH = Math.tan(cam.fov * Math.PI / 360), R = Math.min(W, H) * 0.38;
    g.lineWidth = 2; g.font = '700 12px Valde, system-ui, sans-serif'; g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 3;
    for (const t of targets) {
      if (t.kind === 'buitre' || t.kind === 'aguila') continue;
      v.copy(t.pos); v.y += t.size * 0.4; const d = v.distanceTo(cp); if (d > 400) continue;
      v.project(cam); if (v.z > 1) continue;
      const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H; if (Math.hypot(x - W / 2, y - H / 2) > R) continue;
      const s = Math.max(10, t.size / (2 * d * tanH) * H * 0.7), P = PRODUCTOS[t.kind], ok = !!P && enTemporada(t.kind) && d <= (RANGO[t.kind] || 60) && !(this.night > 0.6 && t.kind !== 'jabali');
      g.strokeStyle = g.fillStyle = ok ? '#5dff7a' : '#ff5a4a'; const c = s * 0.35;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.beginPath(); g.moveTo(x + sx * s, y + sy * (s - c)); g.lineTo(x + sx * s, y + sy * s); g.lineTo(x + sx * (s - c), y + sy * s); g.stroke(); }
      g.fillText(`${P?.name || t.kind} · ${Math.round(d)} m`, x, y + s + 14);
    }
  }
  get fov() { return this.mode === 'hunt' ? (this._z ? 2 * Math.atan(Math.tan(55 * Math.PI / 360) / this.mag) * 360 / Math.PI : 55) : null; }
  // (1.75) aumentos del visor: 2x, 4x u 8x. RB (mando), rueda del ratón o 🔍 (móvil)
  #magStep(d, open) { const L = MAGS, i = L.indexOf(this.mag); if (open && !this.zoom && !this._z) { this.zoom = true; return; } this.mag = L[Math.max(0, Math.min(L.length - 1, i + d))]; if (d < 0 && i === 0 && !this.input.pad?.lt) this.zoom = false; }
  #magCycle() { if (!this.zoom) { this.zoom = true; this.mag = MAGS[0]; } else if (this.mag === MAGS[MAGS.length - 1]) this.zoom = false; else this.mag = MAGS[MAGS.indexOf(this.mag) + 1]; }
  #padTxt() { return this.input.pad ? 'pad' : this.input.touch ? 'touch' : 'pc'; }
  get acting() { return !!this.pickT; }
  stop(ctx) {
    if (this.mode === 'hunt') { this.gun.visible = false; this.ui.classList.remove('hunt', 'zoom'); if (this.fp0 === false) ctx?.setView?.(false); }
    if (this.mode === 'fish') { this.bob.visible = this.line.visible = this.rod.visible = false; this.ui.classList.remove('fish'); this.fish = null; }
    this.mode = null; this.zoom = false;
  }
  // ---- caza
  #startHunt(ctx, onFoot) {
    const s = this.s;
    if (!onFoot) return this.toast('🎯 Escopeta', 'Bájate del vehículo para cazar');
    if (!s.gear.escopeta) return this.toast('🎯 Escopeta', 'No tienes escopeta: se compra en la Armería El Tera, junto a la plaza de Valde');
    if (!s.lic.caza) return this.toast('📜 Sin licencia de caza', 'Sácala en la Armería El Tera de Valde (o en el menú de pausa · Caza y pesca)');
    if (this.region?.villageAt?.(ctx.player.pos.x, ctx.player.pos.z, 300)) return this.toast('🎯 Zona de seguridad', 'No se puede cazar a menos de 300 m del pueblo: sal al monte');
    if (this.mode === 'fish') this.stop(ctx);
    this.mode = 'hunt'; this.fp0 = ctx.fp; if (!ctx.fp) { ctx.setView?.(true); ctx.fp = true; }
    this.gun.visible = true; this.ui.classList.add('hunt');
    const open = Object.keys(RANGO).filter(k => enTemporada(k)).map(k => PRODUCTOS[k]?.name.toLowerCase() || 'zorro');
    const how = { pad: 'RT dispara · LT visor (mantener) · RB cambia aumentos 2x/4x/8x', touch: '💥 dispara · 🔍 visor y aumentos', pc: 'Clic dispara · botón derecho, visor · rueda, aumentos' }[this.#padTxt()] + (this.hasRec ? ` · ${{ pad: 'Y', touch: '📯', pc: 'R' }[this.#padTxt()]} reclamo` : '');
    this.toast('🎯 A cazar', `${how} · En temporada: ${open.join(', ') || 'nada'}. ${s.ammo} cartuchos`);
  }
  #hunt(dt, ctx) {
    const inp = this.input;
    if (!ctx.fp) { this.fp0 = null; this.stop(ctx); return; } // vuelta a tercera persona: se guarda la escopeta
    if (this.region?.villageAt?.(ctx.player.pos.x, ctx.player.pos.z, 280)) { this.toast('🎯 Zona de seguridad', 'Cerca del pueblo se guarda la escopeta'); this.stop(ctx); return; }
    const pad = inp.pad;
    // RB: abre el visor y sube aumentos (2x → 4x → 8x → sin visor)
    if (pad && pad.rb && !this.padRB) { if (pad.lt > 0.5) this.mag = MAGS[(MAGS.indexOf(this.mag) + 1) % MAGS.length]; else this.#magCycle(); }
    this.padRB = pad && pad.rb;
    const z = this.zoom || (pad && pad.lt > 0.5);
    this.ui.classList.toggle('zoom', !!z); this.gun.visible = !z; this._z = z;
    this.ui.classList.toggle('nv', this.nv); // (3.3.52, Darío) con la mira nocturna, la retícula también en verde luminoso
    const mg = `${this.mag}x`, me = this.ui.querySelector('.mag'); if (me.textContent !== mg) me.textContent = mg;
    this.gun.position.set(0.16, -0.17 + this.kick * 0.03, -0.32 + this.kick * 0.06); this.gun.rotation.x = this.kick * 0.25;
    const am = `🧨 ${this.s.ammo}`; if (this.ui.querySelector('.ammo').textContent !== am) this.ui.querySelector('.ammo').textContent = am;
    const padFire = pad && pad.rt > 0.6 && !this.padRT; this.padRT = pad && pad.rt > 0.6;
    if (this.click || inp.wasPressed('btn:fire') || padFire) this.#shoot(ctx);
    this.hint = this.hint || (this.s.ammo ? '' : '🧨 Sin cartuchos: cómpralos en la armería');
  }
  #shoot(ctx) {
    if (this.cool > performance.now()) return; this.cool = performance.now() + 900;
    if (!this.s.ammo) { this.toast('🧨 Sin cartuchos', 'Se compran en la Armería El Tera de Valde'); this.sound?.('fail'); return; }
    this.s.ammo--; this.save(); this.kick = 1; this.#bang();
    const cam = this.camera, o = new THREE.Vector3(), dir = new THREE.Vector3(); cam.getWorldPosition(o); cam.getWorldDirection(dir);
    // todo el monte se asusta con el tiro
    for (const g of this.wildlife.groups) if (g.kind !== 'buitre' && Math.hypot(g.c.x - o.x, g.c.z - o.z) < 350) { g.flee = 8 + Math.random() * 3; g.h = Math.atan2(g.c.x - o.x, g.c.z - o.z); }
    let best = null, bt = Infinity;
    for (const a of this.wildlife.list) {
      if (a.dead !== undefined || a.kind === 'buitre' || !a.mesh.visible) continue;
      const sz = (this.wildlife.scale || 1) * (({ conejo: 0.25, zorro: 0.5, corzo: 0.9, jabali: 0.8, lobo: 0.9, venado: 1.3, liebre: 0.35, perdiz: 0.3, tejon: 0.45, gatomontes: 0.45 })[a.kind] || 0.6);
      const c = new THREE.Vector3(a.pos.x, a.pos.y + sz * 0.45, a.pos.z), t = c.clone().sub(o).dot(dir);
      if (t < 1 || t > (RANGO[a.kind] || 60) || t > bt) continue;
      const miss = c.clone().sub(o.clone().addScaledVector(dir, t)).length(), r = sz * 0.5 + 0.1 + (this._z ? 0 : t * 0.004);
      if (miss > r) continue;
      if (!this.#clear(o, c)) continue;
      // más fácil de cerca, centrado y con el animal quieto
      const p = (miss < r * 0.6 ? 0.95 : 0.75) * Math.min(1, Math.max(0.35, 1 - (t - 50) / 120)) * (a.speed > 3 && !(a.charge > 0) ? 0.6 : 1); // el que viene derecho a por ti es más fácil que el que cruza
      if (Math.random() < p) { best = a; bt = t; }
    }
    if (!best) { this.#rage(o); return; }
    const a = best, legalSeason = enTemporada(a.kind), night = ctx.night > 0.6 && a.kind !== 'jabali';
    this.wildlife.carcass(a); a.speed = 0; a.pos.y = this.terrain.height(a.pos.x, a.pos.z) + 0.12; a.mesh.position.copy(a.pos); a.mesh.rotation.set(0, a.heading, Math.PI / 2, 'YXZ');
    const P = PRODUCTOS[a.kind], kg = P ? weight(a.kind) : 6;
    a.shot = { legal: legalSeason && !night, kg };
    if (a.kind === 'lobo') { this.#fine(1500, '🚨 ¡El lobo está protegido!', 'Al norte del Duero no se caza. El guarda te ha visto: multa de'); return; }
    if (!legalSeason) { this.#fine(500, '🚨 Fuera de temporada', `El ${(P?.name || 'zorro').toLowerCase()} se caza ${SEASON_TXT[a.kind]}. El guarda te ha visto: multa de`); return; }
    if (night) { this.#fine(300, '🚨 Caza de noche', 'De noche solo se puede cazar el jabalí, en aguardo. Multa de'); return; }
    this.sound?.('ok');
    this.toast(`🎯 ¡${P?.name || 'Zorro'} abatido!`, `${Math.round(bt)} m · acércate y ${this.input.touch ? 'pulsa ✋' : 'pulsa E'} para cargarlo`);
  }
  // ---- (3.3.42) reclamos
  get hasRec() { const r = this.s.gear.rec; return !!r && Object.values(r).some(Boolean); }
  #call(ctx) {
    const s = this.s, own = RECLAMOS().filter(r => s.gear.rec?.[r.k]), p = ctx.player.pos, hour = ctx.hour ?? 12, now = performance.now();
    if (!own.length) return this.toast('📯 Reclamos', 'Se compran en la Armería El Tera, junto a la plaza de Valde');
    if (this.callCool > now) return this.toast('📯 Espera un poco', 'Si llamas sin parar desconfían: deja pasar unos segundos entre llamada y llamada');
    if (this.region?.villageAt?.(p.x, p.z, 400)) return this.toast('📯 Demasiado cerca del pueblo', 'Aquí no viene ningún animal: sal al monte, a más de 400 m de las casas');
    // por turnos, empezando por los que están a su hora
    const ok = own.filter(r => this.wildlife.inHours(r.k, hour)), list = ok.length ? ok : own;
    this.recI = ((this.recI ?? -1) + 1) % list.length; const r = list[this.recI];
    this.callCool = now + 9000; this.#callSound(r.k);
    if (!ok.length) return this.toast(`📯 ${r.name}`, `A estas horas no contesta nadie. El ${PRODUCTOS[r.k]?.name.toLowerCase() || r.k} sale ${HORAS[r.k]}`);
    const celo = enCelo(r.k), res = this.wildlife.lure(r.k, p, hour, { r: celo ? 750 : 450, chance: celo ? 1 : 0.85 });
    const name = (PRODUCTOS[r.k]?.name || 'Zorro').toLowerCase(), veda = !enTemporada(r.k) ? ` Ojo: el ${name} está en veda, solo vale para fotos.` : '';
    this.toast(`📯 ${r.name}`, `Llamando${celo ? (r.k === 'venado' ? ' en plena berrea' : ' en pleno celo') : ''}… quédate quieto y agachado.${list.length > 1 ? ` (Vuelve a llamar para usar otro: ${list.filter(x => x !== r).map(x => x.name.toLowerCase()).join(', ')})` : ''}`);
    clearTimeout(this.callT);
    this.callT = setTimeout(() => {
      if (!res || !res.n) { this.toast('📯 No contesta nada', `No hay ${name === 'perdiz' ? 'perdices' : name + 's'} por aquí. Prueba más adentro del monte, lejos de las carreteras, o en otro rato`); return; }
      const g = res.g, d = Math.max(10, Math.round(res.d / 10) * 10);
      if (g && this.ambient?.ctx) { if (r.k === 'venado') this.ambient.wild?.('ciervo', g.c.x, g.c.z, 0.9); else if (r.k === 'zorro') this.ambient.wild?.('zorro', g.c.x, g.c.z, 0.7); else this.#callSound(r.k, 0.25); }
      const many = g && g.a.length > 1, who = r.k === 'perdiz' ? 'un bando de perdices' : r.k === 'jabali' && many ? 'una piara de jabalíes' : r.k === 'venado' && many ? 'una manada de ciervos' : `${art(r.k)} ${name}`;
      this.toast(`${REC[r.k].icon} ¡Ha contestado ${who}!`, `A unos ${d} m, ${g ? this.#dir(ctx, g.c) : ''}: viene hacia ti. Agáchate, no te muevas y espera a tenerlo cerca`);
    }, 2600);
  }
  #dir(ctx, c) { // por dónde viene, según adónde miras
    const yaw = ctx.yaw ?? 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw), dx = c.x - ctx.player.pos.x, dz = c.z - ctx.player.pos.z;
    const a = Math.atan2(fx * dz - fz * dx, fx * dx + fz * dz) * 180 / Math.PI;
    return Math.abs(a) < 35 ? 'delante de ti' : Math.abs(a) > 145 ? 'a tu espalda' : a > 0 ? 'a tu derecha' : 'a tu izquierda';
  }
  #callSound(k, v = 1) {
    const am = this.ambient; if (!am?.ctx || !am.noise) return; const t = am.ctx.currentTime + 0.03;
    if (k === 'corzo') for (let i = 0; i < 3; i++) am.tone(1250 + Math.random() * 120, t + i * 0.55, 0.22, 0.22 * v, 'sine', null, 0.72); // fiiep, fiiep
    else if (k === 'venado') { if (!am.wild?.('ciervo', this.camera.position.x, this.camera.position.z, 0.8 * v)) { am.tone(120, t, 1.8, 0.35 * v, 'sawtooth', null, 0.6); am.burst(t, 1.6, 0.25 * v, 380, 'lowpass'); } }
    else if (k === 'jabali') for (let i = 0; i < 5; i++) { const u = t + i * 0.28 + Math.random() * 0.08; am.tone(85 + Math.random() * 25, u, 0.16, 0.4 * v, 'sawtooth', null, 0.8); am.burst(u, 0.15, 0.3 * v, 300, 'lowpass'); }
    else if (k === 'perdiz') for (let i = 0; i < 6; i++) am.tone(i % 2 ? 1900 : 1500, t + i * 0.13 + (i > 2 ? 0.25 : 0), 0.09, 0.16 * v, 'square', null, i % 2 ? 0.8 : 1.15); // chu-chu-chuká
    else if (k === 'zorro') for (let i = 0; i < 4; i++) am.tone(2300 + Math.random() * 300, t + i * 0.42, 0.32, 0.14 * v, 'sawtooth', null, 0.55); // conejo que chilla
  }
  // (3.3.46, Darío) si fallas a un jabalí, se revuelve: el más cercano (a menos de 70 m) viene a por ti
  #rage(o) {
    let a = null, bd = 70;
    for (const x of this.wildlife.list) if (x.kind === 'jabali' && x.dead === undefined && x.mesh.visible) { const d = Math.hypot(x.pos.x - o.x, x.pos.z - o.z); if (d < bd) { bd = d; a = x; } }
    if (!a || Math.random() > 0.8) return;
    this.wildlife.charge(a); setTimeout(() => this.#callSound('jabali', 1.3), 250);
    this.toast('🐗 ¡Cuidado, el jabalí viene a por ti!', `Le has fallado y se ha revuelto (a ${Math.round(bd)} m). Dispárale otra vez o apártate de su camino`);
  }
  // el jabalí te alcanza: lo llama wildlife (onAttack) cuando llega a tu lado
  gore() { this.sound?.('fail'); this.kick = 1; }
  #fine(eur, title, txt) { const paid = Math.min(Math.max(0, this.money.get()), eur); this.money.add(-paid); this.toast(title, `${txt} ${eur} €${paid < eur ? ` (solo tenías ${paid} €)` : ''}. La pieza se la llevan los agentes`); this.sound?.('fail'); }
  // ni casas ni tapias ni el monte en medio
  #clear(o, c) {
    if (this.colliders?.raycast && this.colliders.raycast(o.x, o.z, c.x, c.z) < 0.97) return false;
    for (let k = 1; k < 10; k++) { const f = k / 10, x = o.x + (c.x - o.x) * f, z = o.z + (c.z - o.z) * f, y = o.y + (c.y - o.y) * f; if (this.terrain.height(x, z) > y + 0.2) return false; }
    return true;
  }
  #bang() {
    const am = this.ambient; if (!am?.ctx || !am.noise) { this.sound?.('fail'); return; }
    const t = am.ctx.currentTime, out = am.ctx.destination;
    am.burst(t, 0.5, 1.4, 700, 'lowpass', out); am.burst(t, 0.12, 1.2, 2500, 'bandpass', out); am.tone(70, t, 0.35, 0.9, 'sine', out, 0.5);
    if (am.rev) am.burst(t + 0.05, 1.4, 0.35, 500, 'lowpass', am.rev); // eco en el monte
  }
  // E junto a una pieza abatida
  // (1.78) animal atropellado: queda en la cuneta y se puede recoger y vender como la caza (sin licencia ni temporada)
  roadkill(a) {
    if (!PRODUCTOS[a.kind] || PRODUCTOS[a.kind].cat !== 'caza') return;
    this.wildlife.carcass(a); a.shot = { legal: true, kg: weight(a.kind), roadkill: true };
  }
  tryPick() {
    const a = this.pickT; if (!a) return false;
    const P = PRODUCTOS[a.kind]; a.dead = 0.01; a.shot.legal = false; this.pickT = null;
    if (!P) { this.toast('🦊 Zorro', 'No lo compra nadie: lo dejas en el monte'); return true; }
    if (this.s.items.length >= MAX) { this.toast('🧺 Despensa llena', `Llevas ${MAX} piezas: véndelas antes`); return true; }
    this.#add(a.kind, a.shot.kg, 'caza');
    this.toast(`${P.icon} ${P.name} de ${kgTxt(a.shot.kg)} kg`, `${a.shot.roadkill ? 'Lo recoges de la cuneta. ' : ''}A la despensa. La carnicería paga unos ${precio({ k: a.kind, kg: a.shot.kg }, 'carniceria')} €`); this.sound?.('ok');
    return true;
  }
  #add(k, kg, cat) {
    { const n = PRODUCTOS[k]?.name || k; act(cat, `${/^(Liebre|Perdiz|Carpa|Tenca|Trucha|Boga)$/.test(n) ? 'una' : 'un'} ${n.toLowerCase()} de ${kgTxt(kg)} kg`); }
    this.s.items.push({ k, kg, t: Date.now() }); this.s.stats[cat]++; this.s.stats.kg = Math.round((this.s.stats.kg + kg) * 100) / 100;
    if (!this.s.stats.best || kg > this.s.stats.best.kg) if (cat === 'pesca') this.s.stats.best = { k, kg };
    this.save();
  }

  // ---- pesca
  #startFish(ctx, boat) {
    const s = this.s;
    if (!s.gear.cana) return this.toast('🎣 Sin caña', 'Se compra en la Armería El Tera, junto a la plaza de Valde');
    if (!s.lic.pesca) return this.toast('📜 Sin licencia de pesca', 'Sácala en la Armería El Tera de Valde (o en el menú de pausa · Caza y pesca)');
    const sp = this.spot(ctx.player, boat, ctx.yaw);
    if (!sp) return this.toast('🎣 Aquí no hay agua', boat ? 'Para la lancha para echar la caña' : 'Ponte en la orilla de un embalse o de un río, mirando al agua');
    if (this.mode === 'hunt') this.stop(ctx);
    this.mode = 'fish'; this.ui.classList.add('fish');
    const hr = ctx.hour, good = (hr > 5.5 && hr < 9.5) || (hr > 18 && hr < 21.5);
    this.fish = { st: 'cast', t: 0, sp, from: (boat || ctx.player).pos.clone(), wait: rnd(5, 20) * (good ? 0.6 : 1) * (ctx.rain > 0.2 ? 0.8 : 1) * (sp.boat ? 0.8 : 1), nib: rnd(2, 5) };
    this.bob.position.set(sp.x, sp.y, sp.z); this.bob.visible = false; this.rod.visible = this.line.visible = true;
    this.toast('🎣 Echas la caña', `${sp.where === 'rio' ? 'Río' : 'Embalse'} · espera a que se hunda el corcho y ${{ pad: 'pulsa A o RT, o da un giro rápido al stick izquierdo', touch: 'toca 🎣', pc: 'pulsa espacio o clic' }[this.#padTxt()]}`);
  }
  #pick(sp) {
    if (sp.where === 'rio') return pick([['barbo', 3], ['boga', 2], ...(TROUT() ? [['trucha', 2.5]] : []), ['carpa', 0.8]]);
    return pick([['carpa', 3], ['barbo', 2], ['blackbass', 2], ['lucio', sp.boat ? 1.4 : 0.8], ['tenca', 1]]);
  }
  // fuerza con la que se recoge (0..1); el stick izquierdo girado al revés suelta sedal (negativo)
  #reeling() { const i = this.input, b = i.buttons, k = i.keys; if (this.hold || b.fire || k.has('Space') || k.has('KeyT') || (i.pad && (i.pad.rt > 0.4 || i.pad.brake))) return 1; return this.spin.w; }
  // (1.75) carrete con el stick izquierdo: vueltas a derechas recogen, a izquierdas sueltan. 1 vuelta por segundo = a tope
  #spin(dt) {
    const p = this.input.pad, S = this.spin; let w = 0;
    if (p && Math.hypot(p.lx, p.ly) > 0.55) {
      const a = Math.atan2(p.ly, p.lx);
      if (S.a !== null) { let d = a - S.a; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; w = -d / Math.max(dt, 1e-3) / (2 * Math.PI); }
      S.a = a;
    } else S.a = null;
    S.w += (Math.max(-1, Math.min(1, w)) - S.w) * Math.min(1, dt * 8); if (Math.abs(S.w) < 0.02) S.w = 0;
    return S.w;
  }
  #fish(dt, ctx, boat) {
    const F = this.fish; if (!F) return;
    const me = boat || ctx.player, inp = this.input, now = performance.now() / 1000;
    F.t += dt;
    // si te mueves (o la lancha se va) se recoge la caña
    if (Math.hypot(me.pos.x - F.from.x, me.pos.z - F.from.z) > (boat ? 4 : 1.8)) { this.toast('🎣 Recoges la caña', 'Te has movido'); this.stop(ctx); return; }
    if (F.st !== 'wait' && F.st !== 'cast' && F.st !== 'done') this.lock = true;
    const spin = this.#spin(dt), spun = Math.abs(spin) > 0.35 && !this.spun0; this.spun0 = Math.abs(spin) > 0.2;
    const press = this.click || inp.wasPressed('btn:fire', 'Space') || (inp.pad && inp.pad.rt > 0.4 && !this.padRT2) || (inp.pad && F.st !== 'wait' && inp.wasPressed('btn:action')) || (F.st === 'bite' && spun); this.padRT2 = inp.pad && inp.pad.rt > 0.4;
    const sp = F.sp, bob = this.bob; let dip = 0;
    if (F.st === 'cast') { if (F.t > 0.6) { F.st = 'wait'; F.t = 0; bob.visible = true; this.#plop(sp); } }
    else if (F.st === 'wait') {
      F.nib -= dt; if (F.nib < 0) { F.nib = rnd(2, 6); F.nibT = 0.35; }
      if (F.nibT > 0) { F.nibT -= dt; dip = 0.04; }
      if (press) { this.toast('🎣 Demasiado pronto', 'Espera a que el corcho se hunda del todo'); F.wait += 3; }
      if (F.t > F.wait) { F.st = 'bite'; F.t = 0; F.k = this.#pick(sp); F.kg = weight(F.k); this.sound?.('ok'); this.#plop(sp, 0.6); this.ui.querySelector('.reel small').textContent = ''; this.toast('🎣 ¡Pica!', { pad: '¡A, RT o gira el stick izquierdo ya!', touch: '¡Toca 🎣 ya!', pc: '¡Pulsa espacio o clic ya!' }[this.#padTxt()]); }
    } else if (F.st === 'bite') {
      dip = 0.16;
      if (press) {
        const P = PRODUCTOS[F.k], heavy = Math.min(1, F.kg / P.kg[1]) * 0.6 + (F.kg > 3 ? 0.4 : F.kg / 7.5);
        Object.assign(F, { st: 'fight', t: 0, D: 10 + heavy * 12, D0: 10 + heavy * 12, T: 0.3, run: 0, runT: rnd(0.5, 1.5), slack: 0, heavy });
        this.toast('🎣 ¡Enganchado!', { pad: 'Gira el stick izquierdo como un carrete: a derechas recoges, a izquierdas sueltas sedal cuando tire fuerte (también vale mantener RT)', touch: 'Mantén 🎣 para recoger; suelta cuando tire fuerte (barra roja)', pc: 'Mantén espacio o clic para recoger; suelta cuando tire fuerte (barra roja)' }[this.#padTxt()]);
      } else if (F.t > 1.4) { F.st = 'wait'; F.t = 0; F.wait = rnd(6, 18); this.toast('🎣 Se ha soltado', 'Has tardado: espera otra picada'); }
    } else if (F.st === 'fight') {
      const rv = this.#reeling(), r = Math.max(0, rv), give = Math.max(0, -rv), reel = r > 0.12, h = F.heavy;
      F.runT -= dt;
      if (F.runT <= 0) { F.run = F.run ? 0 : 1; F.runT = F.run ? rnd(0.6, 1 + h * 0.9) : rnd(1.2, 2.6 - h * 0.4); }
      // tira el pez: si recoges a la vez el sedal se tensa (y se rompe); si sueltas, se lleva sedal pero aguanta
      // r: cuánto recoges (el stick, según lo rápido que gires); give: sedal que sueltas girando al revés
      if (F.run) { if (reel) { F.T += (0.5 + h * 0.5) * dt * Math.min(1, 0.4 + r); F.D += 0.3 * dt; } else { F.T += (0.35 * (1 - give * 0.7) - F.T) * Math.min(1, dt * (2 + give * 3)); F.D += 1.1 * (0.4 + h) * (1 + give * 0.4) * dt; } }
      else if (reel) { F.T += (0.3 + h * 0.15 - F.T) * Math.min(1, dt * 1.5); F.D -= (3.2 - h) * dt * Math.min(1, r * 1.15); }
      else { F.T -= (0.4 + give * 0.6) * dt; F.D += give * 1.2 * dt; }
      F.T = Math.max(0, F.T); dip = 0.1 + F.run * 0.08;
      F.slack = reel ? 0 : F.slack + dt; // sin recoger mucho rato, el pez se suelta
      // el corcho se acerca a ti según recoges
      const k = Math.max(0, Math.min(1, F.D / F.D0)), base = boat ? boat.pos : ctx.player.pos;
      bob.position.x = base.x + (sp.x - base.x) * (0.15 + 0.85 * k) + Math.sin(now * 7) * 0.12 * F.run; bob.position.z = base.z + (sp.z - base.z) * (0.15 + 0.85 * k) + Math.cos(now * 6) * 0.12 * F.run;
      const bar = this.ui.querySelector('.reel'); bar.querySelector('i').style.width = `${Math.min(100, F.T * 100)}%`; bar.querySelector('i').className = F.T > 0.75 ? 'hot' : F.T > 0.45 ? 'warm' : ''; bar.querySelector('em').style.left = `${(1 - k) * 100}%`;
      bar.querySelector('.rh b').textContent = F.run ? '¡Tira fuerte!' : 'Recoge'; bar.querySelector('.rh span').textContent = `${Math.max(0, F.D).toFixed(0)} m`;
      bar.classList.add('on'); bar.classList.toggle('run', !!F.run);
      if (inp.pad) { const t = rv > 0.12 ? `↻ recogiendo ${Math.round(r * 100)} %` : give > 0.12 ? '↺ soltando sedal' : '🕹 Gira el stick izquierdo: ↻ recoge · ↺ suelta (o mantén RT)', sm = bar.querySelector('small'); if (sm.textContent !== t) sm.textContent = t; }
      if (F.T >= 1) { this.toast('🎣 ¡Se ha roto el sedal!', 'Tirabas demasiado cuando el pez huía. Pulsa T o 🎣 para volver a echar'); this.sound?.('fail'); this.#end(); return; }
      if (F.slack > 4.5) { this.toast('🎣 Se ha desenganchado', 'Sin recoger tanto rato, el pez se suelta'); this.sound?.('fail'); this.#end(); return; }
      if (F.D <= 0.5) {
        const P = PRODUCTOS[F.k];
        if (this.s.items.length >= MAX) this.toast('🧺 Despensa llena', `Llevas ${MAX} piezas: lo devuelves al agua`);
        else { this.#add(F.k, F.kg, 'pesca'); this.toast(`${P.icon} ¡${P.name} de ${kgTxt(F.kg)} kg!`, `A la despensa. En un restaurante te dan unos ${precio({ k: F.k, kg: F.kg }, 'restaurante')} € · T o 🎣 para seguir`); this.sound?.('ok'); }
        this.#end(); return;
      }
    }
    if (F.st !== 'fight') this.ui.querySelector('.reel').classList.remove('on');
    // corcho flotando y sedal desde la punta de la caña
    if (F.st !== 'fight') bob.position.set(sp.x, sp.y, sp.z);
    bob.position.y = sp.y + 0.02 + Math.sin(now * 2.2) * 0.015 - dip - (F.st === 'bite' ? Math.abs(Math.sin(now * 14)) * 0.05 : 0);
    if (F.st === 'cast') bob.visible = false;
    const hand = new THREE.Vector3(me.pos.x, (boat ? boat.pos.y + 0.9 : me.pos.y) + 1.25 * this.personScale, me.pos.z), toB = new THREE.Vector3(bob.position.x - hand.x, 0, bob.position.z - hand.z).normalize();
    const bend = F.st === 'fight' ? 0.5 + F.T * 0.6 : F.st === 'bite' ? 0.4 : 0;
    const tip = hand.clone().addScaledVector(toB, 2.1 - bend * 0.5); tip.y += 1.4 - bend * 0.9;
    const mid = hand.clone().lerp(tip, 0.5); this.rod.position.copy(mid); this.rod.scale.set(1, hand.distanceTo(tip), 1);
    this.rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tip.clone().sub(hand).normalize());
    const pa = this.lineGeo.attributes.position, sag = F.st === 'fight' ? 0.1 : 0.6, m2 = tip.clone().lerp(bob.position, 0.5); m2.y -= sag;
    pa.setXYZ(0, tip.x, tip.y, tip.z); pa.setXYZ(1, m2.x, m2.y, m2.z); pa.setXYZ(2, bob.position.x, bob.position.y + 0.12, bob.position.z); pa.needsUpdate = true;
    this.line.visible = F.st !== 'cast';
    if (F.st === 'wait') this.hint = this.hint || '🎣 Esperando a que piquen…';
  }
  #end() { const F = this.fish; this.ui.querySelector('.reel').classList.remove('on'); this.bob.visible = this.line.visible = false; F.st = 'done'; this.stop(); }
  #plop(sp, v = 0.3) { const am = this.ambient; if (!am?.ctx || !am.noise) return; const t = am.ctx.currentTime; am.burst(t, 0.18, v, 900, 'bandpass'); }

  // ---- ventanas
  #box(title, body) {
    document.getElementById('rankbox')?.remove();
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox cazabox';
    document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    const draw = () => { box.innerHTML = `<div class="rk"><div class="rkh"><b>${title}</b><button data-r="x">✕</button></div>${body(draw, box)}</div>`; box.querySelector('[data-r=x]').addEventListener('click', () => box.remove()); bind(); };
    const bind = () => {
      for (const b of box.querySelectorAll('[data-buy]')) b.addEventListener('click', () => {
        const it = ITEMS.find(i => i.id === b.dataset.buy); if (!it || this.money.get() < it.price) return;
        this.money.add(-it.price); this.shopO?.pay?.(it.price, it.name.toLowerCase()); if (it.id !== 'lcaza' && it.id !== 'lpesca') act('compra', it.name.toLowerCase() + ' en la armería'); it.buy(this.s); this.save(); this.sound?.('ok'); if (it.id === 'lcaza' || it.id === 'lpesca') act('licencia', it.id === 'lcaza' ? 'caza' : 'pesca'); this.toast(`${it.icon} ${it.name}`, `Comprado por ${it.price} €`); draw();
      });
      for (const b of box.querySelectorAll('[data-sell]')) b.addEventListener('click', () => {
        const tipo = b.dataset.sell, cat = b.dataset.cat, sold = this.s.items.filter(it => (COMPRAN[tipo] || {})[PRODUCTOS[it.k]?.cat] && (!cat || PRODUCTOS[it.k].cat === cat));
        if (!sold.length) return;
        const total = sold.reduce((a, it) => a + Math.round(precio(it, tipo) * (this.shopO?.bonus || 1)), 0);
        this.s.items = this.s.items.filter(it => !sold.includes(it)); this.money.add(total); this.sound?.('ok');
        const rq = this.s.req; // (3.3.8) el encargo del restaurante
        if (rq && tipo === 'restaurante' && sold.some(it => it.k === rq.k)) {
          this.money.add(rq.pay); this.s.req = null; this.reqT = 240 + Math.random() * 240; act('encargo', `${PRODUCTOS[rq.k].icon} ${PRODUCTOS[rq.k].name.toLowerCase()} para un restaurante`);
          this.toast('🍽️ ¡Encargo cumplido!', `${sold.length} pieza${sold.length > 1 ? 's' : ''}: +${total} € y +${rq.pay} € del encargo`);
        } else this.toast('💶 Vendido', `${sold.length} pieza${sold.length > 1 ? 's' : ''}: +${total} €`);
        this.save(); draw();
      });
      box.querySelector('[data-small]')?.addEventListener('click', () => { this.onSmall?.(); box.remove(); });
    };
    draw(); return box;
  }
  #gearHtml() {
    const s = this.s, m = this.money.get();
    return `<h4>Equipo y licencias</h4><div class="it">${ITEMS.filter(it => !this.shopO?.only || this.shopO.only(it)).map(it => { const has = it.has(s);
      return `<div class="ii ${has ? 'got' : ''}"><i>${it.icon}</i><div><b>${esc(it.name)}</b><small>${esc(it.desc)}${it.count ? ' · ' + it.count(s) : ''}</small></div>${has ? '<span>✔ La tienes</span>' : `<button data-buy="${it.id}" ${m < it.price ? 'disabled' : ''}>Comprar · ${it.price} €</button>`}</div>`; }).join('')}</div>`;
  }
  #sellHtml(tipo) {
    const buys = COMPRAN[tipo] || {}, items = this.s.items, mine = items.filter(it => buys[PRODUCTOS[it.k]?.cat]);
    const what = Object.keys(buys).map(c => c === 'caza' ? 'caza' : 'pescado').join(' y ');
    if (!what) return '';
    const total = mine.reduce((a, it) => a + Math.round(precio(it, tipo) * (this.shopO?.bonus || 1)), 0);
    return `<h4>Vender ${what}</h4>${mine.length ? `<div class="rl">${mine.map(it => `<span>${PRODUCTOS[it.k].icon} ${PRODUCTOS[it.k].name} ${kgTxt(it.kg)} kg · ${Math.round(precio(it, tipo) * (this.shopO?.bonus || 1))} €</span>`).join('')}</div>
      <button data-sell="${tipo}" class="pri">Venderlo todo · ${total} €</button>` : `<p>No llevas nada que compren aquí${items.length ? ` (llevas ${items.length} pieza${items.length > 1 ? 's' : ''} que se venden en otro sitio)` : ''}.</p>`}
      <p><small>Pagan ${Object.entries(buys).map(([c, f]) => `${c === 'caza' ? 'la caza' : 'el pescado'} ${f >= 1 ? 'a buen precio' : `al ${Math.round(f * 100)} %`}`).join(' y ')}.</small></p>`;
  }
  // mostrador de un negocio (carnicería, restaurante, tienda, armería)
  shop(r, onSmall, o = {}) {
    this.onSmall = onSmall; this.shopO = o; // (2.3) o = { only(item), pay(eur, qué), bonus } para los negocios de los jugadores
    const tipo = r.tipo, s = this.s;
    this.#box(`${r.icon} ${esc(r.name)}`, () => `<p>Tienes <b>${this.money.get()} €</b>.</p>
      ${tipo === 'armeria' ? this.#gearHtml() + `<p><small>El pescado se vende en los restaurantes y tiendas; la caza, en la carnicería (Cárnicas La Culebra) y los restaurantes.</small></p>` : this.#sellHtml(tipo)}
      ${onSmall ? `<button data-small>${tipo === 'restaurante' ? '🍽️ Tomar algo' : '🛒 Comprar algo'}</button>` : ''}
      ${tipo !== 'armeria' && !s.items.length ? '<p><small>Con licencia, caña o escopeta (de la Armería El Tera, en Valde) puedes cazar y pescar y vender aquí lo que consigas.</small></p>' : ''}${saleHtml(o.sale, this.money.get())}`);
    const box = document.getElementById('rankbox'), bind = () => bindSale(box, o.sale); bind();
    new MutationObserver(bind).observe(box, { childList: true }); // la ventana se vuelve a pintar al comprar o vender
  }
  // menú de pausa: tu despensa, licencias y temporadas
  panel() {
    const s = this.s; this.shopO = {};
    this.#box('🦌 Caza y pesca', () => `<p>Tienes <b>${this.money.get()} €</b>. ${s.stats.caza} piezas cazadas y ${s.stats.pesca} peces en total${s.stats.best ? ` · tu mejor pez: ${PRODUCTOS[s.stats.best.k].name.toLowerCase()} de ${kgTxt(s.stats.best.kg)} kg` : ''}.</p>
      <h4>Tu despensa (${s.items.length}/${MAX})</h4>${s.items.length ? `<div class="rl">${s.items.map(it => `<span>${PRODUCTOS[it.k].icon} ${PRODUCTOS[it.k].name} ${kgTxt(it.kg)} kg</span>`).join('')}</div>` : '<p>Vacía.</p>'}
      <p><small>La caza se vende en la carnicería y los restaurantes; el pescado, en los restaurantes y las tiendas.</small></p>
      <h4>Licencias</h4><div class="it">${ITEMS.filter(i => i.id[0] === 'l').map(it => `<div class="ii ${it.has(s) ? 'got' : ''}"><i>${it.icon}</i><div><b>${it.name}</b><small>${it.desc} · se tramita por internet</small></div>${it.has(s) ? '<span>✔ La tienes</span>' : `<button data-buy="${it.id}" ${this.money.get() < it.price ? 'disabled' : ''}>Sacarla · ${it.price} €</button>`}</div>`).join('')}</div>
      <p><small>Equipo: ${s.gear.escopeta ? '🎯 escopeta' : 'sin escopeta'} · ${s.gear.cana ? '🎣 caña' : 'sin caña'} · 🧨 ${s.ammo} cartuchos. Se compran en la Armería El Tera, junto a la plaza de Valde.</small></p>
      <h4>Temporadas (fecha de hoy)</h4><div class="it">${['jabali', 'corzo', 'venado', 'conejo', 'liebre', 'perdiz', 'zorro', 'lobo'].map(k => { const on = enTemporada(k), n = PRODUCTOS[k]?.name || (k === 'zorro' ? 'Zorro' : 'Lobo'), ic = PRODUCTOS[k]?.icon || (k === 'zorro' ? '🦊' : '🐺');
        return `<div class="ii"><i>${ic}</i><div><b>${n}</b><small>${SEASON_TXT[k]}</small></div><span style="color:${on ? '#47d16c' : '#e2574c'}">${on ? 'Abierta' : k === 'lobo' ? 'Protegido' : 'Cerrada'}</span></div>`; }).join('')}
        <div class="ii"><i>🐠</i><div><b>Trucha (ríos)</b><small>del 1 de abril al 15 de octubre; en los embalses (carpa, barbo, black bass, lucio, tenca) todo el año</small></div><span style="color:${TROUT() ? '#47d16c' : '#e2574c'}">${TROUT() ? 'Abierta' : 'Cerrada'}</span></div></div>
      <p><small>Se caza lejos de los pueblos (más de 300 m), y de noche solo el jabalí. Los animales salen a sus horas: el corzo al amanecer y al atardecer, el conejo de día, el jabalí de noche.</small></p>`);
  }
}
