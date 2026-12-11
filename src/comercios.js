// (3.3.7, Darío: «colocar en los pueblos los locales y establecimientos principales, con sus coordenadas»)
// Negocios y servicios reales de OpenStreetMap (tools/build_poi.py → comercios.json): bares, tiendas, farmacias,
// bancos, ayuntamientos, hoteles… con su letrero sobre la puerta y el escaparate de su género. Se montan por zonas
// de 1 km al acercarse y se quitan al alejarse (cada letrero es una textura). Los bares, restaurantes y tiendas se
// pueden visitar: entras por la puerta al local compartido (el mismo de los negocios del plano).
import * as THREE from 'three';
import { storefront } from './fachada.js';

const ZONE = 1000, NEAR = 140, FAR = 200, FONT = 'Valde, system-ui, sans-serif';
export const COM = { // tipo: [icono, color del letrero, escaparate (foto de public/locales) o null, se entra como bar|tienda]
  bar: ['🍺', '#7a3b1e', 'bar', 'bar'], cafe: ['☕', '#6b4a2e', 'bar', 'bar'], restaurante: ['🍽️', '#6b2a5a', 'restaurante', 'bar'],
  tienda: ['🛒', '#1f5f8b', 'tienda', 'tienda'], super: ['🛒', '#1d6e3a', 'tienda', 'tienda'], kiosco: ['📰', '#4a5a6a', 'tienda', null],
  panaderia: ['🥖', '#a8682a', 'panaderia', 'tienda'], carniceria: ['🥩', '#8b1f2a', 'carniceria', 'tienda'], pescaderia: ['🐟', '#1f5a7a', 'pescaderia', 'tienda'],
  fruteria: ['🍎', '#3f7a22', 'tienda', 'tienda'], farmacia: ['💊', '#1f7a4a', 'farmacia', 'tienda'], ferreteria: ['🔧', '#6a4a1a', 'ferreteria', 'tienda'],
  ropa: ['👕', '#5b3d6e', 'ropa', 'tienda'], zapateria: ['👟', '#5b3d6e', 'ropa', 'tienda'], peluqueria: ['💈', '#8a2f5a', 'ropa', null],
  optica: ['👓', '#2a4a7a', 'ropa', null], floristeria: ['💐', '#3d7a3a', 'tienda', null], estanco: ['🚬', '#7a1f1f', 'tienda', null],
  loteria: ['🍀', '#1f4f8b', 'tienda', null], bodega: ['🍷', '#6a1f3a', 'tienda', 'tienda'], informatica: ['💻', '#2a3f5a', 'ferreteria', null],
  muebles: ['🛋️', '#6a4a2a', 'ferreteria', null], libreria: ['📚', '#3a4a6a', null, null], taller: ['🔧', '#3a4a55', 'taller', null],
  coches: ['🚗', '#2a3a4a', 'taller', null], foto: ['📷', '#2a2a40', 'foto', null], lavanderia: ['🧺', '#3a6a8a', null, null],
  funeraria: ['🕊️', '#3a3a3a', null, null], agro: ['🌾', '#4a6b2a', null, null], veterinario: ['🐾', '#2a6a5a', null, null],
  banco: ['🏦', '#1f3f6b', null, null], correos: ['📮', '#c9a400', null, null], ayuntamiento: ['🏛️', '#5a4a3a', null, null],
  colegio: ['🏫', '#2a5a8a', null, null], salud: ['🏥', '#1f7a4a', null, null], policia: ['🚓', '#1f4a2a', null, null],
  hotel: ['🏨', '#2a3a6a', null, null], museo: ['🖼️', '#5a3a2a', null, null], cine: ['🎬', '#4a1f3a', null, null],
  deporte: ['🏋️', '#2a5a3a', null, null], oficina: ['💼', '#4a4a4a', null, null],
};

function signTex(name, tipo) { // 384 x 120: menos memoria que los del plano (aquí puede haber cientos)
  const [icon, col] = COM[tipo] || COM.oficina, c = document.createElement('canvas'); c.width = 384; c.height = 120; const g = c.getContext('2d');
  g.fillStyle = tipo === 'correos' ? '#f2c500' : col; g.fillRect(0, 0, 384, 120);
  g.strokeStyle = tipo === 'correos' ? '#1f3f8b' : '#e8d9b0'; g.lineWidth = 6; g.strokeRect(6, 6, 372, 108);
  g.fillStyle = tipo === 'correos' ? '#1f3f8b' : '#fff6dc'; g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = 46; g.font = `700 ${fs}px ${FONT}`;
  while (g.measureText(name).width > 270 && fs > 18) { fs -= 2; g.font = `700 ${fs}px ${FONT}`; }
  if (g.measureText(name).width > 270) { // nombre largo: en dos líneas
    const w = name.split(' '); let a = '', b = ''; for (const x of w) { if (g.measureText(a + ' ' + x).width < 270 && !b) a = (a + ' ' + x).trim(); else b = (b + ' ' + x).trim(); }
    fs = 30; g.font = `700 ${fs}px ${FONT}`; while (Math.max(g.measureText(a).width, g.measureText(b).width) > 270 && fs > 16) { fs -= 2; g.font = `700 ${fs}px ${FONT}`; }
    g.fillText(a, 226, 62 - fs * 0.6); g.fillText(b, 226, 62 + fs * 0.6);
  } else g.fillText(name, 226, 63);
  g.font = `52px ${FONT}`; g.fillText(icon, 58, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export class Comercios {
  constructor({ scene, terrain, base, v = '', interiors = null }) {
    Object.assign(this, { scene, terrain, interiors });
    this.group = new THREE.Group(); scene.add(this.group); this.zones = new Map(); this.built = new Map(); this.ready = false; this.n = 0;
    this.post = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.9 }); this.postG = new THREE.CylinderGeometry(0.06, 0.07, 3, 6);
    this.boardG = new THREE.PlaneGeometry(2.2, 0.69);
    fetch(base + 'comercios.json?v=' + v).then(r => r.ok ? r.json() : null).then(d => {
      if (!d) return; const T = d.tile || ZONE;
      for (const [k, list] of Object.entries(d.t)) { const [i, j] = k.split(',').map(Number); this.zones.set(k, { k, list }); this.n += list.length; }
      this.ready = true;
    }).catch(() => {});
  }
  // cada negocio se monta a menos de NEAR m y se quita a más de FAR (en el centro de Zamora hay cientos: escaparate,
  // letrero y local para todos a la vez eran miles de objetos)
  #build(c) {
    const [tipo, name, x, zz, h, wall] = c, T = this.terrain, [, , look, enter] = COM[tipo] || COM.oficina;
    const tex = signTex(name, tipo), g = new THREE.Group(), it = { g, mat: null, room: null };
    const mat = it.mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.08, polygonOffset: true, polygonOffsetFactor: -2 });
    if (wall) { // en la fachada, sobre la puerta (como los del plano)
      const wx = x - Math.sin(h) * 0.54, wz = zz - Math.cos(h) * 0.54, y = Math.max(T.height(wx, wz), T.height(x, zz));
      const b = new THREE.Mesh(this.boardG, mat); b.position.set(wx, y + 2.85, wz); b.rotation.y = h; g.add(b);
      if (look) g.add(storefront(look, [x, zz, h], wall, T, 0.6));
      if (enter && this.interiors) it.room = this.interiors.addDyn(name, COM[tipo][0], [x, zz, h], enter, look);
    } else { // sin fachada: sobre dos postes, mirando a la calle
      mat.side = THREE.DoubleSide; const s = new THREE.Group(), b = new THREE.Mesh(this.boardG, mat); b.position.y = 2.55; s.add(b);
      for (const k of [-1, 1]) { const p = new THREE.Mesh(this.postG, this.post); p.position.set(k * 1.0, 1.5, -0.02); s.add(p); }
      s.position.set(x, T.height(x, zz), zz); s.rotation.y = h; g.add(s);
    }
    this.group.add(g); this.built.set(c, it);
  }
  #free(c) {
    const it = this.built.get(c); if (it.room && it.room === this.interiors?.inside) return; // no quitar el local en el que estás
    this.group.remove(it.g); it.mat.map.dispose(); it.mat.dispose(); // los escaparates comparten materiales (fachada.js)
    it.g.traverse(o => { if (o.isMesh && o.geometry !== this.boardG && o.geometry !== this.postG) o.geometry.dispose(); });
    if (it.room) this.interiors.removeDyn(it.room);
    this.built.delete(c);
  }
  // los que hay a menos de R m (para el mapa y la guía)
  near(x, z, R) {
    const out = []; if (!this.ready) return out;
    for (let i = Math.floor((x - R) / ZONE); i <= Math.floor((x + R) / ZONE); i++) for (let j = Math.floor((z - R) / ZONE); j <= Math.floor((z + R) / ZONE); j++)
      for (const c of this.zones.get(i + ',' + j)?.list || []) if (Math.hypot(c[2] - x, c[3] - z) < R) out.push(c);
    return out;
  }
  update(pos) {
    if (!this.ready || ((this._t = (this._t || 0) + 1) % 10)) return;
    for (const c of this.built.keys()) if (Math.hypot(c[2] - pos.x, c[3] - pos.z) > FAR) this.#free(c);
    let n = 0;
    const L = this.near(pos.x, pos.z, NEAR).filter(c => !this.built.has(c)); L.sort((a, b) => Math.hypot(a[2] - pos.x, a[3] - pos.z) - Math.hypot(b[2] - pos.x, b[3] - pos.z));
    for (const c of L) { this.#build(c); if (++n >= 8) break; }
  }
}
