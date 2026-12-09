// Prueba de vuelo: con la avioneta parada en su pista, se ofrece un circuito de aros en el aire alrededor del
// aeródromo. Hay que pasar por todos en orden antes de que se acabe el tiempo y volver a aterrizar en la pista.
import * as THREE from 'three';
import { MARK_LAYER } from './missions.js';
import { act } from './actividad.js';

const R = 11, LIMIT = 300;

export class FlySchool {
  constructor({ scene, ground, toast, pay, sound }) {
    Object.assign(this, { scene, ground, toast, pay, sound });
    this.state = 'idle'; this.rings = []; this.offer = null; this.cool = 0;
    try { this.best = +localStorage.getItem('valde.flybest') || 0; } catch (_) { this.best = 0; }
    this.geo = new THREE.TorusGeometry(R, 0.7, 8, 40);
    this.matNext = new THREE.MeshBasicMaterial({ color: 0xf5c542, fog: false });
    this.matRest = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, fog: false, depthWrite: false });
  }
  get active() { return this.state !== 'idle'; }
  get target() { return this.state === 'rings' ? [this.rings[this.i].c.x, this.rings[this.i].c.z] : this.state === 'land' ? this.land : null; }
  line() {
    if (this.state === 'rings') return `✈️ Aro ${this.i + 1}/${this.rings.length} · <b class="${this.time < 30 ? 'late' : ''}">${Math.ceil(this.time)} s</b>`;
    if (this.state === 'land') return `🛬 Aterriza en la pista · <b class="${this.time < 30 ? 'late' : ''}">${Math.ceil(this.time)} s</b>`;
    return '';
  }
  begin(plane) {
    const f = (plane.fields || [plane.f]).find(q => q.job && Math.hypot(plane.pos.x - q.job.x, plane.pos.z - q.job.z) < 12) || plane.f, mx = f.ax + f.ux * f.L / 2, mz = f.az + f.uz * f.L / 2, side = Math.random() < 0.5 ? 1 : -1;
    // despegue en el sentido de la pista, una vuelta grande por un lado y aproximación final alineada con ella
    const pts = [];
    const ahead = (d, lat, alt) => { const x = mx + f.ux * d + f.nx * lat, z = mz + f.uz * d + f.nz * lat; pts.push([x, z, alt]); };
    const j = () => (Math.random() - 0.5) * 200, L2 = f.L / 2;
    for (const [d, l, alt] of [[L2 + 450, 0, 45], [L2 + 1200, 300, 80], [L2 + 1500, 900, 110], [L2 + 1000, 1500, 130], [0, 1700, 120],
      [-L2 - 1000, 1500, 100], [-L2 - 1500, 900, 80], [-L2 - 1100, 250, 60], [-L2 - 500, 0, 35]]) ahead(d + (l ? j() : 0), side * (l + (l ? j() : 0)), alt + (l ? j() / 10 : 0));
    this.rings = pts.map(([x, z, alt], k) => {
      const c = new THREE.Vector3(x, this.ground(x, z) + alt, z);
      const m = new THREE.Mesh(this.geo, this.matRest); m.position.copy(c); m.layers.set(MARK_LAYER); this.scene.add(m);
      return { c, m };
    });
    for (let k = 0; k < this.rings.length; k++) { // cada aro mira hacia el siguiente (el último, a la pista)
      const a = this.rings[k], b = this.rings[k + 1]?.c || new THREE.Vector3(mx, a.c.y - 30, mz), prev = this.rings[k - 1]?.c || new THREE.Vector3(mx, a.c.y, mz);
      const dir = b.clone().sub(prev).normalize(); a.n = dir; a.m.lookAt(a.c.clone().add(dir));
    }
    this.f = f; this.land = [mx, mz]; this.i = 0; this.time = LIMIT; this.state = 'rings'; this.prev = plane.pos.clone(); this.t0 = performance.now();
    this.#mark();
    this.toast('✈️ Prueba de vuelo', `Despega, pasa por los ${this.rings.length} aros amarillos en orden y vuelve a aterrizar en esta pista`);
  }
  #mark() { this.rings.forEach((r, k) => { r.m.material = k === this.i ? this.matNext : this.matRest; r.m.visible = k >= this.i; r.m.scale.setScalar(1); }); }
  #end() { for (const r of this.rings) this.scene.remove(r.m); this.rings = []; this.state = 'idle'; this.cool = 5; }
  fail(why) { this.toast('✈️ Prueba de vuelo fallida', why); this.sound?.('fail'); this.#end(); }

  update(dt, flying, busy) {
    this.offer = null; if (this.cool > 0) this.cool -= dt;
    if (this.state === 'idle') {
      if (flying && flying.atJob && this.cool <= 0 && !busy) this.offer = { id: 'vuelo', text: '✈️ Prueba de vuelo: aros y aterrizaje', go: () => this.begin(flying) };
      return;
    }
    if (!flying) return this.fail('Te has bajado de la avioneta');
    this.time -= dt; if (this.time <= 0) return this.fail('Se acabó el tiempo');
    const p = flying.pos;
    if (this.state === 'rings') {
      const r = this.rings[this.i], s0 = this.prev.clone().sub(r.c).dot(r.n), s1 = p.clone().sub(r.c).dot(r.n);
      r.m.scale.setScalar(1 + 0.06 * Math.sin(performance.now() / 150));
      if (s0 < 0 && s1 >= 0) {
        const q = this.prev.clone().lerp(p, s0 / (s0 - s1));
        if (q.distanceTo(r.c) < R + 1.5) {
          this.i++; this.sound?.('ok');
          if (this.i >= this.rings.length) { this.state = 'land'; this.toast('🛬 ¡Todos los aros!', 'Ahora aterriza en la pista del aeródromo'); }
          else this.toast(`Aro ${this.i}/${this.rings.length}`, '');
          this.#mark();
        }
      }
    } else if (this.state === 'land' && flying.onGround && Math.abs(flying.speed) < 10) {
      const f = this.f, dx = p.x - f.ax, dz = p.z - f.az, along = dx * f.ux + dz * f.uz, lat = dx * f.nx + dz * f.nz;
      if (along > -20 && along < f.L + 20 && Math.abs(lat) < f.w / 2 + 12) {
        const secs = (performance.now() - this.t0) / 1000, prize = 150 + Math.round(this.time);
        const rec = !this.best || secs < this.best; if (rec) { this.best = secs; try { localStorage.setItem('valde.flybest', String(secs)); } catch (_) {} }
        this.pay(prize); this.sound?.('ok');
        act('escuela', 'la prueba de vuelo en ' + Math.round(secs) + ' s'); this.toast('🏅 ¡Prueba de vuelo superada!', `${Math.round(secs)} s${rec ? ' · ¡récord!' : ` · récord ${Math.round(this.best)} s`} · +${prize} €`);
        this.#end();
      } else this.fail('Has aterrizado fuera de la pista');
    }
    this.prev.copy(p);
  }
}
