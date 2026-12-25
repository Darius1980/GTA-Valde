// Dron de fotos (se compra en la tienda de fotos de Villardeciervos). Con B o 🛸 despega delante del jugador, que se
// queda quieto con el mando; se maneja con WASD / joystick, ▲ / Espacio sube y ▼ / Mayús baja. Lleva la cámara:
// con el modo foto se hacen las fotos desde el aire. Alcance 300 m y batería de 4 minutos; el de largo alcance (1.30)
// llega a 5 km, vuela 2 horas, va más rápido y sube más.
import { reflejar } from './reflejos.js';
import * as THREE from 'three';

const IDLE = 120; // segundos en espera antes de volver solo (1.98: 2 min, antes 10)
const SPECS = { base: { range: 300, bat: 240, speed: 11, vspeed: 4, ceil: 120, warn: 30, charge: 2 }, xl: { range: 5000, bat: 7200, speed: 22, vspeed: 8, ceil: 400, warn: 300, charge: 24 } };

export class Drone {
  constructor({ scene, terrain, colliders, toast, sound }) {
    Object.assign(this, { scene, terrain, colliders, toast, sound });
    this.active = false; this.parked = false; this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.heading = 0; this.spec = SPECS.base; this.bat = this.spec.bat;
    this.mesh = new THREE.Group(); this.mesh.visible = false; scene.add(this.mesh); this.#build(false);
  }
  // (1.41) dos diseños: el normal, blanco y compacto de cuatro hélices; el de largo alcance, grande, gris grafito,
  // de seis hélices, con patas de aterrizaje, cámara con estabilizador y antenas
  #build(xl) {
    const g = this.mesh; for (const c of [...g.children]) g.remove(c); this.rotors = []; this.xl = xl;
    const M = (color, r = 0.45, m = 0.2, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, ...extra });
    const add = (geo, m, x, y, z, parent = g) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
    const body = M(xl ? 0x3a3f46 : 0xeef0f2, 0.35, xl ? 0.5 : 0.1), dark = M(0x1d2024, 0.5, 0.3), accent = M(xl ? 0xd23a2a : 0xf08a24, 0.4, 0.1);
    const glass = M(xl ? 0x1a3c6e : 0x101418, 0.05, 0.6), blade = new THREE.MeshStandardMaterial({ color: xl ? 0x15171a : 0x9aa0a8, roughness: 0.4, transparent: true, opacity: 0.85 });
    const disc = new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
    // cuerpo: cápsula aplastada con raya de color, y una tapa encima
    const hull = add(new THREE.SphereGeometry(1, 20, 12), body, 0, 0, 0); hull.scale.set(xl ? 0.15 : 0.09, xl ? 0.06 : 0.04, xl ? 0.24 : 0.15);
    const top = add(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), xl ? dark : body, 0, xl ? 0.035 : 0.02, -0.01); top.scale.set(xl ? 0.1 : 0.06, xl ? 0.04 : 0.03, xl ? 0.15 : 0.09);
    const stripe = add(new THREE.BoxGeometry(xl ? 0.31 : 0.185, 0.012, 0.03), accent, 0, 0, xl ? 0.1 : 0.06);
    add(new THREE.BoxGeometry(xl ? 0.08 : 0.05, 0.01, xl ? 0.12 : 0.07), dark, 0, -(xl ? 0.055 : 0.035), -0.02); // batería
    // cámara con estabilizador, delante y debajo
    const gim = new THREE.Group(); gim.position.set(0, xl ? -0.08 : -0.045, xl ? 0.17 : 0.11); g.add(gim);
    add(new THREE.BoxGeometry(xl ? 0.02 : 0.012, xl ? 0.05 : 0.03, xl ? 0.02 : 0.012), dark, 0, xl ? 0.03 : 0.018, 0, gim);
    const cam = add(new THREE.SphereGeometry(xl ? 0.045 : 0.028, 14, 10), dark, 0, 0, 0, gim); cam.scale.set(1.1, 1, 1);
    const lens = add(new THREE.CircleGeometry(xl ? 0.026 : 0.016, 16), glass, 0, 0, xl ? 0.047 : 0.029, gim); void lens;
    // brazos y hélices
    const N = xl ? 6 : 4, R = xl ? 0.36 : 0.2, PR = xl ? 0.13 : 0.085;
    for (let i = 0; i < N; i++) {
      const a = (i + 0.5) / N * Math.PI * 2, x = Math.sin(a) * R, z = Math.cos(a) * R;
      const arm = add(new THREE.CylinderGeometry(xl ? 0.012 : 0.009, xl ? 0.016 : 0.011, R, 8), xl ? dark : body, x / 2, 0, z / 2); arm.rotation.set(Math.PI / 2, 0, 0); arm.rotation.order = 'YXZ'; arm.rotation.y = a;
      add(new THREE.CylinderGeometry(xl ? 0.028 : 0.018, xl ? 0.024 : 0.016, xl ? 0.05 : 0.035, 12), dark, x, xl ? 0.02 : 0.014, z); // motor
      const rot = new THREE.Group(); rot.position.set(x, xl ? 0.05 : 0.034, z); g.add(rot); this.rotors.push(rot);
      for (const sd of [0, Math.PI]) { const b2 = add(new THREE.BoxGeometry(PR * 2 * 0.95, 0.003, xl ? 0.022 : 0.016), blade, 0, 0, 0, rot); b2.rotation.y = sd; b2.position.x = 0; }
      const dc = new THREE.Mesh(new THREE.CircleGeometry(PR, 24), disc); dc.rotation.x = -Math.PI / 2; dc.position.set(x, xl ? 0.05 : 0.034, z); g.add(dc);
      // luces: delante roja y verde, detrás blancas
      add(new THREE.SphereGeometry(xl ? 0.012 : 0.009, 6, 4), new THREE.MeshBasicMaterial({ color: z > 0 ? (x > 0 ? 0x30ff40 : 0xff3030) : 0xffffff }), x, -0.01, z);
      if (!xl) { const foot = add(new THREE.BoxGeometry(0.01, 0.035, 0.01), dark, x * 0.9, -0.025, z * 0.9); void foot; }
    }
    if (xl) { // patas de aterrizaje y antenas
      for (const sd of [-1, 1]) {
        const leg = add(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), dark, sd * 0.1, -0.1, 0); leg.rotation.z = sd * 0.35;
        const skid = add(new THREE.CylinderGeometry(0.01, 0.01, 0.3, 8), dark, sd * 0.13, -0.17, 0); skid.rotation.x = Math.PI / 2;
        const ant = add(new THREE.CylinderGeometry(0.004, 0.004, 0.09, 5), dark, sd * 0.06, 0.07, -0.18); ant.rotation.x = -0.4;
      }
    }
    g.scale.setScalar(1.4); reflejar(g);
  }
  // xl: el dron de largo alcance
  setXL(xl) { const s = xl ? SPECS.xl : SPECS.base; if (s !== this.spec) { this.bat = this.bat / this.spec.bat * s.bat; this.spec = s; } if (!!xl !== this.xl) this.#build(!!xl); }
  launch(player) {
    const h = player.heading; this.pos.set(player.pos.x + Math.sin(h) * 1.5, player.pos.y + 1.2, player.pos.z + Math.cos(h) * 1.5);
    this.home = player.pos.clone(); this.who = player.pos; this.far = false; this.heading = h; this.vel.set(0, 0, 0); this.bat = Math.max(this.bat, 20); this.active = true; this.mesh.visible = true;
    this.toast('🛸 Dron en el aire', `Joystick o WASD para moverlo, ▲ / ▼ (Espacio / Mayús) para subir y bajar. Alcance ${this.spec.range >= 1000 ? this.spec.range / 1000 + ' km' : this.spec.range + ' m'}. B o 🛸 para recogerlo`);
  }
  land(msg) { this.active = this.parked = this.homing = false; this.mesh.visible = false; if (msg) this.toast('🛸 Dron', msg); }
  // volver a manejar a la persona: el dron se queda quieto en el aire donde está (1.31)
  park() { this.active = false; this.parked = true; this.idleT = 0; this.homing = false; this.vel.set(0, 0, 0);
    this.toast('🛸 Dron en espera', 'Se queda en el aire. B o 🛸 para volver a manejarlo; si no lo atiendes en 2 minutos vuelve solo contigo'); }
  resume(player) { this.active = true; this.parked = this.homing = false; this.home = player.pos.clone(); this.toast('🛸 Dron', 'Vuelves a manejar el dron'); }
  // mientras está en espera: gasta batería y, a los 2 minutos o con poca batería, vuelve solo hasta el jugador
  idle(dt, to) {
    if (!this.parked) { this.update(dt); return; }
    this.bat -= dt; this.idleT += dt;
    if (!this.homing && (this.idleT > IDLE || this.bat < Math.min(this.spec.warn, 60))) { this.homing = true; this.toast('🛸 Dron', this.bat < 60 ? 'Batería baja: vuelve contigo' : 'Llevaba 2 minutos esperando: vuelve contigo'); }
    if (this.homing) {
      const dx = to.x - this.pos.x, dz = to.z - this.pos.z, d = Math.hypot(dx, dz), v = Math.min(this.spec.speed * 1.5, d / Math.max(dt, 1e-3));
      if (d < 2) { this.land('Ha vuelto contigo'); return; }
      this.pos.x += dx / d * v * dt; this.pos.z += dz / d * v * dt; this.heading = Math.atan2(dx, dz);
      const gy = this.terrain.height(this.pos.x, this.pos.z), want = d > 40 ? gy + 30 : to.y + 1.6; // vuelve alto, por encima de las casas, y baja al llegar
      this.pos.y += (Math.max(gy + 0.4, want) - this.pos.y) * Math.min(1, dt * 1.5);
    } else if (this.bat <= 0) { this.land('Sin batería: ha vuelto contigo'); return; }
    this.mesh.position.copy(this.pos); this.mesh.position.y += Math.sin(performance.now() / 600) * 0.05; this.mesh.rotation.set(this.homing ? 0.2 : 0, this.heading, 0, 'YXZ');
    for (const r of this.rotors) r.rotation.y += dt * 60;
  }
  // ax: {x, y} del joystick, up: -1..1, yaw: hacia donde mira la cámara
  update(dt, ax, up, yaw) {
    if (!this.active) { this.bat = Math.min(this.spec.bat, this.bat + dt * this.spec.charge); return; } // se recarga mientras está guardado
    this.bat -= dt;
    if (this.bat <= 0) { this.land('Sin batería: ha vuelto contigo'); return 'out'; }
    const W = this.spec.warn; if (this.bat < W && !this.warned) { this.warned = true; this.toast('🔋 Batería del dron baja', W >= 60 ? `Te quedan ${W / 60} minutos de vuelo` : `Te quedan ${W} segundos de vuelo`); } else if (this.bat > W) this.warned = false;
    const s = Math.sin(yaw), c = Math.cos(yaw);
    const want = new THREE.Vector3((-s * ax.y + c * ax.x) * this.spec.speed, up * this.spec.vspeed, (-c * ax.y - s * ax.x) * this.spec.speed);
    this.vel.lerp(want, 1 - Math.exp(-dt * 3));
    const nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    let ny = this.pos.y + this.vel.y * dt;
    const gy = this.terrain.height(nx, nz) + 0.4;
    // alcance: no se aleja más de RANGE del jugador
    const dx = nx - this.home.x, dz = nz - this.home.z, d = Math.hypot(dx, dz);
    const RANGE = this.spec.range; let ok = d < RANGE || Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) > d;
    if (!ok && !this._rt) { this._rt = 1; setTimeout(() => this._rt = 0, 5000); this.toast('📡 Fuera de alcance', `El dron no se separa más de ${RANGE >= 1000 ? RANGE / 1000 + ' km' : RANGE + ' m'} de ti`); }
    // las casas: se choca con la fachada si va por debajo del tejado; si va un poco por debajo del alero, sube y pasa;
    // encima de un tejado no baja más (no lo atraviesa)
    const roof = (x, z) => { const a = this.colliders.inside?.(x, z); return a ? (a.roofY ? a.roofY(x, z) : Infinity) : -Infinity; };
    let ry = roof(nx, nz);
    if (ok && ry > ny) { if (ry - ny < 1.2 && ry < Infinity) ny = ry; else if (roof(this.pos.x, this.pos.z) < ry) { ok = false; ry = roof(this.pos.x, this.pos.z); } }
    if (ok) { this.pos.x = nx; this.pos.z = nz; } else { this.vel.x = this.vel.z = 0; ry = roof(this.pos.x, this.pos.z); }
    const floor = Math.max(ok ? gy : this.terrain.height(this.pos.x, this.pos.z) + 0.4, ry < Infinity ? ry : -Infinity);
    ny = Math.max(floor, Math.min(gy + this.spec.ceil, ny)); this.pos.y = ny;
    { const pd = Math.hypot(this.pos.x - (this.who?.x ?? this.home.x), this.pos.z - (this.who?.z ?? this.home.z)); if (pd > 12) this.far = true; else if (this.far && pd < 2.5 && ny - gy < 2.5) { this.land('Recogido: lo has traído de vuelta'); return 'back'; } }
    if (Math.hypot(this.vel.x, this.vel.z) > 0.5) this.heading = Math.atan2(this.vel.x, this.vel.z);
    this.mesh.position.copy(this.pos); this.mesh.rotation.set(THREE.MathUtils.clamp(this.vel.length() * 0.02, 0, 0.25), this.heading, 0, 'YXZ');
    for (const r of this.rotors) r.rotation.y += dt * 60;
    return null;
  }
  get batPct() { return Math.round(100 * this.bat / this.spec.bat); }
}
