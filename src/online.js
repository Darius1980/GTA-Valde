// Jugadores conectados: cada 0,25 s se manda la posición propia a presencia.php (junto a ranking.php)
// y se reciben las de los demás, que se ven en el juego como fantasmas (sin chocar) con su nombre encima
// y como puntos verdes en el minimapa y el mapa grande. La hora y el tiempo también vienen del servidor
// y son los mismos para todos: los decide el servidor (el tiempo, al azar); los jugadores no los pueden cambiar.
import * as THREE from 'three';
import { PlaneSound } from './sound.js';
import { makeCharacter, animateCharacter, makeVehicle, textTex } from './models.js';
import { decode } from './ropa.js';
import { makePlane } from './plane.js';
import { makeHeli } from './heli.js';
import { Drone } from './drone.js';

// (3.2.45, Darío: «va a saltos», carreras) cada 0,15 s si hay alguien a menos de 2 km (0,3 s si no), y los demás se ven
// con un poco de retraso (DELAY) entre dos posiciones que ya han llegado: así siempre hay hacia dónde ir y no da tirones.
// Cada 10 ms no se puede: cada aviso es una petición web a presencia.php (50-150 ms de ida y vuelta en el móvil) y el
// servidor (PHP, sin WebSocket) tendría que atender 100 por segundo por jugador. Los juegos de carreras online mandan
// 10-30 posiciones por segundo e interpolan, que es lo que se hace aquí
const EVERY_NEAR = 0.15, EVERY_FAR = 0.3, DELAY = 0.3;

export class Online {
  constructor({ scene, ranking, dayNight, weather, region, personScale = 1, carScale = 1, toast }) {
    this.scene = scene; this.ranking = ranking; this.toast = toast; this.dayNight = dayNight; this.weather = weather; this.region = region;
    this.ps = personScale; this.cs = carScale;
    this.url = ranking.srv ? ranking.srv.replace(/ranking\.php$/, 'presencia.php') : null;
    this.remotes = new Map(); this.t = 0; this.busy = false; this.fails = 0; this.seen = new Set();
    this._q = new THREE.Quaternion();
    // panel a la izquierda con quién está jugando ahora
    this.panel = document.createElement('div'); this.panel.id = 'online'; this.panel.hidden = true; document.body.appendChild(this.panel); this.pt = 0;
    // (3.3.8, Darío) plegado: solo «👥 N»; se despliega un rato cuando alguien entra o sale, o al tocarlo
    this.panel.className = 'mini'; this.unfold = 0; this.who = '';
    const flip = (e) => { e.preventDefault(); e.stopPropagation(); this.unfold = this.panel.classList.contains('mini') ? 30 : 0; this.panel.classList.toggle('mini', !this.unfold); };
    this.panel.addEventListener('click', flip); this.panel.addEventListener('touchstart', flip, { passive: false });
    if (this.url) addEventListener('pagehide', () => { try { navigator.sendBeacon?.(this.url, JSON.stringify({ ...ranking.cred, bye: 1 })); } catch (_) {} });
  }
  get on() { return !!this.url && !!this.ranking.cred; }
  srvNow() { return Date.now() / 1000 + (this.srvOff || 0); }
  get myId() { return String(this.ranking.cred?.id || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  // (3.2) coche de otro jugador al que te puedes subir de copiloto: parado o casi, a menos de 4,5 m y con sitio
  // (3.2.46, Darío) también su avioneta (1 asiento al lado) o su helicóptero (3), parados en tierra
  rideOffer(at, ground) {
    let best = null, bd = 4.5;
    for (const r of this.remotes.values()) {
      const air = r.m === 'avion' || r.m === 'heli';
      if (!air && (r.m !== 'coche' || /^(moto|tractor)$/.test(r.k || ''))) continue;
      if (r.v > (air ? 3 : 4) || air && ground && r.pos.y - ground(r.pos.x, r.pos.z) > 2.5) continue;
      const d = Math.hypot(r.pos.x - at.x, r.pos.z - at.z) - (r.m === 'avion' ? 4 : r.m === 'heli' ? 3 : 1); if (d >= bd) continue;
      const seats = r.m === 'avion' ? 1 : r.m === 'heli' ? 3 : r.k === 'sport' ? 1 : 4, used = [...this.remotes.values()].filter(o => o.m === 'pasajero' && o.k === r.id).length;
      if (used < seats) { best = r; bd = d; }
    }
    return best;
  }
  get count() { return this.remotes.size; }
  // lista para los mapas: [x, z, nombre]
  get dots() { const out = []; for (const r of this.remotes.values()) out.push([r.pos.x, r.pos.z, r.name, r.m]); return out; }

  update(dt, me) {
    if (!this.on) return;
    const now = performance.now() / 1000; // reloj real: con pocos fotogramas por segundo el dt va recortado
    if (now >= this.t && !this.busy && this.ranking.name) { this.t = now + (this.fails > 3 ? 15 : this.near ? EVERY_NEAR : EVERY_FAR); this.#sync(me); }
    { const P = me.obj.position; this.near = [...this.remotes.values()].some(r => Math.hypot(r.pos.x - P.x, r.pos.z - P.z) < 2000); }
    if (now - this.pt > 1) { this.pt = now; this.#drawPanel(me.obj.position); }
    // los demás se mueven suavemente hacia su última posición conocida (con un poco de predicción)
    for (const r of this.remotes.values()) {
      // (3.2.45) se dibuja donde estaba hace DELAY s, entre las dos posiciones recibidas que lo rodean (curva con sus
      // velocidades); si aún no hay la siguiente, sigue con su velocidad como mucho 0,5 s
      this.#interp(r, now - DELAY);
      const k = Math.min(1, dt * 14);
      r.pos.lerp(r.goal, k); r.mesh.position.copy(r.pos);
      r.mesh.quaternion.slerp(r.qGoal, k);
      this.#drone(r, dt);
      if (r.m === 'pie' || r.m === 'pasajero') animateCharacter(r.mesh, r.v / this.ps, dt, false);
      else if (r.m === 'heli') { const u = r.mesh.userData; u.rotor.visible = false; u.tail.visible = false; u.disc.material.opacity = 0.18; u.tdisc.material.opacity = 0.25; } // en el aire o en tierra, con el rotor girando
      r.label.position.set(r.pos.x, r.pos.y + (r.m === 'pie' ? 2.1 : r.m === 'avion' || r.m === 'heli' ? 5 : 2.6), r.pos.z);
      if (r.m === 'pasajero') { // (3.2) va dentro del coche de otro (o del tuyo): su nombre encima del coche, debajo del conductor
        const dr = r.k === this.myId ? me.obj : this.remotes.get(r.k)?.mesh;
        r.mesh.visible = false;
        if (dr) { const seat = [...this.remotes.values()].filter(o => o.m === 'pasajero' && o.k === r.k && o.id < r.id).length; r.pos.copy(dr.position); r.label.position.set(dr.position.x, dr.position.y + 2.05 - seat * 0.55 + (r.k === this.myId ? 0.55 : 0), dr.position.z); }
      }
      if (r.say) { r.say.position.copy(r.label.position).y += 0.75; if (now > r.sayUntil) this.#unsay(r); }
      if (now - r.seenAt > 25) this.#drop(r.id);
    }
    this.#planes();
  }
  #interp(r, rt) {
    const S = r.snaps; if (!S?.length) return;
    let i = S.length - 1; while (i > 0 && S[i - 1].t > rt) i--;
    const b = S[i], a = S[i - 1];
    if (!a || rt >= b.t) { const e = Math.min(0.5, Math.max(0, rt - b.t)); r.goal.set(b.x + b.vx * e, b.y + b.vy * e, b.z + b.vz * e); r.qGoal.copy(b.q); return; }
    if (rt <= a.t) { r.goal.set(a.x, a.y, a.z); r.qGoal.copy(a.q); return; }
    const T = b.t - a.t, u = (rt - a.t) / T, u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    const H = (p0, v0, p1, v1) => h00 * p0 + h10 * T * v0 + h01 * p1 + h11 * T * v1; // Hermite: pasa por las dos posiciones con su velocidad
    r.goal.set(H(a.x, a.vx, b.x, b.vx), H(a.y, a.vy, b.y, b.vy), H(a.z, a.vz, b.z, b.vz));
    r.qGoal.slerpQuaternions(a.q, b.q, u);
  }
  // (3.2.45, Darío) el dron de otro jugador, volando donde él lo lleva
  #drone(r, dt) {
    const d = r.dr;
    if (!d) { if (r.drone) r.drone.mesh.visible = false; if (r.dlabel) r.dlabel.visible = false; return; }
    if (!r.drone) { r.drone = new Drone({ scene: this.scene }); r.drone.mesh.scale.setScalar(1.6); r.dpos = new THREE.Vector3(d[0], d[1], d[2]);
      r.dlabel = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTex('🛸 ' + r.name, 'rgba(20,90,45,0.85)', '#ffffff', 384, 72), depthTest: false, transparent: true, fog: false })); r.dlabel.scale.set(2.2, 0.42, 1); r.dlabel.renderOrder = 5; this.scene.add(r.dlabel); }
    const D = r.drone; if (D.xl !== !!d[4]) D.setXL(!!d[4]);
    r.dpos.lerp(new THREE.Vector3(d[0], d[1], d[2]), Math.min(1, dt * 6)); D.mesh.position.copy(r.dpos); D.mesh.rotation.y = d[3]; D.mesh.visible = true;
    for (const ro of D.rotors) ro.rotation.y += dt * 60;
    r.dlabel.visible = true; r.dlabel.position.set(r.dpos.x, r.dpos.y + 1.1, r.dpos.z);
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
      q: [q.x, q.y, q.z, q.w].map(v => +v.toFixed(3)), v: +Math.abs(me.speed || 0).toFixed(1), m: me.mode, k: me.kind || '', c: me.color || 0, ...(this.extra?.() || {}) };
    const askLast = this.wantLast || !this.lastAt || performance.now() - this.lastAt > 20000; if (askLast) { body.last = 1; this.wantLast = false; }
    try {
      const r = await fetch(this.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (!r.ok) throw new Error(r.status);
      const { players = [], world, last, now } = await r.json(); this.fails = 0;
      if (typeof now === 'number') { const off = now - Date.now() / 1000; this.srvOff = this.srvOff == null ? off : Math.abs(off - this.srvOff) > 1 ? off : this.srvOff * 0.8 + off * 0.2; } // (3.3.28) reloj común para las salidas de las carreras entre jugadores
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
    const icon = { pie: '🚶', coche: '🚗', avion: '✈️', heli: '🚁', pasajero: '🚗' };
    const rows = [...this.remotes.values()].map(r => ({ r, d: Math.hypot(r.pos.x - at.x, r.pos.z - at.z) })).sort((a, b) => a.d - b.d);
    const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    // pueblo más cercano, entre paréntesis
    const near = (x, z) => { const v = this.region?.villageAt(x, z, Infinity); return v ? ` <i>(${esc(v.short || v.name)})</i>` : ''; };
    const html = `<b>👥 <span>Conectados · </span>${n + 1}</b><div class="me">🙂 ${esc(this.ranking.name)}${near(at.x, at.z)} <small>tú</small></div>` +
      rows.map(({ r, d }) => `<div>${icon[r.m] || '🚶'} ${esc(r.name)}${r.m === 'pasajero' ? ` <i>(${r.k === this.myId ? 'contigo' : 'con ' + esc(this.remotes.get(r.k)?.name || '…')})</i>` : near(r.pos.x, r.pos.z)} <small>${d < 1000 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km'}</small></div>`).join('');
    if (this.panel.innerHTML !== html) this.panel.innerHTML = html;
    if (this.panel.hidden) this.panel.hidden = false;
    const who = [...this.remotes.values()].map(r => r.name).sort().join('|'), now = performance.now() / 1000;
    if (who !== this.who) { this.who = who; this.unfold = 8; this.t0 = now; this.panel.classList.remove('mini'); }
    if (this.unfold && now - (this.t0 ??= now) > this.unfold) { this.unfold = 0; this.panel.classList.add('mini'); }
    if (!this.unfold) this.t0 = now;
  }
  #apply(p) {
    let r = this.remotes.get(p.id);
    const look = `${p.m}:${p.k}:${p.c}`;
    if (r && r.look !== look) { this.#drop(p.id, true); r = null; }
    if (!r) {
      const mesh = p.m === 'pie' || p.m === 'pasajero' ? makeCharacter(p.m === 'pie' && decode(p.k) ? { look: decode(p.k) } : { shirt: 0x2e9e4f, long: false }) /* (3.2.51) su aspecto */ : p.m === 'avion' ? makePlane() : p.m === 'heli' ? makeHeli() : makeVehicle(p.k || 'sedan', p.c || 0x2e9e4f);
      mesh.scale.setScalar(p.m === 'pie' || p.m === 'pasajero' ? this.ps : p.m === 'avion' || p.m === 'heli' ? 0.85 : this.cs);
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
    // (3.2) vecinos y tráfico que mueve él (npcsync.js), coches que ha cogido, atropellos, y con quién va de copiloto
    r.hq = p.hq ?? 1; r.tk = p.tk; r.hw = p.hw; r.n = p.n || null; if (p.n) r.nAt = t;
    const rideK = p.m === 'pasajero' ? p.k : null;
    if (rideK !== r.rideK) { if (rideK === this.myId) this.toast?.(`🧑‍✈️ ${p.name} se ha subido contigo`, 'Va de copiloto'); else if (r.rideK === this.myId && r.rideK) this.toast?.(`🚪 ${p.name} se ha bajado`, 'Ya no va de copiloto contigo'); r.rideK = rideK; }
    r.k = p.k; r.dr = Array.isArray(p.dr) ? p.dr : null; r.cr = p.cr && typeof p.cr === 'object' ? p.cr : null; // (3.3.28) carrera o sala de espera en un centro de competición
    if (L && Math.abs(t - L.t) < 0.04) return; // el mismo aviso otra vez: sigue con lo que tenía
    // velocidad con los dos últimos avisos; un salto grande (teletransporte, cambio de pueblo) se pone de golpe
    const T = L ? t - L.t : 0;
    if (L && T > 0.05 && T < 2) { r.vel.set((p.x - L.x) / T, (p.y - L.y) / T, (p.z - L.z) / T); if (r.vel.length() > 120) r.vel.set(0, 0, 0); }
    else r.vel.set(0, 0, 0);
    if (Math.hypot(p.x - r.pos.x, p.z - r.pos.z) > 80) { r.pos.set(p.x, p.y, p.z); r.vel.set(0, 0, 0); }
    r.last = { x: p.x, y: p.y, z: p.z, t };
    r.v = p.v; r.seenAt = now; r.name = p.name;
    // (3.2.45) la lista de posiciones recibidas, con su hora y su velocidad, para dibujarlo entre ellas
    r.snaps ||= []; if (r.vel.lengthSq() === 0 && L && Math.hypot(p.x - L.x, p.z - L.z) > 80) r.snaps.length = 0;
    const qn = new THREE.Quaternion(...p.q).normalize(), S = r.snaps, pv = S[S.length - 1];
    if (pv && t <= pv.t) return;
    S.push({ t, x: p.x, y: p.y, z: p.z, vx: r.vel.x, vy: r.vel.y, vz: r.vel.z, q: qn }); if (S.length > 12) S.shift();
    if (S.length === 1) { r.qGoal.copy(qn); r.goal.set(p.x, p.y, p.z); }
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
    if (r.drone) { this.scene.remove(r.drone.mesh); this.scene.remove(r.dlabel); r.dlabel.material.map?.dispose(); r.dlabel.material.dispose(); }
    this.remotes.delete(id);
    if (!swap) this.seen.delete(id);
  }
}
