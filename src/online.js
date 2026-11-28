// Jugadores conectados: cada 0,25 s se manda la posición propia a presencia.php (junto a ranking.php)
// y se reciben las de los demás, que se ven en el juego como fantasmas (sin chocar) con su nombre encima
// y como puntos verdes en el minimapa y el mapa grande. La hora y el tiempo también vienen del servidor
// y son los mismos para todos: los decide el servidor (el tiempo, al azar); los jugadores no los pueden cambiar.
import * as THREE from 'three';
import { PlaneSound } from './sound.js';
import { makeCharacter, animateCharacter, makeVehicle, textTex } from './models.js';
import { makePlane } from './plane.js';
import { makeHeli } from './heli.js';

const EVERY = 0.25;

export class Online {
  constructor({ scene, ranking, dayNight, weather, region, personScale = 1, carScale = 1, toast }) {
    this.scene = scene; this.ranking = ranking; this.toast = toast; this.dayNight = dayNight; this.weather = weather; this.region = region;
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
  get dots() { const out = []; for (const r of this.remotes.values()) out.push([r.pos.x, r.pos.z, r.name, r.m]); return out; }

  update(dt, me) {
    if (!this.on) return;
    const now = performance.now() / 1000; // reloj real: con pocos fotogramas por segundo el dt va recortado
    if (now >= this.t && !this.busy && this.ranking.name) { this.t = now + (this.fails > 3 ? 15 : EVERY); this.#sync(me); }
    if (now - this.pt > 1) { this.pt = now; this.#drawPanel(me.obj.position); }
    // los demás se mueven suavemente hacia su última posición conocida (con un poco de predicción)
    for (const r of this.remotes.values()) {
      // entre dos avisos sigue con la velocidad que llevaba (como mucho 0,6 s), y la figura va detrás suavemente
      const L = r.last; if (L) r.goal.set(L.x, L.y, L.z).addScaledVector(r.vel, Math.min(0.6, now - L.t));
      const k = Math.min(1, dt * 10);
      r.pos.lerp(r.goal, k); r.mesh.position.copy(r.pos);
      r.mesh.quaternion.slerp(r.qGoal, k);
      if (r.m === 'pie') animateCharacter(r.mesh, r.v / this.ps, dt, false);
      else if (r.m === 'heli') { const u = r.mesh.userData; u.rotor.visible = false; u.tail.visible = false; u.disc.material.opacity = 0.18; u.tdisc.material.opacity = 0.25; } // en el aire o en tierra, con el rotor girando
      r.label.position.set(r.pos.x, r.pos.y + (r.m === 'pie' ? 2.1 : r.m === 'avion' || r.m === 'heli' ? 5 : 2.6), r.pos.z);
      if (r.say) { r.say.position.copy(r.label.position).y += 0.75; if (now > r.sayUntil) this.#unsay(r); }
      if (now - r.seenAt > 25) this.#drop(r.id);
    }
    this.#planes();
  }
  // las avionetas de los demás se oyen al pasar cerca (las dos más cercanas)
  #planes() {
    const L = this.lis, E = this.engine; if (!L || !E?.ctx) return;
    const near = [...this.remotes.values()].filter(r => r.m === 'avion')
      .map(r => ({ r, d: Math.hypot(r.pos.x - L.x, r.pos.y - (L.y ?? r.pos.y), r.pos.z - L.z) })).filter(a => a.d < 2500).sort((a, b) => a.d - b.d).slice(0, 2);
    this.psnd ||= [new PlaneSound(E, true), new PlaneSound(E, true)];
    this.psnd.forEach((snd, i) => {
      const a = near[i];
      if (!a) { if (snd.ctx) snd.update(false, 0, 0); return; }
      const { r, d } = a, dx = r.pos.x - L.x, dz = r.pos.z - L.z, h = Math.hypot(dx, dz) || 1;
      const sp = r.v || 0, throttle = Math.min(1, 0.25 + sp / 60);
      snd.update(true, throttle, sp); snd.place(d, Math.max(-0.9, Math.min(0.9, (dx * -L.fz + dz * L.fx) / h)));
    });
  }
  async #sync(me) {
    this.busy = true;
    const o = me.obj, q = o.quaternion;
    const body = { ...this.ranking.cred, name: this.ranking.name, x: +o.position.x.toFixed(2), y: +o.position.y.toFixed(2), z: +o.position.z.toFixed(2),
      q: [q.x, q.y, q.z, q.w].map(v => +v.toFixed(3)), v: +Math.abs(me.speed || 0).toFixed(1), m: me.mode, k: me.kind || '', c: me.color || 0 };
    const askLast = this.wantLast || !this.lastAt || performance.now() - this.lastAt > 20000; if (askLast) { body.last = 1; this.wantLast = false; }
    try {
      const r = await fetch(this.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(r.status);
      const { players = [], world, last } = await r.json(); this.fails = 0;
      if (Array.isArray(last)) { this.last = last; this.lastAt = performance.now(); this.onLast?.(); }
      if (world) this.#world(world);
      const ids = new Set();
      for (const p of players) { if (p.age > 12) continue; ids.add(p.id); this.#apply(p); }
      for (const id of [...this.remotes.keys()]) if (!ids.has(id)) this.#drop(id);
    } catch (_) { this.fails++; }
    this.busy = false;
  }
  // los últimos que han jugado (ya desconectados): [[nombre, 'hace 5 horas']]
  get lastList() {
    const extra = this.lastAt ? (performance.now() - this.lastAt) / 1000 : 0;
    const ago = (s) => s < 90 ? 'hace un momento' : s < 3600 ? `hace ${Math.round(s / 60)} min` : s < 86400 ? (s < 5400 ? 'hace 1 hora' : `hace ${Math.round(s / 3600)} horas`) : (s < 129600 ? 'hace 1 día' : `hace ${Math.round(s / 86400)} días`);
    return (this.last || []).map(p => [p.name, ago(p.ago + extra)]);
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
    const icon = { pie: '🚶', coche: '🚗', avion: '✈️', heli: '🚁' };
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
      const mesh = p.m === 'pie' ? makeCharacter({ shirt: 0x2e9e4f, long: false }) : p.m === 'avion' ? makePlane() : p.m === 'heli' ? makeHeli() : makeVehicle(p.k || 'sedan', p.c || 0x2e9e4f);
      mesh.scale.setScalar(p.m === 'pie' ? this.ps : p.m === 'avion' || p.m === 'heli' ? 0.85 : this.cs);
      mesh.traverse(o => { if (o.isMesh) o.castShadow = false; });
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex(p.name, 'rgba(20,90,45,0.85)', '#ffffff', 384, 72), depthTest: false, transparent: true, fog: false }));
      label.scale.set(2.6, 0.5, 1); label.renderOrder = 5;
      r = { id: p.id, name: p.name, look, m: p.m, mesh, label, pos: new THREE.Vector3(p.x, p.y, p.z), goal: new THREE.Vector3(p.x, p.y, p.z), vel: new THREE.Vector3(), last: null, qGoal: new THREE.Quaternion(), v: 0, seenAt: 0 };
      r.mesh.position.copy(r.pos); r.mesh.quaternion.set(...p.q);
      this.scene.add(mesh); this.scene.add(label); this.remotes.set(p.id, r);
      if (!this.seen.has(p.id)) { this.seen.add(p.id); this.toast?.(`👋 ${p.name} está jugando`, 'Lo ves en verde en el mapa'); }
    }
    const now = performance.now() / 1000, L = r.last, t = now - (p.age || 0); // cuándo mandó el otro esa posición
    r.seenAt = now; r.name = p.name;
    if (L && Math.abs(t - L.t) < 0.08) return; // el mismo aviso otra vez: sigue con lo que tenía
    // velocidad con los dos últimos avisos; un salto grande (teletransporte, cambio de pueblo) se pone de golpe
    const T = L ? t - L.t : 0;
    if (L && T > 0.05 && T < 2) { r.vel.set((p.x - L.x) / T, (p.y - L.y) / T, (p.z - L.z) / T); if (r.vel.length() > 120) r.vel.set(0, 0, 0); }
    else r.vel.set(0, 0, 0);
    if (Math.hypot(p.x - r.pos.x, p.z - r.pos.z) > 80) { r.pos.set(p.x, p.y, p.z); r.vel.set(0, 0, 0); }
    r.last = { x: p.x, y: p.y, z: p.z, t };
    r.qGoal.set(...p.q).normalize(); r.v = p.v; r.seenAt = now; r.name = p.name;
  }
  // (1.94) bocadillo con lo que ha escrito en el chat, encima de su nombre durante unos segundos
  bubble(id, text) {
    const r = this.remotes.get(id); if (!r) return;
    this.#unsay(r);
    const t = String(text).length > 46 ? String(text).slice(0, 45) + '…' : String(text);
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex('💬 ' + t, 'rgba(255,255,255,0.92)', '#111111', 768, 72), depthTest: false, transparent: true, fog: false }));
    m.scale.set(5.2, 0.5, 1); m.renderOrder = 6; m.position.copy(r.label.position).y += 0.75;
    this.scene.add(m); r.say = m; r.sayUntil = performance.now() / 1000 + 4 + Math.min(6, t.length / 8);
  }
  #unsay(r) { if (!r.say) return; this.scene.remove(r.say); r.say.material.map?.dispose(); r.say.material.dispose(); r.say = null; }
  #drop(id, swap = false) {
    const r = this.remotes.get(id); if (!r) return;
    this.#unsay(r);
    this.scene.remove(r.mesh); this.scene.remove(r.label); r.label.material.map?.dispose(); r.label.material.dispose();
    this.remotes.delete(id);
    if (!swap) this.seen.delete(id);
  }
}
