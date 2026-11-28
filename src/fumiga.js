// Fumigación con la avioneta (pedido de Darío, 1.47): con la avioneta parada en una pista, un agricultor te encarga
// fumigar su campo. Vuelas hasta él y lo sobrevuelas bajo (menos de 45 m): la avioneta suelta el producto sola y el
// campo se va marcando por donde pasas. Cobras cuando lo tienes cubierto casi entero, más si es rápido.
import * as THREE from 'three';
import { MARK_LAYER, beam } from './missions.js';
import { CULTIVOS } from './campos.js';

const CELL = 6, SWATH = 18, LOW = 45, DONE = 0.7; // (1.88) más ancho, más alto y basta con el 70 %: antes costaba demasiado
const inPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const xi = p[i][0], zi = p[i][1], xj = p[j][0], zj = p[j][1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export class Fumiga {
  constructor({ scene, campos, ground, toast, sound, pay, villageName }) {
    Object.assign(this, { scene, campos, ground, toast, sound, pay, villageName });
    this.state = 'idle'; this.offer = null; this.cool = 0; this.next = null; this.hintT = 0;
    try { this.count = +localStorage.getItem('valde.fumigas') || 0; } catch (_) { this.count = 0; }
    // nube del producto: puntos que caen detrás de las alas
    const N = 400; this.pN = N; this.pi = 0;
    this.pPos = new Float32Array(N * 3).fill(-1e5); this.pVel = new Float32Array(N * 3); this.pLife = new Float32Array(N);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    this.cloud = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xe8f0ea, size: 2.6, transparent: true, opacity: 0.45, depthWrite: false, sizeAttenuation: true }));
    this.cloud.frustumCulled = false; this.cloud.visible = false; scene.add(this.cloud);
  }
  get active() { return this.state !== 'idle'; }
  get target() { return this.state === 'go' ? this.f.c : null; }
  line() {
    if (this.state !== 'go') return '';
    const pc = Math.round(this.done / this.cells.length * 100);
    return `🌾 Fumiga el campo de ${this.f.name} · <b>${pc} %</b> de ${Math.round(DONE * 100)} % · <b class="${this.time < 45 ? 'late' : ''}">${mmss(this.time)}</b>`;
  }
  // un campo sembrado a entre 0,7 y 6 km de la pista
  #pick(plane) {
    const ok = this.campos.list.filter(f => { const s = CULTIVOS[f.crop]; if (!s || f.aero || f.crop === 'rastrojo' || f.a < 6000 || f.a > 140000) return false;
      const d = Math.hypot(f.c[0] - plane.pos.x, f.c[1] - plane.pos.z); return d > 700 && d < 6000; });
    if (!ok.length) return null;
    return ok[Math.floor(Math.random() * ok.length)];
  }
  #prize(f, d) { return Math.round((f.a / 10000 * 55 + 80 + d / 1000 * 25) / 5) * 5; }
  // (1.48) encargo para el dron agrícola: un campo cerca (lo da Agro Valde)
  beginDrone(from) {
    const ok = this.campos.list.filter(f => { const s = CULTIVOS[f.crop]; if (!s || f.aero || f.crop === 'rastrojo' || f.a < 2500 || f.a > 30000) return false;
      const d = Math.hypot(f.c[0] - from.x, f.c[1] - from.z); return d > 150 && d < 2500; });
    if (!ok.length) return false;
    const f = ok[Math.floor(Math.random() * ok.length)];
    this.begin({ pos: from }, f, true); return true;
  }
  begin(plane, f, dron = false) {
    const cells = [];
    for (let x = f.x0 + CELL / 2; x < f.x1; x += CELL) for (let z = f.z0 + CELL / 2; z < f.z1; z += CELL) if (inPoly(x, z, f.p)) cells.push([x, z, 0]);
    if (cells.length < 8) return;
    const d = Math.hypot(f.c[0] - plane.pos.x, f.c[1] - plane.pos.z);
    this.f = f; f.name = f.name || this.villageName(f.c[0], f.c[1]); this.cells = cells; this.done = 0; this.last = null; this.prize = this.#prize(f, d);
    this.dron = dron; if (dron) this.prize = Math.round((f.a / 10000 * 90 + 40) / 5) * 5;
    this.limit = this.time = dron ? Math.round(600 + d / 8 + f.a / 10000 * 120) : Math.round(150 + d / 30 + cells.length * CELL * CELL / 10000 * 40); this.state = 'go';
    // marcas: una pared amarilla por la linde y una baliza alta en medio
    const g = new THREE.Group(), pos = [], idx = [];
    for (let k = 0; k <= f.p.length; k++) {
      const [x, z] = f.p[k % f.p.length], y = this.ground(x, z); pos.push(x, y + 0.3, z, x, y + 7, z);
      if (k) { const a = (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
    const wall = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xf5c542, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false, fog: false })); wall.layers.set(MARK_LAYER); g.add(wall);
    const b = beam(0xf5c542, true); b.position.set(f.c[0], this.ground(f.c[0], f.c[1]), f.c[1]); b.scale.set(3, 3, 3); b.visible = true; g.add(b);
    // lo ya fumigado: cuadros claros sobre el campo
    this.wet = new THREE.InstancedMesh(new THREE.PlaneGeometry(CELL * 1.05, CELL * 1.05).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xd9f2c8, transparent: true, opacity: 0.32, depthWrite: false, fog: false }), cells.length);
    this.wet.count = 0; this.wet.frustumCulled = false; this.wet.layers.set(MARK_LAYER); g.add(this.wet);
    this.marks = g; this.scene.add(g);
    this.toast('🌾 Fumigación', dron ? `${f.name}: ${CULTIVOS[f.crop].name.toLowerCase()}, ${(f.a / 10000).toFixed(1)} ha. Ve hasta la baliza amarilla, saca el dron (B o 🛸) y pásalo sobre el campo a menos de 18 m: fumiga solo. Pagan ${this.prize} €`
      : `${f.name}: ${CULTIVOS[f.crop].name.toLowerCase()}, ${(f.a / 10000).toFixed(1)} ha. Vuela hasta la baliza amarilla y pasa por encima del campo a menos de ${LOW} m: la avioneta fumiga sola. Pagan ${this.prize} €`);
  }
  #end() { if (this.marks) { this.scene.remove(this.marks); this.marks.traverse(o => o.geometry?.dispose?.()); } this.marks = null; this.state = 'idle'; this.cool = 6; this.next = null; }
  fail(why) { this.toast('🌾 Fumigación cancelada', why); this.sound?.('fail'); this.#end(); }
  #spray(pl, dt) {
    const h = pl.heading || 0, w = this.dron ? 2.5 : 5.5, fx = Math.sin(h), fz = Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
    const n = Math.ceil(dt * 160);
    for (let k = 0; k < n; k++) {
      const i = this.pi = (this.pi + 1) % this.pN, side = (Math.random() * 2 - 1) * w;
      this.pPos[i * 3] = pl.pos.x + rx * side - fx * 2; this.pPos[i * 3 + 1] = pl.pos.y - 0.6; this.pPos[i * 3 + 2] = pl.pos.z + rz * side - fz * 2;
      this.pVel[i * 3] = fx * (pl.speed || 0) * 0.35 + (Math.random() - 0.5) * 2; this.pVel[i * 3 + 1] = -3 - Math.random() * 3; this.pVel[i * 3 + 2] = fz * (pl.speed || 0) * 0.35 + (Math.random() - 0.5) * 2;
      this.pLife[i] = 2.2 + Math.random();
    }
  }
  update(dt, flying, busy, drone) {
    this.offer = null; if (this.cool > 0) this.cool -= dt;
    // la nube sigue cayendo aunque se acabe el encargo
    let alive = false;
    for (let i = 0; i < this.pN; i++) if (this.pLife[i] > 0) {
      alive = true; this.pLife[i] -= dt; const o = i * 3;
      this.pVel[o] *= 1 - dt * 1.5; this.pVel[o + 2] *= 1 - dt * 1.5; this.pVel[o + 1] = Math.max(-2.5, this.pVel[o + 1] + dt * 1.2);
      this.pPos[o] += this.pVel[o] * dt; this.pPos[o + 1] += this.pVel[o + 1] * dt; this.pPos[o + 2] += this.pVel[o + 2] * dt;
      if (this.pLife[i] <= 0) this.pPos[o + 1] = -1e5;
    }
    this.cloud.visible = alive; if (alive) this.cloud.geometry.attributes.position.needsUpdate = true;
    if (this.state === 'idle') {
      if (flying && flying.atJob && this.cool <= 0 && !busy) {
        if (!this.next || this.next.pl !== flying) { const f = this.#pick(flying); this.next = f ? { pl: flying, f, name: this.villageName(f.c[0], f.c[1]) } : null; }
        const n = this.next;
        if (n) { const d = Math.hypot(n.f.c[0] - flying.pos.x, n.f.c[1] - flying.pos.z); n.f.name = n.name;
          this.offer = { id: 'fumiga' + n.f.i, text: `🌾 Fumigar ${CULTIVOS[n.f.crop].name.toLowerCase()} en ${n.name} (${(d / 1000).toFixed(1)} km): ${this.#prize(n.f, d)} €`, go: () => this.begin(flying, n.f) }; }
      } else if (!flying) this.next = null;
      return;
    }
    if (!this.dron && !flying) return this.fail('Te has bajado de la avioneta');
    this.time -= dt; if (this.time <= 0) return this.fail('Se acabó el tiempo: el agricultor ha llamado a otro');
    if (this.dron) flying = drone?.active ? drone : null;
    if (this.done / this.cells.length >= DONE) return this.#finish();
    if (!flying) return;
    const p = flying.pos, f = this.f, agl = p.y - this.ground(p.x, p.z), LO = this.dron ? 18 : LOW, SW = this.dron ? 9 : SWATH;
    const near = p.x > f.x0 - 30 && p.x < f.x1 + 30 && p.z > f.z0 - 30 && p.z < f.z1 + 30;
    this.hintT -= dt;
    if (near && !flying.onGround) {
      if (agl < LO && agl > (this.dron ? 0.8 : 1.2)) {
        this.#spray(flying, dt);
        // (1.88) se marca toda la franja entre la posición anterior y la actual, para que con pocos fotogramas por segundo no queden huecos
        const R2 = SW * SW; let got = 0; const q = this.last && Math.hypot(this.last[0] - p.x, this.last[1] - p.z) < 120 ? this.last : [p.x, p.z];
        const sx = p.x - q[0], sz = p.z - q[1], L2 = sx * sx + sz * sz || 1e-9;
        for (const c of this.cells) if (!c[2]) { const t = Math.max(0, Math.min(1, ((c[0] - q[0]) * sx + (c[1] - q[1]) * sz) / L2)), dx = c[0] - q[0] - sx * t, dz = c[1] - q[1] - sz * t; if (dx * dx + dz * dz < R2) { c[2] = 1; got++;
          const m = new THREE.Matrix4().makeTranslation(c[0], this.ground(c[0], c[1]) + 0.5 + Math.random() * 0.1, c[1]); this.wet.setMatrixAt(this.wet.count++, m); } }
        if (got) { this.done += got; this.wet.instanceMatrix.needsUpdate = true; }
        this.last = [p.x, p.z];
      } else { this.last = null; if (agl >= LO && this.hintT <= 0) { this.hintT = 6; this.toast('🌾 Muy alto', `Baja a menos de ${LO} m sobre el campo para fumigar (vas a ${Math.round(agl)} m)`); } }
    } else this.last = null;
    if (this.done / this.cells.length >= DONE) this.#finish();
  }
  #finish() {
    const f = this.f;
    {
      const bonus = Math.round(this.time / this.limit * this.prize * 0.4 / 5) * 5, total = this.prize + bonus;
      this.pay(total); this.sound?.('ok'); this.count++; try { localStorage.setItem('valde.fumigas', String(this.count)); } catch (_) {}
      this.toast('🌾 ¡Campo fumigado!', `${f.name}: +${this.prize} €${bonus ? ` y ${bonus} € por hacerlo rápido` : ''}. Llevas ${this.count} fumigaciones`);
      this.#end();
    }
  }
}
