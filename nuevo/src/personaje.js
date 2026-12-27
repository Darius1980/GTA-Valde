// El personaje: un muñeco sencillo de 1,75 m (piezas redondeadas, sin texturas todavía) que anda, corre y salta,
// pisa el relieve y choca con las casas.
import * as THREE from 'three';

const ANDAR = 2.2, CORRER = 6.0, SALTO = 4.6, GRAV = 16, RADIO = 0.32, GIRO = 12;

function pieza(geo, color, x, y, z) {
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
  m.position.set(x, y, z); m.castShadow = true; return m;
}
// extremidad que cuelga de una articulación (el pivote arriba)
function miembro(r, largo, color) {
  const g = new THREE.Group(), m = pieza(new THREE.CapsuleGeometry(r, largo - 2 * r, 4, 10), color, 0, -largo / 2, 0);
  g.add(m); return g;
}

export class Personaje {
  constructor() {
    const o = this.obj = new THREE.Group(), cuerpo = this.cuerpo = new THREE.Group(); o.add(cuerpo);
    const piel = 0xd9a77f, camisa = 0x2f5d8a, pantalon = 0x3a3a40, zapato = 0x222222, pelo = 0x3b2a1e;
    // piernas (cadera a 0,9 m)
    this.pi = miembro(0.085, 0.86, pantalon); this.pi.position.set(-0.11, 0.92, 0);
    this.pd = miembro(0.085, 0.86, pantalon); this.pd.position.set(0.11, 0.92, 0);
    for (const p of [this.pi, this.pd]) p.add(pieza(new THREE.BoxGeometry(0.12, 0.08, 0.26), zapato, 0, -0.86, 0.05));
    // tronco
    const tronco = pieza(new THREE.CapsuleGeometry(0.19, 0.36, 4, 12), camisa, 0, 1.2, 0); tronco.scale.set(1, 1, 0.68);
    const cadera = pieza(new THREE.CapsuleGeometry(0.17, 0.06, 4, 12), pantalon, 0, 0.95, 0); cadera.scale.set(1.05, 1, 0.7);
    // brazos (hombro a 1,43 m)
    this.bi = miembro(0.06, 0.62, camisa); this.bi.position.set(-0.25, 1.43, 0);
    this.bd = miembro(0.06, 0.62, camisa); this.bd.position.set(0.25, 1.43, 0);
    for (const b of [this.bi, this.bd]) b.add(pieza(new THREE.SphereGeometry(0.055, 10, 8), piel, 0, -0.64, 0));
    // cabeza
    const cuello = pieza(new THREE.CylinderGeometry(0.05, 0.055, 0.1, 10), piel, 0, 1.53, 0);
    const cabeza = pieza(new THREE.SphereGeometry(0.11, 18, 14), piel, 0, 1.65, 0); cabeza.scale.set(0.92, 1.08, 1);
    const pelito = pieza(new THREE.SphereGeometry(0.115, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), pelo, 0, 1.67, -0.008); pelito.scale.set(0.95, 1.05, 1.05);
    const nariz = pieza(new THREE.SphereGeometry(0.018, 8, 6), piel, 0, 1.64, 0.105);
    cuerpo.add(this.pi, this.pd, cadera, tronco, this.bi, this.bd, cuello, cabeza, pelito, nariz);
    // estado
    this.pos = new THREE.Vector3(); this.vy = 0; this.suelo = true; this.rumbo = 0; this.vel = 0; this.fase = 0;
  }

  colocar(x, z, relieve) { this.pos.set(x, relieve.altura(x, z), z); this.obj.position.copy(this.pos); }

  // c: controles leídos; yawCam: hacia dónde mira la cámara (el "adelante" del stick)
  actualizar(dt, c, yawCam, relieve, choques, nivelAgua = null) {
    const { x, y } = c.mover, fuerza = Math.min(1, Math.hypot(x, y));
    // con el stick a medias se anda más despacio; con teclado siempre a tope
    const vObj = fuerza > 0.05 ? (c.correr ? CORRER : ANDAR) * fuerza : 0;
    // la velocidad sube y baja poco a poco (más despacio en el aire)
    const acel = this.suelo ? 10 : 2; this.vel += (vObj - this.vel) * Math.min(1, acel * dt);
    if (fuerza > 0.05) {
      // dirección en el mundo: "adelante" es hacia donde mira la cámara
      const dir = Math.atan2(-x, y) + yawCam; // rumbo 0 = hacia +z; la derecha de la cámara es el ángulo menor
      let d = dir - this.rumbo; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.rumbo += d * Math.min(1, GIRO * dt);
    }
    const ant = this.pos.clone();
    this.pos.x += Math.sin(this.rumbo) * this.vel * dt; this.pos.z += Math.cos(this.rumbo) * this.vel * dt;
    choques.resolver(this.pos, RADIO);
    // borde del mapa
    const L = relieve.max - 20; this.pos.x = Math.max(-L, Math.min(L, this.pos.x)); this.pos.z = Math.max(-L, Math.min(L, this.pos.z));
    // cuestas muy fuertes no se suben andando (más de ~50°)
    const g = relieve.altura(this.pos.x, this.pos.z), paso = Math.hypot(this.pos.x - ant.x, this.pos.z - ant.z);
    if (this.suelo && paso > 1e-4 && (g - relieve.altura(ant.x, ant.z)) / paso > 1.2) { this.pos.x = ant.x; this.pos.z = ant.z; this.vel *= 0.5; }
    // en el embalse se puede entrar hasta las rodillas, no más (nadar vendrá después)
    else if (nivelAgua != null && g < nivelAgua - 0.6 && g < relieve.altura(ant.x, ant.z)) { this.pos.x = ant.x; this.pos.z = ant.z; this.vel *= 0.5; }
    // saltar y caer
    const gy = relieve.altura(this.pos.x, this.pos.z);
    if (this.suelo && c.saltar) { this.vy = SALTO; this.suelo = false; }
    if (!this.suelo) { this.vy -= GRAV * dt; this.pos.y += this.vy * dt; if (this.pos.y <= gy) { this.pos.y = gy; this.vy = 0; this.suelo = true; } }
    else if (gy < this.pos.y - 0.6) { this.suelo = false; this.vy = 0; } // se cae por un desnivel
    else this.pos.y = gy;
    this.animar(dt);
    this.obj.position.copy(this.pos); this.obj.rotation.y = this.rumbo;
  }

  animar(dt) {
    const v = this.vel, corre = v > 3.5;
    this.fase += dt * (v < 0.1 ? 0 : 2.4 + v * 1.25);
    const amp = this.suelo ? Math.min(1, v / 2.2) * (corre ? 0.95 : 0.55) : 0.25, s = Math.sin(this.fase);
    this.pi.rotation.x = s * amp; this.pd.rotation.x = -s * amp;
    this.bi.rotation.x = -s * amp * 0.8; this.bd.rotation.x = s * amp * 0.8;
    this.bi.rotation.z = -0.06; this.bd.rotation.z = 0.06;
    if (!this.suelo) { this.bi.rotation.z = -0.5; this.bd.rotation.z = 0.5; this.pi.rotation.x = 0.35; this.pd.rotation.x = -0.15; }
    // balanceo del cuerpo e inclinación al correr
    this.cuerpo.position.y = this.suelo ? Math.abs(Math.cos(this.fase)) * 0.04 * Math.min(1, v / 2) : 0;
    this.cuerpo.rotation.x = corre ? 0.12 : v * 0.02;
  }
}
