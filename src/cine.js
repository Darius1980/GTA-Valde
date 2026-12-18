// (3.3.38, Darío: «cuando vamos en tren, una vista cinemática: que la cámara vaya haciendo planos, se mueva alrededor
// del tren, con acercamientos y alejamientos, algo bonito») Cámara de cine para el viaje en tren (regional y AVE), en
// tercera persona. Va cambiando de plano cada pocos segundos, con un fundido suave de posición y mirada entre uno y otro:
// giro alrededor del coche, travelling lateral a ras de vía, cámara fija junto a la vía que ve pasar el tren, plano
// aéreo que se aleja, plano de frente al morro y plano desde la cola. Si el jugador mueve la cámara, se para un rato.
import * as THREE from 'three';

const SHOTS = ['orbita', 'lateral', 'fija', 'aereo', 'frente', 'cola', 'orbita', 'fija', 'aereo', 'lateral'];
const LEN = { orbita: 11, lateral: 9, fija: 9, aereo: 10, frente: 7, cola: 8 };
const _p = new THREE.Vector3(), _l = new THREE.Vector3();
let on = true; try { on = localStorage.getItem('valde.cine') !== '0'; } catch (_) {}

export class Cine {
  constructor() { this.t = 0; this.i = 0; this.shotT = 0; this.pos = null; this.look = new THREE.Vector3(); this.from = null; this.blend = 1; this.idle = 0; this.last = null; }
  get on() { return on; }
  toggle() { on = !on; try { localStorage.setItem('valde.cine', on ? '1' : '0'); } catch (_) {} this.reset(); return on; }
  reset() { this.pos = null; this.shotT = 0; this.fixed = null; }
  // devuelve false si no toca (apagada o el jugador está moviendo la cámara): entonces la cámara normal
  apply(camera, camState, terrain, cars, speed, dt = null) {
    if (dt === null) { const now = performance.now(); dt = this.at ? Math.min(0.1, (now - this.at) / 1000) : 0; this.at = now; }
    if (!on || !cars?.length) return false;
    const key = camState.yaw.toFixed(4) + camState.pitch.toFixed(4);
    if (this.last !== null && key !== this.last) this.idle = 6; // lo ha movido el jugador
    this.last = key;
    if (this.idle > 0) { this.idle -= dt; this.reset(); return false; }
    const head = cars[0], tail = cars[cars.length - 1], fx = head.position.x - tail.position.x, fz = head.position.z - tail.position.z, fl = Math.hypot(fx, fz) || 1, f = [fx / fl, fz / fl], sd = [f[1], -f[0]], h = Math.atan2(f[0], f[1]); // hacia delante: de la cola a la cabeza
    const mid = cars[cars.length >> 1].position, hp = head.position, n = SHOTS[this.i % SHOTS.length];
    this.t += dt; this.shotT += dt;
    if (this.shotT > LEN[n]) { this.i++; this.shotT = 0; this.fixed = null; if (this.pos) { this.from = { p: this.pos.clone(), l: this.look.clone() }; this.blend = 0; } return this.apply(camera, camState, terrain, cars, speed, 0); }
    const u = this.shotT / LEN[n], side = (this.i & 1) ? 1 : -1, v = Math.max(5, speed);
    if (n === 'orbita') { // gira alrededor del coche del medio, acercándose y alejándose
      const a = h + side * (0.6 + u * 2.4), d = 16 + 14 * Math.sin(u * Math.PI);
      _p.set(mid.x + Math.sin(a) * d, mid.y + 4 + 5 * Math.sin(u * Math.PI), mid.z + Math.cos(a) * d); _l.set(mid.x, mid.y + 2, mid.z);
    } else if (n === 'lateral') { // travelling a ras de vía, a la par de la cabeza, que se va quedando atrás
      const back = -10 + u * 40, off = 11;
      _p.set(hp.x - f[0] * back + sd[0] * off * side, hp.y + 3, hp.z - f[1] * back + sd[1] * off * side); _l.set(hp.x - f[0] * (back + 12), hp.y + 2, hp.z - f[1] * (back + 12));
    } else if (n === 'fija') { // cámara quieta junto a la vía, por delante: ve venir el tren y pasar
      if (!this.fixed) { const ahead = Math.min(700, v * LEN.fija * 0.45 + 40); this.fixed = new THREE.Vector3(hp.x + f[0] * ahead + sd[0] * 14 * side, 0, hp.z + f[1] * ahead + sd[1] * 14 * side); this.fixed.y = Math.max(hp.y, terrain.height(this.fixed.x, this.fixed.z)) + 2.2; }
      _p.copy(this.fixed); _l.set(hp.x, hp.y + 2, hp.z);
      if (_p.distanceTo(tail.position) > 120 && this.shotT > 2 && (tail.position.x - _p.x) * f[0] + (tail.position.z - _p.z) * f[1] > 0) this.shotT = LEN.fija; // ya ha pasado y se aleja: siguiente plano
    } else if (n === 'aereo') { // desde arriba y detrás, alejándose poco a poco
      const d = 30 + 70 * u, up = 18 + 40 * u;
      _p.set(mid.x - f[0] * d + sd[0] * 20 * side, mid.y + up, mid.z - f[1] * d + sd[1] * 20 * side); _l.set(mid.x + f[0] * 20, mid.y, mid.z + f[1] * 20);
    } else if (n === 'frente') { // de frente al morro, un poco de lado
      const d = 26 - 8 * u;
      _p.set(hp.x + f[0] * d + sd[0] * 4 * side, hp.y + 2.4, hp.z + f[1] * d + sd[1] * 4 * side); _l.set(hp.x, hp.y + 2.2, hp.z);
    } else { // desde la cola, mirando a lo largo del tren
      const tp = tail.position, d = 14 + 10 * u;
      _p.set(tp.x - f[0] * d + sd[0] * 5 * side, tp.y + 5 + 3 * u, tp.z - f[1] * d + sd[1] * 5 * side); _l.set(hp.x, hp.y + 2, hp.z);
    }
    _p.y = Math.max(_p.y, terrain.height(_p.x, _p.z) + 1.2);
    if (!this.pos) { this.pos = _p.clone(); this.look.copy(_l); this.blend = 1; this.from = null; }
    else { this.pos.copy(_p); this.look.copy(_l); }
    if (this.from && this.blend < 1) { // fundido entre planos
      this.blend = Math.min(1, this.blend + dt / 1.4); const k = this.blend * this.blend * (3 - 2 * this.blend);
      this.pos.lerpVectors(this.from.p, _p, k); this.look.lerpVectors(this.from.l, _l, k);
      this.pos.y = Math.max(this.pos.y, terrain.height(this.pos.x, this.pos.z) + 1.2);
    }
    camera.position.copy(this.pos); camera.up.set(0, 1, 0); camera.lookAt(this.look);
    return true;
  }
}
export const cine = new Cine();
