// (2.0, Darío) rodadas en la nieve: cuando hay nieve en el suelo, los vehículos dejan marcas de las ruedas que se van
// borrando con el tiempo (se tapan de nieve) y desaparecen al deshelar
import * as THREE from 'three';

const N = 1400, LIFE = 90, STEP = 0.8;

export class Rodadas {
  constructor({ scene, terrain, cover }) {
    Object.assign(this, { terrain, cover });
    const g = new THREE.PlaneGeometry(0.32, STEP * 1.25).rotateX(-Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }), N);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = 1; scene.add(this.mesh);
    this.born = new Float32Array(N); this.i = 0; this.t = 0; this.last = new WeakMap(); this.fresh = new THREE.Color(0x8e98a6); this.white = new THREE.Color(0xf4f6f8);
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1); this.up = new THREE.Vector3(0, 1, 0); this.c = new THREE.Color();
    this.setColor = (k, a) => this.mesh.setColorAt(k, this.c.copy(this.fresh).lerp(this.white, a));
  }
  #mark(x, z, h) {
    const k = this.i; this.i = (this.i + 1) % N; if (this.mesh.count < N) this.mesh.count++;
    this.q.setFromAxisAngle(this.up, h); this.v.set(x, this.terrain.height(x, z) + 0.04, z);
    this.m.compose(this.v, this.q, this.one); this.mesh.setMatrixAt(k, this.m); this.born[k] = this.t; this.setColor(k, 0);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  // vehículos: los que se mueven cerca del jugador (y el que conduces)
  update(dt, cars, focus) {
    this.t += dt; const snow = this.cover();
    if (snow < 0.2) { if (this.mesh.count) { this.mesh.count = 0; this.i = 0; } return; }
    this.mesh.material.opacity = 0.35 + 0.35 * Math.min(1, (snow - 0.2) / 0.5);
    for (const c of cars) {
      if (c.boat || Math.abs(c.speed) < 0.5 || !c.mesh.visible) continue;
      if (Math.abs(c.pos.x - focus.x) > 120 || Math.abs(c.pos.z - focus.z) > 120) continue;
      const L = this.last.get(c); if (L && Math.hypot(c.pos.x - L[0], c.pos.z - L[1]) < STEP) continue;
      this.last.set(c, [c.pos.x, c.pos.z]);
      const h = c.heading, fx = Math.sin(h), fz = Math.cos(h), rx = fz, rz = -fx, s = c.s || 1, wb = (c.spec?.wb || 2.6) * s / 2;
      const half = c.kind === 'moto' ? 0 : 0.78 * s, bx = c.pos.x - fx * wb * 0.9, bz = c.pos.z - fz * wb * 0.9;
      if (half) { this.#mark(bx + rx * half, bz + rz * half, h); this.#mark(bx - rx * half, bz - rz * half, h); } else this.#mark(bx, bz, h);
    }
    // se van tapando de nieve: cada vez más claras (cada pocos fotogramas, solo las que cambian)
    if ((this.tick = (this.tick || 0) + 1) % 10) return;
    for (let k = 0; k < this.mesh.count; k++) { const a = Math.min(1, (this.t - this.born[k]) / LIFE); this.setColor(k, a * a); }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}
