// (3.2, Darío) Vecinos y tráfico compartidos: dos jugadores cerca ven los mismos peatones y los mismos coches.
// Uno de ellos (el «anfitrión») mueve los vecinos y los coches como siempre y manda cuatro veces por segundo dónde
// está cada uno, junto con su posición en presencia.php; los demás que estén a menos de 500 m dejan de mover los
// suyos y copian los del anfitrión. Si te alejas (más de 700 m) vuelves a mover los tuyos desde donde estaban.
// Anfitrión: el que tiene el juego con más calidad (ordenador > móvil > modo ligero) y, a igualdad, el de id menor:
// así todos eligen al mismo sin hablar entre ellos.
// Si coges uno de esos coches o atropellas a un vecino, se lo dices al anfitrión (tk / hw) y él lo hace en su juego.
import * as THREE from 'three';
import { animateCharacter } from './models.js';

const JOIN = 500, LEAVE = 700, SEND_R = 650, FRESH = 3;
const sid = (id) => String(id || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const ang = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class NpcSync {
  constructor({ online, walkers, cars, scene, terrain, hq, makeWalker, makeCar, resumeCar, hideCar, respawnCar, toast }) {
    Object.assign(this, { online, walkers, cars, scene, terrain, hq, makeWalker, makeCar, resumeCar, hideCar, respawnCar, toast });
    this.host = null; // id del anfitrión cuyos vecinos y coches copias (null: los mueves tú)
    this.extraCars = new Map(); // coches que el anfitrión tiene y tú no (otro modelo, o tienes menos)
    this.tk = []; this.hw = []; this.seq = 0; this.done = new Map();
  }
  get guest() { return !!this.host; }
  get myId() { return sid(this.online.ranking.cred?.id); }
  // ¿r va antes que yo para mover el tráfico?
  #better(r) { const q = r.hq ?? 1; return q !== this.hq ? q > this.hq : r.id < this.myId; }
  #pick(me) {
    let best = null;
    for (const r of this.online.remotes.values()) {
      if (!r.n || performance.now() / 1000 - (r.nAt || 0) > FRESH || !this.#better(r)) continue;
      const d = Math.hypot(r.pos.x - me.x, r.pos.z - me.z);
      if (d > (r.id === this.host ? LEAVE : JOIN)) continue;
      if (!best || (r.hq ?? 1) > (best.hq ?? 1) || ((r.hq ?? 1) === (best.hq ?? 1) && r.id < best.id)) best = r;
    }
    return best;
  }
  // lo que se manda a presencia.php con tu posición
  payload(me, driving) {
    const out = { hq: this.hq };
    const now = performance.now();
    this.tk = this.tk.filter(t => now - t.at < 2500); this.hw = this.hw.filter(t => now - t.at < 2500);
    if (this.tk.length) out.tk = this.tk.map(t => t.id);
    if (this.hw.length) out.hw = this.hw.map(t => t.a);
    if (this.guest) return out;
    // anfitrión: solo si hay alguien cerca que lo pueda usar
    let near = false; for (const r of this.online.remotes.values()) if (Math.hypot(r.pos.x - me.x, r.pos.z - me.z) < LEAVE + 200) { near = true; break; }
    if (!near) return out;
    const f1 = (v) => Math.round(v * 10) / 10, f2 = (v) => Math.round(v * 100) / 100;
    const w = [], c = [];
    for (const k of this.walkers) {
      if (k.extra || k.off || Math.hypot(k.pos.x - me.x, k.pos.z - me.z) > SEND_R) continue;
      w.push([k.i, f1(k.pos.x), f1(k.pos.y), f1(k.pos.z), f2(k.heading), f1(k.speed), f2(k.mesh.rotation.x)]);
    }
    for (const k of this.cars) {
      if (!k.npcId || k === driving || k.driver || k.asleep || k.owned || k.shared || k.burnt || !k.mesh.parent) continue;
      if (!k.ai && k.aiKind !== 'parked' && !k.home) continue;
      if (k.home && !k.ai) continue; // los aparcados del pueblo ya están en el mismo sitio para todos
      if (Math.hypot(k.pos.x - me.x, k.pos.z - me.z) > SEND_R) continue;
      c.push([k.npcId, k.kind, k.color, f1(k.pos.x), f1(k.pos.y), f1(k.pos.z), f2(k.heading), f1(k.speed)]);
    }
    out.n = { w, c };
    return out;
  }
  // has cogido un coche del tráfico del anfitrión: deja de ser suyo
  took(c) { if (!this.guest) return false; const id = c.npcId || c.extraOf; if (id) this.tk.push({ id, at: performance.now() }); return true; }
  update(dt, { me, driving, player, focus }) {
    if (!this.online.on) { if (this.host) this.#leave(); return; }
    const h = this.#pick(me);
    if (h && h.id !== this.host) { const first = !this.host; this.host = h.id; if (first) this.toast?.('👥 Mismo pueblo, mismos vecinos', `Ves la misma gente y los mismos coches que ${h.name}`); }
    else if (!h && this.host) this.#leave();
    if (this.guest) this.#copy(dt, this.online.remotes.get(this.host), driving, player, focus);
    else this.#serve();
  }
  // anfitrión: lo que te dicen los demás (han cogido un coche, han atropellado a alguien)
  #serve() {
    const now = performance.now();
    for (const [k, t] of this.done) if (now - t > 6000) this.done.delete(k);
    for (const r of this.online.remotes.values()) {
      for (const id of r.tk || []) {
        const key = r.id + ':tk:' + id; if (this.done.has(key)) continue; this.done.set(key, now);
        const c = this.cars.find(k => k.npcId === id); if (c && !c.driver) this.respawnCar(c);
      }
      for (const a of r.hw || []) {
        const key = r.id + ':hw:' + a[4]; if (this.done.has(key)) continue; this.done.set(key, now);
        const w = this.walkers.find(k => k.i === a[0] && !k.extra); if (w && !w.fly) w.fling(a[1], a[2], a[3]);
      }
    }
  }
  #copy(dt, H, driving, player, focus) {
    if (!H?.n) return;
    const now = performance.now() / 1000, age = Math.min(0.6, now - H.nAt);
    // vecinos
    const seenW = new Set();
    for (const a of H.n.w || []) {
      const [i, x, y, z, hd, v, rot] = a;
      let w = this.walkers.find(k => k.i === i);
      if (!w) { w = this.makeWalker(i); w.extra = true; }
      seenW.add(w);
      if (!w.puppet) { w.puppet = true; w.off = false; w.pos.set(x, y, z); w.heading = hd; }
      if (w.local) continue; // lo acabas de atropellar tú: cae en tu juego hasta que se levanta
      const moving = Math.abs(rot) < 0.01, gx = moving ? x + Math.sin(hd) * v * age : x, gz = moving ? z + Math.cos(hd) * v * age : z;
      if (Math.hypot(gx - w.pos.x, gz - w.pos.z) > 25) w.pos.set(gx, y, gz);
      const k = Math.min(1, dt * 8);
      w.pos.x += (gx - w.pos.x) * k; w.pos.z += (gz - w.pos.z) * k;
      w.pos.y = moving ? this.terrain.height(w.pos.x, w.pos.z) : w.pos.y + (y - w.pos.y) * k;
      w.heading += ang(hd - w.heading) * k; w.speed = v; w.rotX = (w.rotX ?? 0) + (rot - (w.rotX ?? 0)) * k;
      w.mesh.visible = (w.pos.x - focus.x) ** 2 + (w.pos.z - focus.z) ** 2 < 200 * 200;
      w.mesh.position.copy(w.pos); w.mesh.rotation.set(w.rotX, w.heading, 0, 'YXZ');
      if (w.mesh.visible) animateCharacter(w.mesh, moving ? v / w.scale : 0, dt);
    }
    for (const w of this.walkers) {
      if (seenW.has(w)) {
        // atropello en tu juego: cae ya (sin esperar al anfitrión) y se lo dices para que caiga también en el suyo
        if (driving && !w.local && w.hitBy(driving)) { w.local = true; this.hw.push({ at: performance.now(), a: [w.i, +w.fly.vx.toFixed(1), +w.fly.vz.toFixed(1), +w.fly.vy.toFixed(1), ++this.seq + Math.floor(Math.random() * 1e4) * 100] }); }
        if (w.local) { w.update(dt, [], player, focus); if (!w.fly && !(w.getUp > 0)) { w.local = false; w.rotX = 0; } }
        continue;
      }
      if (w.extra) { this.#dropWalker(w); continue; }
      if (!w.off) { w.puppet = true; w.off = true; w.mesh.visible = false; w.pos.set(1e5, 0, 1e5); }
    }
    // coches
    const seenC = new Set(), mine = new Map();
    for (const c of this.cars) if (c.npcId) mine.set(c.npcId, c);
    for (const a of H.n.c || []) {
      const [id, kind, color, x, y, z, hd, v] = a;
      let c = mine.get(id);
      if (!c || c.kind !== kind || c === driving || c.driver || c.owned || c.shared || (!c.puppet && !c.ai && !c.asleep && c.usedAt)) c = null;
      if (!c) {
        c = this.extraCars.get(id);
        if (c && c.kind !== kind) { this.#dropCar(c); c = null; }
        if (!c) { c = this.makeCar(kind, color); c.extraOf = id; c.puppet = true; c.place(x, z, hd); this.extraCars.set(id, c); }
      } else if (!c.puppet) { c.puppet = true; c.ai = null; c.asleep = false; c.parkedIn = null; c.place(x, z, hd); }
      if (c === driving || c.driver) continue;
      seenC.add(c); c.mesh.visible = true;
      if (c.color !== color && !c.recolorAt) { c.color = color; c.repair(); }
      const gx = x + Math.sin(hd) * v * age, gz = z + Math.cos(hd) * v * age;
      if (Math.hypot(gx - c.pos.x, gz - c.pos.z) > 30) c.place(gx, gz, hd);
      const k = Math.min(1, dt * 8);
      c.pose(c.pos.x + (gx - c.pos.x) * k, y, c.pos.z + (gz - c.pos.z) * k, c.heading + ang(hd - c.heading) * k, v, dt);
    }
    for (const c of [...this.cars]) {
      if (seenC.has(c) || c === driving || c.driver) continue;
      if (c.extraOf) { this.#dropCar(c); continue; }
      if (c.npcId && !c.owned && !c.shared && (c.ai || c.puppet) && !c.puppetOff) { c.puppet = true; c.puppetOff = true; this.hideCar(c); }
    }
  }
  #dropWalker(w) { this.scene.remove(w.mesh); const i = this.walkers.indexOf(w); if (i >= 0) this.walkers.splice(i, 1); }
  #dropCar(c) {
    this.extraCars.delete(c.extraOf);
    if (c.driver) { c.extraOf = null; c.puppet = false; return; } // lo llevas tú: ya es un coche normal
    this.scene.remove(c.mesh); const i = this.cars.indexOf(c); if (i >= 0) this.cars.splice(i, 1);
  }
  // vuelves a mover tú los vecinos y el tráfico, desde donde estaban
  #leave() {
    this.host = null;
    for (const w of [...this.walkers]) {
      if (w.extra) { this.#dropWalker(w); continue; }
      if (!w.puppet) continue;
      w.puppet = false; w.local = false; w.rotX = 0; w.mesh.rotation.set(0, w.heading, 0);
      if (w.off) { w.off = false; w.pos.set(...(() => { const s = w.f.net.randomSpot(), p = w.f.net.roads[s.ri].p[s.i]; return [p[0], 0, p[1]]; })()); }
      w.resume();
    }
    for (const c of [...this.extraCars.values()]) this.#dropCar(c);
    for (const c of this.cars) if (c.puppet) { const off = c.puppetOff; c.puppet = false; c.puppetOff = false; this.resumeCar(c, off); }
  }
  // ¿es un coche que copias de otro? (no lo mueve tu juego)
  static frozen(c) { return !!c.puppet; }
}

// Para el anfitrión: los coches de los demás jugadores, para que sus vecinos se aparten y su tráfico frene ante ellos
export class RemoteBody {
  constructor(r, s) { this.r = r; this.s = s; this.remote = true; this.pos = r.pos; this._e = new THREE.Euler(); }
  get car() { return this.r.m === 'coche'; }
  get speed() { return this.car ? this.r.v || 0 : 0; }
  get heading() { return this._e.setFromQuaternion(this.r.mesh.quaternion, 'YXZ').y; }
  get R() { return 0.95 * this.s; }
  circles() { if (!this.car) return [[this.pos.x, this.pos.z]]; const h = this.heading, fx = Math.sin(h), fz = Math.cos(h); return [-1.4, 0, 1.4].map(o => [this.pos.x + fx * o * this.s, this.pos.z + fz * o * this.s]); }
  pushOut(p, r) {
    if (!this.car) return;
    for (const [cx, cz] of this.circles()) { const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz), R = this.R + r; if (d < R && d > 1e-6) { p.x = cx + dx / d * R; p.z = cz + dz / d * R; } }
  }
}
