// (2.0, Darío) vivir en tu casa: las casas que compras tienen dentro un piso que amueblas a tu gusto (cama, cocina,
// sofá, tele, tocadiscos, chimenea...). En la cama duermes (recupera toda la energía), en la cocina comes y en el sofá
// descansas un rato. Todas tus casas usan la misma sala, lejos del mapa, que se monta con los muebles de la que entras.
import * as THREE from 'three';
import { textTex } from './models.js';

const KEY = 'valde.hogar';
// muebles: cada uno con sus modelos [nombre, precio]; el 0 es «no hay»
export const MUEBLES = [
  { id: 'cama', icon: '🛏️', name: 'Cama', opts: [['Sin cama', 0], ['Cama de 90 con mesilla', 250], ['Cama de matrimonio', 700], ['Cama con dosel y cabecero tapizado', 1600]] },
  { id: 'cocina', icon: '🍳', name: 'Cocina', opts: [['Sin cocina', 0], ['Hornillo y fregadero', 300], ['Cocina con horno y nevera', 1100], ['Cocina de diseño con isla', 2600]] },
  { id: 'mesa', icon: '🍽️', name: 'Comedor', opts: [['Sin mesa', 0], ['Mesa plegable y dos sillas', 120], ['Mesa de madera y cuatro sillas', 450], ['Mesa de roble con seis sillas', 1100]] },
  { id: 'sofa', icon: '🛋️', name: 'Sofá', opts: [['Sin sofá', 0], ['Sillón de mimbre', 150], ['Sofá de tres plazas', 600], ['Sofá chaise longue de piel', 1500]] },
  { id: 'tele', icon: '📺', name: 'Televisión', opts: [['Sin tele', 0], ['Tele de tubo en una mesita', 120], ['Pantalla plana en mueble', 650], ['Pantalla grande con barra de sonido', 1400]] },
  { id: 'musica', icon: '🎶', name: 'Música', opts: [['Nada', 0], ['Radio de mesa', 60], ['Tocadiscos con altavoces', 480], ['Tocadiscos, vinilos y equipo', 1200]] },
  { id: 'libros', icon: '📚', name: 'Estantería', opts: [['Nada', 0], ['Balda con cuatro libros', 80], ['Librería llena', 400], ['Librería de pared con vitrina', 950]] },
  { id: 'chimenea', icon: '🔥', name: 'Chimenea', opts: [['Sin chimenea', 0], ['Estufa de leña', 500], ['Chimenea de piedra', 1400]] },
  { id: 'deco', icon: '🖼️', name: 'Decoración', opts: [['Nada', 0], ['Cuadros y plantas', 150], ['Cuadros, plantas, alfombra y lámparas', 550]] },
];
const WALLS = ['#efe6d6', '#d9e6f2', '#e3efd9', '#f4dcd2', '#e6e0f4', '#f6efc8'], FLOORS = [0x9a7a56, 0x6e4a2c, 0xc9b79a, 0x8a8a86];
const std = (c, r = 0.8, m = 0, e = 0.33) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, emissive: c, emissiveIntensity: e });
const glow = (c) => new THREE.MeshBasicMaterial({ color: c });
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function planks(c) { const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d'); const col = new THREE.Color(c);
  for (let j = 0; j < 8; j++) for (let i = -1; i < 3; i++) { const k = 0.82 + ((i * 7 + j * 13) % 9) / 30; g.fillStyle = `rgb(${col.r * 255 * k | 0},${col.g * 255 * k | 0},${col.b * 255 * k | 0})`; const off = (j % 2) * 64; g.fillRect(i * 128 + off, j * 32, 128, 32); g.strokeStyle = '#0003'; g.strokeRect(i * 128 + off, j * 32, 128, 32); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 4); return t; }

export class Hogar {
  constructor({ scene, world, data, interiors, casas, toast, sound, wallet, needs, dayNight, saved }) {
    Object.assign(this, { scene, world, interiors, casas, toast, sound, wallet, needs, dayNight });
    this.state = { homes: {} };
    try { const s = saved || JSON.parse(localStorage.getItem(KEY) || 'null'); if (s?.homes) this.state = s; } catch (_) {}
    this.offers = []; this.rooms = new Map(); this.t = 0; this.sofaT = 0;
    this.#build((data.half || 1000) + 840);
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch (_) {} this.onChange?.(); }
  home(id) { return this.state.homes[id] || (this.state.homes[id] = { lv: {}, got: {}, pared: null, suelo: 0 }); }
  #build(ox) {
    const oz = 0, W = 9, D = 11, H = 2.9, g = new THREE.Group(), col = this.world.colliders; this.scene.add(g);
    Object.assign(this, { ox, oz, W, D, H, group: g });
    this.floorM = std(0xffffff, 0.6, 0, 0.45); this.wallM = std(0xefe6d6, 0.9, 0, 0.45);
    this.floorT = FLOORS.map(c => planks(c));
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(W, D), this.floorM); fl.rotation.x = -Math.PI / 2; fl.position.set(ox, 0.01, oz); g.add(fl);
    const ce = new THREE.Mesh(new THREE.PlaneGeometry(W, D), std(0xf2efe8, 0.9, 0, 0.45)); ce.rotation.x = Math.PI / 2; ce.position.set(ox, H, oz); g.add(ce);
    for (const [x, z, w, ry] of [[ox, oz - D / 2, W, 0], [ox, oz + D / 2, W, Math.PI], [ox - W / 2, oz, D, Math.PI / 2], [ox + W / 2, oz, D, -Math.PI / 2]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), this.wallM); m.position.set(x, H / 2, z); m.rotation.y = ry; g.add(m); }
    col.addSegment(ox - W / 2, oz - D / 2, ox + W / 2, oz - D / 2, 'wall'); col.addSegment(ox - W / 2, oz + D / 2, ox + W / 2, oz + D / 2, 'wall');
    col.addSegment(ox - W / 2, oz - D / 2, ox - W / 2, oz + D / 2, 'wall'); col.addSegment(ox + W / 2, oz - D / 2, ox + W / 2, oz + D / 2, 'wall');
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 2.1), std(0x6a4a2a, 0.7, 0, 0.3)); door.position.set(ox, 1.05, oz + D / 2 - 0.02); door.rotation.y = Math.PI; g.add(door);
    // ventana con luz de fuera (de día clara, de noche azul oscuro)
    this.winM = new THREE.MeshBasicMaterial({ color: 0xcfe6ff }); const win = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.1), this.winM); win.position.set(ox + W / 2 - 0.02, 1.6, oz + 2.2); win.rotation.y = -Math.PI / 2; g.add(win);
    for (const [dy, dz, w, h] of [[0, 0, 0.06, 1.2], [0.58, 0, 0.06, 0.06], [-0.58, 0, 0.06, 0.06]]) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.06, dy ? 0.06 : 1.2, dy ? 1.7 : 0.06), std(0xffffff, 0.5)); f.position.set(ox + W / 2 - 0.04, 1.6 + dy, oz + 2.2 + dz); g.add(f); void w; void h; }
    this.dyn = new THREE.Group(); g.add(this.dyn); this.cols = [];
    this.In = { spawn: [ox, oz + D / 2 - 1.2, Math.PI], box: [ox - W / 2, oz - D / 2, ox + W / 2, oz + D / 2], counter: [1e6, 1e6], name: new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), new THREE.MeshBasicMaterial({ map: textTex(' ', '#000', '#000') })), bg: '#3a2a1c', fg: '#f5c542' };
    this.interiors.boxes.push(this.In.box);
    // sitios donde se hace cada cosa (coordenadas locales)
    this.spots = { cama: [-W / 2 + 1.25, -D / 2 + 1.6], cocina: [W / 2 - 1.3, -D / 2 + 1.8], sofa: [-W / 2 + 1.6, 1.6], panel: [2.2, D / 2 - 1.45] };
    // (3.2.4, Darío) mesita junto a la puerta con el plano del piso: ahí se amuebla (antes no había nada que lo indicara)
    { const tx = ox + 2.2, tz = oz + D / 2 - 0.45, wood = std(0x7a5634, 0.7, 0, 0.3), mt = new THREE.Group(); mt.position.set(tx, 0, tz);
      const top = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.05, 0.6), wood); top.position.y = 0.78; mt.add(top);
      for (const [lx, lz] of [[-0.52, -0.24], [0.52, -0.24], [-0.52, 0.24], [0.52, 0.24]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.76, 0.05), wood); l.position.set(lx, 0.38, lz); mt.add(l); }
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 300; const c = cv.getContext('2d');
      c.fillStyle = '#1f4f8f'; c.fillRect(0, 0, 512, 300); c.strokeStyle = '#ffffffcc'; c.lineWidth = 6; c.strokeRect(40, 40, 432, 220);
      c.lineWidth = 3; c.beginPath(); c.moveTo(250, 40); c.lineTo(250, 170); c.moveTo(40, 170); c.lineTo(200, 170); c.moveTo(300, 170); c.lineTo(472, 170); c.moveTo(360, 170); c.lineTo(360, 260); c.stroke();
      c.strokeStyle = '#ffffff88'; c.lineWidth = 2; for (const [x, y, w, h] of [[70, 70, 120, 70], [290, 70, 60, 40], [390, 200, 60, 40], [80, 200, 110, 35]]) c.strokeRect(x, y, w, h);
      c.fillStyle = '#ffffff'; c.font = 'bold 30px Valde, system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('AMUEBLAR', 256, 230);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.5), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35 }));
      sheet.rotation.x = -Math.PI / 2; sheet.position.set(0, 0.81, 0); mt.add(sheet);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.26), new THREE.MeshBasicMaterial({ map: textTex('📐 AMUEBLAR EL PISO', '#1f4f8f', '#ffffff', 512, 120) })); sign.position.set(0, 1.55, 0.27); sign.rotation.y = Math.PI; mt.add(sign);
      g.add(mt); col.addSegment(tx - 0.58, tz - 0.3, tx + 0.58, tz - 0.3, 'wall'); }
  }
  // las casas tuyas tienen puerta a su piso
  #sync() {
    for (const p of this.casas.list) {
      if (p.tipo !== 'casa' || !this.casas.own(p) || this.rooms.has(p.id)) continue;
      this.interiors.addRoom(`Tu ${p.name.replace(/^Casa/, 'casa')}`, '🏠', p.door, this.In.spawn, this.In.box, 'casa', this.In);
      const r = this.interiors.rooms.at(-1); r.home = p.id; this.rooms.set(p.id, r);
    }
  }
  enter(r) { if (!r?.home) return; this.cur = r.home; this.#furnish(); }
  #furnish() {
    const h = this.home(this.cur), lv = (k) => h.lv[k] || 0, { ox, oz, W, D, H } = this, col = this.world.colliders, g = this.dyn;
    if (this.cols.length) col.removeRecorded(this.cols);
    for (const o of [...g.children]) { g.remove(o); o.traverse(m => { if (m.isMesh) m.geometry.dispose(); }); }
    this.floorM.map = this.floorT[h.suelo || 0]; this.floorM.emissiveMap = this.floorM.map; this.floorM.needsUpdate = true;
    this.wallM.color.set(h.pared || WALLS[0]); this.wallM.emissive.set(h.pared || WALLS[0]);
    const prev = col.rec; col.rec = []; this.solids = []; // (3.2.34) cajas de los muebles, para sacarte si te quedas dentro
    const box = (w, hh, d, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m); o.position.set(ox + x, y, oz + z); o.rotation.y = ry; g.add(o); return o; };
    const cyl = (r0, r1, hh, m, x, y, z, n = 12) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, hh, n), m); o.position.set(ox + x, y, oz + z); g.add(o); return o; };
    const seg = (ax, az, bx, bz) => col.addSegment(ox + ax, oz + az, ox + bx, oz + bz, 'wall');
    const rect = (x, z, w, d) => { this.solids.push([ox + x - w / 2, oz + z - d / 2, ox + x + w / 2, oz + z + d / 2]); seg(x - w / 2, z - d / 2, x + w / 2, z - d / 2); seg(x - w / 2, z + d / 2, x + w / 2, z + d / 2); seg(x - w / 2, z - d / 2, x - w / 2, z + d / 2); seg(x + w / 2, z - d / 2, x + w / 2, z + d / 2); };
    const wood = (l) => std([0x8a6038, 0x8a6038, 0x6a4424, 0x4a2c16][l], 0.6), white = std(0xf2f0ea, 0.5), dark = std(0x1c1c1e, 0.4), steel = std(0xc8ccd0, 0.25, 0.8);
    // cama
    const cl = lv('cama');
    if (cl) { const [x, z] = this.spots.cama, bw = cl === 1 ? 1.0 : 1.6, fr = wood(cl), sheet = std(cl === 3 ? 0xe8dcc8 : 0xf4f4f4, 0.9), blanket = std([0, 0x3a6a9a, 0x8a2a3a, 0x2a4a3a][cl], 0.85);
      box(bw + 0.1, 0.3, 2.1, fr, x, 0.2, z); box(bw, 0.2, 2.0, sheet, x, 0.45, z); box(bw - 0.02, 0.06, 1.3, blanket, x, 0.57, z + 0.35);
      for (const px of bw > 1 ? [-0.38, 0.38] : [0]) box(0.55, 0.12, 0.35, std(0xffffff, 0.9), x + px, 0.6, z - 0.75);
      box(bw + 0.14, cl === 3 ? 1.3 : 0.9, 0.08, cl === 3 ? std(0x6a3a4a, 0.9) : fr, x, cl === 3 ? 0.75 : 0.55, z - 1.07);
      if (cl === 3) for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.03, 0.03, 2.1, fr, x + sx * (bw / 2 + 0.03), 1.05, z + sz * 1.02, 6);
      box(0.45, 0.5, 0.4, fr, x + bw / 2 + 0.35, 0.25, z - 0.8); cyl(0.09, 0.12, 0.3, std(0xd8c8a0, 0.6), x + bw / 2 + 0.35, 0.65, z - 0.8); cyl(0.0, 0.15, 0.18, glow(0xfff0c8), x + bw / 2 + 0.35, 0.86, z - 0.8);
      rect(x, z, bw + 0.1, 2.1); }
    // cocina, a lo largo de la pared del fondo a la derecha
    const kl = lv('cocina');
    if (kl) { const [x, z] = this.spots.cocina, L = kl === 1 ? 1.8 : 3.0, top = std([0, 0x8a8478, 0x3a3a3c, 0xf2f2f2][kl], 0.3, 0.1), front = std([0, 0xd8d0c0, 0xf2f0ea, 0x2a3a4a][kl], 0.5);
      const cx = W / 2 - 0.35 - 0.05, cz = -D / 2 + 0.35 + L / 2; // mueble pegado a la pared de la derecha
      box(0.65, 0.88, L, front, cx, 0.44, cz); box(0.68, 0.04, L + 0.02, top, cx, 0.9, cz);
      box(0.4, 0.02, 0.5, steel, cx, 0.925, cz + L / 2 - 0.5); cyl(0.015, 0.015, 0.28, steel, cx + 0.22, 1.05, cz + L / 2 - 0.5, 6); // fregadero y grifo
      for (let i = 0; i < (kl === 1 ? 2 : 4); i++) cyl(0.09, 0.09, 0.01, dark, cx - 0.12 + (i % 2) * 0.24, 0.925, cz - L / 2 + 0.4 + (i >> 1) * 0.3, 16); // fuegos
      for (let i = 0; i < Math.round(L / 0.6); i++) box(0.01, 0.8, 0.56, std(0x888888, 0.4, 0.6), cx - 0.33, 0.44, cz - L / 2 + 0.3 + i * 0.6).scale.set(1, 1, 0.97);
      if (kl >= 2) { box(0.7, 1.85, 0.7, std(0xe8eef0, 0.3, 0.3), cx - 0.02, 0.93, -D / 2 + 0.4 + L + 0.38); box(0.02, 0.5, 0.03, steel, cx - 0.38, 1.2, -D / 2 + 0.4 + L + 0.1); // nevera
        box(0.02, 0.4, 0.5, dark, cx - 0.33, 0.45, cz - L / 2 + 0.6); box(0.4, 0.5, L, front, cx + 0.12, 2.1, cz); } // horno y armarios altos
      if (kl === 3) { box(0.9, 0.9, 1.6, std(0x2a3a4a, 0.5), cx - 1.6, 0.45, cz); box(0.95, 0.04, 1.65, std(0xf2f2f2, 0.25), cx - 1.6, 0.92, cz); for (const dz of [-0.5, 0, 0.5]) { cyl(0.18, 0.18, 0.04, dark, cx - 2.25, 0.7, cz + dz, 12); cyl(0.02, 0.02, 0.7, steel, cx - 2.25, 0.35, cz + dz, 6); } rect(cx - 1.6, cz, 0.9, 1.6); }
      seg(cx - 0.33, cz - L / 2, cx - 0.33, cz + L / 2 + (kl >= 2 ? 0.75 : 0)); }
    // comedor
    const ml = lv('mesa');
    if (ml) { const x = 1.3, z = 0.6, n = [0, 2, 4, 6][ml], tw = ml === 3 ? 1.9 : ml === 2 ? 1.4 : 0.9, wd = ml === 1 ? std(0xe8e8e8, 0.5) : wood(ml);
      box(0.9, 0.05, tw, wd, x, 0.75, z); for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.03, 0.03, 0.73, wd, x + sx * 0.38, 0.37, z + sz * (tw / 2 - 0.08), 6);
      for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1, k = Math.floor(i / 2), cz = z + (n > 2 ? (k - (n / 2 - 1) / 2) * (tw / Math.ceil(n / 2)) : 0); box(0.42, 0.05, 0.42, wd, x + side * 0.7, 0.45, cz); box(0.05, 0.5, 0.42, wd, x + side * 0.9, 0.72, cz); }
      if (ml >= 2) { cyl(0.1, 0.07, 0.15, std(0xffffff, 0.3), x, 0.85, z, 10); for (let i = 0; i < 3; i++) cyl(0.04, 0.04, 0.1, std([0xd83a3a, 0xf2c040, 0x7a3ad8][i], 0.6), x - 0.03 + i * 0.03, 0.97, z, 6); }
      rect(x, z, 0.9, tw); }
    // sofá y tele
    const sl = lv('sofa');
    if (sl) { const [x, z] = this.spots.sofa, up = std([0, 0xb08a50, 0x3a5a7a, 0x4a2a18][sl], sl === 3 ? 0.4 : 0.85), L = sl === 1 ? 0.8 : 2.1;
      box(0.9, 0.4, L, up, x - 0.3, 0.25, z); box(0.25, 0.85, L, up, x - 0.72, 0.5, z); for (const s of [-1, 1]) box(0.9, 0.6, 0.2, up, x - 0.3, 0.35, z + s * (L / 2 - 0.1));
      if (sl === 3) box(0.9, 0.4, 1.0, up, x + 0.6, 0.25, z + L / 2 - 0.5);
      if (sl >= 2) for (let i = 0; i < 3; i++) box(0.15, 0.4, 0.4, std([0xd8b04a, 0xe8e2d0, 0xa83a3a][i], 0.9), x - 0.55, 0.65, z - 0.6 + i * 0.6);
      rect(x - 0.3, z, 0.9, L); }
    const tl = lv('tele');
    if (tl) { const x = -1.3, z = 1.6, ry = -Math.PI / 2; // enfrente del sofá (3.2.34: más cerca de él, fuera del paso de la puerta)
      if (tl === 1) { box(0.5, 0.45, 0.6, wood(1), x, 0.22, z); box(0.5, 0.45, 0.55, std(0x3a3a3a, 0.6), x, 0.68, z); box(0.01, 0.34, 0.42, std(0x2a3a3a, 0.2), x - 0.255, 0.69, z); }
      else { const sw = tl === 3 ? 1.6 : 1.1; box(0.45, 0.45, sw + 0.6, wood(2), x, 0.22, z); box(0.06, sw * 0.58, sw, dark, x, 0.5 + sw * 0.32, z);
        const cv = document.createElement('canvas'); cv.width = 128; cv.height = 72; const c = cv.getContext('2d'); const gr = c.createLinearGradient(0, 0, 0, 72); gr.addColorStop(0, '#3a8ad8'); gr.addColorStop(0.6, '#8ad0f0'); gr.addColorStop(0.61, '#3a9a3a'); gr.addColorStop(1, '#2a6a2a'); c.fillStyle = gr; c.fillRect(0, 0, 128, 72); c.fillStyle = '#fff'; c.font = '700 12px Valde, system-ui, sans-serif'; c.fillText('VALDE TV', 8, 16);
        const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; const scr = new THREE.Mesh(new THREE.PlaneGeometry(sw * 0.94, sw * 0.53), new THREE.MeshBasicMaterial({ map: t })); scr.position.set(ox + x - 0.035, 0.5 + sw * 0.32, oz + z); scr.rotation.y = ry; g.add(scr);
        if (tl === 3) box(0.1, 0.08, 1.0, dark, x - 0.05, 0.49, z); }
      rect(x, z, 0.5, tl === 1 ? 0.6 : (tl === 3 ? 1.6 : 1.1) + 0.6); } // (3.2.34) el choque, del largo del mueble
    // música: radio, tocadiscos
    const mu = lv('musica');
    if (mu) { const x = -W / 2 + 0.35, z = 3.6;
      if (mu === 1) { box(0.3, 0.5, 0.5, wood(1), x, 0.25, z); box(0.18, 0.15, 0.32, std(0x8a5a2a, 0.5), x, 0.58, z); cyl(0.04, 0.04, 0.02, std(0xd8c8a0, 0.4), x + 0.09, 0.58, z + 0.08, 10).rotation.z = Math.PI / 2; }
      else { box(0.45, 0.7, 1.3, wood(2), x, 0.35, z); box(0.36, 0.08, 0.46, dark, x, 0.74, z - 0.1); cyl(0.15, 0.15, 0.012, std(0x9a9a9a, 0.3, 0.8), x, 0.79, z - 0.1, 24); this.vinyl = cyl(0.145, 0.145, 0.006, dark, x, 0.8, z - 0.1, 24); cyl(0.045, 0.045, 0.007, std(0xd8a020, 0.5), x, 0.803, z - 0.1, 14);
        for (const dz of [-0.85, 0.85]) { box(0.3, 0.5, 0.3, wood(2), x, 0.95, z + dz); const cone = cyl(0.1, 0.1, 0.01, dark, x + 0.155, 0.95, z + dz, 16); cone.rotation.z = Math.PI / 2; }
        if (mu === 3) for (let i = 0; i < 14; i++) box(0.3, 0.3, 0.012, std([0xd83a3a, 0x3a6ad8, 0xf2c040, 0x1a1a1a, 0x3a9a5a][i % 5], 0.7), x + 0.02, 0.18, z + 0.45 - i * 0.04); }
      rect(x, z, 0.45, mu === 1 ? 0.5 : 1.3); } else this.vinyl = null;
    // estantería con libros
    const ll = lv('libros');
    if (ll) { const x = -W / 2 + 0.2, z = -0.9, L = ll === 1 ? 1.0 : ll === 2 ? 1.6 : 2.4, rows = ll === 1 ? 1 : 5;
      if (ll > 1) box(0.36, 2.0, L, wood(ll), x + 0.02, 1.0, z);
      for (let r = 0; r < rows; r++) { box(0.32, 0.03, L, wood(ll), x + 0.04, (ll === 1 ? 1.5 : 0.1 + r * 0.42), z); let p = -L / 2 + 0.06; let k = 0;
        while (p < L / 2 - 0.08 && k < (ll === 1 ? 4 : 30)) { const w = 0.04 + ((k * 7 + r * 3) % 5) * 0.01, hh = 0.22 + ((k * 5 + r) % 4) * 0.03; box(0.22, hh, w, std([0x8a2a2a, 0x2a4a7a, 0x2a6a3a, 0xc89a3a, 0x4a3a2a, 0xe8e0d0][(k + r) % 6], 0.8), x + 0.07, (ll === 1 ? 1.5 : 0.1 + r * 0.42) + hh / 2 + 0.015, z + p + w / 2); p += w + 0.006; k++; } }
      if (ll === 3) { const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.9), new THREE.MeshStandardMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.25, roughness: 0.05 })); gl.position.set(ox + x + 0.2, 1.0, oz + z + L / 2 - 0.4); gl.rotation.y = Math.PI / 2; g.add(gl); }
      if (ll > 1) seg(x + 0.2, z - L / 2, x + 0.2, z + L / 2); }
    // chimenea o estufa, en la pared del fondo
    const fl = lv('chimenea');
    if (fl) { const x = 0.2, z = -D / 2 + 0.3, fire = [glow(0xffa030), glow(0xff5a1a)];
      if (fl === 1) { box(0.6, 0.7, 0.5, dark, x, 0.35, z + 0.2); box(0.4, 0.3, 0.02, glow(0xff7a2a), x, 0.38, z + 0.46); cyl(0.08, 0.08, H - 0.7, dark, x, 0.7 + (H - 0.7) / 2, z + 0.1, 10); }
      else { const st = std(0x9a8a74, 0.95); box(1.6, 1.1, 0.5, st, x, 0.55, z); box(1.8, 0.12, 0.6, std(0x6a4a2a, 0.6), x, 1.16, z + 0.05); box(0.9, 0.6, 0.05, dark, x, 0.4, z + 0.23); box(0.9, H - 1.22, 0.45, st, x, 1.22 + (H - 1.22) / 2, z - 0.02);
        for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.08 + (i % 2) * 0.03, 0.3 + (i % 3) * 0.08, 6), fire[i % 2]); f.position.set(ox + x - 0.25 + i * 0.12, 0.26, oz + z + 0.12); g.add(f); this.flames = this.flames || []; } }
      rect(x, z + 0.1, fl === 1 ? 0.6 : 1.8, 0.7); }
    // decoración
    const dl = lv('deco');
    if (dl) { [[-1.8, '#3a6a9a', '#d8c070'], [1.8, '#7a3a2a', '#e8d8b0']].forEach(([x, a, c]) => { const cv = document.createElement('canvas'); cv.width = 96; cv.height = 72; const q = cv.getContext('2d'); q.fillStyle = a; q.fillRect(0, 0, 96, 72); q.fillStyle = c; q.beginPath(); q.arc(48, 30, 16, 0, 7); q.fill(); q.fillStyle = '#2a4a2a'; q.fillRect(0, 50, 96, 22); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
        const p = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.6), new THREE.MeshBasicMaterial({ map: t })); p.position.set(ox + x, 1.7, oz - D / 2 + 0.02); g.add(p); box(0.86, 0.66, 0.02, std(0x3a2a1a, 0.6), x, 1.7, -D / 2 + 0.005); });
      for (const [x, z] of [[-W / 2 + 0.45, D / 2 - 0.5], [W / 2 - 0.45, D / 2 - 0.5]]) { cyl(0.2, 0.15, 0.4, std(0xa0522d, 0.8), x, 0.2, z, 12); for (let i = 0; i < 9; i++) { const a = i * 2.4, L = 0.3 + (i % 3) * 0.1, lf = new THREE.Mesh(new THREE.SphereGeometry(0.1, 7, 5), std(i % 2 ? 0x3f7a32 : 0x5a9a3a, 0.85)); lf.scale.set(0.6, 1.6, 0.35); lf.position.set(ox + x + Math.sin(a) * 0.14, 0.5 + L * 0.6, oz + z + Math.cos(a) * 0.14); lf.rotation.set(Math.cos(a) * 0.5, a, Math.sin(a) * 0.5); g.add(lf); } }
      if (dl === 2) { const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.6), std(0x8a2a2a, 0.95)); rug.rotation.x = -Math.PI / 2; rug.position.set(ox - 2.4, 0.02, oz + 1.6); g.add(rug);
        for (const [x, z] of [[-W / 2 + 0.4, -0.2 + 2.6]]) { cyl(0.15, 0.2, 0.04, dark, x + 0.4, 0.02, z, 12); cyl(0.015, 0.015, 1.5, dark, x + 0.4, 0.77, z, 6); cyl(0.12, 0.22, 0.28, std(0xf2e6c8, 0.7, 0, 0.8), x + 0.4, 1.6, z, 14); } } }
    this.cols = col.rec; col.rec = prev;
  }
  // panel para amueblar (lo de cada casa)
  show() {
    const id = this.cur; if (!id) return;
    document.getElementById('rankbox')?.remove();
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox localbox hogarbox';
    const draw = () => {
      const h = this.home(id), m = this.wallet.money;
      let html = `<div class="rk"><div class="rkh"><b>📐 Amueblar el piso</b><button data-r="x">✕</button></div><p>Tienes <b>${m} €</b>. Lo que compras se queda en esta casa; cambiar a algo que ya tuviste es gratis.</p>`;
      for (const p of MUEBLES) { const cur = h.lv[p.id] || 0, got = h.got[p.id] || 1;
        html += `<h4>${p.icon} ${p.name}</h4><div class="lo">${p.opts.map(([n, c], i) => { const has = i === 0 || got & (1 << i);
          return `<button data-p="${p.id}" data-i="${i}" class="${i === cur ? 'on' : ''}" ${i === cur || (!has && m < c) ? 'disabled' : ''}><b>${esc(n)}</b><small>${i === cur ? '✔ Puesto' : has ? 'Ya lo tienes' : c + ' €'}</small></button>`; }).join('')}</div>`; }
      html += `<h4>🎨 Paredes</h4><div class="sw">${WALLS.map(c => `<button data-w="${c}" style="background:${c}" class="${(h.pared || WALLS[0]) === c ? 'on' : ''}"></button>`).join('')}</div>`;
      html += `<h4>🟫 Suelo</h4><div class="sw">${FLOORS.map((c, i) => `<button data-f="${i}" style="background:#${c.toString(16).padStart(6, '0')}" class="${(h.suelo || 0) === i ? 'on' : ''}"></button>`).join('')}</div></div>`;
      const st = box.querySelector('.rk')?.scrollTop || 0; box.innerHTML = html; box.querySelector('.rk').scrollTop = st;
      box.querySelector('[data-r=x]').addEventListener('click', () => box.remove());
      for (const e of box.querySelectorAll('[data-p]')) e.addEventListener('click', () => {
        const h = this.home(id), p = MUEBLES.find(q => q.id === e.dataset.p), i = +e.dataset.i, [n, c] = p.opts[i], got = h.got[p.id] || 1, has = i === 0 || got & (1 << i);
        if (!has) { if (this.wallet.money < c) return; this.wallet.money -= c; h.got[p.id] = got | (1 << i); this.toast(`${p.icon} ${n}`, `-${c} €`); }
        h.lv[p.id] = i; this.save(); this.#furnish(); this.sound?.('ok'); draw();
      });
      for (const e of box.querySelectorAll('[data-w]')) e.addEventListener('click', () => { this.home(id).pared = e.dataset.w; this.save(); this.#furnish(); draw(); });
      for (const e of box.querySelectorAll('[data-f]')) e.addEventListener('click', () => { this.home(id).suelo = +e.dataset.f; this.save(); this.#furnish(); draw(); });
    };
    draw(); document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  }
  update(dt, player, dayNight) {
    this.offers = [];
    if ((this.t -= dt) <= 0) { this.t = 1; this.#sync(); }
    if (this.vinyl?.parent) this.vinyl.rotation.y += dt * 3.5;
    if (this.winM && dayNight) this.winM.color.setHSL(0.58, 0.6, 0.15 + 0.7 * (1 - dayNight.n));
    const r = this.interiors.inside; if (!r?.home || r.home !== this.cur) return;
    // (3.2.34, reporte de Darío: «me quedo atascado dentro del mueble de la tele») si estás dentro de un mueble, fuera
    for (const [x0, z0, x1, z1] of this.solids || []) { const p = player.pos, m = 0.4; if (p.x > x0 - 0.05 && p.x < x1 + 0.05 && p.z > z0 - 0.05 && p.z < z1 + 0.05) {
      const opts = [[x0 - m - p.x, 0], [x1 + m - p.x, 0], [0, z0 - m - p.z], [0, z1 + m - p.z]].sort((a, b) => Math.abs(a[0] + a[1]) - Math.abs(b[0] + b[1]));
      p.x += opts[0][0]; p.z += opts[0][1]; } }
    const h = this.home(this.cur), P = player.pos, L = (k) => { const [x, z] = this.spots[k]; return Math.hypot(P.x - this.ox - x, P.z - this.oz - z); };
    if (L('panel') < 1.6) this.offers.push({ id: 'hogar', text: '📐 Amueblar el piso', go: () => this.show() });
    if ((h.lv.cama || 0) && L('cama') < 1.9) this.offers.push({ id: 'dormir', text: '😴 Dormir en tu cama', go: () => this.#sleep() });
    if ((h.lv.cocina || 0) && L('cocina') < 2.0) this.offers.push({ id: 'cocinar', text: '🍳 Cocinar algo (4 € de compra)', go: () => {
      if (this.wallet.money < 4) { this.toast('🍳 Cocina', 'No te llega para la compra'); return; }
      this.wallet.money -= 4; this.needs?.eat(h.lv.cocina >= 2 ? 60 : 45); this.toast('🍳 ¡Qué rico!', `Te haces ${['unos huevos fritos', 'unas lentejas', 'una tortilla de patata', 'unos espaguetis'][Math.random() * 4 | 0]} · -4 €`); this.sound?.('ok'); } });
    if ((h.lv.sofa || 0) && L('sofa') < 1.8) this.offers.push({ id: 'sofa', text: h.lv.tele ? '📺 Ver la tele en el sofá' : '🛋️ Descansar en el sofá', go: () => {
      if (performance.now() < this.sofaT) { this.toast('🛋️ Sofá', 'Ya has descansado hace nada'); return; }
      this.sofaT = performance.now() + 120e3; this.needs?.rest(h.lv.tele ? 25 : 18); this.toast('🛋️ Un rato de descanso', h.lv.tele ? 'Ves las noticias de Valde TV y recuperas energía' : 'Recuperas algo de energía'); this.sound?.('ok'); } });
  }
  #sleep() {
    const fade = document.getElementById('fade'); fade?.classList.add('on');
    setTimeout(() => {
      this.needs?.rest(100); const dn = this.dayNight;
      if (dn && !dn.shared) { const to = dn.hour < 7 ? 8 - dn.hour : 32 - dn.hour; dn.advance(to); }
      this.toast('😴 Has dormido de maravilla', dn && !dn.shared ? 'Te levantas a las 8 de la mañana con toda la energía' : 'Te levantas con toda la energía');
      setTimeout(() => fade?.classList.remove('on'), 600);
    }, 500);
  }
}
