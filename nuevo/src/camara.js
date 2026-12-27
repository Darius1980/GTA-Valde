// Cámara en tercera persona detrás del personaje: se gira con el ratón, el stick derecho o arrastrando el dedo;
// no atraviesa casas ni se mete bajo el suelo, y con el mando, si no la tocas, vuelve sola detrás de la espalda.
import * as THREE from 'three';

const DIST = 4.3, ALTO = 1.55, PITCH_MIN = -0.55, PITCH_MAX = 1.2;

export class Camara {
  constructor(cam) {
    this.cam = cam; this.yaw = Math.PI; this.pitch = 0.22; this.dist = DIST; this.quieto = 0;
    this.ray = new THREE.Raycaster(); this.obj = new THREE.Vector3(); this.dir = new THREE.Vector3();
  }
  // "adelante" para el personaje: hacia donde mira la cámara
  get rumbo() { return this.yaw + Math.PI; }

  actualizar(dt, c, pj, relieve, obstaculos) {
    const mx = c.mirar.x, my = c.mirar.y;
    if (mx || my) this.quieto = 0; else this.quieto += dt;
    this.yaw -= mx; this.pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, this.pitch + my));
    // vuelta sola detrás del personaje al andar (como en los GTA) cuando no se toca la cámara un rato
    if ((c.mando || c.tactil) && this.quieto > 1.2 && pj.vel > 1) {
      let d = (pj.rumbo + Math.PI) - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.yaw += d * Math.min(1, dt * 1.2 * Math.min(1, pj.vel / 4));
    }
    const o = this.obj.set(pj.pos.x, pj.pos.y + ALTO, pj.pos.z);
    this.dir.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    // un poco más lejos al correr
    const quiere = DIST + Math.min(1, pj.vel / 6) * 0.8;
    let d = quiere;
    this.ray.set(o, this.dir); this.ray.far = quiere + 0.3;
    const hit = this.ray.intersectObjects(obstaculos, false)[0];
    if (hit) d = Math.max(0.6, hit.distance - 0.3);
    // la distancia vuelve despacio y se acorta de golpe (para no ver a través de la pared)
    this.dist = d < this.dist ? d : this.dist + (d - this.dist) * Math.min(1, dt * 3);
    const p = this.cam.position.copy(o).addScaledVector(this.dir, this.dist);
    const g = relieve.altura(p.x, p.z) + 0.35; if (p.y < g) p.y = g;
    this.cam.lookAt(o);
  }
}
