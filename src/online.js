// Jugadores conectados: cada 1,5 s se manda la posición propia a presencia.php (junto a ranking.php)
// y se reciben las de los demás, que se ven en el juego como fantasmas (sin chocar) con su nombre encima
// y como puntos verdes en el minimapa y el mapa grande. La hora y el tiempo también vienen del servidor
// y son los mismos para todos: adelantar la hora o cambiar el tiempo lo cambia para todos.
import * as THREE from 'three';
import { makeCharacter, animateCharacter, makeVehicle, textTex } from './models.js';
import { makePlane } from './plane.js';

const EVERY = 1.5;

export class Online {
  constructor({ scene, ranking, dayNight, weather, region, personScale = 1, carScale = 1, toast }) {
    this.scene = scene; this.ranking = ranking; this.toast = toast; this.dayNight = dayNight; this.weather = weather; this.region = region;
    this.ev = {}; // cambios pedidos por este jugador que aún no han llegado al servidor
    this.ps = personScale; this.cs = carScale;
    this.url = ranking.srv ? ranking.srv.replace(/ranking\.php$/, 'presencia.php') : null;
    this.remotes = new Map(); this.t = 0; this.busy = false; this.fails = 0; this.seen = new Set();
    this._q = new THREE.Quaternion();
    // panel a la izquierda con quién está jugando ahora
    this.panel = document.createElement('div'); this.panel.id = 'online'; this.panel.hidden = true; document.body.appendChild(this.panel); this.pt = 0;
    if (this.url) addEventListener('pagehide', () => { try { navigator.sendBeacon?.(this.url, JSON.stringify({ ...ranking.cred, bye: 1 })); } catch (_) {} });
  }
  get on() { return !!this.url && !!this.ranking.cred; }
  get count() { return this.remotes.size; }
  // lista para los mapas: [x, z, nombre]
  get dots() { const out = []; for (const r of this.remotes.values()) out.push([r.pos.x, r.pos.z, r.name]); return out; }

  // T / icono del reloj e Y / icono del tiempo: en línea se piden al servidor (y se ven ya aquí)
  skipHour() { this.dayNight.skip(1); if (this.on) { this.ev.skip = (this.ev.skip || 0) + 1; this.t = 0; } }
  nextWeather() { this.weather.next(); if (this.on) { this.ev.wx = 'next'; this.t = 0; } }

  update(dt, me) {
    if (!this.on) return;
    const now = performance.now() / 1000; // reloj real: con pocos fotogramas por segundo el dt va recortado
    if (now >= this.t && !this.busy && this.ranking.name) { this.t = now + (this.fails > 3 ? 15 : EVERY); this.#sync(me); }
    if (now - this.pt > 1) { this.pt = now; this.#drawPanel(me.obj.position); }
    // los demás se mueven suavemente hacia su última posición conocida (con un poco de predicción)
    for (const r of this.remotes.values()) {
      const k = Math.min(1, dt * 5);
      r.pos.lerp(r.goal, k); r.mesh.position.copy(r.pos);
      r.mesh.quaternion.slerp(r.qGoal, k);
      if (r.m === 'pie') animateCharacter(r.mesh, r.v / this.ps, dt, false);
      r.label.position.set(r.pos.x, r.pos.y + (r.m === 'pie' ? 2.1 : r.m === 'avion' ? 5 : 2.6), r.pos.z);
      if (now - r.seenAt > 25) this.#drop(r.id);
    }
  }
  async #sync(me) {
    this.busy = true;
    const o = me.obj, q = o.quaternion;
    const ev = this.ev; this.ev = {};
    const body = { ...ev, ...this.ranking.cred, name: this.ranking.name, x: +o.position.x.toFixed(2), y: +o.position.y.toFixed(2), z: +o.position.z.toFixed(2),
      q: [q.x, q.y, q.z, q.w].map(v => +v.toFixed(3)), v: +Math.abs(me.speed || 0).toFixed(1), m: me.mode, k: me.kind || '', c: me.color || 0 };
    try {
      const r = await fetch(this.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(r.status);
      const { players = [], world } = await r.json(); this.fails = 0;
      if (world && !Object.keys(this.ev).length) this.#world(world); // si mientras tanto se pidió otro cambio, se espera a la siguiente
      const ids = new Set();
      for (const p of players) { if (p.age > 12) continue; ids.add(p.id); this.#apply(p); }
      for (const id of [...this.remotes.keys()]) if (!ids.has(id)) this.#drop(id);
    } catch (_) { this.fails++; if (ev.skip) this.ev.skip = (this.ev.skip || 0) + ev.skip; if (ev.wx && !this.ev.wx) this.ev.wx = ev.wx; }
    this.busy = false;
  }
  #world({ g, wx }) {
    const dn = this.dayNight, w = this.weather;
    dn.shared = w.shared = true;
    if (typeof g === 'number' && isFinite(g)) {
      const mine = dn.day * 24 + dn.hour;
      if (Math.abs(g - mine) > 0.01) { dn.day = Math.floor(g / 24); dn.hour = g - dn.day * 24; }
    }
    if (wx && wx !== w.kind) w.set(wx);
  }
  #drawPanel(at) {
    const n = this.remotes.size;
    if (!n) { if (!this.panel.hidden) this.panel.hidden = true; return; }
    const icon = { pie: '🚶', coche: '🚗', avion: '✈️' };
    const rows = [...this.remotes.values()].map(r => ({ r, d: Math.hypot(r.pos.x - at.x, r.pos.z - at.z) })).sort((a, b) => a.d - b.d);
    const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    // pueblo más cercano, entre paréntesis
    const near = (x, z) => { const v = this.region?.villageAt(x, z, Infinity); return v ? ` <i>(${esc(v.short || v.name)})</i>` : ''; };
    const html = `<b>👥 Conectados · ${n + 1}</b><div class="me">🙂 ${esc(this.ranking.name)}${near(at.x, at.z)} <small>tú</small></div>` +
      rows.map(({ r, d }) => `<div>${icon[r.m] || '🚶'} ${esc(r.name)}${near(r.pos.x, r.pos.z)} <small>${d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km'}</small></div>`).join('');
    if (this.panel.innerHTML !== html) this.panel.innerHTML = html;
    if (this.panel.hidden) this.panel.hidden = false;
  }
  #apply(p) {
    let r = this.remotes.get(p.id);
    const look = `${p.m}:${p.k}:${p.c}`;
    if (r && r.look !== look) { this.#drop(p.id, true); r = null; }
    if (!r) {
      const mesh = p.m === 'pie' ? makeCharacter({ shirt: 0x2e9e4f, long: false }) : p.m === 'avion' ? makePlane() : makeVehicle(p.k || 'sedan', p.c || 0x2e9e4f);
      mesh.scale.setScalar(p.m === 'pie' ? this.ps : p.m === 'avion' ? 0.85 : this.cs);
      mesh.traverse(o => { if (o.isMesh) o.castShadow = false; });
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(p.name, 'rgba(20,90,45,0.85)', '#ffffff', 384, 72), depthTest: false, transparent: true, fog: false }));
      label.scale.set(2.6, 0.5, 1); label.renderOrder = 5;
      r = { id: p.id, name: p.name, look, m: p.m, mesh, label, pos: new THREE.Vector3(p.x, p.y, p.z), goal: new THREE.Vector3(), qGoal: new THREE.Quaternion(), v: 0, seenAt: 0 };
      r.mesh.position.copy(r.pos); r.mesh.quaternion.set(...p.q);
      this.scene.add(mesh); this.scene.add(label); this.remotes.set(p.id, r);
      if (!this.seen.has(p.id)) { this.seen.add(p.id); this.toast?.(`👋 ${p.name} está jugando`, 'Lo ves en verde en el mapa'); }
    }
    r.goal.set(p.x, p.y, p.z); r.qGoal.set(...p.q).normalize(); r.v = p.v; r.seenAt = performance.now() / 1000; r.name = p.name;
  }
  #drop(id, swap = false) {
    const r = this.remotes.get(id); if (!r) return;
    this.scene.remove(r.mesh); this.scene.remove(r.label); r.label.material.map?.dispose(); r.label.material.dispose();
    this.remotes.delete(id);
    if (!swap) this.seen.delete(id);
  }
}
