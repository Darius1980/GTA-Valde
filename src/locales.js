// Negocios en propiedad (pedido de Darío, 1.80): se compra el traspaso de un bar, restaurante o tienda de la comarca
// (letrero «SE TRASPASA» junto a la puerta), o un local vacío, y se reforma por dentro a tu gusto: suelo, paredes,
// barra o mostrador, mesas o estanterías, luz y decoración, cada parte con sus acabados y su precio. El negocio da
// dinero cada día del juego, más cuanto mejor esté reformado (y con más clientes dentro).
// Todos los negocios tuyos usan la misma sala, lejos del mapa, que se monta con la reforma del que entras.
import { saleHtml, bindSale } from './carta.js';
import { showCarta, cartaDe } from './compra.js';
import * as THREE from 'three';
import { makeCharacter, animateCharacter, textTex } from './models.js';
import { signTex } from './negocios.js';
import { storefront } from './fachada.js';
import { GENRES, stationsByTag } from './radio.js';
import { act } from './actividad.js';

const KEY = 'valde.locales';
export const BIZ = { // icono, nombre, ganancia base al día, precio del traspaso
  bar: ['🍺', 'Bar', 260, 8000], restaurante: ['🍽️', 'Restaurante', 330, 12000], tienda: ['🛒', 'Tienda', 230, 7000],
  panaderia: ['🥖', 'Panadería', 210, 6000], carniceria: ['🥩', 'Carnicería', 230, 6500], farmacia: ['💊', 'Farmacia', 300, 10000],
  pescaderia: ['🐟', 'Pescadería', 220, 6500], armeria: ['🎯', 'Armería', 270, 9000], ferreteria: ['🔧', 'Ferretería', 220, 6500], taller: ['🛠️', 'Taller de coches', 320, 11000],
};
// (2.1, Darío) equipamiento de cada negocio: se compra poco a poco y cada pieza abre servicios para los demás jugadores
// (y sube lo que el negocio hace al día). Lo comprado se queda aunque cambies de negocio, por si vuelves a él
export const EQUIP = {
  bar: [['cafetera', '☕', 'Cafetera industrial', 600], ['grifo', '🍺', 'Grifo de cerveza', 450], ['cocina', '🍳', 'Cocina y plancha', 1800]],
  restaurante: [['cocina', '🍳', 'Cocina profesional', 2200], ['horno', '🔥', 'Horno de leña', 1500], ['cafetera', '☕', 'Cafetera', 600]],
  tienda: [['nevera', '🧊', 'Neveras de bebidas', 900], ['bocadillos', '🥪', 'Mostrador de bocadillos', 700], ['caja', '🧾', 'Caja registradora moderna', 300]],
  panaderia: [['horno', '🔥', 'Horno de pan', 1600], ['cafetera', '☕', 'Cafetera', 600], ['amasadora', '🥣', 'Amasadora', 700]],
  carniceria: [['camara', '🧊', 'Cámara frigorífica', 1500], ['sierra', '🪚', 'Sierra de hueso', 600]],
  pescaderia: [['hielo', '🧊', 'Mostrador de hielo', 900], ['camara', '🧊', 'Cámara frigorífica', 1500]],
  farmacia: [['botiquin', '💊', 'Botiquín y mostrador', 800], ['nevera', '🧊', 'Nevera de vacunas', 700]],
  armeria: [['licencias', '📜', 'Mostrador de licencias', 400], ['cartuchos', '🧨', 'Estante de cartuchos', 500], ['vitrina', '🗄️', 'Vitrina de escopetas y miras', 2500]],
  ferreteria: [['garrafas', '⛽', 'Estante de garrafas', 400], ['panel', '🔧', 'Panel de herramientas', 700], ['llaves', '🗝️', 'Máquina de llaves', 400]],
  taller: [['herramientas', '🔧', 'Herramientas (llaves inglesas, gato)', 800], ['elevador', '🏗️', 'Elevador', 2500], ['pintura', '🎨', 'Cabina de pintura', 3000], ['tuning', '⚙️', 'Banco de potencia', 4000]],
};
const CAMBIO = 400; // cambiar de actividad: licencia del ayuntamiento
// (2.3) lo que se sirve en cada negocio, según el equipo que tenga: [id, icono, nombre, precio]. Lo que pagan los demás
// jugadores va al dueño (mundo.php op pay; él lo cobra al conectarse). El dueño se lo toma a mitad de precio
const SERV = {
  bar: { cafetera: [['cafe', '☕', 'Café', 2]], grifo: [['cana', '🍺', 'Caña', 2]], cocina: [['tapa', '🍢', 'Ración', 6], ['bocata', '🥪', 'Bocadillo', 5]] },
  restaurante: { cocina: [['menu', '🍽️', 'Menú del día', 12]], horno: [['asado', '🔥', 'Asado de leña', 18]], cafetera: [['cafe', '☕', 'Café', 2]] },
  tienda: { nevera: [['refresco', '🥤', 'Refresco', 2]], bocadillos: [['bocata', '🥪', 'Bocadillo', 5]] },
  panaderia: { horno: [['pan', '🥖', 'Barra de pan', 1], ['bolleria', '🥐', 'Bollería', 3]], cafetera: [['cafe', '☕', 'Café', 2]] },
  farmacia: { botiquin: [['botiquin', '🩹', 'Botiquín de viaje', 8]], nevera: [['suero', '🧃', 'Suero y vitaminas', 4]] },
  ferreteria: { panel: [['herr', '🧰', 'Caja de herramientas', 35]], llaves: [['llave', '🗝️', 'Copia de llave', 6]] },
};
// (3.3.45) lo que te da cada cosa de la carta de los negocios de los jugadores: [hambre, energía, vida]
export const EAT = { cafe: [3, 20], cana: [5, 0], tapa: [20, 0], bocata: [30, 0], menu: [60, 5], asado: [70, 5], refresco: [5, 5], pan: [25, 0], bolleria: [15, 5], botiquin: [0, 0, 40], suero: [0, 10, 20] };
const fxTxt = (id) => { const [f = 0, e = 0, l = 0] = EAT[id] || []; return [f && `🍞 +${f}`, e && `⚡ +${e}`, l && `❤️ +${l}`].filter(Boolean).join(' · '); };
const EQ_BONUS = 0.08; // cada pieza del equipo sube un 8 % lo que hace el negocio al día
const isBar = (t) => t === 'bar' || t === 'restaurante';
// partes que se reforman; cada una con 4 acabados [nombre, precio]. El 0 es lo que había (o nada, en un local vacío)
const PARTS = [
  { id: 'suelo', icon: '🟫', name: 'Suelo', opts: () => [['Baldosa vieja', 0], ['Terrazo', 300], ['Tarima de madera', 750], ['Mármol', 1500]] },
  { id: 'pared', icon: '🧱', name: 'Paredes', opts: () => [['Desconchadas', 0], ['Pintadas', 200], ['Azulejo con zócalo', 600], ['Piedra vista y madera', 1300]] },
  { id: 'barra', icon: '🪵', name: (t) => isBar(t) ? 'Barra' : 'Mostrador', opts: (t, empty) => [[empty ? 'Sin ' + (isBar(t) ? 'barra' : 'mostrador') : isBar(t) ? 'Barra vieja' : 'Mostrador viejo', 0], ['De madera', 500], ['Acero y granito', 1200], ['Roble y latón', 2200]] },
  { id: 'mueble', icon: '🪑', name: (t) => isBar(t) ? 'Mesas y sillas' : 'Estanterías', opts: (t, empty) => isBar(t)
    ? [[empty ? 'Ninguna' : 'Dos mesas viejas', 0], ['Dos mesas de terraza', 250], ['Cuatro mesas de madera', 700], ['Seis mesas y banco corrido', 1500]]
    : [[empty ? 'Ninguna' : 'Estanterías viejas', 0], ['Estanterías metálicas', 300], ['De madera con nevera', 800], ['Expositores iluminados', 1600]] },
  { id: 'luz', icon: '💡', name: 'Iluminación', opts: () => [['Una bombilla', 0], ['Fluorescentes', 150], ['Lámparas cálidas', 450], ['Focos de diseño', 900]] },
  { id: 'deco', icon: '🖼️', name: 'Decoración', opts: (t) => [['Nada', 0], ['Cuadros y plantas', 200], [isBar(t) ? 'Tele y cafetera' : 'Escaparate y carteles', 600], ['Todo y rótulo de neón', 1300]] },
];
const MAXQ = PARTS.length * 3;
// (1.81) colores a tu gusto (gratis): tinte de las paredes, barra o mostrador, madera de los muebles, tapizado y neón
const COLORS = [
  ['pared', 'Paredes', ['#ffd9b0', '#cfe4ff', '#d6f0c4', '#ffd0d8', '#e6dcff', '#fff0a0']],
  ['barra', 'Barra / mostrador', ['#7a4f2a', '#3a2414', '#d8c8a8', '#2a2a2e', '#8a1c1c', '#1f4a6a', '#2f6a3a']],
  ['madera', 'Muebles', ['#a8743e', '#5a3418', '#e8dcc0', '#2a2a2e', '#f2f2f2', '#1f4a6a']],
  ['tapiz', 'Asientos y alfombra', ['#8a1c1c', '#1f3a6a', '#2f6a3a', '#c88a20', '#5a2a6a', '#222222']],
  ['neon', 'Neón', ['#ff4fd8', '#4fe8ff', '#7dff4f', '#ffd84f', '#ff5a4f']],
];
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const std = (c, r = 0.8, m = 0, e = 0.35) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, emissive: c, emissiveIntensity: e });
function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; }
function rnd(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// texturas de cada acabado (se hacen una vez)
const FLOOR = [
  () => canvasTex(256, 256, (g) => { const r = rnd(3); for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const k = 0.85 + r() * 0.2; g.fillStyle = (i + j) % 2 ? `rgb(${150 * k},${132 * k},${105 * k})` : `rgb(${105 * k},${88 * k},${66 * k})`; g.fillRect(i * 32, j * 32, 32, 32); }
    g.strokeStyle = '#3a302680'; g.lineWidth = 1.5; for (let i = 0; i < 10; i++) { g.beginPath(); let x = r() * 256, y = r() * 256; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); } }, [3, 4]),
  () => canvasTex(256, 256, (g) => { g.fillStyle = '#b9b4aa'; g.fillRect(0, 0, 256, 256); const r = rnd(5); for (let i = 0; i < 2600; i++) { g.fillStyle = ['#7d776c', '#e7e2d6', '#8f6a4a', '#5c5a56'][i % 4]; g.fillRect(r() * 256, r() * 256, 2 + r() * 3, 2 + r() * 3); } g.strokeStyle = '#8d887e'; g.lineWidth = 2; g.strokeRect(0, 0, 256, 256); }, [3, 4]),
  () => canvasTex(256, 256, (g) => { const r = rnd(7); for (let j = 0; j < 8; j++) { const off = (j % 2) * 64; for (let i = -1; i < 3; i++) { const k = 0.85 + r() * 0.25; g.fillStyle = `rgb(${150 * k},${96 * k},${55 * k})`; g.fillRect(i * 128 + off, j * 32, 128, 32); g.strokeStyle = '#3d2510'; g.lineWidth = 2; g.strokeRect(i * 128 + off, j * 32, 128, 32); } }
    g.globalAlpha = 0.15; g.strokeStyle = '#2a1608'; for (let i = 0; i < 60; i++) { const y = r() * 256; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + 3, 170, y - 3, 256, y + 1); g.stroke(); } }, [3, 4]),
  () => canvasTex(256, 256, (g) => { g.fillStyle = '#eeece6'; g.fillRect(0, 0, 256, 256); const r = rnd(11); g.strokeStyle = '#9a9a9e90'; for (let i = 0; i < 14; i++) { g.lineWidth = 0.6 + r() * 1.6; g.beginPath(); let x = r() * 256, y = 0; g.moveTo(x, y); while (y < 256) { x += (r() - 0.5) * 30; y += 12 + r() * 20; g.lineTo(x, y); } g.stroke(); }
    g.strokeStyle = '#c8c6c0'; g.lineWidth = 2; g.strokeRect(1, 1, 127, 127); g.strokeRect(129, 1, 126, 127); g.strokeRect(1, 129, 127, 126); g.strokeRect(129, 129, 126, 126); }, [3, 4]),
];
const WALL = [
  () => canvasTex(256, 256, (g) => { g.fillStyle = '#cdbf9f'; g.fillRect(0, 0, 256, 256); const r = rnd(13); for (let i = 0; i < 16; i++) { g.fillStyle = ['#a59a83', '#8f8676', '#b8ab90'][i % 3]; g.beginPath(); const x = r() * 256, y = r() * 256; g.ellipse(x, y, 8 + r() * 26, 5 + r() * 14, r() * 3, 0, 7); g.fill(); } g.fillStyle = '#6b5d4a'; g.fillRect(0, 200, 256, 56); }, [3, 1]),
  () => canvasTex(256, 256, (g) => { g.fillStyle = '#efe2c4'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#c9a46a'; g.fillRect(0, 214, 256, 42); g.fillStyle = '#a5824e'; g.fillRect(0, 210, 256, 5); }, [3, 1]),
  () => canvasTex(256, 256, (g) => { g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#2f6f8f' : '#e9eef0'; g.fillRect(i * 32 + 1, 150 + j * 26 + 1, 30, 24); } g.fillStyle = '#1d4a60'; g.fillRect(0, 146, 256, 5); }, [3, 1]),
  () => canvasTex(256, 256, (g) => { const r = rnd(17); g.fillStyle = '#8f8270'; g.fillRect(0, 0, 256, 256); for (let j = 0; j < 7; j++) { let x = -r() * 40; while (x < 256) { const w = 30 + r() * 40, k = 0.8 + r() * 0.35; g.fillStyle = `rgb(${190 * k},${170 * k},${140 * k})`; g.fillRect(x + 2, j * 26 + 2, w - 4, 22); x += w; } }
    for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#6d4224' : '#5c3519'; g.fillRect(i * 16, 184, 16, 72); } g.fillStyle = '#3d220e'; g.fillRect(0, 182, 256, 4); }, [3, 1]),
];
const LIGHT_E = [0.42, 0.6, 0.66, 0.78]; // cuánto brillan las cosas con cada iluminación (las salas no tienen luces de verdad)
const LIGHT_TINT = [0xffe2b0, 0xeef4ff, 0xffd8a0, 0xfff4e4];

export class Locales {
  constructor({ scene, world, data, interiors, casas, saved, toast, sound, wallet, playerName, extra, negocios }) {
    this.negocios = negocios;
    Object.assign(this, { scene, world, interiors, casas, toast, sound, wallet, playerName, extra });
    this.state = { own: [], biz: {}, day: null };
    try { const s = saved || JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && Array.isArray(s.own)) this.state = { own: s.own, biz: s.biz || {}, day: s.day ?? null }; } catch (_) {}
    this.S = world.personScale; this.offers = []; this.hint = ''; this.ver = 0;
    this.#buildRoom((data.half || 1000) + 780);
    // 1) traspasos: los bares, restaurantes y tiendas que ya tienen interior (el bar de Valde y los del plano)
    this.list = [];
    for (const r of interiors.rooms) {
      const tipo = r.kind === 'bar' && !r.tipo ? 'bar' : r.tipo; if (!BIZ[tipo]) continue;
      const d0 = r.door0 || r.door, it = { id: 'n' + hash(r.name + Math.round(d0[0]) + ',' + Math.round(d0[1])), /* (2.9.4) id con la puerta de antes: no perder los negocios comprados */ src: 'neg', name: r.name, tipo, door: r.door, price: BIZ[tipo][3], room: r };
      this.list.push(it);
    }
    // 2) locales vacíos: los que Casas elige (o Darío marca en el plano) como «local». Se quitan de Casas, salvo si ya
    // los compraste como garaje en una versión anterior
    for (const p of casas.list.filter(p => p.tipo === 'local' && !casas.own(p))) {
      if (p.sign) { this.scene.remove(p.sign); p.sign = null; }
      casas.list.splice(casas.list.indexOf(p), 1);
      this.list.push({ id: p.id, src: 'local', name: p.name, place: p.name.replace(/^Local en /, ''), tipo: null, door: p.door, price: p.price, c: p.c });
    }
    for (const it of this.list) { if (this.own(it)) this.#open(it); else this.#saleSign(it); }
  }
  // (3.3.12, Darío: «locales en venta en todos los pueblos, en los pequeños 5 y en los grandes 10, 15, 20») los de los
  // pueblos de fuera del cuadrado viejo vienen hechos (tools/build_locales.py → locales.json): ahí los edificios solo se
  // bajan al acercarse. Son más de mil, así que los carteles se montan solo cerca (tick)
  loadFar(url) {
    return fetch(url).then(r => r.ok ? r.json() : null).then(d => {
      if (!d?.l) return; const have = new Set(this.list.map(it => it.id));
      for (const [id, pi, x, z, h, wall, price] of d.l) {
        if (have.has(id)) continue; const place = d.p[pi] || '', door = [x, z, h]; door.wall = wall;
        const it = { id, src: 'local', name: `Local en ${place}`, place, tipo: null, door, price, c: [x, z], far: true };
        this.list.push(it); if (this.own(it)) this.#open(it);
      }
      this.ver++; if (this.remote) this.setOwners(this.remote, this.me);
    }).catch(() => {});
  }
  // carteles de «SE VENDE» / «SE TRASPASA» solo a menos de 230 m (se quitan a más de 330): uno por local eran cientos
  // de texturas en memoria
  #wantSign(it) { return !this.own(it) && !(this.remoteLook(it) && (it.src === 'local' || !+this.remote?.[it.id]?.s)); }
  #near(it, d) { const P = this.at; return !!P && Math.abs(P.x - it.door[0]) < d && Math.abs(P.z - it.door[1]) < d; }
  #dropSign(it) {
    if (!it.sign) return; this.scene.remove(it.sign);
    it.sign.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } }); it.sign = null;
  }
  tick(pos) {
    this.at = pos; const t = performance.now(); if (t - (this.tickT || 0) < 500) return; this.tickT = t;
    for (const it of this.list) {
      if (it.sign) { if (!this.#near(it, 330)) this.#dropSign(it); }
      else if (this.#near(it, 230) && this.#wantSign(it)) this.#saleSign(it);
    }
  }
  own(it) { return this.state.own.includes(it.id); }
  // (1.82) mundo compartido (mundo.php): cada negocio o local se vende una sola vez; los demás ven de quién es
  ownerOf(it) { const r = this.remote?.[it.id]; return r && r.o !== this.me ? (r.n || 'otro jugador') : null; }
  setOwners(map, me) {
    this.remote = map || {}; this.me = me; this.ver++;
    for (const it of this.list) {
      const r = this.remote[it.id], mine = this.own(it);
      if (mine && !r) { if (!it.claimed) { it.claimed = true; this.onClaim?.(it); } }
      else if (mine && r.o !== me && this.state.sale?.[it.id]) { // (2.3) lo has vendido a otro jugador: el dinero llega al cobrar
        const nm = this.biz(it).name; this.state.own = this.state.own.filter(i => i !== it.id); delete this.state.biz[it.id]; delete this.state.sale[it.id]; this.save();
        if (it.front) { this.scene.remove(it.front); it.front = null; } if (it.room) it.room.own = null;
        this.toast(`💰 Has vendido ${nm}`, `Lo ha comprado ${r.n || 'otro jugador'}`); this.sound?.('ok');
      }
      else if (mine && r.o !== me) { // lo tenía otro de antes: se devuelve el dinero
        this.state.own = this.state.own.filter(i => i !== it.id); delete this.state.biz[it.id]; this.wallet.money += it.price; this.save();
        if (it.front) { this.scene.remove(it.front); it.front = null; } if (it.room) it.room.own = null;
        this.toast(`🏪 ${it.name}`, `Ya era de ${r.n || 'otro jugador'}: te devolvemos ${it.price} €`);
      } else if (!mine && r && r.o === me && !it.dropped) { if (it.buyAsked) this.#take(it); else { this.state.own.push(it.id); this.save(); this.#open(it); } }
      const look = this.own(it) ? 'mia' : (this.ownerOf(it) || '') + (r?.s ? ':' + r.s : '');
      if (it.look !== look) { it.look = look; if (!this.own(it)) this.#saleSign(it); }
      if (this.own(it) && r && r.o === me && !r.l && !it.lookSent) { it.lookSent = true; this.pushLook(it); } // el servidor aún no tiene cómo es por dentro
      const other = !this.own(it) && this.remoteLook(it);
      if (other) this.#openOther(it); else if (it.room?.other === it) this.#closeOther(it);
      this.#origSign(it);
    }
  }
  // (3.2.17) el letrero de fachada del plano se esconde mientras el local lleva otro nombre encima de la puerta
  #origSign(it) { if (it.src !== 'neg') return; if (it.room?.extSign) it.room.extSign.visible = !it.front; /* (3.2.60, Darío) el rótulo propio del Bar La Plaza también */ const n = it.orig ??= this.negocios?.list.find(n => n.name === it.name && n.sign) || 0; if (n) n.sign.visible = !it.front; }
  // (2.1, Darío: «entro en un bar que reformó otro y lo veo como estaba») el negocio de otro jugador se ve con su reforma,
  // la que guarda el servidor (mundo.php, op 'look'); se arregla para que no falte nada aunque venga de una versión vieja
  remoteLook(it) {
    const r = this.remote?.[it.id]; if (!r || r.o === this.me || !r.l || typeof r.l !== 'object') return null;
    if (r._fixed !== r.l) { const l = r.l; l.tipo = BIZ[l.tipo] ? l.tipo : it.tipo; l.name = String(l.name || it.name).slice(0, 22); for (const k of ['lv', 'got', 'col', 'pos', 'eq']) if (!l[k] || typeof l[k] !== 'object') l[k] = {}; if (!(l.mu && typeof l.mu === 'object' && /^https:\/\/[^\s"'<>]{4,300}$/.test(l.mu.u || ''))) l.mu = null; else l.mu = { n: String(l.mu.n || 'Radio').slice(0, 40), u: l.mu.u }; r._fixed = l; }
    return r.l;
  }
  lookOf(it) { const b = this.biz(it); return { tipo: b.tipo, name: b.name, lv: b.lv || {}, col: b.col || {}, pos: b.pos || {}, eq: b.tipo && b.eq?.[b.tipo] ? { [b.tipo]: b.eq[b.tipo] } : {}, mu: b.mu || null }; }
  pushLook(it) { if (this.own(it) && this.onLook) { clearTimeout(it.lookT); it.lookT = setTimeout(() => this.onLook(it, this.lookOf(it)), 1500); } }
  biz(it) { if (!this.own(it)) { const l = this.remoteLook(it); if (l) return l; } return this.state.biz[it.id] || (this.state.biz[it.id] = { tipo: it.tipo, name: it.name, lv: {}, got: {} }); }
  save() { this.ver++; try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch (_) {} this.onChange?.(); if (this.cur && this.own(this.cur)) this.pushLook(this.cur); }
  quality(it) { const b = this.biz(it); return PARTS.reduce((a, p) => a + (b.lv[p.id] || 0), 0) / MAXQ; }
  isOpen(it) { const b = this.biz(it); return !!b.tipo && (it.src !== 'local' || ((b.lv.barra || 0) > 0 && (b.lv.mueble || 0) > 0)); }
  daily(it) { const b = this.biz(it); return this.isOpen(it) ? Math.round(BIZ[b.tipo][2] * (0.4 + 1.6 * this.quality(it)) * (1 + EQ_BONUS * this.eqCount(it)) / 5) * 5 : 0; }
  eq(it) { const b = this.biz(it); return (b.tipo && b.eq?.[b.tipo]) || {}; }
  eqCount(it) { return Object.keys(this.eq(it)).filter(k => (EQUIP[this.biz(it).tipo] || []).some(e => e[0] === k)).length; }
  clients(it) { return this.isOpen(it) ? 1 + Math.round(this.quality(it) * 6) : 0; }

  // --- la sala que se monta con la reforma: cáscara fija (suelo, paredes, techo) y lo de dentro, que se rehace
  #buildRoom(ox) {
    const oz = 0, W = 10, D = 12, H = 3.4, g = new THREE.Group(), col = this.world.colliders; this.scene.add(g);
    Object.assign(this, { ox, oz, W, D, H, group: g });
    this.floorM = new THREE.MeshStandardMaterial({ roughness: 0.55, emissiveIntensity: 0.5 }); this.wallM = new THREE.MeshStandardMaterial({ roughness: 0.9, emissiveIntensity: 0.5 }); this.ceilM = std(0xe8e2d4, 0.9, 0, 0.5);
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(W, D), this.floorM); fl.rotation.x = -Math.PI / 2; fl.position.set(ox, 0.01, oz); g.add(fl);
    const ce = new THREE.Mesh(new THREE.PlaneGeometry(W, D), this.ceilM); ce.rotation.x = Math.PI / 2; ce.position.set(ox, H, oz); g.add(ce);
    for (const [x, z, w, ry] of [[ox, oz - D / 2, W, 0], [ox, oz + D / 2, W, Math.PI], [ox - W / 2, oz, D, Math.PI / 2], [ox + W / 2, oz, D, -Math.PI / 2]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), this.wallM); m.position.set(x, H / 2, z); m.rotation.y = ry; g.add(m); }
    col.addSegment(ox - W / 2, oz - D / 2, ox + W / 2, oz - D / 2, 'wall'); col.addSegment(ox - W / 2, oz + D / 2, ox + W / 2, oz + D / 2, 'wall');
    col.addSegment(ox - W / 2, oz - D / 2, ox - W / 2, oz + D / 2, 'wall'); col.addSegment(ox + W / 2, oz - D / 2, ox + W / 2, oz + D / 2, 'wall');
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.3), std(0x5a3a22, 0.7, 0, 0.3)); door.position.set(ox, 1.15, oz + D / 2 - 0.02); door.rotation.y = Math.PI; g.add(door);
    this.dyn = new THREE.Group(); g.add(this.dyn); this.cols = [];
    const name = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 0.5), new THREE.MeshBasicMaterial({ map: textTex('MI NEGOCIO', '#3a2a1c', '#f5c542') })); name.position.set(ox, 3.0, oz - D / 2 + 0.42); g.add(name);
    this.In = { spawn: [ox, oz + D / 2 - 1.2, Math.PI], box: [ox - W / 2, oz - D / 2, ox + W / 2, oz + D / 2], counter: [ox, oz - D / 2 + 3.2], name, bg: '#3a2a1c', fg: '#f5c542' };
    this.interiors.boxes.push(this.In.box); // suelo plano a cota 0
    this.floorT = FLOOR.map(f => null); this.wallT = WALL.map(f => null);
  }
  #furnish(it) {
    const b = this.biz(it), lv = (k) => b.lv[k] || 0, empty = it.src === 'local', bar = isBar(b.tipo), { ox, oz, W, D } = this, col = this.world.colliders;
    const pos = b.pos || {}, cc = b.col || {}, placing = this.placing?.it === it ? this.placing.key : null;
    // fuera lo de antes (mallas y choques)
    for (const l of [this.cols, ...Object.values(this.pieceCols || {})]) if (l?.length) col.removeRecorded(l);
    this.cols = []; this.pieceCols = {};
    for (const o of [...this.dyn.children]) { this.dyn.remove(o); o.traverse(m => { if (m.isMesh) { m.geometry.dispose(); if (m.material.map && m.material.userData.own) m.material.map.dispose(); } }); }
    this.staff = null; this.people = []; this.pieces = {};
    const fi = lv('suelo'), wi = lv('pared');
    this.floorT[fi] ||= FLOOR[fi](); this.wallT[wi] ||= WALL[wi]();
    this.floorM.map = this.floorT[fi]; this.floorM.color.set(0xffffff); this.wallM.map = this.wallT[wi]; this.wallM.color.set(cc.pared || 0xffffff);
    const E = LIGHT_E[lv('luz')], tint = new THREE.Color(LIGHT_TINT[lv('luz')]);
    this.floorM.emissive.copy(tint).multiplyScalar(0.55); this.floorM.emissiveIntensity = E; this.floorM.emissiveMap = this.floorM.map;
    this.wallM.emissive.copy(tint).multiplyScalar(0.6).multiply(new THREE.Color(cc.pared || 0xffffff)); this.wallM.emissiveIntensity = E; this.wallM.emissiveMap = this.wallM.map;
    this.floorM.needsUpdate = this.wallM.needsUpdate = true;
    const g = this.dyn, k = E / 0.6, M = (c, r = 0.8, m = 0) => std(c, r, m, 0.32 * k);
    let P = g; // donde se añaden las mallas (la sala o la pieza que se está montando)
    const box = (w, h, d, mat, x, y, z, ry = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); o.position.set(x, y, z); o.rotation.y = ry; P.add(o); return o; };
    const cyl = (r0, r1, h, mat, x, y, z, n = 12) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, n), mat); o.position.set(x, y, z); P.add(o); return o; };
    const prevRec = col.rec;
    // (1.81, Darío) piezas que se pueden mover: se montan en coordenadas propias y se colocan donde las dejaste
    const seats = [];
    const piece = (key, label, x, z, ry, build) => {
      const p = pos[key], G = new THREE.Group(), px = ox + (p ? p[0] : x), pz = oz + (p ? p[1] : z), r = p ? p[2] : ry;
      G.position.set(px, 0, pz); G.rotation.y = r; g.add(G); P = G;
      const tf = (lx, lz) => [px + Math.cos(r) * lx + Math.sin(r) * lz, pz - Math.sin(r) * lx + Math.cos(r) * lz];
      const segs = [], ss = [];
      build({ seg: (ax, az, bx, bz) => segs.push([ax, az, bx, bz]), seat: (lx, lz, a) => ss.push([lx, lz, a]) });
      P = g;
      if (key !== placing) { col.rec = []; for (const [ax, az, bx, bz] of segs) { const A = tf(ax, az), B = tf(bx, bz); col.addSegment(A[0], A[1], B[0], B[1], 'wall'); } this.pieceCols[key] = col.rec; }
      for (const [lx, lz, a] of ss) { const [wx, wz] = tf(lx, lz); seats.push([wx, wz, a + r]); }
      this.pieces[key] = { G, label, tf, def: [x, z, ry] };
      return this.pieces[key];
    };
    col.rec = [];
    const wood0 = cc.madera, tap = cc.tapiz;
    // barra o mostrador, a lo largo del fondo (con sus taburetes)
    const bl = lv('barra');
    if (!(empty && bl === 0)) {
      const body = cc.barra ? M(cc.barra, 0.6) : [M(0x6b4a2e, 0.7), M(0x7a4f2a, 0.6), M(0x9aa3aa, 0.35, 0.7), M(0x5a3418, 0.45)][bl], top = [M(0x8a8478, 0.5), M(0x5e3a1e, 0.45), M(0x3a3a3c, 0.25, 0.1), M(0x2a1a10, 0.3)][bl];
      const L = bar ? 6.4 : 5, dl = lv('deco');
      const pc = piece('barra', bar ? 'Barra' : 'Mostrador', 0, -D / 2 + 2.2, 0, ({ seg }) => {
        box(L, 1.05, 0.7, body, 0, 0.52, 0); box(L + 0.12, 0.07, 0.86, top, 0, 1.08, 0);
        if (bl === 3) { box(L, 0.05, 0.05, M(0xc8a040, 0.25, 0.9), 0, 0.22, 0.48); box(L, 0.04, 0.04, M(0xc8a040, 0.25, 0.9), 0, 1.13, 0.44); }
        if (bl === 2) for (let i = 0; i < 5; i++) box(0.02, 0.9, 0.01, M(0x606870, 0.3, 0.8), -L / 2 + 0.6 + i * (L - 1.2) / 4, 0.52, 0.36);
        seg(-L / 2, 0, L / 2, 0); seg(-L / 2, -0.3, -L / 2, 0.3); seg(L / 2, -0.3, L / 2, 0.3);
        if (bar) for (let i = 0; i < 4; i++) { const x = -2.3 + i * 1.5; cyl(0.03, 0.03, 0.74, M(0x9aa0a6, 0.3, 0.8), x, 0.37, 0.75, 6); cyl(0.2, 0.2, 0.06, M(tap || [0x8a1c1c, 0x2a5a2a, 0x2a2a2a, 0x6a3a1a][bl], 0.6), x, 0.77, 0.75); }
        if (bar && dl >= 2) { // (2.0) cafetera de bar: cuerpo de acero, grupos con su portacacitos, vaporizador y tazas encima
          const st = M(0xc8ccd0, 0.25, 0.85), bk = M(0x1a1a1a, 0.5), cx = 2.4, cz = -0.05, y0 = 1.115;
          box(0.75, 0.45, 0.42, st, cx, y0 + 0.22, cz); box(0.77, 0.05, 0.44, bk, cx, y0 + 0.47, cz); box(0.6, 0.02, 0.3, M(0x6a6a6a, 0.3, 0.8), cx, y0 + 0.01, cz + 0.05);
          for (const dx of [-0.17, 0.17]) { cyl(0.04, 0.04, 0.06, st, cx + dx, y0 + 0.28, cz + 0.22, 10); const h = box(0.03, 0.03, 0.18, bk, cx + dx, y0 + 0.27, cz + 0.33); h.rotation.x = 0.15; }
          const wand = cyl(0.008, 0.008, 0.2, st, cx + 0.33, y0 + 0.25, cz + 0.22, 6); wand.rotation.z = 0.3;
          for (let i = 0; i < 4; i++) cyl(0.03, 0.025, 0.05, M(0xf4f2ee, 0.3), cx - 0.24 + i * 0.16, y0 + 0.52, cz, 10); }
        if (b.tipo === 'panaderia' || b.tipo === 'carniceria') { const v = new THREE.Mesh(new THREE.BoxGeometry(L - 0.4, 0.35, 0.5), new THREE.MeshStandardMaterial({ color: 0xcfe8f0, transparent: true, opacity: 0.35, roughness: 0.1 })); v.position.set(0, 1.3, 0); P.add(v); }
      });
      const [cx, cz] = pc.tf(0, 1.0); this.In.counter = [cx, cz]; this.staffAt = [...pc.tf(0.4, -0.9), pc.G.rotation.y];
      // botellero o estante del fondo: fijo en la pared
      if (bar) {
        box(L, 2.1, 0.32, body, ox, 1.6, oz - D / 2 + 0.18);
        const cols = [0x2a6a2a, 0x8a5a1a, 0xd8d0b0, 0x5a1a1a, 0x1a3a6a, 0xc0a040];
        for (let i = 0; i < 12 + bl * 8; i++) cyl(0.04, 0.045, 0.28, M(cols[i % 6], 0.15, 0.2), ox - L / 2 + 0.3 + (i % 16) * (L - 0.6) / 15, 1.05 + (i / 16 | 0) * 0.55, oz - D / 2 + 0.3, 8);
      } else {
        const goods = { panaderia: [0xc8904a, 0xe0b070, 0xa86a2a], carniceria: [0xa8323a, 0xd86a6a, 0xf0d0c0], farmacia: [0xffffff, 0x3a9a5a, 0x2e86c1] }[b.tipo] || [0xc0392b, 0x2e86c1, 0xf1c40f, 0x27ae60, 0xe67e22];
        box(L, 2.0, 0.4, body, ox, 1.6, oz - D / 2 + 0.2);
        for (let i = 0; i < 16 + bl * 4; i++) box(0.26, 0.3, 0.24, M(goods[i % goods.length], 0.55), ox - L / 2 + 0.35 + (i % 12) * (L - 0.7) / 11, 1.0 + (i / 12 | 0) * 0.6, oz - D / 2 + 0.5);
      }
    } else { this.In.counter = [ox, oz - D / 2 + 3.2]; this.staffAt = null; }
    // mesas o estanterías
    const ml = lv('mueble');
    if (!(empty && ml === 0)) {
      if (bar) {
        const n = [2, 2, 4, 6][ml], wood = wood0 ? M(wood0, 0.6) : [M(0x6a4a30, 0.7), M(0xf0f0ea, 0.5), M(0x7a4a26, 0.55), M(0x5a3418, 0.45)][ml], seatM = tap ? M(tap, 0.7) : wood, leg = M(ml === 1 ? 0xdedede : 0x3a3a3a, 0.4, 0.5);
        const spots = [[-2.6, 1.0], [2.6, 1.0], [-2.6, 3.4], [2.6, 3.4], [-0.1, 2.2], [0, 4.4]].slice(0, n);
        spots.forEach(([dx, dz], i) => piece('mesa' + i, `Mesa ${i + 1}`, dx, dz, 0, ({ seg, seat }) => {
          const round = ml === 1;
          if (round) cyl(0.5, 0.5, 0.04, wood, 0, 0.75, 0, 20); else box(1.0, 0.05, 1.0, wood, 0, 0.75, 0);
          if (b.tipo === 'restaurante' && !round) box(1.06, 0.01, 1.06, M(ml === 3 ? 0xf6f2e8 : 0xb83a3a, 0.9), 0, 0.78, 0);
          cyl(0.04, 0.05, 0.74, leg, 0, 0.37, 0, 6);
          for (const s of [-1, 1]) { box(0.42, 0.05, 0.42, seatM, s * 0.75, 0.38, 0); box(0.05, 0.5, 0.42, seatM, s * 0.95, 0.63, 0); seat(s * 0.75, 0, s > 0 ? -Math.PI / 2 : Math.PI / 2); }
          seg(-0.55, 0, 0.55, 0);
        }));
        if (ml === 3) piece('banco', 'Banco corrido', W / 2 - 0.35, 2, 0, ({ seg }) => { const m = M(tap || 0x6a1e1e, 0.6); box(0.6, 0.45, 5, m, 0, 0.23, 0); box(0.15, 0.6, 5, m, 0.27, 0.75, 0); seg(-0.3, -2.5, -0.3, 2.5); });
      } else {
        const mat = wood0 ? M(wood0, 0.6) : [M(0x6a5a48, 0.8), M(0xb0b6ba, 0.35, 0.6), M(0x8a6038, 0.6), M(0xf2f2f2, 0.4)][ml];
        const goods = { panaderia: [0xc8904a, 0xe0b070, 0xa86a2a], carniceria: [0xa8323a, 0xd86a6a, 0xd8a070], farmacia: [0xffffff, 0x3a9a5a, 0x2e86c1, 0xf0a0c0] }[b.tipo] || [0xc0392b, 0x2e86c1, 0xf1c40f, 0x27ae60, 0xe67e22, 0x8e44ad];
        for (const sx of [-1, 1]) piece(sx < 0 ? 'estI' : 'estD', sx < 0 ? 'Estantería izquierda' : 'Estantería derecha', sx * (W / 2 - 0.35), 1.2, sx < 0 ? 0 : Math.PI, ({ seg }) => {
          const L = D - 5; box(0.6, 2.2, L, mat, 0, 1.1, 0); seg(0.3, -L / 2, 0.3, L / 2); seg(-0.3, -L / 2, -0.3, L / 2);
          for (let y = 0; y < 4; y++) for (let q = 0; q < 11 - (ml === 0 ? 4 : 0); q++) box(0.24, 0.3, 0.4, M(goods[(q + y * 2) % goods.length], 0.55), 0.32, 0.45 + y * 0.5, -L / 2 + 0.6 + q * 0.6);
          if (ml === 3) box(0.04, 2.1, L - 0.2, new THREE.MeshBasicMaterial({ color: 0xfff4d0 }), 0.31, 1.1, 0);
        });
        if (ml >= 2) piece('nevera', 'Nevera', 3.2, D / 2 - 2.6, 0, ({ seg }) => { box(1.2, 1.9, 0.7, M(0xe8eef0, 0.3, 0.3), 0, 0.95, 0); const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.6), new THREE.MeshBasicMaterial({ color: 0xa8d8f0, transparent: true, opacity: 0.6 })); gl.position.set(0, 1.0, 0.36); P.add(gl); seg(-0.6, 0, 0.6, 0); });
        if (ml >= 1) piece('gondola', 'Expositor central', 0, 1.2, 0, ({ seg }) => { box(0.9, 1.2, 2.6, mat, 0, 0.6, 0); seg(0, -1.3, 0, 1.3); for (let q = 0; q < 8; q++) box(0.3, 0.25, 0.3, M(goods[q % goods.length], 0.55), q % 2 ? 0.22 : -0.22, 1.33, -1 + (q >> 1) * 0.6); });
      }
    }
    // luces (en el techo, fijas)
    const ll = lv('luz'), glow = (c) => new THREE.MeshBasicMaterial({ color: c });
    if (ll === 0) { cyl(0.01, 0.01, 0.5, M(0x222222), ox, this.H - 0.25, oz + 1, 4); const s = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), glow(0xfff0c0)); s.position.set(ox, this.H - 0.55, oz + 1); g.add(s); }
    if (ll === 1) for (const z of [-2, 1, 4]) for (const x of [-2.2, 2.2]) box(1.2, 0.05, 0.14, glow(0xf4f8ff), ox + x, this.H - 0.04, oz + z);
    if (ll === 2) for (const [x, z] of [[-2.6, 1], [2.6, 1], [-2.6, 3.4], [2.6, 3.4], [0, -1.6], [0, 2.2]]) { cyl(0.008, 0.008, 1.0, M(0x222222), ox + x, this.H - 0.5, oz + z, 4); const sh = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.25, 16, 1, true), std(0x2f5a3a, 0.6, 0.2, 0.3)); sh.material.side = THREE.DoubleSide; sh.position.set(ox + x, this.H - 1.1, oz + z); g.add(sh); const s = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), glow(0xffd090)); s.position.set(ox + x, this.H - 1.18, oz + z); g.add(s); }
    if (ll === 3) { for (const x of [-2.5, 0, 2.5]) { box(0.06, 0.04, D - 2, M(0x1a1a1a, 0.4, 0.6), ox + x, this.H - 0.03, oz); for (let i = 0; i < 4; i++) { cyl(0.07, 0.05, 0.16, M(0x1a1a1a, 0.4, 0.6), ox + x, this.H - 0.14, oz - 4 + i * 2.8, 10); const s = new THREE.Mesh(new THREE.CircleGeometry(0.05, 10), glow(0xfffbe8)); s.rotation.x = Math.PI / 2; s.position.set(ox + x, this.H - 0.23, oz - 4 + i * 2.8); g.add(s); } } }
    // decoración
    const dl = lv('deco');
    if (this.In?.name) this.In.name.visible = dl < 3; // con el neón comprado no sale el letrero normal
    if (dl >= 1) {
      const pics = [['#3a6a9a', '#d8c070'], ['#7a3a2a', '#e8d8b0'], ['#2a5a3a', '#c8d8a0']];
      pics.forEach(([a, c], i) => { const t = canvasTex(128, 96, (x, w, h) => { x.fillStyle = a; x.fillRect(0, 0, w, h); x.fillStyle = c; x.beginPath(); x.arc(30 + i * 20, 40, 18, 0, 7); x.fill(); x.fillStyle = '#ffffff40'; x.fillRect(0, 60, w, 36); x.strokeStyle = '#3a2410'; x.lineWidth = 10; x.strokeRect(0, 0, w, h); });
        const m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.35 * k }); m.userData.own = true; const p = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.68), m); p.position.set(ox - W / 2 + 0.02, 1.9, oz - 1.5 + i * 2.2); p.rotation.y = Math.PI / 2; g.add(p); });
      [[-W / 2 + 0.45, D / 2 - 0.5], [W / 2 - 0.45, D / 2 - 0.5]].forEach(([x, z], i) => piece('planta' + i, `Planta ${i + 1}`, x, z, 0, ({ seg }) => { cyl(0.2, 0.15, 0.4, M(0xa0522d, 0.8), 0, 0.2, 0, 12); cyl(0.19, 0.19, 0.03, M(0x3a2a1a, 1), 0, 0.39, 0, 12); // (2.0) maceta con tierra y hojas largas que caen
          const lm = M(0x3f7a32, 0.85), lm2 = M(0x5a9a3a, 0.8); for (let i = 0; i < 11; i++) { const a = i * 2.4, L = 0.35 + (i % 3) * 0.12, lf = new THREE.Mesh(new THREE.SphereGeometry(0.1, 7, 5), i % 2 ? lm : lm2); lf.scale.set(0.45, 0.12, L / 0.2); lf.position.set(Math.sin(a) * L * 0.45, 0.5 + (i % 4) * 0.12, Math.cos(a) * L * 0.45); lf.rotation.set(-0.5 - (i % 3) * 0.2, a, 0, 'YXZ'); P.add(lf); }
          seg(-0.2, 0, 0.2, 0); }));
    }
    if (dl >= 2) {
      if (bar) {
        const tv = canvasTex(256, 144, (c, w, h) => { c.fillStyle = '#2a8a3a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(10, 10, w - 20, h - 20); c.beginPath(); c.moveTo(w / 2, 10); c.lineTo(w / 2, h - 10); c.stroke(); c.beginPath(); c.arc(w / 2, h / 2, 20, 0, 7); c.stroke(); c.fillStyle = '#000'; c.fillRect(0, 0, 90, 22); c.fillStyle = '#fff'; c.font = 'bold 15px Valde, system-ui, sans-serif'; c.fillText('ZAM 2 - 1', 6, 16); });
        const tm = new THREE.MeshBasicMaterial({ map: tv }); tm.userData.own = true; box(1.5, 0.9, 0.06, M(0x111111, 0.3), ox + W / 2 - 0.06, 2.4, oz - 0.5, -Math.PI / 2); const s = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.8), tm); s.position.set(ox + W / 2 - 0.1, 2.4, oz - 0.5); s.rotation.y = -Math.PI / 2; g.add(s);
        // (2.0) tele de verdad: soporte en la pared, marco, barra de sonido y piloto encendido
        box(0.12, 0.3, 0.3, M(0x2a2a2a, 0.4, 0.6), ox + W / 2 - 0.02, 2.4, oz - 0.5); box(0.08, 0.1, 1.3, M(0x1a1a1a, 0.5), ox + W / 2 - 0.12, 1.88, oz - 0.5);
        box(0.01, 0.025, 0.025, new THREE.MeshBasicMaterial({ color: 0xff2a1a }), ox + W / 2 - 0.095, 1.98, oz - 1.1);
      } else {
        for (const [x, t, c] of [[-2.8, 'OFERTA', '#c0392b'], [2.8, 'NOVEDAD', '#1f7a4a']]) { const tt = textTex(t, c, '#fff', 256, 72), m = new THREE.MeshBasicMaterial({ map: tt }); m.userData.own = true; const p = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.3), m); p.position.set(ox + x, 2.85, oz + D / 2 - 0.03); p.rotation.y = Math.PI; g.add(p); }
        const win = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.4), new THREE.MeshBasicMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.55 })); win.position.set(ox - 2.6, 1.5, oz + D / 2 - 0.02); win.rotation.y = Math.PI; g.add(win);
      }
    }
    if (dl >= 3) {
      const nt = textTex(b.name.toUpperCase(), null, cc.neon || '#ff4fd8', 1024, 110), nm = new THREE.MeshBasicMaterial({ map: nt, transparent: true }); nm.userData.own = true;
      // (3.2.59, Darío) el rótulo de neón va en el sitio del letrero normal, al fondo, y el normal se quita (antes salían los dos)
      const n = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.5), nm); n.position.set(ox, 3.0, oz - D / 2 + 0.44); g.add(n);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 0.8), new THREE.MeshBasicMaterial({ color: cc.neon || '#ff4fd8', transparent: true, opacity: 0.12, depthWrite: false })); glow.material.userData.own = true; glow.position.set(ox, 3.0, oz - D / 2 + 0.43); g.add(glow);
      if (bar) piece('maquina', 'Máquina de discos', W / 2 - 0.4, D / 2 - 1.8, -Math.PI / 2, ({ seg }) => {
        // (2.0) máquina de discos clásica: arco de arriba con tubos de luz, cristal con el disco y botonera cromada
        const body = M(0x8a1a4a, 0.35, 0.3), chr = M(0xd8dce0, 0.2, 0.9), glow = (c) => new THREE.MeshBasicMaterial({ color: c });
        box(0.8, 1.05, 0.5, body, 0, 0.53, 0); const arc = cyl(0.4, 0.4, 0.5, body, 0, 1.05, 0, 20); arc.rotation.x = Math.PI / 2; arc.scale.set(1, 1, 1);
        for (const [r, c] of [[0.42, 0xffb020], [0.36, 0x40d0ff], [0.3, 0xff3a8a]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.018, 6, 24, Math.PI), glow(c)); t.position.set(0, 1.05, 0.26); P.add(t); }
        const gl = new THREE.Mesh(new THREE.CircleGeometry(0.24, 20), new THREE.MeshStandardMaterial({ color: 0x223040, roughness: 0.05, metalness: 0.4, transparent: true, opacity: 0.6 })); gl.position.set(0, 1.0, 0.255); P.add(gl);
        const disc = new THREE.Mesh(new THREE.CircleGeometry(0.16, 24), M(0x111111, 0.2)); disc.position.set(0, 1.0, 0.252); P.add(disc); const lab = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), glow(0xd03030)); lab.position.set(0, 1.0, 0.253); P.add(lab);
        box(0.6, 0.12, 0.05, chr, 0, 0.72, 0.26); for (let i = 0; i < 8; i++) box(0.05, 0.04, 0.02, glow(i % 2 ? 0xfff0c0 : 0xffffff), -0.25 + i * 0.07, 0.72, 0.29);
        box(0.6, 0.35, 0.02, M(0x4a1028, 0.6), 0, 0.35, 0.255); for (let i = 0; i < 5; i++) box(0.55, 0.012, 0.03, chr, 0, 0.22 + i * 0.06, 0.27); // rejilla del altavoz
        seg(-0.3, 0.4, 0.3, 0.4); seg(-0.3, -0.4, 0.3, -0.4); });
      // (2.0) tocadiscos en un mueble bajo, con los altavoces a los lados
      if (bar) piece('tocadiscos', 'Tocadiscos', -W / 2 + 0.45, D / 2 - 2.6, Math.PI / 2, ({ seg }) => {
        const wd = M(cc.madera || 0x5e3a1e, 0.6), bk = M(0x151515, 0.4);
        box(1.4, 0.7, 0.45, wd, 0, 0.35, 0); box(1.42, 0.03, 0.47, bk, 0, 0.71, 0);
        box(0.48, 0.1, 0.36, M(0x2a2a2a, 0.35, 0.3), 0, 0.77, 0); const pl = cyl(0.15, 0.15, 0.015, M(0x9a9a9a, 0.3, 0.8), -0.05, 0.83, 0, 24);
        const vin = cyl(0.145, 0.145, 0.006, bk, -0.05, 0.84, 0, 24); cyl(0.045, 0.045, 0.007, M(0xd8a020, 0.5), -0.05, 0.842, 0, 16);
        const arm = box(0.012, 0.012, 0.24, M(0xc8ccd0, 0.2, 0.9), 0.16, 0.86, -0.02); arm.rotation.y = 0.5;
        for (const sx of [-0.52, 0.52]) { box(0.3, 0.42, 0.3, wd, sx, 0.92, 0); const cone = cyl(0.1, 0.1, 0.01, bk, sx, 0.92, 0.152, 16); cone.rotation.x = Math.PI / 2; }
        this.vinyl = vin; seg(-0.7, 0.22, 0.7, 0.22); seg(-0.7, -0.22, 0.7, -0.22); });
      piece('alfombra', 'Alfombra', 0, 3.2, 0, () => { const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3), std(cc.tapiz || 0x7a2a2a, 0.95, 0, 0.3 * k)); rug.rotation.x = -Math.PI / 2; rug.position.set(0, 0.02, 0); P.add(rug); });
    }
    this.cols = col.rec; col.rec = prevRec;
    // quien atiende y los clientes (más cuanto mejor está)
    if (b.tipo && this.staffAt) { this.staff = this.#npc({ shirt: 0xf4f4f4, pants: 0x1a1a1a, hair: 0x3a2a1a }); this.staff.position.set(this.staffAt[0], 0.02, this.staffAt[1]); this.staff.rotation.y = this.staffAt[2]; g.add(this.staff); }
    const n = this.clients(it), r = rnd(hash(it.id) + n), [cx, cz] = this.In.counter;
    const spots = bar ? [...seats].sort(() => r() - 0.5) : [];
    for (let i = 0; i < n; i++) {
      const sit = bar && i < spots.length, m = this.#npc({ shirt: [0x6a2e2e, 0x2f4f6f, 0x4a6a3a, 0x8a6a2a, 0x5a3a6a][i % 5], pants: [0x2a2a3a, 0x3a3020, 0x1a1a1a][i % 3], hair: [0x8a8a8a, 0x2a1e16, 0x6a4a2a][i % 3] }, sit);
      if (sit) { const [x, z, a] = spots[i]; m.position.set(x, 0.02, z); m.rotation.y = a; }
      else { m.position.set(Math.max(ox - W / 2 + 0.8, Math.min(ox + W / 2 - 0.8, cx - 2.4 + r() * 4.8)), 0.02, bar ? cz + 0.3 : oz - 1 + r() * 5); m.rotation.y = bar ? Math.PI : r() * 6.28; }
      g.add(m); this.people.push(m);
    }
  }
  // --- (2.2, Darío) colocar desde arriba: vista cenital del local; tocas o pinchas un mueble y lo arrastras, ⟲ lo gira.
  // Con mando: el stick lo mueve, ◀ ▶ de la cruceta cambian de mueble y A lo gira. Teclado: flechas/WASD, Tab, Q o R
  startTop(it) {
    if (!this.pieces || !Object.keys(this.pieces).length || !this.camera) return;
    document.getElementById('rankbox')?.remove(); document.exitPointerLock?.();
    const keys = Object.keys(this.pieces), cv = this.canvas || document.querySelector('canvas');
    this.top = { it, keys, sel: keys[0], drag: false, cv };
    document.body.classList.add('topedit');
    const bar = document.createElement('div'); bar.id = 'topbar';
    bar.innerHTML = '<span></span><button data-t="prev">◀</button><button data-t="next">▶</button><button data-t="rot">⟲ Girar</button><button data-t="ok">✔ Listo</button>';
    document.body.appendChild(bar); this.top.bar = bar;
    for (const ev of ['touchstart', 'mousedown', 'pointerdown']) bar.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    bar.addEventListener('click', e => { const t = e.target.closest('[data-t]')?.dataset.t; if (t === 'ok') this.endTop(); else if (t === 'rot') this.#topRot(); else if (t) this.#topCycle(t === 'next' ? 1 : -1); });
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
    const toNdc = (e) => { const r = cv.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, this.camera); };
    const down = (e) => {
      if (!this.top) return; toNdc(e); e.preventDefault?.(); e.stopPropagation?.();
      const groups = this.top.keys.map(k => this.pieces[k]?.G).filter(Boolean), h = ray.intersectObjects(groups, true)[0];
      if (h) { let o = h.object; while (o && !groups.includes(o)) o = o.parent; const k = this.top.keys.find(q => this.pieces[q]?.G === o); if (k) { this.top.sel = k; this.top.drag = true; if (ray.ray.intersectPlane(plane, hit)) { const G = this.pieces[k].G; this.top.off = [G.position.x - hit.x, G.position.z - hit.z]; } } }
    };
    const move = (e) => { if (!this.top?.drag) return; toNdc(e); if (!ray.ray.intersectPlane(plane, hit)) return; const G = this.pieces[this.top.sel]?.G; if (!G) return; this.#topSet(hit.x + this.top.off[0], hit.z + this.top.off[1]); e.preventDefault?.(); e.stopPropagation?.(); };
    const up = () => { if (this.top?.drag) { this.top.drag = false; this.#topCommit(); } };
    this.top.ls = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]];
    for (const [n, f] of this.top.ls) cv.addEventListener(n, f, { capture: true, passive: false });
    this.#topMark(); this.toast('📐 Colocar desde arriba', this.input?.pad ? 'Stick: mover · ◀ ▶: otro mueble · A: girar · Select: terminar' : 'Pincha o toca un mueble y arrástralo · ⟲ para girarlo · ✔ Listo');
  }
  endTop() {
    const t = this.top; if (!t) return; this.top = null;
    if (t.near != null && this.camera) { this.camera.near = t.near; this.camera.updateProjectionMatrix(); }
    for (const [n, f] of t.ls) t.cv.removeEventListener(n, f, { capture: true });
    t.bar.remove(); document.body.classList.remove('topedit'); if (this.selBox) { this.selBox.parent?.remove(this.selBox); this.selBox = null; }
    this.save(); this.#furnish(t.it); this.sound?.('ok');
  }
  #topSet(x, z) {
    const k = this.top.sel, P = this.pieces[k]; if (!P) return; const { ox, oz, W, D } = this, sn = (v) => Math.round(v * 4) / 4;
    const dx = sn(Math.max(-W / 2 + 0.3, Math.min(W / 2 - 0.3, x - ox))), dz = sn(Math.max(-D / 2 + 0.3, Math.min(D / 2 - 0.3, z - oz)));
    P.G.position.set(ox + dx, 0, oz + dz); this.#topMark(); this.top.dirty = [dx, dz];
  }
  #topCommit() {
    const t = this.top, P = this.pieces[t.sel]; if (!P) return; const b = this.biz(t.it); b.pos ||= {};
    b.pos[t.sel] = [+(P.G.position.x - this.ox).toFixed(2), +(P.G.position.z - this.oz).toFixed(2), +P.G.rotation.y.toFixed(3)];
    const sel = t.sel; this.save(); this.#furnish(t.it); if (this.top) { this.top.keys = Object.keys(this.pieces); this.top.sel = this.pieces[sel] ? sel : this.top.keys[0]; this.#topMark(); }
  }
  #topRot() { const P = this.pieces[this.top?.sel]; if (!P) return; P.G.rotation.y += Math.PI / 4; this.#topCommit(); this.sound?.('ok'); }
  #topCycle(d) { const t = this.top, i = t.keys.indexOf(t.sel); t.sel = t.keys[(i + d + t.keys.length) % t.keys.length]; this.#topMark(); }
  #topMark() {
    const P = this.pieces[this.top?.sel]; if (!P) return;
    if (!this.selBox) { this.selBox = new THREE.BoxHelper(P.G, 0xf5c542); this.selBox.material.depthTest = false; this.selBox.renderOrder = 9; this.scene.add(this.selBox); }
    this.selBox.setFromObject(P.G); const sp = this.top.bar.querySelector('span'); if (sp) sp.textContent = P.label;
  }
  // cámara de la vista cenital (la pone main.js en vez de la normal)
  topCamera(camera) {
    const { ox, oz, W, D } = this, asp = innerWidth / innerHeight, f = Math.tan(camera.fov * Math.PI / 360), h = Math.max(D / 2 / f, W / 2 / (f * asp)) + 4;
    camera.position.set(ox, h, oz + 0.001); camera.up.set(0, 0, -1); camera.lookAt(ox, 0, oz); camera.up.set(0, 1, 0);
    // lo que queda por encima del techo (el monte de fuera, las lámparas) no se ve: el plano cercano corta justo bajo el techo
    if (this.top && this.top.near == null) this.top.near = camera.near; const nr = Math.max(0.3, h - this.H + 0.15); if (camera.near !== nr) { camera.near = nr; camera.updateProjectionMatrix(); }
  }
  #topInput(dt, input) {
    const t = this.top; if (!t || t.drag) return;
    if (input.wasPressed('Escape', 'KeyN', 'Enter', 'KeyE')) { this.endTop(); return; }
    if (input.wasPressed('Tab', 'pad:right')) this.#topCycle(1); if (input.wasPressed('pad:left')) this.#topCycle(-1);
    if (input.wasPressed('KeyQ', 'btn:action', 'btn:jump')) this.#topRot();
    const k = input.keys, p = input.pad, mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + (p?.lx || 0) + (input.move?.x || 0), mz = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (p?.ly || 0) - (input.move?.y || 0);
    const P = this.pieces[t.sel];
    if (P && Math.hypot(mx, mz) > 0.2) { t.acc = t.acc || [P.G.position.x, P.G.position.z]; t.acc[0] += mx * 2.5 * dt; t.acc[1] += mz * 2.5 * dt; this.#topSet(t.acc[0], t.acc[1]); t.moving = true; }
    else if (t.moving) { t.moving = false; t.acc = null; this.#topCommit(); }
  }
  // --- colocar las piezas a tu gusto: la pieza va delante de ti mientras andas; E (o ✔) la deja, Q (o ⟲) la gira
  startPlace(it, key) {
    if (!this.pieces?.[key]) return;
    const p = this.pieces[key]; this.placing = { it, key, rot: p.G.rotation.y };
    this.#furnish(it); // sin los choques de esa pieza, para poder andar con ella
    document.getElementById('rankbox')?.remove();
    const bar = document.createElement('div'); bar.id = 'placebar';
    bar.innerHTML = `<span>📐 ${esc(this.pieces[key].label)}: anda para moverla</span><button data-a="rot">⟲ Girar <small>(Q)</small></button><button data-a="ok" class="pri">✔ Dejar aquí <small>(E)</small></button><button data-a="no">✕</button>`;
    bar.querySelector('[data-a=rot]').addEventListener('click', () => this.rotate());
    bar.querySelector('[data-a=ok]').addEventListener('click', () => this.drop());
    bar.querySelector('[data-a=no]').addEventListener('click', () => this.cancel());
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown']) bar.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    document.body.appendChild(bar); this.toast('📐 Colocar', 'La pieza va delante de ti: anda hasta donde la quieras, gírala con Q (⟲) y déjala con E (✔)');
  }
  rotate() { if (this.placing) { this.placing.rot += Math.PI / 4; this.sound?.('ok'); } }
  drop() {
    const pl = this.placing; if (!pl) return; const G = this.pieces[pl.key]?.G, b = this.biz(pl.it);
    if (G) { b.pos ||= {}; b.pos[pl.key] = [+(G.position.x - this.ox).toFixed(2), +(G.position.z - this.oz).toFixed(2), +(pl.rot % (Math.PI * 2)).toFixed(3)]; }
    this.placing = null; document.getElementById('placebar')?.remove(); this.save(); this.#furnish(pl.it); this.sound?.('ok');
  }
  cancel() { const pl = this.placing; if (!pl) return; this.placing = null; document.getElementById('placebar')?.remove(); this.#furnish(pl.it); }
  #placeUpdate(player, input) {
    const pl = this.placing; if (!pl) return;
    if (this.interiors.inside !== pl.it.room) { this.placing = null; document.getElementById('placebar')?.remove(); return; }
    if (input?.wasPressed('KeyQ')) this.rotate();
    const G = this.pieces[pl.key]?.G; if (!G) return;
    const h = player.heading, P = player.pos, snap = (v) => Math.round(v * 4) / 4, m = 0.7;
    G.position.x = Math.max(this.ox - this.W / 2 + m, Math.min(this.ox + this.W / 2 - m, snap(P.x + Math.sin(h) * 1.9)));
    G.position.z = Math.max(this.oz - this.D / 2 + m, Math.min(this.oz + this.D / 2 - m, snap(P.z + Math.cos(h) * 1.9)));
    G.rotation.y = pl.rot;
  }
  #npc(opts, sitting = false) {
    const m = makeCharacter(opts); m.scale.setScalar(this.S);
    if (sitting) { const p = m.userData.parts; p.hips.position.y = 0.405 / this.S + 0.08; /* (1.82) sobre el asiento, no a través */ p.lHip.rotation.x = p.rHip.rotation.x = -1.45; p.lKnee.rotation.x = p.rKnee.rotation.x = 1.45; p.lElbow.rotation.x = p.rElbow.rotation.x = -1; }
    return m;
  }
  // --- fuera: cartel de «SE TRASPASA» y, una vez tuyo, la puerta lleva a tu sala
  #saleSign(it) {
    this.#dropSign(it); if (!this.#near(it, 260)) return; // lejos: ya lo montará tick al acercarte
    const who = this.ownerOf(it), T = this.world.terrain, [x, z, h] = it.door, c = document.createElement('canvas'); c.width = 256; c.height = 150; const g = c.getContext('2d');
    g.fillStyle = '#1f5f8b'; g.fillRect(0, 0, 256, 150); g.fillStyle = '#fff'; g.fillRect(6, 6, 244, 138); g.fillStyle = '#1f5f8b'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const fit = (t, y, px) => { let s = px; g.font = `800 ${s}px Valde, system-ui, sans-serif`; while (g.measureText(t).width > 228 && s > 12) { s -= 2; g.font = `800 ${s}px Valde, system-ui, sans-serif`; } g.fillText(t, 128, y); };
    const sale = who && +this.remote?.[it.id]?.s;
    if (sale) { fit('SE VENDE', 40, 38); g.fillStyle = '#222'; fit((this.remoteLook(it)?.name || it.name) + ' · de ' + who, 82, 22); fit(`${sale} €`, 118, 30); }
    else if (who) { fit(it.src === 'local' ? 'LOCAL VENDIDO' : 'TRASPASADO', 40, 36); g.fillStyle = '#222'; fit('a ' + who, 96, 28); } // (3.2.42, Darío) «traspasado a», no «de»
    else { fit(it.src === 'local' ? 'SE VENDE LOCAL' : 'SE TRASPASA', 40, 38); g.fillStyle = '#222'; fit(it.src === 'local' ? 'Para abrir tu negocio' : BIZ[it.tipo][1] + ' en marcha', 82, 22); fit(`${it.price} €`, 118, 30); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Group(), board = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.64), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12, polygonOffset: true, polygonOffsetFactor: -2 })); board.position.y = 1.25; s.add(board);
    if (it.src === 'local') { // en la fachada, junto a la puerta, como el «SE VENDE» de las casas
      const wx = x - Math.sin(h) * 0.77, wz = z - Math.cos(h) * 0.77; s.position.set(wx + Math.cos(h) * 1.1, Math.max(T.height(wx, wz), T.height(x, z)) + 0.85, wz - Math.sin(h) * 1.1); /* (3.2.12) antes quedaba metido en el muro */ board.position.z = 0.035; const fr = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.72, 0.03), new THREE.MeshStandardMaterial({ color: 0x1f5f8b, roughness: 0.6 })); fr.position.y = 1.25; s.add(fr);
    } else if (this.#wallSpot(it)) { // (3.2.17, Darío) «SE TRASPASA» en la pared, a un lado de la puerta, si hay sitio
      const [px, pz] = this.#wallSpot(it); s.position.set(px, Math.max(T.height(px, pz), T.height(x, z)) + 0.45, pz); board.position.z = 0.11; /* delante del escaparate */
      const fr = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.72, 0.03), new THREE.MeshStandardMaterial({ color: 0x1f5f8b, roughness: 0.6 })); fr.position.set(0, 1.25, 0.09); s.add(fr);
    } else { // caballete en la acera, a un lado de la puerta
      const leg = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.9 });
      for (const k of [-0.45, 0.45]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.5, 0.05), leg); l.position.set(k, 0.75, -0.08); l.rotation.x = 0.12; s.add(l); }
      const px = x + Math.cos(h) * 1.6, pz = z - Math.sin(h) * 1.6; s.position.set(px, T.height(px, pz), pz);
    }
    s.rotation.y = h; this.scene.add(s); it.sign = s;
  }
  // negocio de otro jugador: su puerta lleva a la sala montada con su reforma (y su letrero, si era un local vacío)
  #openOther(it) {
    const b = this.biz(it), In = this.In; if (it.sign && (it.src === 'local' || !+this.remote?.[it.id]?.s)) this.#dropSign(it); // (3.2.42, reporte de Darío: dos carteles solapados) con su letrero encima de la puerta no hace falta el de «traspasado»
    if (it.src === 'neg') { const r = it.room; if (!r.orig) r.orig = { spawn: r.spawn, box: r.box, In: r.In, kind: r.kind }; r.spawn = In.spawn; r.box = In.box; r.In = In; r.other = it; r.kind = isBar(b.tipo) ? 'bar' : 'tienda'; r.tipo = b.tipo; r.orig.name ??= r.name; r.name = b.name; if (b.name !== it.name && it.frontName !== b.name) { it.frontName = b.name; this.#frontSign(it); } }
    else {
      if (!it.room) { this.interiors.addRoom(b.name, BIZ[b.tipo]?.[0] || '🏪', it.door, In.spawn, In.box, 'tienda', In); it.room = this.interiors.rooms.at(-1); }
      const r = it.room; r.other = it; r.tipo = b.tipo; r.name = b.name; r.icon = BIZ[b.tipo]?.[0] || '🏪'; r.kind = isBar(b.tipo) ? 'bar' : 'tienda';
      { const fk = b.name + '|' + ((b.lv?.deco || 0) >= 3 ? b.col?.neon || 1 : 0); if (it.frontName !== fk) { it.frontName = fk; this.#frontSign(it); } }
    }
    if (this.interiors.inside === it.room && this.cur === it && it.lookSeen !== JSON.stringify(b)) { it.lookSeen = JSON.stringify(b); this.#furnish(it); } // estás dentro y lo ha cambiado
  }
  #closeOther(it) {
    const r = it.room; if (!r) return; r.other = null;
    if (r.orig) { Object.assign(r, r.orig); r.orig = null; } if (it.src === 'neg' && it.front) { this.scene.remove(it.front); it.front = null; it.frontName = null; this.#origSign(it); }
  }
  #open(it) {
    this.#dropSign(it); this.ver++;
    const b = this.biz(it), In = this.In;
    if (it.src === 'neg') { const r = it.room; if (!r.orig) r.orig = { spawn: r.spawn, box: r.box, In: r.In, kind: r.kind }; r.other = null; r.spawn = In.spawn; r.box = In.box; r.In = In; r.own = it; r.kind = isBar(b.tipo) ? 'bar' : 'tienda'; r.orig.name ??= r.name; r.name = b.name; if (b.name !== it.name) this.#frontSign(it); }
    else {
      if (!it.room) { this.interiors.addRoom(b.name, b.tipo ? BIZ[b.tipo][0] : '🏪', it.door, In.spawn, In.box, 'tienda', In); it.room = this.interiors.rooms.at(-1); }
      const r = it.room; r.own = it; r.tipo = b.tipo; r.name = b.name; r.icon = b.tipo ? BIZ[b.tipo][0] : '🏪'; r.kind = isBar(b.tipo) ? 'bar' : 'tienda';
      this.#frontSign(it);
    }
  }
  // sitio en la pared junto a la puerta (a 1,5 m del centro) por el lado del tramo de fachada que tenga más pared
  #wallSpot(it) {
    if (it.wspot !== undefined) return it.wspot; it.wspot = null;
    const d = it.door, w = d.wall; if (!w) return null;
    const [x, z, h] = d, nx = Math.sin(h), nz = Math.cos(h), cx = x - nx * 0.55, cz = z - nz * 0.55, tx = Math.cos(h), tz = -Math.sin(h);
    const a = (w[0] - cx) * tx + (w[1] - cz) * tz, b = (w[2] - cx) * tx + (w[3] - cz) * tz, hi = Math.max(a, b), lo = Math.min(a, b);
    const k = hi >= -lo ? (hi >= 2.2 ? 1.5 : null) : (-lo >= 2.2 ? -1.5 : null); if (k === null) return null;
    return it.wspot = [cx + tx * k, cz + tz * k];
  }
  // letrero del local ya abierto (con su nombre), sobre la puerta
  #frontSign(it) {
    const b = this.biz(it); if (it.front) { this.scene.remove(it.front); it.front.material?.map?.dispose(); it.front = null; } this.#origSign(it);
    if (!b.tipo) { if (it.src === 'local') { const sf = storefront(null, it.door, it.door.wall, this.world.terrain, 0.8); this.scene.add(sf); it.front = sf; } return; } // (3.3.62, Darío en Benavente) recién comprado, sin negocio elegido: que se vea la puerta
    const neon = (b.lv?.deco || 0) >= 3 ? (b.col?.neon || '#ff4fd8') : null; // (3.2.59) con el rótulo de neón comprado, el de fuera también es de neón
    const T = this.world.terrain, [x, z, h] = it.door, off = it.src === 'local' ? 0.8 : 0.6, wx = x - Math.sin(h) * (off - 0.05), wz = z - Math.cos(h) * (off - 0.05); /* (3.2.20) el local vacío tiene la puerta a 0,8 m de la pared */
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.75), new THREE.MeshStandardMaterial({ map: neon ? textTex(b.name.toUpperCase(), '#120c18', neon, 1024, 320) : signTex(b.name, b.tipo), roughness: 0.7, emissive: 0xffffff, emissiveIntensity: neon ? 0.9 : 0.08, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.material.emissiveMap = m.material.map; m.position.set(wx, Math.max(T.height(wx, wz), T.height(x, z)) + 2.9, wz); m.rotation.y = h; this.scene.add(m); it.front = m; this.#origSign(it);
    if (it.src === 'local') { const sf = storefront(b.tipo, it.door, it.door.wall, T, off); sf.position.sub(m.position); sf.rotation.y = 0; sf.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), -h); m.add(sf); } // (3.2.20) parece un negocio
  }
  #roomName(v) { const t = this.In.name.material.map; this.In.name.material.map = textTex(v.toUpperCase(), this.In.bg, this.In.fg, 1024, 110); t.dispose(); }
  enter(r) { const it = r.own || r.other; if (!it) return; if (this.placing) { this.placing = null; document.getElementById('placebar')?.remove(); } this.cur = it; this.#furnish(it); }
  // (2.9.8) «Adquirir el local» al final de la carta: { price, text, go } o null si no está en venta
  saleFor(room) {
    const it = this.list.find(i => i.room === room); if (!it || this.own(it)) return null;
    const who = this.ownerOf(it), sale = who && +this.remote[it.id]?.s; if (who && !sale) return null;
    return sale ? { price: sale, text: `Lo vende ${who}, con su reforma y su equipo`, go: () => this.#buySale(it, sale) }
      : { price: it.price, text: 'Para llevarlo tú y reformarlo', go: () => this.buy(it) };
  }
  buy(it) {
    if (this.own(it) || it.buying) return;
    const who = this.ownerOf(it); if (who) { this.toast(`🔒 ${it.name}`, `Ya es de ${who}`); this.sound?.('fail'); return; }
    if (this.wallet.money < it.price) { this.toast(`🏪 ${it.name}`, `Cuesta ${it.price} € y tienes ${this.wallet.money} €`); this.sound?.('fail'); return; }
    if (!this.buyRemote) return this.#take(it);
    // (1.82) primero el servidor: si otro lo ha comprado antes, ya no se vende
    it.buying = it.buyAsked = true; this.toast(`🏪 ${it.name}`, 'Comprando…');
    this.buyRemote(it).then(r => {
      it.buying = false; if (this.own(it)) return;
      if (r.taken) { it.buyAsked = false; this.remote = { ...this.remote, [it.id]: { o: '', n: r.taken } }; it.look = r.taken; this.#saleSign(it); this.toast(`🔒 ${it.name}`, `Se te ha adelantado ${r.taken}`); this.sound?.('fail'); }
      else if (!r.ok) { this.toast(`🏪 ${it.name}`, 'No hay conexión con el servidor: prueba otra vez en un momento'); this.sound?.('fail'); }
      else if (this.wallet.money < it.price) this.toast(`🏪 ${it.name}`, `Cuesta ${it.price} € y tienes ${this.wallet.money} €`);
      else this.#take(it);
    });
  }
  #take(it) {
    it.buyAsked = false; if (this.own(it)) return;
    this.wallet.money -= it.price; this.state.own.push(it.id); const b = this.biz(it); b.tipo = it.tipo; b.name = it.name; this.save(); this.#open(it); this.sound?.('ok'); act(it.src === 'neg' ? 'traspaso' : 'local', it.src === 'neg' ? it.name : it.place);
    if (it.src === 'neg') this.toast(`🔑 ¡${it.name} es tuyo!`, `-${it.price} € · Entra y, en la barra o el mostrador, reforma el local a tu gusto. Cuanto mejor esté, más clientes y más ganas cada día`);
    else this.toast('🔑 ¡Local comprado!', `-${it.price} € · Entra, elige qué negocio abres, ponle nombre y móntale barra o mostrador y muebles para abrirlo`);
    if (this.interiors.inside === it.room) this.enter(it.room);
  }
  // ofertas de compra: junto a la puerta o el cartel, o dentro del bar o la tienda, en la barra
  update(dt, driving, player, dayNight, input) {
    if (this.vinyl?.parent) this.vinyl.rotation.y += dt * 3.5; // el disco gira
    this.offers = [];
    this.#envTick(); this.#music(); if (!this.top && !this.placing) { this.#musicOffer(player); this.#servOffers(player, this.getCar?.()); }
    this.#placeUpdate(player, input); if (this.top) { if (!this.interiors.inside?.own) this.endTop(); else this.#topInput(dt, input); }
    if (this.staff) animateCharacter(this.staff, 0, dt);
    // la caja: cada día del juego que pasa, lo que han hecho tus negocios (como mucho 3 días seguidos sin jugar)
    if (dayNight) {
      if (this.state.day == null) { this.state.day = dayNight.day; this.save(); }
      else if (dayNight.day > this.state.day) {
        const days = Math.min(3, dayNight.day - this.state.day); this.state.day = dayNight.day;
        const mine = this.list.filter(it => this.own(it) && this.daily(it) > 0), tot = mine.reduce((a, it) => a + this.daily(it), 0) * days;
        if (tot > 0) { this.wallet.money += tot; this.sound?.('ok'); this.toast('💼 Caja de tus negocios', `+${tot} € · ${mine.map(it => `${this.biz(it).name} ${this.daily(it) * days} €`).join(' · ')}`); }
        this.save();
      }
    }
    // (2.1, Darío) al salir del local se cierra el panel de la reforma
    { const bx = document.querySelector('#rankbox.localbox'); if (bx && (bx.classList.contains('cartabox') ? !this.interiors.inside : bx.classList.contains('hogarbox') ? !this.interiors.inside?.home : !this.interiors.inside?.own)) bx.remove(); /* (3.2.4) el de amueblar tu casa se cerraba nada más abrirse */ /* (3.1.3) la carta de la barra (de cualquier local) se queda abierta mientras sigas dentro */ if (this.placing && !this.interiors.inside?.own) this.cancel(); }
    if (driving) return;
    const P = player.pos, inside = this.interiors.inside;
    for (const it of this.list) {
      if (this.own(it) || it.room) continue; // (2.9.8, Darío) con barra o mostrador no se pregunta: va al final de la carta
      const sale = this.ownerOf(it) && +this.remote[it.id]?.s; if (this.ownerOf(it) && !sale) continue;
      const near = inside ? inside === it.room && Math.hypot(P.x - this.interiors.inside.In.counter[0], P.z - this.interiors.inside.In.counter[1]) < 1.8
        : Math.hypot(P.x - it.door[0], P.z - it.door[1]) < 3.2 || (it.sign && Math.hypot(P.x - it.sign.position.x, P.z - it.sign.position.z) < 2.2);
      if (!near) continue;
      const m = this.wallet.money;
      if (sale) { const nm = this.remoteLook(it)?.name || it.name; this.offers.push({ id: 'venta:' + it.id, text: m >= sale ? `💰 ${this.ownerOf(it)} vende ${nm} por ${sale} € (con su reforma y su equipo). ¿Lo compras?` : `💰 ${nm} se vende por ${sale} € y tienes ${m} €`, go: () => this.#buySale(it, sale) }); continue; }
      this.offers.push({ id: 'local:' + it.id, text: m >= it.price ? `🏪 ${it.src === 'local' ? `Local en venta (${it.place})` : `Se traspasa ${it.name}`} por ${it.price} €. ¿Lo compras?` : `🏪 ${it.src === 'local' ? 'Local en venta' : 'Se traspasa ' + it.name}: ${it.price} € y tienes ${m} €`,
        go: () => this.buy(it) });
    }
  }
  get flags() { // (3.3.12) con más de mil locales no se rehace la lista en cada fotograma, solo si algo cambia
    if (this.flagsV === this.ver) return this.flagsL; this.flagsV = this.ver;
    return this.flagsL = this.list.map(it => !this.own(it) && this.ownerOf(it) ? [it.door[0], it.door[1], 'vendida', `🔒 ${it.name} · de ${this.ownerOf(it)}`] : this.own(it) ? [it.door[0], it.door[1], 'minegocio', `💼 Tu negocio: ${this.biz(it).name}${this.daily(it) ? ` · ${this.daily(it)} €/día` : ' · sin abrir'}`] : [it.door[0], it.door[1], 'traspaso', `🏪 ${it.src === 'local' ? 'Local en venta' : 'Se traspasa ' + it.name} · ${it.price} €`]);;
  }

  // --- el panel de tu negocio: elegir qué abres, nombre, reforma por partes y lo que da
  // --- (2.2, Darío) la música del local: el dueño elige en el tocadiscos o la máquina de discos una emisora por
  // género (radio-browser.info) y suena dentro para todos los que entran
  #music() {
    const r = this.interiors.inside, it = r && (r.own || r.other), mu = it ? this.biz(it).mu : null, u = mu?.u || null;
    if (u === this.muU) return; this.muU = u;
    if (!this.muA) { this.muA = new Audio(); this.muA.preload = 'none'; this.muA.volume = 0.45; document.addEventListener('visibilitychange', () => { if (document.hidden) this.muA.pause(); else if (this.muU) this.muA.play().catch(() => {}); }); }
    if (!u) { this.muA.pause(); this.muA.removeAttribute('src'); this.muA.load(); return; }
    this.muA.src = u; this.muA.play().catch(() => {}); this.toast?.('🎵 ' + mu.n, 'La música de ' + this.biz(it).name);
  }
  #musicOffer(player) {
    const r = this.interiors.inside, it = r?.own; if (!it || !this.pieces) return;
    const P = player.pos, near = ['tocadiscos', 'maquina'].some(k => { const G = this.pieces[k]?.G; return G && Math.hypot(P.x - G.position.x, P.z - G.position.z) < 1.7; });
    if (near) this.offers.push({ id: 'musica:' + it.id, text: `🎵 ${this.biz(it).mu ? 'Suena ' + this.biz(it).mu.n + '. ¿Cambias la música?' : '¿Eliges la música del local?'}`, go: () => this.musicBox(it) });
  }
  // (2.3, Darío) vender tu negocio: el banco paga el 60 % de lo que te ha costado (traspaso, reforma y equipo);
  // o lo pones en venta al precio que quieras y lo compra otro jugador con todo lo que tiene
  spent(it) {
    const b = this.biz(it); let t = it.price;
    for (const p of PARTS) { const g = b.got?.[p.id] || 1, o = p.opts(b.tipo, it.src === 'local'); for (let i = 1; i < o.length; i++) if (g & (1 << i)) t += o[i][1]; }
    for (const [tp, eq] of Object.entries(b.eq || {})) for (const k of Object.keys(eq || {})) t += (EQUIP[tp] || []).find(e => e[0] === k)?.[3] || 0;
    return t;
  }
  bankValue(it) { return Math.round(this.spent(it) * 0.6 / 50) * 50; }
  #sellBank(it) {
    const v = this.bankValue(it), nm = this.biz(it).name; it.dropped = true; setTimeout(() => { it.dropped = false; }, 30000);
    this.state.own = this.state.own.filter(i => i !== it.id); delete this.state.biz[it.id]; if (this.state.sale) delete this.state.sale[it.id];
    this.wallet.money += v; this.onDrop?.(it); this.save();
    if (it.front) { this.scene.remove(it.front); it.front = null; } if (it.room) it.room.own = null; it.look = null; this.#saleSign(it);
    this.toast(`🏦 Has vendido ${nm} al banco`, `+${v} €`); this.sound?.('ok');
  }
  #buySale(it, price) {
    if (this.wallet.money < price || it.buying || !this.onBuySale) return; it.buying = true;
    const look = JSON.parse(JSON.stringify(this.remoteLook(it) || {}));
    this.onBuySale(it, price).then(r => {
      it.buying = false;
      if (!r?.ok || !r.paid) { this.toast('💰 No se ha podido comprar', r?.taken ? 'Ya no está en venta' : 'Prueba otra vez en un momento'); this.sound?.('fail'); return; }
      this.wallet.money -= price; const b = { tipo: look.tipo || it.tipo, name: look.name || it.name, lv: look.lv || {}, got: {}, col: look.col || {}, pos: look.pos || {}, eq: look.eq || {}, mu: look.mu || null };
      for (const p of PARTS) b.got[p.id] = 1 | (1 << (b.lv[p.id] || 0));
      this.state.biz[it.id] = b; if (!this.own(it)) this.state.own.push(it.id); this.save(); this.#closeOther(it); this.#open(it); this.sound?.('ok');
      this.toast(`💰 ${b.name} es tuyo`, `-${price} € · con su reforma y su equipo`); act('traspaso', b.name);
    });
  }
  // qué abre cada pieza del equipo (para el panel)
  #eqWhat(tipo, id) {
    const sv = SERV[tipo]?.[id]; if (sv) return 'Sirve: ' + sv.map(x => x[2].toLowerCase()).join(', ');
    return ({ armeria: { licencias: 'Vende licencias de caza y pesca', cartuchos: 'Vende cartuchos y cañas', vitrina: 'Vende escopetas y miras' },
      ferreteria: { garrafas: 'Vende garrafas de gasolina' }, pescaderia: { hielo: 'Compra el pescado que traigan', camara: 'Lo paga un 15 % mejor' },
      carniceria: { camara: 'Paga la caza un 15 % mejor', sierra: 'Más clientes' },
      taller: { herramientas: 'Repara coches (entra con el coche hasta la puerta)', elevador: 'Reparaciones un 15 % más baratas', pintura: 'Pinta coches y les pone marcas', tuning: 'Sube la potencia' } }[tipo] || {})[id] || 'Más clientes';
  }
  // pagar en un negocio: si es de otro jugador, el dinero le llega a él
  #pay(it, eur, what) { if (!this.own(it) && eur > 0) this.onPay?.(it, eur, what); }
  #servOffers(player, car) {
    const inside = this.interiors.inside, P = player.pos;
    if (car && !car.boat && !car.heli && !car.plane) { // talleres de los jugadores: se entra con el coche
      for (const it of this.list) {
        if (!this.own(it) && !this.remoteLook(it)) continue; const b = this.biz(it), eq = this.eq(it);
        if (b.tipo !== 'taller' || !eq.herramientas || Math.hypot(car.pos.x - it.door[0], car.pos.z - it.door[1]) > 9) continue;
        const own = this.own(it);
        this.offers.push({ id: 'tallerj:' + it.id, text: `🛠️ ${b.name}${own ? ' (tuyo)' : ''}: ¿le echas un vistazo al coche?`, go: () => this.onTaller?.(car, { title: '🛠️ ' + b.name, k: (own ? 0.5 : 1) * (eq.elevador ? 0.85 : 1),
          allow: { fix: true, tune: !!eq.tuning, paint: !!eq.pintura, deco: !!eq.pintura }, pay: (e, w) => this.#pay(it, e, w) }) });
        return;
      }
      return;
    }
    const it = inside && !inside.own && inside.other; if (!it || !inside.In?.counter) return; // en el tuyo, en la barra sale tu panel
    if (Math.hypot(P.x - inside.In.counter[0], P.z - inside.In.counter[1]) > 1.9) return;
    if (!this.#servList(it).length) return;
    this.offers.push({ id: 'serv:' + it.id, text: `🛎️ ${this.biz(it).name}: ¿qué vas a querer?`, go: () => this.servBox(it) });
  }
  #servList(it) {
    const b = this.biz(it), eq = this.eq(it), out = [];
    for (const [k, list] of Object.entries(SERV[b.tipo] || {})) if (eq[k]) out.push(...list);
    if (b.tipo === 'ferreteria' && eq.garrafas) out.push(['garrafa', '⛽', 'Garrafa de gasolina', 15]);
    if (b.tipo === 'armeria' && (eq.licencias || eq.cartuchos || eq.vitrina)) out.push(['armeria', '🎯', 'Ver la armería', 0]);
    if ((b.tipo === 'pescaderia' && eq.hielo) || (b.tipo === 'carniceria' && eq.camara)) out.push(['vender', '💶', b.tipo === 'pescaderia' ? 'Vender pescado' : 'Vender caza', 0]);
    return out;
  }
  hasServ(it) { return this.#servList(it).length > 0; }
  servBox(it) {
    document.getElementById('rankbox')?.remove(); document.exitPointerLock?.();
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox localbox cartabox';
    const own = this.own(it), k = own ? 0.5 : 1;
    const draw = () => {
      const b = this.biz(it), m = this.wallet.money;
      box.innerHTML = `<div class="rk"><div class="rkh"><b>${BIZ[b.tipo]?.[0] || '🏪'} ${esc(b.name)}</b><button data-r="x">✕</button></div><p>Tienes <b>${m} €</b>.${own ? ' Es tuyo: a mitad de precio.' : ''}</p>
        <div class="it">${this.#servList(it).map(([id, ic, n, c]) => { const pr = Math.max(c ? 1 : 0, Math.round(c * k)); return `<div class="ii"><i>${ic}</i><div><b>${esc(n)}</b>${fxTxt(id) ? `<small>${fxTxt(id)}</small>` : ''}</div><button data-s="${id}" ${m < pr ? 'disabled' : ''}>${pr ? pr + ' €' : 'Ver'}</button></div>`; }).join('')}</div><p><small>🍞 hambre · ⚡ energía · ❤️ vida. Puedes pedir varias cosas.</small></p>${saleHtml(this.saleFor(it.room), m)}</div>`;
      bindSale(box, this.saleFor(it.room));
      box.querySelector('[data-r=x]').addEventListener('click', () => box.remove());
      for (const e of box.querySelectorAll('[data-s]')) e.addEventListener('click', () => {
        const S = this.#servList(it).find(x => x[0] === e.dataset.s); if (!S) return; const [id, ic, n, c] = S, pr = Math.max(c ? 1 : 0, Math.round(c * k));
        const B = this.biz(it), shopR = { ...it.room, tipo: B.tipo, icon: BIZ[B.tipo]?.[0] || '🏪', name: B.name };
        if (id === 'armeria') { box.remove(); const eq = this.eq(it); this.onShop?.(shopR, { only: (x) => x.id[0] === 'l' ? !!eq.licencias : ['cart', 'cana'].includes(x.id) ? !!eq.cartuchos : !!eq.vitrina, pay: (eur, w) => this.#pay(it, eur, w) }); return; }
        if (id === 'vender') { box.remove(); this.onShop?.(shopR, { bonus: this.eq(it).camara ? 1.15 : 1 }); return; }
        if (this.wallet.money < pr) return;
        if (id === 'garrafa' && !this.onCan?.()) { this.toast('⛽ Ya llevas 3 garrafas', 'No caben más'); return; }
        this.wallet.money -= pr; this.#pay(it, pr, n.toLowerCase()); this.onConsume?.(id); this.sound?.('ok');
        this.toast(`${ic} ${n}`, `-${pr} €${fxTxt(id) ? ' · ' + fxTxt(id) : ''}${own ? '' : ' · para ' + (this.ownerOf(it) || 'el dueño')}`); draw();
      });
    };
    draw(); document.body.appendChild(box);
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  }
  musicBox(it) {
    document.getElementById('rankbox')?.remove(); document.exitPointerLock?.();
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox localbox';
    const b = this.biz(it);
    box.innerHTML = `<div class="rk"><div class="rkh"><b>🎵 Música de ${esc(b.name)}</b><button data-r="x">✕</button></div>
      <p>${b.mu ? `Ahora suena <b>${esc(b.mu.n)}</b>.` : 'Ahora no suena nada.'} Elige un estilo y una emisora: la oirá todo el que entre.</p>
      <div class="mug">${GENRES.map(([t, n]) => `<button data-g="${t}">${n}</button>`).join('')}</div><div class="mul"></div>
      <button data-off>🔇 Sin música</button></div>`;
    for (const ev of ['touchstart', 'mousedown', 'pointerdown']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    const L = box.querySelector('.mul');
    const pick = (n, u) => { b.mu = u ? { n, u } : null; this.save(); this.sound?.('ok'); box.remove(); if (!u) this.toast?.('🔇 ' + b.name, 'Sin música'); };
    box.addEventListener('click', async (e) => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.r === 'x') box.remove();
      else if (t.dataset.off != null) pick('', null);
      else if (t.dataset.u) pick(t.dataset.n, t.dataset.u);
      else if (t.dataset.g) {
        for (const o of box.querySelectorAll('[data-g]')) o.classList.toggle('on', o === t);
        const tag = t.dataset.g; this.muQ = tag; L.innerHTML = '<p>Buscando emisoras…</p>';
        const { got, list } = await stationsByTag(tag); if (this.muQ !== tag) return;
        L.innerHTML = list.length ? list.map(s => { const n = s.name.trim().replace(/\s+/g, ' ').slice(0, 40); return `<button class="st" data-n="${esc(n)}" data-u="${esc(s.url_resolved)}">${esc(n)}${s.countrycode ? ' · ' + esc(s.countrycode) : ''}</button>`; }).join('') : `<p>${got ? 'No hay emisoras de ese estilo ahora mismo' : 'Sin conexión con radio-browser.info'}</p>`;
      }
    });
    document.body.appendChild(box);
  }
  // (3.3.45, Darío) al entrar en tu negocio (o en la barra) se pregunta: ¿compras algo o editas el local? Con lo que da al día
  menu(r) {
    const it = r.own; if (!it) return; const b = this.biz(it); if (!b.tipo) { this.show(r); return; }
    document.getElementById('rankbox')?.remove(); document.exitPointerLock?.();
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox localbox'; const ex = this.extra?.(r), open = this.isOpen(it), d = this.daily(it), q = Math.round(this.quality(it) * 100);
    box.innerHTML = `<div class="rk"><div class="rkh"><b>${BIZ[b.tipo][0]} ${esc(b.name)}</b><button data-r="x">✕</button></div>
      <p>${open ? `Tu negocio está abierto: te da <b>${d} € cada día del juego</b> · reforma al ${q} % · ${this.clients(it)} cliente${this.clients(it) > 1 ? 's' : ''}.` : `<b>Cerrado</b>: ponle ${isBar(b.tipo) ? 'barra' : 'mostrador'} y ${isBar(b.tipo) ? 'mesas' : 'estanterías'} para abrir y empezar a ganar.`} Tienes <b>${this.wallet.money} €</b>.</p>
      <p>¿Qué quieres hacer?</p><div class="lo">
      <button data-m="buy" class="pri" ${open ? '' : 'disabled'}><b>🛎️ Comprar algo</b><small>${b.tipo === 'taller' ? 'Entra con el coche hasta la puerta' : 'Para ti, a mitad de precio'}</small></button>
      ${b.tipo !== 'taller' ? `<button data-m="env" ${open ? '' : 'disabled'}><b>📦 Envíos</b><small>${this.#envSub(it)}</small></button>` : ''}
      <button data-m="edit"><b>🛠️ Editar el local</b><small>Reforma, equipo, muebles, música, venta</small></button>
      ${ex ? `<button data-m="extra"><b>${esc(ex.label)}</b></button>` : ''}</div><p class="padtip">🎮 Cruceta: elegir · A: aceptar · B: cerrar</p></div>`;
    box.addEventListener('click', (e) => {
      const t = e.target.closest('button'); if (!t || t.disabled) return; box.remove();
      if (t.dataset.m === 'buy') this.buyOwn(r); else if (t.dataset.m === 'env') this.envios(r); else if (t.dataset.m === 'edit') this.show(r); else if (t.dataset.m === 'extra') ex.go();
    });
    document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  }
  // (3.3.48, Darío: «desde los negocios comprados también se pueden gestionar envíos») los clientes piden a tu negocio
  // pedidos para casas del pueblo, otros negocios u otros pueblos. Lo llevas tú (cobras el pedido y el porte) o lo
  // mandas con un repartidor (le pagas el porte y cobras el pedido cuando llega). Cada 5 min hay pedidos nuevos
  #envItems(tipo) { return tipo === 'armeria' ? [['🎯', 'Cajas de cartuchos', 12], ['🎣', 'Material de pesca', 15], ['🧢', 'Gorras de caza', 8]] : cartaDe({ tipo, kind: isBar(tipo) ? 'bar' : 'tienda' }); }
  #envList(it) {
    this.ped ||= {}; const P = this.ped[it.id], now = Date.now(), n = Math.min(4, 1 + Math.ceil(this.clients(it) / 2));
    if (P && now - P.t < 5 * 60e3) return P.list;
    const items = this.#envItems(this.biz(it).tipo), at = [it.door[0], it.door[1]], dests = this.envioDests?.(at, n) || [];
    const list = dests.map((o, i) => { const k = 1 + Math.floor(Math.random() * 3), pick = [...items].sort(() => Math.random() - 0.5).slice(0, k).map(x => [x, 2 + Math.floor(Math.random() * 5)]);
      const eur = Math.round(pick.reduce((a, [x, q]) => a + x[2] * q, 0) * (1 + 0.5 * this.quality(it)) * (1 + Math.min(4, o.dist / 2500))); // lejos se pide más (un encargo grande)
      return { ...o, id: now + '-' + i, txt: pick.map(([x, q]) => `${q} × ${x[1].toLowerCase()}`).join(', '), ic: pick[0][0][0], eur, fee: Math.max(3, Math.min(Math.round(eur * 0.45), Math.round(6 + o.dist * 0.006))), eta: Math.round(60 + o.dist / 9) }; });
    this.ped[it.id] = { t: now, list }; return list;
  }
  #envSub(it) { const p = (this.state.env || []).filter(e => e.id === it.id).length, n = this.ped?.[it.id] && Date.now() - this.ped[it.id].t < 5 * 60e3 ? this.ped[it.id].list.length : null; return `${n == null ? 'Pedidos de los clientes' : n + ' pedido' + (n === 1 ? '' : 's')}${p ? ` · ${p} en camino` : ''}`; }
  envios(r) {
    const it = r.own; if (!it) return; document.getElementById('rankbox')?.remove(); document.exitPointerLock?.();
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox localbox';
    const km = (m) => m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(m / 10) * 10 + ' m';
    const draw = () => {
      const b = this.biz(it), list = this.#envList(it), m = this.wallet.money, busy = this.jobBusy?.(), go = (this.state.env || []).filter(e => e.id === it.id), left = Math.max(0, Math.ceil((this.ped[it.id].t + 5 * 60e3 - Date.now()) / 60e3));
      box.innerHTML = `<div class="rk"><div class="rkh"><b>📦 Envíos de ${esc(b.name)}</b><button data-r="x">✕</button></div>
        <p>Pedidos de tus clientes. <b>Llévalo tú</b> y cobras el pedido y el porte, o <b>mándalo con un repartidor</b>: le pagas el porte y cobras el pedido cuando llegue. Tienes <b>${m} €</b>.</p>
        ${list.length ? `<div class="it">${list.map(o => `<div class="ii"><i>${o.ic}</i><div><b>${esc(o.label)} · ${km(o.dist)}</b><small>${esc(o.txt)} · <b>${o.eur} €</b></small></div><div class="lo"><button data-yo="${o.id}" ${busy ? 'disabled' : ''}><b>🚶 Yo</b><small>${busy ? 'Ya llevas otro' : '+' + o.eur + ' € y porte'}</small></button><button data-rep="${o.id}" ${m < o.fee ? 'disabled' : ''}><b>🛵 Repartidor</b><small>-${o.fee} € · ${Math.ceil(o.eta / 60)} min</small></button></div></div>`).join('')}</div>`
          : '<p>Ahora no hay pedidos.</p>'}
        <p class="n">Pedidos nuevos en ${left} min. Cuanto mejor reformado el negocio, más pedidos y mejor pagados.</p>
        ${go.length ? `<h4>🛵 En camino</h4><div class="it">${go.map(e => `<div class="ii"><i>🛵</i><div><b>${esc(e.label)}</b><small>Llega en ${Math.max(1, Math.ceil((e.t - Date.now()) / 60e3))} min · cobras ${e.eur} €</small></div></div>`).join('')}</div>` : ''}
        <button data-back>← Volver</button></div>`;
      box.querySelector('[data-r=x]').addEventListener('click', () => box.remove());
      box.querySelector('[data-back]').addEventListener('click', () => { box.remove(); this.menu(r); });
      for (const e of box.querySelectorAll('[data-yo]')) e.addEventListener('click', () => {
        const o = list.find(q => q.id === e.dataset.yo); if (!o || this.jobBusy?.()) return; list.splice(list.indexOf(o), 1); box.remove();
        this.startEnvio?.({ from: b.name, dest: o.dest, destName: o.destName, eur: o.eur }, { x: it.door[0], z: it.door[1] }); this.sound?.('ok');
      });
      for (const e of box.querySelectorAll('[data-rep]')) e.addEventListener('click', () => {
        const o = list.find(q => q.id === e.dataset.rep); if (!o || this.wallet.money < o.fee) return; list.splice(list.indexOf(o), 1);
        this.wallet.money -= o.fee; (this.state.env ||= []).push({ id: it.id, label: o.label, eur: o.eur, t: Date.now() + o.eta * 1000, from: b.name }); this.save(); this.sound?.('ok');
        this.toast('🛵 Pedido en camino', `${o.label}: -${o.fee} € de porte. Cobras ${o.eur} € cuando llegue (${Math.ceil(o.eta / 60)} min)`); draw();
      });
    };
    draw(); document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  }
  #envTick() { // los repartidores que llegan
    const E = this.state.env; if (!E?.length || (this.envT = (this.envT || 0) + 1) % 30) return; const now = Date.now(), done = E.filter(e => e.t <= now); if (!done.length) return;
    this.state.env = E.filter(e => e.t > now); for (const e of done) this.wallet.money += e.eur;
    this.save(); this.sound?.('ok'); this.toast('🛵 Pedidos entregados', done.map(e => `${e.from} → ${e.label.replace(/^\S+ /, '')}: +${e.eur} €`).join(' · '));
  }
  // comprar en tu propio negocio: lo que sirve con su equipo, o si no la carta normal de ese tipo de negocio, a mitad de precio
  buyOwn(r) {
    const it = r.own; if (!it) return; const b = this.biz(it), shopR = { ...r, tipo: b.tipo, icon: BIZ[b.tipo]?.[0] || '🏪', name: b.name, kind: isBar(b.tipo) ? 'bar' : 'tienda' };
    if (b.tipo === 'taller') { this.toast(`🛠️ ${b.name}`, 'Sal, coge el coche y acércalo a la puerta del taller: te lo arreglan a mitad de precio'); return; }
    if (b.tipo === 'armeria') { this.onShop?.(shopR, {}); return; }
    if (this.hasServ(it)) { this.servBox(it); return; }
    showCarta(shopR, { wallet: this.wallet, needs: this.needs, toast: this.toast, sound: this.sound, k: 0.5, note: 'Es tuyo: a mitad de precio.' });
  }
  show(r) {
    const it = r.own; if (!it) return;
    document.getElementById('rankbox')?.remove();
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox localbox';
    const draw = () => {
      const b = this.biz(it), m = this.wallet.money, empty = it.src === 'local';
      let html = `<div class="rk"><div class="rkh"><b>${b.tipo ? BIZ[b.tipo][0] : '🏪'} ${esc(b.name)}</b><button data-r="x">✕</button></div><p>Tienes <b>${m} €</b>.</p>`;
      if (!b.tipo) {
        html += `<h4>¿Qué negocio abres?</h4><div class="it">${Object.entries(BIZ).map(([k, v]) => `<div class="ii"><i>${v[0]}</i><div><b>${v[1]}</b><small>Hasta ${Math.round(v[2] * 2 / 5) * 5} € al día bien reformado</small></div><button data-tipo="${k}">Elegir</button></div>`).join('')}</div>`;
      } else {
        const d = this.daily(it), q = Math.round(this.quality(it) * 100);
        html += `<p>${this.isOpen(it) ? `Abierto · reforma al <b>${q} %</b> · <b>${d} €</b> cada día del juego · ${this.clients(it)} cliente${this.clients(it) > 1 ? 's' : ''}` : `<b>Cerrado</b>: ponle ${isBar(b.tipo) ? 'barra' : 'mostrador'} y ${isBar(b.tipo) ? 'mesas' : 'estanterías'} para abrir`}</p>`;
        html += `<div class="ii"><i>✏️</i><div><b>Nombre</b><small><input data-name maxlength="22" value="${esc(b.name)}"></small></div><button data-rename>Cambiar</button></div>`;
        for (const p of PARTS) {
          const opts = p.opts(b.tipo, empty), cur = b.lv[p.id] || 0, got = b.got[p.id] || 1;
          html += `<h4>${p.icon} ${typeof p.name === 'function' ? p.name(b.tipo) : p.name}</h4><div class="lo">${opts.map(([n, c], i) => { const has = i === 0 || got & (1 << i);
            return `<button data-p="${p.id}" data-i="${i}" class="${i === cur ? 'on' : ''}" ${i === cur || (!has && m < c) ? 'disabled' : ''}><b>${esc(n)}</b><small>${i === cur ? '✔ Puesto' : has ? 'Ya lo tienes' : c + ' €'}</small></button>`; }).join('')}</div>`;
        }
        { const E = EQUIP[b.tipo] || [], has = this.eq(it);
          if (E.length) html += `<h4>🧰 Equipamiento</h4><p class="n">Cada pieza abre servicios para los demás jugadores (lo que pagan es para ti) y sube un ${Math.round(EQ_BONUS * 100)} % lo que da el negocio.</p><div class="it">${E.map(([id, ic, n, c]) => `<div class="ii ${has[id] ? 'got' : ''}"><i>${ic}</i><div><b>${esc(n)}</b><small>${esc(this.#eqWhat(b.tipo, id))}</small></div>${has[id] ? '<span>✔ Lo tienes</span>' : `<button data-eq="${id}" ${m < c ? 'disabled' : ''}>${c} €</button>`}</div>`).join('')}</div>`;
          html += `<h4>🔁 Cambiar de negocio</h4><p class="n">Licencia nueva: ${CAMBIO} €. El equipo que ya compraste se guarda por si vuelves.</p><div class="lo">${Object.entries(BIZ).filter(([k]) => k !== b.tipo).map(([k, v]) => `<button data-ct="${k}" ${m < CAMBIO ? 'disabled' : ''}><b>${v[0]} ${v[1]}</b><small>${Object.keys(b.eq?.[k] || {}).length ? 'Ya tienes equipo' : (EQUIP[k] || []).reduce((a, e) => a + e[3], 0) + ' € de equipo'}</small></button>`).join('')}</div>`; }
        if (this.pieces && Object.keys(this.pieces).length) {
          html += `<h4>🎵 Música</h4><button data-mu>🎵 ${b.mu ? 'Suena: ' + esc(b.mu.n) + ' · cambiar' : 'Elegir la música del local'}</button><h4>📐 Colocar a tu gusto</h4><button data-top class="pri">📐 Colocar los muebles desde arriba</button><p class="n">O elige una pieza y llévala andando hasta donde la quieras.</p><div class="lo">${Object.entries(this.pieces).map(([k, p]) => `<button data-mv="${k}"><b>${esc(p.label)}</b><small>${b.pos?.[k] ? 'Movida' : 'En su sitio'} · Mover</small></button>`).join('')}</div>`;
          if (b.pos && Object.keys(b.pos).length) html += '<button data-reset>↺ Volver a colocarlo todo como al principio</button>';
        }
        { const v = this.bankValue(it), on = this.state.sale?.[it.id];
          html += `<h4>💰 Vender el negocio</h4><p class="n">Te ha costado ${this.spent(it)} € en total. El banco te da el 60 %, o pon tú el precio y que lo compre otro jugador con todo lo que tiene.</p>
            <button data-bank>🏦 Vendérselo al banco por ${v} €</button>
            ${on ? `<p>En venta por <b>${on} €</b>.</p><button data-unsell>Quitarlo de la venta</button>` : `<div class="ii"><i>🏷️</i><div><b>Tu precio</b><small><input data-price type="number" min="100" max="1000000" step="50" value="${Math.round(this.spent(it) * 1.1 / 50) * 50}"></small></div><button data-sell>Poner en venta</button></div>`}`; }
        html += `<h4>🎨 Colores</h4>${COLORS.map(([k, n, list]) => `<div class="sw"><span>${n}</span>${list.map(c => `<button data-c="${k}" data-v="${c}" style="background:${c}" class="${(b.col?.[k] || '') === c ? 'on' : ''}" title="${c}"></button>`).join('')}<button data-c="${k}" data-v="" class="${b.col?.[k] ? '' : 'on'}">✕</button></div>`).join('')}`;
        if (this.extra?.(r)) html += `<button data-extra class="pri">${esc(this.extra(r).label)}</button>`;
      }
      const st = box.querySelector('.rk')?.scrollTop || 0; html += '</div>'; box.innerHTML = html; box.querySelector('.rk').scrollTop = st;
      box.querySelector('[data-r=x]').addEventListener('click', () => box.remove());
      for (const e of box.querySelectorAll('[data-tipo]')) e.addEventListener('click', () => {
        const b = this.biz(it), t = e.dataset.tipo, who = (this.playerName?.() || '').trim(); b.tipo = t; b.name = `${BIZ[t][1]} ${who ? 'de ' + who : 'en ' + it.place}`.slice(0, 22);
        this.save(); this.#open(it); this.#furnish(it); this.#roomName(b.name); this.sound?.('ok'); act('negocio', `${BIZ[t][1]} en ${it.place}`); draw();
      });
      box.querySelector('[data-rename]')?.addEventListener('click', () => {
        const v = box.querySelector('[data-name]').value.trim().slice(0, 22); if (!v) return; const b = this.biz(it); b.name = v; this.save(); this.#open(it); this.#furnish(it);
        this.#roomName(v); this.sound?.('ok'); draw();
      });
      for (const e of box.querySelectorAll('[data-p]')) e.addEventListener('click', () => {
        const b = this.biz(it), p = PARTS.find(q => q.id === e.dataset.p), i = +e.dataset.i, [n, c] = p.opts(b.tipo, empty)[i], got = b.got[p.id] || 1, has = i === 0 || got & (1 << i);
        if (!has) { if (this.wallet.money < c) return; this.wallet.money -= c; b.got[p.id] = got | (1 << i); }
        b.lv[p.id] = i; this.save(); this.#furnish(it); if (p.id === 'deco' && it.src === 'local') this.#frontSign(it); this.sound?.('ok'); if (!has) this.toast('🛠️ Reforma', `${n}: -${c} € · ahora da ${this.daily(it)} € al día`); draw();
      });
      box.querySelector('[data-top]')?.addEventListener('click', () => { box.remove(); this.startTop(it); });
      box.querySelector('[data-bank]')?.addEventListener('click', (e) => {
        const t = e.currentTarget; if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = `¿Seguro? Pulsa otra vez para vender por ${this.bankValue(it)} €`; return; }
        box.remove(); this.#sellBank(it);
      });
      box.querySelector('[data-sell]')?.addEventListener('click', () => {
        const pr = Math.round(+box.querySelector('[data-price]').value || 0); if (!(pr >= 100 && pr <= 1000000)) { this.toast('🏷️ Precio', 'Entre 100 € y 1.000.000 €'); return; }
        this.state.sale ||= {}; this.state.sale[it.id] = pr; this.onSale?.(it, pr); this.save(); this.sound?.('ok'); this.toast(`🏷️ ${this.biz(it).name} en venta`, `Por ${pr} €: los demás lo verán en la puerta`); draw();
      });
      box.querySelector('[data-unsell]')?.addEventListener('click', () => { delete this.state.sale[it.id]; this.onSale?.(it, 0); this.save(); draw(); });
      for (const e of box.querySelectorAll('[data-eq]')) e.addEventListener('click', () => {
        const b = this.biz(it), E = (EQUIP[b.tipo] || []).find(q => q[0] === e.dataset.eq); if (!E || this.wallet.money < E[3]) return;
        this.wallet.money -= E[3]; b.eq ||= {}; b.eq[b.tipo] ||= {}; b.eq[b.tipo][E[0]] = 1; this.save(); this.sound?.('ok');
        this.toast(`${E[1]} ${E[2]}`, `-${E[3]} € · ${this.#eqWhat(b.tipo, E[0])} · ahora da ${this.daily(it)} € al día`); draw();
      });
      for (const e of box.querySelectorAll('[data-ct]')) e.addEventListener('click', () => {
        const b = this.biz(it), t = e.dataset.ct; if (!BIZ[t] || this.wallet.money < CAMBIO) return;
        this.wallet.money -= CAMBIO; b.tipo = t; this.save(); this.#open(it); this.#furnish(it); this.#roomName(b.name); this.sound?.('ok');
        this.toast(`${BIZ[t][0]} Ahora es ${BIZ[t][1].toLowerCase()}`, `Licencia: -${CAMBIO} €. Compra su equipo para abrir servicios`); draw();
      });
      box.querySelector('[data-mu]')?.addEventListener('click', () => { box.remove(); this.musicBox(it); });
      for (const e of box.querySelectorAll('[data-mv]')) e.addEventListener('click', () => { box.remove(); this.startPlace(it, e.dataset.mv); });
      box.querySelector('[data-reset]')?.addEventListener('click', () => { this.biz(it).pos = {}; this.save(); this.#furnish(it); this.sound?.('ok'); draw(); });
      for (const e of box.querySelectorAll('[data-c]')) e.addEventListener('click', () => { const b = this.biz(it); b.col ||= {}; if (e.dataset.v) b.col[e.dataset.c] = e.dataset.v; else delete b.col[e.dataset.c]; this.save(); this.#furnish(it); draw(); });
      box.querySelector('[data-extra]')?.addEventListener('click', () => { box.remove(); this.extra(r).go(); });
    };
    draw(); document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  }
}
