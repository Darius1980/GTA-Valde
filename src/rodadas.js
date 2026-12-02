// (2.0, Darío) rodadas: los vehículos dejan marcas de las ruedas que se van borrando con el tiempo.
// (2.2, Darío: «más realistas, que no se quede una marca azul») según el suelo:
//  - nieve: nieve pisada, algo más gris que la de al lado (con su sombrita), que se va tapando; se van al deshelar
//  - barro (fuera del asfalto con el suelo mojado): marca marrón oscura que dura bastante
//  - tierra o hierba seca: una marca pequeña y suave que se borra pronto
//  - asfalto sin nieve: nada
import * as THREE from 'three';

const N = 1600, STEP = 0.8;
const KIND = { // color, opacidad, vida (s)
  snow: [0xc4c6c8, 0.55, 90],
  mud: [0x3e2d1d, 0.62, 150],
  dry: [0x5e4e3c, 0.2, 35],
};

export class Rodadas {
  constructor({ scene, terrain, cover, wet = () => 0, road = () => false }) {
    Object.assign(this, { terrain, cover, wet, road });
    const g = new THREE.PlaneGeometry(0.3, STEP * 1.25).rotateX(-Math.PI / 2);
    this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); this.alpha.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aA', this.alpha);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = 'attribute float aA;\nvarying float vA;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vA = aA;');
      sh.fragmentShader = 'varying float vA;\n' + sh.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\n  diffuseColor.a *= vA;');
    };
    this.mesh = new THREE.InstancedMesh(g, mat, N);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.renderOrder = 1; scene.add(this.mesh);
    this.born = new Float32Array(N); this.kind = new Array(N); this.i = 0; this.t = 0; this.last = new WeakMap();
    this.m = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.v = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1); this.up = new THREE.Vector3(0, 1, 0); this.c = new THREE.Color();
  }
  #mark(x, z, h, kind) {
    const k = this.i; this.i = (this.i + 1) % N; if (this.mesh.count < N) this.mesh.count++;
    this.q.setFromAxisAngle(this.up, h); this.v.set(x, this.terrain.height(x, z) + 0.04, z);
    this.m.compose(this.v, this.q, this.one); this.mesh.setMatrixAt(k, this.m); this.born[k] = this.t; this.kind[k] = kind;
    this.mesh.setColorAt(k, this.c.set(KIND[kind][0])); this.alpha.setX(k, KIND[kind][1]);
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true; this.alpha.needsUpdate = true;
  }
  // vehículos: los que se mueven cerca del jugador (y el que conduces)
  update(dt, cars, focus) {
    this.t += dt; const snow = this.cover(), wet = this.wet();
    for (const c of cars) {
      if (c.boat || Math.abs(c.speed) < 0.5 || !c.mesh.visible) continue;
      if (Math.abs(c.pos.x - focus.x) > 120 || Math.abs(c.pos.z - focus.z) > 120) continue;
      const L = this.last.get(c); if (L && Math.hypot(c.pos.x - L[0], c.pos.z - L[1]) < STEP) continue;
      this.last.set(c, [c.pos.x, c.pos.z]);
      const kind = snow >= 0.2 ? 'snow' : this.road(c.pos.x, c.pos.z) ? null : wet > 0.25 ? 'mud' : 'dry';
      if (!kind) continue;
      const h = c.heading, fx = Math.sin(h), fz = Math.cos(h), rx = fz, rz = -fx, s = c.s || 1, wb = (c.spec?.wb || 2.6) * s / 2;
      const half = c.kind === 'moto' ? 0 : 0.78 * s, bx = c.pos.x - fx * wb * 0.9, bz = c.pos.z - fz * wb * 0.9;
      if (half) { this.#mark(bx + rx * half, bz + rz * half, h, kind); this.#mark(bx - rx * half, bz - rz * half, h, kind); } else this.#mark(bx, bz, h, kind);
    }
    // se van borrando (la nieve las tapa, el barro se seca); las de nieve se van del todo al deshelar
    if (!this.mesh.count || (this.tick = (this.tick || 0) + 1) % 10) return;
    for (let k = 0; k < this.mesh.count; k++) {
      const K = KIND[this.kind[k]]; if (!K) continue;
      let a = Math.max(0, 1 - (this.t - this.born[k]) / K[2]);
      if (this.kind[k] === 'snow') a *= Math.min(1, Math.max(0, (snow - 0.1) / 0.3));
      this.alpha.setX(k, K[1] * Math.sqrt(a));
    }
    this.alpha.needsUpdate = true;
  }
}
