// (1.73) Encargos de bombero con la avioneta (pedido de Darío): en el círculo «ENCARGOS» del aeródromo avisan de un
// incendio en el monte o en un campo. Para cargar agua hay que rozar con la avioneta la superficie de un embalse
// (como los hidroaviones apagafuegos); al pasar bajo por encima del fuego la avioneta suelta el agua sola. El fuego
// crece con el tiempo y hacia donde sopla el viento: se cobra al apagarlo entero; si se descontrola o se acaba el
// tiempo, el encargo se pierde.
import * as THREE from 'three';
import { MARK_LAYER, beam } from './missions.js';

const FPS = 4, CAP_H = 1100, FILL_H = 7, CAP = 2500, FILL_S = 6, DROP_S = 2.2, MAX_SPOTS = 46, LOSE = 44, SPREAD_S = 11;
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const inPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const xi = p[i][0], zi = p[i][1], xj = p[j][0], zj = p[j][1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
function radial(stops, size = 64) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2 - 1);
  for (const [k, col] of stops) gr.addColorStop(k, col); g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Bombero {
  constructor({ scene, terrain, outer, villages, villageName, toast, sound, pay, wind, wx }) {
    Object.assign(this, { scene, terrain, outer, villages, villageName, toast, sound, pay, wind, wx });
    this.state = 'idle'; this.offer = null; this.cool = 0; this.next = null; this.tank = 0; this.dropT = 0; this.hintT = 0; this.spots = [];
    try { this.count = +localStorage.getItem('valde.incendios') || 0; } catch (_) { this.count = 0; }
    this.fireTex = radial([[0, '#fffbe0'], [0.25, '#ffd24a'], [0.55, '#ff6a10'], [1, 'rgba(120,20,0,0)']]);
    this.smokeTex = radial([[0, 'rgba(255,255,255,0.9)'], [0.45, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]);
    const g = this.g = new THREE.Group(); g.visible = false; scene.add(g);
    // llamas: 3 por foco; humo: columnas que suben y se van con el viento
    this.flames = []; for (let i = 0; i < MAX_SPOTS * FPS; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.fireTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); /* sin niebla: de noche la niebla azulada las teñía de azul a lo lejos */ s.visible = false; s.userData.t = Math.random(); g.add(s); this.flames.push(s); }
    this.smoke = []; for (let i = 0; i < 60; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.smokeTex, transparent: true, depthWrite: false, color: 0x5a5550 })); s.visible = false; s.userData = { life: 0 }; g.add(s); this.smoke.push(s); }
    // suelo quemado: manchas negras donde ha ardido
    this.burnt = new THREE.InstancedMesh(new THREE.CircleGeometry(9, 14).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x15110e, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), MAX_SPOTS);
    this.burnt.count = 0; this.burnt.frustumCulled = false; g.add(this.burnt);
    this.light = new THREE.PointLight(0xff7a2a, 0, 260, 1.4); this.light.position.set(0, -500, 0); scene.add(this.light); // desde el principio: añadirla luego recompila los shaders
    // agua: las gotas al soltarla y las salpicaduras al cargar
    const N = 500; this.wN = N; this.wi = 0; this.wPos = new Float32Array(N * 3).fill(-1e5); this.wVel = new Float32Array(N * 3); this.wLife = new Float32Array(N);
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.BufferAttribute(this.wPos, 3));
    this.drops = new THREE.Points(wg, new THREE.PointsMaterial({ color: 0xdfeef8, size: 2.2, transparent: true, opacity: 0.6, depthWrite: false }));
    this.drops.frustumCulled = false; this.drops.visible = false; scene.add(this.drops);
    this.fireMark = beam(0xff5a2a, true); this.fireMark.scale.set(3, 4, 3); scene.add(this.fireMark);
    this.waterMark = beam(0x3aa0e2, true); this.waterMark.scale.set(3, 3, 3); scene.add(this.waterMark);
    // (1.87) dónde caería el agua si la sueltas ahora: un aro en el suelo (verde si cae sobre las llamas)
    this.aim = new THREE.Mesh(new THREE.RingGeometry(9, 11.5, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false, depthTest: false, fog: false }));
    this.aim.layers.set(MARK_LAYER); this.aim.visible = false; this.aim.renderOrder = 5; scene.add(this.aim);
    this.falls = []; this.aimOk = false; this.canDrop = false;
    // (1.97) pavesas: chispas que suben con el calor y se las lleva el viento
    const E = this.eN = 400; this.ePos = new Float32Array(E * 3).fill(-1e5); this.eVel = new Float32Array(E * 3); this.eLife = new Float32Array(E); this.ei = 0;
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(this.ePos, 3));
    this.embers = new THREE.Points(eg, new THREE.PointsMaterial({ color: 0xffa040, size: 0.9, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    this.embers.frustumCulled = false; g.add(this.embers);
  }
  // (1.97) el tiempo manda: con calor y seco el fuego corre y se aviva; con lluvia o nieve va más despacio y se apaga antes
  get fierce() {
    const w = this.wx?.() || {}, wet = Math.max(w.rain || 0, (w.snow || 0) * 1.2), hot = THREE.MathUtils.clamp(((w.temp ?? 15) - 15) / 20, -0.4, 0.6);
    return THREE.MathUtils.clamp(1 + hot - wet * 0.65, 0.4, 1.6);
  }
  #weatherNote() { const f = this.fierce; return f > 1.25 ? ' Hace calor y está todo seco: el fuego va a correr mucho, date prisa.' : f < 0.75 ? ' Con la lluvia el fuego avanza más despacio.' : ''; }
  get active() { return this.state !== 'idle'; }
  get burning() { return this.spots.filter(s => s.i > 0.05).length; }
  // en el minimapa: el agua más cercana si el depósito está vacío, si no el fuego
  get cap() { return this.heli ? CAP_H : CAP; }
  get target() { if (this.state !== 'go') return null; return this.tank < this.cap * 0.15 && this.water ? this.water : this.c; }
  get targetColor() { return this.tank < this.cap * 0.15 && this.water ? '#3aa0e2' : '#ff5a2a'; }
  line() {
    if (this.state !== 'go') return '';
    const n = this.burning, pc = Math.round(this.tank / this.cap * 100);
    return `🔥 Incendio en ${this.name} · <b>${n}</b> focos · 💧 ${pc} % · <b class="${this.time < 60 ? 'late' : ''}">${mmss(this.time)}</b>`;
  }
  // agua donde se puede cargar: puntos de los embalses grandes con agua honda alrededor (para entrar rozando)
  #waters() {
    if (this.wpts) return this.wpts;
    const pts = [], T = this.terrain;
    for (const w of this.outer?.ponds || []) {
      if (Math.max(w.x1 - w.x0, w.z1 - w.z0) < 350) continue;
      const deep = (x, z) => inPoly(x, z, w.p) && T.meshGround(x, z) < w.y - 0.6;
      for (let x = w.x0 + 60; x < w.x1; x += 120) for (let z = w.z0 + 60; z < w.z1; z += 120)
        if (deep(x, z) && deep(x + 90, z) && deep(x - 90, z) && deep(x, z + 90) && deep(x, z - 90)) pts.push({ x, z, y: w.y });
    }
    return (this.wpts = pts);
  }
  #nearWater(x, z) { let b = null, bd = Infinity; for (const p of this.#waters()) { const d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; b = p; } } return b ? { p: b, d: bd } : null; }
  #ok(x, z) { // sitio que puede arder: lejos de los pueblos y del agua
    if (this.villages.some(v => Math.hypot(v.c[0] - x, v.c[1] - z) < 420)) return false;
    if (this.outer?.waterAt(x, z) != null) return false;
    if (this.outer?.inside) return this.outer.inside(x, z, 400); const lim = (this.outer?.data?.half || 9000) - 400; return Math.abs(x) < lim && Math.abs(z) < lim;
  }
  #pick(pl) {
    if (!this.#waters().length) return null;
    for (let k = 0; k < 300; k++) {
      const a = Math.random() * Math.PI * 2, d = 1500 + Math.random() * 5000, x = pl.pos.x + Math.cos(a) * d, z = pl.pos.z + Math.sin(a) * d;
      if (!this.#ok(x, z)) continue;
      const w = this.#nearWater(x, z); if (!w || w.d > 2800 || w.d < 500) continue;
      let wet = false; for (let r = 40; r <= 160 && !wet; r += 60) for (let b = 0; b < 6; b++) if (this.outer.waterAt(x + Math.cos(b) * r, z + Math.sin(b) * r) != null) { wet = true; break; }
      if (wet) continue;
      return { x, z, d, w: w.d, monte: Math.random() < 0.6 };
    }
    return null;
  }
  #prize(n) { return Math.round((380 + n.d / 1000 * 60 + n.w / 1000 * 90) / 10) * 10; }
  #addSpot(x, z, i = 0.35) {
    if (this.spots.length >= MAX_SPOTS || !this.#ok(x, z)) return null;
    for (const s of this.spots) if ((s.x - x) ** 2 + (s.z - z) ** 2 < 81) return null;
    const s = { x, z, y: this.terrain.height(x, z), i, k: this.spots.length };
    this.spots.push(s);
    this.burnt.setMatrixAt(this.burnt.count++, new THREE.Matrix4().makeRotationY(Math.random() * 6).setPosition(x, s.y + 0.12, z)); this.burnt.instanceMatrix.needsUpdate = true;
    return s;
  }
  begin(pl, n) {
    this.#clear(); this.heli = !!pl.heli;
    this.tank = 0; this.c = { x: n.x, z: n.z }; this.name = this.villageName(n.x, n.z); this.prize = this.#prize(n); this.state = 'go'; this.spreadT = SPREAD_S;
    const w = this.#nearWater(n.x, n.z); this.water = w ? { x: w.p.x, z: w.p.z } : null;
    this.limit = this.time = Math.round(420 + n.d / 35 + n.w / 9);
    this.peak = 0; this.litros = 0; this.monte = n.monte; // (3.3.64) para el ranking de bomberos: lo grande que llegó a ser y el agua soltada
    for (let k = 0; k < 7; k++) { const a = Math.random() * 6.283, r = k ? 10 + Math.random() * 26 : 0; this.#addSpot(n.x + Math.cos(a) * r, n.z + Math.sin(a) * r, 0.5 + Math.random() * 0.4); }
    this.g.visible = true;
    this.fireMark.position.set(n.x, this.terrain.height(n.x, n.z), n.z); this.fireMark.visible = true;
    if (this.water) { this.waterMark.position.set(this.water.x, w.p.y, this.water.z); this.waterMark.visible = true; }
    if (this.heli) this.toast('🔥 Incendio (helibalde)', `Fuego ${n.monte ? 'en el monte' : 'en un campo'} de ${this.name} (${(n.d / 1000).toFixed(1)} km). Llevas el helibalde colgando: para cargarlo quédate casi quieto a menos de 12 m sobre un embalse (baliza azul, ${(n.w / 1000).toFixed(1)} km del fuego). Luego ponte encima de las llamas y suelta el agua con E (o 💧) cuando el aro se ponga verde. Pagan ${this.prize} €.${this.#weatherNote()}`);
    else this.toast('🔥 Incendio', `Fuego ${n.monte ? 'en el monte' : 'en un campo'} de ${this.name} (${(n.d / 1000).toFixed(1)} km). Carga agua rozando con la avioneta un embalse (baliza azul, ${(n.w / 1000).toFixed(1)} km del fuego): baja suave hasta pasar a menos de 3 m del agua, con las alas rectas, y sigue recto unos segundos. Luego pasa bajo sobre las llamas y suelta el agua con E (o el botón 💧) cuando el aro del suelo se ponga verde. Pagan ${this.prize} €.${this.#weatherNote()}`);
  }
  #clear() { if (this.bucket) this.bucket.visible = this.cable.visible = false; this.eLife?.fill(0); this.ePos?.fill(-1e5); this.aim.visible = false; this.falls = []; this.dropT = 0; for (const f of this.flames) f.visible = false; for (const s of this.smoke) { s.visible = false; s.userData.life = 0; } this.spots = []; this.burnt.count = 0; this.fireMark.visible = this.waterMark.visible = false; this.light.intensity = 0; }
  #end(keep) { this.aim.visible = false; this.dropT = 0; this.canDrop = false; this.state = 'idle'; this.cool = 8; this.next = null; this.fireMark.visible = this.waterMark.visible = false;
    if (keep) { this.fade = 120; for (const s of this.spots) s.i = Math.min(s.i, 0); } else { this.#clear(); this.g.visible = false; } }
  fail(why) { this.toast('🔥 Incendio perdido', why); this.sound?.('fail'); this.onLost?.(); this.#end(false); }
  #emit(x, y, z, vx, vy, vz, life) {
    const i = this.wi = (this.wi + 1) % this.wN, o = i * 3;
    this.wPos[o] = x; this.wPos[o + 1] = y; this.wPos[o + 2] = z; this.wVel[o] = vx; this.wVel[o + 1] = vy; this.wVel[o + 2] = vz; this.wLife[i] = life;
  }
  // la avioneta toca el agua (plane.onWater): llena el depósito
  #scoop(pl, dt) {
    const cap = this.cap;
    if (this.tank >= cap) { if (!this.fullMsg) { this.fullMsg = true; this.toast(this.heli ? '💧 Helibalde lleno' : '💧 Depósito lleno', `${cap} litros. Sube y vuela hasta el humo del incendio`); this.sound?.('ok'); } return; }
    this.fullMsg = false; this.tank = Math.min(cap, this.tank + cap / (this.heli ? FILL_H : FILL_S) * dt);
    if (this.heli) { for (let k = 0; k < Math.ceil(dt * 60); k++) { const a = Math.random() * 6.283, r = 1 + Math.random() * 2; this.#emit(this.bucket.position.x + Math.cos(a) * r, this.bucket.position.y, this.bucket.position.z + Math.sin(a) * r, Math.cos(a) * 3, 1 + Math.random() * 3, Math.sin(a) * 3, 0.8); } return; }
    const fx = Math.sin(pl.heading), fz = Math.cos(pl.heading), rx = fz, rz = -fx;
    for (let k = 0; k < Math.ceil(dt * 120); k++) { const side = (Math.random() * 2 - 1) * 3; this.#emit(pl.pos.x - fx * 2 + rx * side, pl.pos.y - 1, pl.pos.z - fz * 2 + rz * side, fx * pl.speed * 0.3 + rx * side * 2, 2 + Math.random() * 5, fz * pl.speed * 0.3 + rz * side * 2, 1 + Math.random() * 0.6); }
  }
  // (1.87) punto donde cae el agua: la misma cuenta que las gotas (salen a 3/4 de la velocidad, el aire las frena y caen
  // con la gravedad). Antes el efecto se aplicaba mucho más lejos de donde se veía caer el agua
  #impact(pl) {
    if (pl.heli) { // el helibalde suelta el agua casi debajo, 8 m por debajo del aparato
      const b = this.bucket.position, agl = Math.max(2, b.y - this.terrain.height(b.x, b.z)), t = Math.sqrt(2 * agl / 9.8), sp = pl.speed || 0;
      return { x: b.x + Math.sin(pl.heading) * sp * t * 0.6, z: b.z + Math.cos(pl.heading) * sp * t * 0.6, t, agl };
    }
    const agl = Math.max(2, pl.pos.y - this.terrain.height(pl.pos.x, pl.pos.z)), sp = Math.max(0, pl.speed || 0), fx = Math.sin(pl.heading), fz = Math.cos(pl.heading);
    const t = (-3 + Math.sqrt(9 + 19.6 * agl)) / 9.8, d = sp * 0.75 * (1 - Math.exp(-0.8 * t)) / 0.8;
    return { x: pl.pos.x + fx * d, z: pl.pos.z + fz * d, t, agl };
  }
  // soltar (con E, el botón 💧 o A del mando): la compuerta se abre unos 2 s o hasta vaciar; más bajo, más concentrada
  release() {
    if (this.state !== 'go' || this.tank <= 0 || !this.canDrop) return false;
    if (this.dropT > 0) { this.dropT = 0; this.toast('💧 Compuerta cerrada', `Quedan ${Math.round(this.tank)} litros`); return true; }
    this.dropT = DROP_S; this.sound?.('ok'); return true;
  }
  #drop(pl, dt) {
    const I = this.#impact(pl), fx = Math.sin(pl.heading), fz = Math.cos(pl.heading), sp = pl.speed || 30;
    const out = Math.min(this.tank, this.cap / DROP_S * dt); this.tank -= out; this.litros += out;
    const R = (this.heli ? 11 : 16) + I.agl * 0.3, conc = THREE.MathUtils.clamp(1.9 - I.agl / 50, 0.45, 1.6) * (this.heli ? 1.7 : 1); // el helibalde, más concentrado
    this.falls.push({ x: I.x, z: I.z, R, pw: out / CAP * 5 * conc, t: I.t }); // apaga cuando llega al suelo
    if (this.heli) { const b = this.bucket.position; for (let k = 0; k < Math.ceil(dt * 200); k++) this.#emit(b.x + (Math.random() - 0.5) * 1.5, b.y - 0.8, b.z + (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 3 + fx * sp * 0.3, -3 - Math.random() * 3, (Math.random() - 0.5) * 3 + fz * sp * 0.3, I.t + 0.3); return; }
    for (let k = 0; k < Math.ceil(dt * 260); k++) { const side = (Math.random() * 2 - 1) * 2.5; this.#emit(pl.pos.x + fz * side, pl.pos.y - 0.8, pl.pos.z - fx * side, fx * sp * 0.75 + (Math.random() - 0.5) * 3, -2 - Math.random() * 2, fz * sp * 0.75 + (Math.random() - 0.5) * 3, I.t + 0.3); }
  }
  #land(dt) {
    for (let k = this.falls.length - 1; k >= 0; k--) {
      const f = this.falls[k]; if ((f.t -= dt) > 0) continue; this.falls.splice(k, 1);
      for (const s of this.spots) { const d = Math.hypot(s.x - f.x, s.z - f.z); if (d < f.R && s.i > 0) { s.i -= f.pw * (1 - d / f.R * 0.5) * (1.25 - this.fierce * 0.25); if (s.i <= 0.05) { s.i = -1; s.steam = 3; } } }
    }
  }
  update(dt, flying, busy) {
    this.offer = null; if (this.cool > 0) this.cool -= dt;
    const pl = flying || null; // (1.99) también el helicóptero, con el helibalde
    if (pl && !pl.heli) pl.cargo = this.state === 'go' ? this.tank / CAP : 0;
    this.#bucket(pl);
    this.#particles(dt);
    if (this.state === 'idle') {
      if (this.fade > 0) { this.fade -= dt; this.#fire(dt); if (this.fade <= 0) { this.#clear(); this.g.visible = false; } }
      if (pl && pl.atJob && this.cool <= 0 && !busy) {
        if (!this.next || this.next.pl !== pl) { const n = this.#pick(pl); this.next = n ? { pl, n } : null; }
        const n = this.next?.n;
        if (n) this.offer = { id: 'incendio', text: `🔥 Bomberos${pl.heli ? ' (helibalde)' : ''}: apagar un incendio en ${this.villageName(n.x, n.z)} (${(n.d / 1000).toFixed(1)} km): ${this.#prize(n)} €`, go: () => this.begin(pl, n) };
      } else if (!pl) this.next = null;
      return;
    }
    if (!pl || !!pl.heli !== this.heli) return this.fail(this.heli ? 'Te has bajado del helicóptero: los bomberos de tierra se encargan' : 'Te has bajado de la avioneta: los bomberos de tierra se encargan');
    this.time -= dt;
    // el fuego crece: los focos se avivan y saltan a su alrededor, más hacia donde sopla el viento
    const F = this.fierce; this.spreadT -= dt * (0.7 + Math.min(1.5, (this.wind?.()?.speed || 3) / 8)) * F;
    for (const s of this.spots) if (s.i > 0) s.i = Math.min(1, s.i + dt * 0.03 * F - (F < 0.8 ? dt * 0.004 * (0.8 - F) * 10 : 0));
    if (this.spreadT <= 0) {
      this.spreadT = SPREAD_S * (0.7 + Math.random() * 0.6);
      const live = this.spots.filter(s => s.i > 0.5), W = this.wind?.() || { dir: 0, speed: 3 };
      for (let k = 0; k < Math.min(F > 1.25 ? 3 : 2, live.length); k++) {
        const s = live[Math.floor(Math.random() * live.length)], a = Math.random() < 0.6 ? W.dir + (Math.random() - 0.5) * 1.6 : Math.random() * 6.283, r = 12 + Math.random() * 8;
        this.#addSpot(s.x + Math.sin(a) * r, s.z + Math.cos(a) * r);
      }
      // un foco apagado al lado de otro que arde fuerte puede volver a prender
      for (const s of this.spots) if (s.i < 0 && !s.steam && Math.random() < 0.08 * F && this.spots.some(o => o.i > 0.7 && (o.x - s.x) ** 2 + (o.z - s.z) ** 2 < 500)) s.i = 0.2;
    }
    this.#fire(dt);
    const n = this.burning; if (n > this.peak) this.peak = n;
    if (!n) return this.#finish();
    if (n >= LOSE) return this.fail('El fuego se ha descontrolado y han tenido que venir los hidroaviones de Brigadas');
    if (this.time <= 0) return this.fail('Se acabó el tiempo: el fuego ha llegado demasiado lejos');
    this.#land(dt);
    const wet = pl.heli ? this.#heliWater(pl) : pl.onWater;
    this.canDrop = !pl.onGround && !wet && this.tank > 0; this.aimOk = false;
    if (wet && !pl.onGround) { this.dropT = 0; this.#scoop(pl, dt); }
    if (this.canDrop) {
      const I = this.#impact(pl), near = Math.hypot(pl.pos.x - this.c.x, pl.pos.z - this.c.z) < 700;
      this.aimOk = I.agl < 90 && this.spots.some(s => s.i > 0 && (s.x - I.x) ** 2 + (s.z - I.z) ** 2 < 225);
      this.aim.visible = near && I.agl < 150; if (this.aim.visible) { this.aim.position.set(I.x, this.terrain.height(I.x, I.z) + 0.6, I.z); this.aim.material.color.setHex(this.aimOk ? 0x47d16c : 0xffffff); }
      if (this.dropT > 0) { this.dropT -= dt; this.#drop(pl, dt); if (this.tank <= 0) { this.dropT = 0; this.toast('💧 Depósito vacío', `Quedan ${this.burning} focos. Vuelve al embalse a cargar más agua`); } }
      else if (near && I.agl >= 90 && (this.hintT -= dt) <= 0) { this.hintT = 7; this.toast('🔥 Muy alto', `Baja a menos de 90 m para soltar el agua (vas a ${Math.round(I.agl)} m). Cuanto más bajo, más apaga`); }
    } else { this.aim.visible = false; this.dropT = 0; }
  }
  // (1.99) el helibalde carga si está metido en el agua: helicóptero casi quieto y a menos de 12 m sobre el embalse
  #heliWater(h) { const w = this.outer?.waterAt(h.pos.x, h.pos.z); return w != null && h.pos.y - w < 12 && Math.abs(h.speed || 0) < 9 && this.bucket.position.y < w + 1.2; }
  // el helibalde: cable y cubo colgando bajo el helicóptero mientras dura el encargo
  #bucket(pl) {
    if (!this.bucket) {
      const g = this.bucket = new THREE.Group();
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.75, 1.3, 14, 1, true), new THREE.MeshStandardMaterial({ color: 0xd8471e, roughness: 0.7, side: THREE.DoubleSide }));
      const bot = new THREE.Mesh(new THREE.CircleGeometry(0.75, 14).rotateX(Math.PI / 2), cone.material); bot.position.y = -0.65;
      const water = this.bucketWater = new THREE.Mesh(new THREE.CircleGeometry(1.05, 14).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3f7fa8, roughness: 0.2 }));
      g.add(cone, bot, water); this.scene.add(g);
      this.cable = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x222222 })); this.cable.frustumCulled = false; this.scene.add(this.cable);
    }
    const on = this.state === 'go' && this.heli && pl?.heli; this.bucket.visible = this.cable.visible = !!on; if (!on) return;
    const b = this.bucket.position, gy = this.terrain.height(pl.pos.x, pl.pos.z), w = this.outer?.waterAt(pl.pos.x, pl.pos.z), floor = Math.max(gy, w ?? -1e9) + 0.7;
    const tx = pl.pos.x - Math.sin(pl.heading) * (pl.speed || 0) * 0.12, tz = pl.pos.z - Math.cos(pl.heading) * (pl.speed || 0) * 0.12; // se queda un poco atrás con la velocidad
    b.set(tx, Math.max(floor - (w != null ? 1.3 : 0), pl.pos.y - 14), tz);
    const f = this.tank / CAP_H; this.bucketWater.visible = f > 0.03; this.bucketWater.position.y = -0.6 + f * 1.15;
    const p = this.cable.geometry.attributes.position; p.setXYZ(0, pl.pos.x, pl.pos.y, pl.pos.z); p.setXYZ(1, b.x, b.y + 0.65, b.z); p.needsUpdate = true;
  }
  // consejo en pantalla mientras llevas agua cerca del fuego
  hint(touch) {
    if (this.state !== 'go' || !this.canDrop || !this.aim.visible) return '';
    const k = touch ? '💧' : 'E';
    return this.dropT > 0 ? `💧 Soltando agua… (${k} para cerrar)` : this.aimOk ? `💧 ¡AHORA! Pulsa ${k} para soltar el agua` : `💧 Pulsa ${k} cuando el aro del suelo se ponga verde sobre las llamas`;
  }
  #fire(dt) {
    const T = performance.now() / 1000, W = this.wind?.() || { dir: 0, speed: 3 }, wx = Math.sin(W.dir) * Math.min(12, W.speed), wz = Math.cos(W.dir) * Math.min(12, W.speed);
    let fi = 0, sx = 0, sz = 0, sn = 0;
    for (const s of this.spots) {
      if (s.i > 0) { sx += s.x; sz += s.z; sn++; }
      const FZ = this.fierce;
      for (let k = 0; k < FPS; k++) {
        const f = this.flames[fi++]; if (!f) break;
        if (s.i <= 0) { f.visible = false; continue; }
        const u = f.userData; u.t += dt * (1.1 + Math.random() * 0.8); if (u.t >= 1) { u.t %= 1; u.ox = (Math.random() - 0.5) * 10; u.oz = (Math.random() - 0.5) * 10; u.big = Math.random() < 0.25; }
        // lenguas altas que se tuercen con el viento: amarillo abajo, naranja y rojo oscuro arriba
        const tall = (u.big ? 1.6 : 1) * (0.8 + 0.25 * FZ), h = (2.5 + 11 * s.i) * u.t * tall; f.visible = true;
        f.position.set(s.x + (u.ox || 0) + wx * u.t * u.t * 0.35, s.y + 0.6 + h, s.z + (u.oz || 0) + wz * u.t * u.t * 0.35);
        f.scale.set((3.5 + 6 * s.i) * (1 - u.t * 0.5), (5 + 9 * s.i) * (1 - u.t * 0.35) * tall, 1); f.material.opacity = (1 - u.t) * (0.6 + 0.4 * s.i);
        f.material.color.setRGB(1, Math.max(0.12, 0.8 - u.t * 0.75), Math.max(0, 0.38 - u.t * 0.5));
        if (u.big && Math.random() < dt * 6 * s.i) this.#ember(f.position.x, f.position.y, f.position.z, wx, wz);
      }
      if (s.steam > 0) s.steam -= dt;
    }
    for (; fi < this.flames.length; fi++) this.flames[fi].visible = false;
    this.light.intensity = sn ? 4000 * Math.min(1, sn / 10) * (0.8 + 0.2 * Math.sin(T * 13) * Math.sin(T * 7.3)) : 0;
    if (sn) this.light.position.set(sx / sn, this.terrain.height(sx / sn, sz / sn) + 12, sz / sn);
    // humo: sale de los focos que arden (negro-gris) y de los recién apagados (vapor blanco)
    const src = this.spots.filter(s => s.i > 0 || s.steam > 0);
    for (const p of this.smoke) {
      const u = p.userData;
      if (u.life <= 0) {
        if (!src.length || Math.random() > dt * 8) { p.visible = false; continue; }
        const s = src[Math.floor(Math.random() * src.length)]; u.life = u.max = 14 + Math.random() * 10; u.steam = s.i <= 0;
        p.position.set(s.x + (Math.random() - 0.5) * 8, s.y + 4, s.z + (Math.random() - 0.5) * 8); u.vy = 5 + Math.random() * 4; p.visible = true;
      }
      u.life -= dt; const k = 1 - u.life / u.max;
      p.position.x += wx * dt * 0.8; p.position.z += wz * dt * 0.8; p.position.y += u.vy * dt; u.vy *= 1 - dt * 0.04;
      p.scale.setScalar(10 + k * 55); p.material.opacity = Math.min(1, k * 6) * (1 - k) * (u.steam ? 0.5 : 0.75);
      p.material.color.setHex(u.steam ? 0xe8ecef : 0x4a4540);
    }
  }
  #particles(dt) {
    let alive = false;
    for (let i = 0; i < this.wN; i++) if (this.wLife[i] > 0) {
      alive = true; this.wLife[i] -= dt; const o = i * 3;
      this.wVel[o] *= 1 - dt * 0.8; this.wVel[o + 2] *= 1 - dt * 0.8; this.wVel[o + 1] -= dt * 9.8;
      this.wPos[o] += this.wVel[o] * dt; this.wPos[o + 1] += this.wVel[o + 1] * dt; this.wPos[o + 2] += this.wVel[o + 2] * dt;
      if (this.wLife[i] <= 0) this.wPos[o + 1] = -1e5;
    }
    this.drops.visible = alive; if (alive) this.drops.geometry.attributes.position.needsUpdate = true;
    let ea = false;
    for (let i = 0; i < this.eN; i++) if (this.eLife[i] > 0) {
      ea = true; this.eLife[i] -= dt; const o = i * 3;
      this.eVel[o + 1] = Math.max(-1, this.eVel[o + 1] - dt * 1.2);
      this.ePos[o] += this.eVel[o] * dt + Math.sin(this.eLife[i] * 9 + i) * dt * 1.5; this.ePos[o + 1] += this.eVel[o + 1] * dt; this.ePos[o + 2] += this.eVel[o + 2] * dt;
      if (this.eLife[i] <= 0) this.ePos[o + 1] = -1e5;
    }
    this.embers.visible = ea; if (ea) this.embers.geometry.attributes.position.needsUpdate = true;
  }
  #ember(x, y, z, wx, wz) {
    const i = this.ei = (this.ei + 1) % this.eN, o = i * 3;
    this.ePos[o] = x; this.ePos[o + 1] = y; this.ePos[o + 2] = z;
    this.eVel[o] = wx * 0.6 + (Math.random() - 0.5) * 3; this.eVel[o + 1] = 4 + Math.random() * 6; this.eVel[o + 2] = wz * 0.6 + (Math.random() - 0.5) * 3; this.eLife[i] = 2 + Math.random() * 2.5;
  }
  #finish() {
    const bonus = Math.round(this.time / this.limit * this.prize * 0.5 / 10) * 10, total = this.prize + bonus;
    this.pay(total); this.sound?.('ok'); this.count++; try { localStorage.setItem('valde.incendios', String(this.count)); } catch (_) {}
    // (3.3.64) ranking de bomberos: cuánto tardó, cuántos focos llegó a tener a la vez y en total, el agua soltada
    const n = this.onDone?.({ w: this.name, t: Math.round(this.limit - this.time), pk: this.peak, f: this.spots.length, l: Math.round(this.litros), h: this.heli ? 1 : 0, m: this.monte ? 1 : 0 });
    if (n > this.count) this.count = n;
    this.toast('🚒 ¡Incendio apagado!', `${this.name}: +${this.prize} €${bonus ? ` y ${bonus} € por llegar a tiempo` : ''}. Llevas ${this.count} incendios apagados`);
    this.tank = 0; this.#end(true);
  }
}
