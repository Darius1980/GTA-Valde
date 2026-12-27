// El personaje: una persona de 1,76 m hecha con geometría procedural sobre un esqueleto de verdad (SkinnedMesh con
// 21 huesos), sin modelos ni imágenes de fuera. Las piernas, el tronco y los brazos son tubos de sección ovalada que se
// doblan con suavidad en las articulaciones (cada anillo reparte su peso entre los dos huesos que se juntan ahí).
// El movimiento también es procedural: andar y correr con el paso medido por la velocidad (sin patinar), rodillas
// que se doblan al llevar la pierna, pie que rueda del talón a la punta, cadera que sube, baja y gira, tronco y hombros
// que contrarrotan, brazos que balancean con el codo doblado, cabeza que se mantiene estable, respiración en reposo,
// inclinación al acelerar y al tomar curvas, y postura de salto y de caída.
import * as THREE from 'three';

const ANDAR = 2.2, CORRER = 6.0, SALTO = 4.6, GRAV = 16, RADIO = 0.32, GIRO = 10;
const V3 = THREE.Vector3;

// ---------------- esqueleto ----------------
// [nombre, padre, posición en reposo (mundo, de pie mirando a +z con los pies en y = 0)]
const HUESOS = [
  ['cadera', null, [0, 0.97, 0]], ['columna', 'cadera', [0, 1.1, -0.005]], ['pecho', 'columna', [0, 1.28, -0.01]],
  ['cuello', 'pecho', [0, 1.49, -0.015]], ['cabeza', 'cuello', [0, 1.6, 0]],
];
for (const [s, k] of [[1, 'I'], [-1, 'D']]) { // izquierda = +x (el personaje mira a +z)
  HUESOS.push(['clav' + k, 'pecho', [0.04 * s, 1.44, -0.01]], ['brazo' + k, 'clav' + k, [0.185 * s, 1.425, -0.015]],
    ['antebrazo' + k, 'brazo' + k, [0.205 * s, 1.15, -0.03]], ['mano' + k, 'antebrazo' + k, [0.215 * s, 0.9, -0.005]],
    ['muslo' + k, 'cadera', [0.095 * s, 0.93, 0]], ['pierna' + k, 'muslo' + k, [0.1 * s, 0.515, 0.01]],
    ['pie' + k, 'pierna' + k, [0.105 * s, 0.085, -0.015]], ['dedos' + k, 'pie' + k, [0.11 * s, 0.025, 0.135]]);
}

// ---------------- geometría ----------------
class Cuerpo {
  constructor(idx) { this.idx = idx; this.pos = []; this.col = []; this.si = []; this.sw = []; this.ind = []; }
  // tubo por una lista de anillos: [centro, rx, rz, color, [[hueso, peso], ...]]; sección ovalada, tapas en los extremos
  tubo(anillos, eje = 'y', seg = 14) {
    const base = this.pos.length / 3;
    anillos.forEach(([c, rx, rz, color, pesos]) => {
      for (let k = 0; k < seg; k++) {
        const a = k / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const p = eje === 'y' ? [c[0] + ca * rx, c[1], c[2] + sa * rz] : [c[0] + ca * rx, c[1] + sa * rz, c[2]];
        this.vert(p, color, pesos);
      }
    });
    for (let r = 0; r < anillos.length - 1; r++) for (let k = 0; k < seg; k++) {
      const a = base + r * seg + k, b = base + r * seg + (k + 1) % seg, c = a + seg, d = b + seg;
      if (eje === 'y') this.ind.push(a, c, b, b, c, d); else this.ind.push(a, b, c, b, d, c);
    }
    for (const [r, dir] of [[0, -1], [anillos.length - 1, 1]]) { // tapas
      const [c, , , color, pesos] = anillos[r], cen = this.vert(c, color, pesos);
      for (let k = 0; k < seg; k++) {
        const a = base + r * seg + k, b = base + r * seg + (k + 1) % seg, fuera = (dir > 0) === (eje === 'y');
        fuera ? this.ind.push(a, b, cen) : this.ind.push(b, a, cen);
      }
    }
  }
  // elipsoide rígido pegado a un hueso
  bola(c, r, color, hueso, aplasta = [1, 1, 1], tramo = [0, Math.PI]) {
    const g = new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 2, tramo[0], tramo[1]), p = g.attributes.position, base = this.pos.length / 3;
    for (let i = 0; i < p.count; i++) this.vert([c[0] + p.getX(i) * r * aplasta[0], c[1] + p.getY(i) * r * aplasta[1], c[2] + p.getZ(i) * r * aplasta[2]], color, [[hueso, 1]]);
    const ix = g.index.array; for (let i = 0; i < ix.length; i++) this.ind.push(base + ix[i]);
  }
  vert(p, color, pesos) {
    this.pos.push(...p); this.col.push(color.r, color.g, color.b);
    const w = pesos.slice(0, 4); while (w.length < 4) w.push([w[0][0], 0]);
    const s = w.reduce((t, x) => t + x[1], 0);
    this.si.push(...w.map(x => this.idx[x[0]])); this.sw.push(...w.map(x => x[1] / s));
    return this.pos.length / 3 - 1;
  }
  malla(mat, esqueleto) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    g.setIndex(this.ind); g.computeVertexNormals();
    const m = new THREE.SkinnedMesh(g, mat); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.bind(esqueleto); return m;
  }
}
// reparto de peso entre dos huesos alrededor de una articulación a la altura yj (ancho de mezcla m)
const junta = (y, yj, arriba, abajo, m = 0.05) => { const t = THREE.MathUtils.smoothstep(y, yj - m, yj + m); return t <= 0 ? [[abajo, 1]] : t >= 1 ? [[arriba, 1]] : [[arriba, t], [abajo, 1 - t]]; };
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function construir(op) {
  const huesos = {}, lista = [];
  for (const [n, padre, p] of HUESOS) {
    const b = new THREE.Bone(); b.name = n; const pp = padre ? HUESOS.find(h => h[0] === padre)[2] : [0, 0, 0];
    b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]); b.userData.reposo = b.position.clone();
    if (padre) huesos[padre].add(b); huesos[n] = b; lista.push(b);
  }
  const idx = Object.fromEntries(lista.map((b, i) => [b.name, i]));
  const C = (h) => new THREE.Color(h), piel = C(op.piel), camisa = C(op.camisa), pantalon = C(op.pantalon), zapato = C(op.zapato), pelo = C(op.pelo), cinturon = C(0x2a221c);
  const ropa = new Cuerpo(idx), carne = new Cuerpo(idx);
  const P = (n) => HUESOS.find(h => h[0] === n)[2];

  for (const k of ['I', 'D']) {
    const s = k === 'I' ? 1 : -1, cad = P('muslo' + k), rod = P('pierna' + k), tob = P('pie' + k);
    // pierna: muslo que se estrecha hacia la rodilla, gemelo, tobillo
    const perfil = [[1.0, 0.088, 0.092], [0.9, 0.078, 0.082], [0.78, 0.07, 0.073], [0.62, 0.058, 0.06], [0.515, 0.052, 0.055], [0.44, 0.054, 0.058], [0.34, 0.056, 0.06], [0.22, 0.043, 0.046], [0.12, 0.037, 0.04], [0.07, 0.04, 0.045]];
    ropa.tubo(perfil.map(([y, rx, rz]) => {
      const c = y > rod[1] ? lerp3(rod, cad, (y - rod[1]) / (cad[1] - rod[1])) : lerp3(tob, rod, (y - tob[1]) / (rod[1] - tob[1]));
      const pesos = y > 0.75 ? junta(y, 0.93, 'cadera', 'muslo' + k, 0.08) : y > 0.3 ? junta(y, rod[1], 'muslo' + k, 'pierna' + k, 0.06) : junta(y, tob[1] + 0.03, 'pierna' + k, 'pie' + k, 0.03);
      return [[c[0] + (y > 0.85 ? -0.012 * s : 0), y, c[2]], rx, rz, pantalon, pesos];
    }));
    // zapato: del talón a la punta
    const zp = [[-0.075, 0.035, 0.04, 0.05], [-0.03, 0.045, 0.045, 0.075], [0.04, 0.045, 0.04, 0.06], [0.11, 0.045, 0.035, 0.04], [0.17, 0.04, 0.03, 0.025], [0.2, 0.03, 0.022, 0.018]];
    ropa.tubo(zp.map(([z, rx, ry, y]) => [[tob[0], y, z], rx, ry, zapato, z > 0.09 ? junta(z, 0.11, 'dedos' + k, 'pie' + k, 0.03) : [['pie' + k, 1]]]), 'z', 12);
    // brazo: manga corta de la camiseta hasta medio brazo, luego piel
    const hom = P('brazo' + k), cod = P('antebrazo' + k), mun = P('mano' + k), largoB = hom[1] - mun[1];
    const brazo = [[0.0, 0.056, 0.054, 'r'], [0.12, 0.05, 0.048, 'r'], [0.2, 0.047, 0.045, 'r'], [0.205, 0.042, 0.042, 'p'], [0.28, 0.038, 0.038, 'p'], [0.38, 0.036, 0.034, 'p'], [0.5, 0.032, 0.03, 'p'], [0.53, 0.026, 0.022, 'p']];
    for (const [lote, cual] of [[ropa, 'r'], [carne, 'p']]) {
      const tramo = brazo.filter(a => a[3] === cual); if (cual === 'p') tramo.unshift([0.19, 0.046, 0.045, 'p']);
      lote.tubo(tramo.map(([t, rx, rz]) => {
        const y = hom[1] - t * largoB / 0.53, c = y > cod[1] ? lerp3(cod, hom, (y - cod[1]) / (hom[1] - cod[1])) : lerp3(mun, cod, (y - mun[1]) / (cod[1] - mun[1]));
        const pesos = y > 1.36 ? junta(y, 1.42, 'clav' + k, 'brazo' + k, 0.05) : y > 1.0 ? junta(y, cod[1], 'brazo' + k, 'antebrazo' + k, 0.05) : junta(y, mun[1], 'antebrazo' + k, 'mano' + k, 0.02);
        return [c, rx, rz, cual === 'r' ? camisa : piel, pesos];
      }));
    }
    // mano: palma y dedos juntos, y el pulgar
    carne.bola([mun[0] + 0.005 * s, mun[1] - 0.07, mun[2] + 0.005], 0.05, piel, 'mano' + k, [0.45, 1.15, 0.85]);
    carne.bola([mun[0] - 0.005 * s, mun[1] - 0.045, mun[2] + 0.035], 0.022, piel, 'mano' + k, [0.8, 1.4, 0.8]);
  }
  // tronco: cadera, cintura, pecho, hombros (sección ovalada); camiseta por encima del cinturón
  const tronco = [[0.86, 0.13, 0.095, pantalon], [0.93, 0.145, 0.104, pantalon], [1.0, 0.145, 0.102, pantalon], [1.01, 0.148, 0.104, cinturon], [1.03, 0.147, 0.104, cinturon],
    [1.04, 0.146, 0.104, camisa], [1.12, 0.143, 0.104, camisa], [1.22, 0.155, 0.112, camisa], [1.32, 0.168, 0.118, camisa], [1.4, 0.175, 0.112, camisa], [1.45, 0.16, 0.1, camisa], [1.49, 0.09, 0.07, camisa]];
  ropa.tubo(tronco.map(([y, rx, rz, c]) => [[0, y, -0.01 + (y > 1.2 ? -0.01 : 0)], rx, rz, c, y < 1.05 ? junta(y, 1.04, 'columna', 'cadera', 0.06) : y < 1.3 ? junta(y, 1.24, 'pecho', 'columna', 0.08) : y < 1.47 ? [['pecho', 1]] : junta(y, 1.5, 'cuello', 'pecho', 0.02)]), 'y', 18);
  // cuello y cabeza (con pelo, orejas, nariz, ojos, cejas y boca)
  carne.tubo([[[0, 1.46, -0.015], 0.05, 0.05, piel, [['pecho', 1]]], [[0, 1.52, -0.012], 0.048, 0.05, piel, [['cuello', 1]]], [[0, 1.6, -0.005], 0.046, 0.048, piel, junta(1.6, 1.59, 'cabeza', 'cuello', 0.02)]]);
  const cb = [0, 1.69, 0.005];
  carne.bola(cb, 0.1, piel, 'cabeza', [0.86, 1.12, 1.0]);
  carne.bola([cb[0], cb[1] - 0.075, cb[2] + 0.025], 0.06, piel, 'cabeza', [1.05, 0.8, 1.0]); // mandíbula
  ropa.bola([cb[0], cb[1] + 0.012, cb[2] - 0.01], 0.106, pelo, 'cabeza', [0.9, 1.08, 1.02], [0, Math.PI * 0.52]);
  for (const s of [1, -1]) {
    carne.bola([0.085 * s, cb[1] - 0.005, cb[2] - 0.005], 0.022, piel, 'cabeza', [0.5, 1.2, 0.9]);
    ropa.bola([0.034 * s, cb[1] + 0.005, cb[2] + 0.092], 0.012, C(0x1a1410), 'cabeza', [1.3, 0.8, 0.5]); // ojos
    ropa.bola([0.034 * s, cb[1] + 0.03, cb[2] + 0.095], 0.014, pelo, 'cabeza', [1.6, 0.35, 0.5]);       // cejas
  }
  carne.bola([0, cb[1] - 0.025, cb[2] + 0.1], 0.018, piel, 'cabeza', [0.8, 1.3, 1.1]); // nariz
  ropa.bola([0, cb[1] - 0.06, cb[2] + 0.088], 0.012, C(0x8a4a40), 'cabeza', [2.2, 0.5, 0.6]); // boca

  const grupo = new THREE.Group(); grupo.add(huesos.cadera); grupo.updateMatrixWorld(true);
  const esqueleto = new THREE.Skeleton(lista);
  const mRopa = ropa.malla(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 }), esqueleto);
  const mPiel = carne.malla(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 }), esqueleto);
  grupo.add(mRopa, mPiel);
  return { grupo, huesos };
}

const suave = (a, b, k) => a + (b - a) * k;

export class Personaje {
  constructor(op = {}) {
    op = { piel: 0xd2a07c, camisa: 0x2f5d8a, pantalon: 0x34405a, zapato: 0x2a2624, pelo: 0x3b2a1e, ...op };
    this.obj = new THREE.Group();
    const { grupo, huesos } = construir(op); this.cuerpo = grupo; this.h = huesos; this.obj.add(grupo);
    this.pos = new V3(); this.vy = 0; this.suelo = true; this.rumbo = 0; this.vel = 0; this.fase = 0;
    this.mezcla = { andar: 0, correr: 0, aire: 0 }; this.giroV = 0; this.acel = 0; this.t = 0; this.aterriza = 0;
  }

  colocar(x, z, relieve) { this.pos.set(x, relieve.altura(x, z), z); this.obj.position.copy(this.pos); }

  // c: controles leídos; yawCam: hacia dónde mira la cámara (el "adelante" del stick)
  actualizar(dt, c, yawCam, relieve, choques, nivelAgua = null) {
    const { x, y } = c.mover, fuerza = Math.min(1, Math.hypot(x, y));
    // con el stick a medias se anda más despacio; con teclado siempre a tope
    const vObj = fuerza > 0.05 ? (c.correr ? CORRER : ANDAR) * fuerza : 0;
    const vAnt = this.vel, acel = this.suelo ? 7 : 1.5; this.vel += (vObj - this.vel) * Math.min(1, acel * dt);
    this.acel = suave(this.acel, (this.vel - vAnt) / Math.max(dt, 1e-3), Math.min(1, dt * 6));
    const rAnt = this.rumbo;
    if (fuerza > 0.05) {
      const dir = Math.atan2(-x, y) + yawCam; // rumbo 0 = hacia +z; la derecha de la cámara es el ángulo menor
      let d = dir - this.rumbo; d = Math.atan2(Math.sin(d), Math.cos(d));
      this.rumbo += d * Math.min(1, GIRO * dt);
    }
    this.giroV = suave(this.giroV, (this.rumbo - rAnt) / Math.max(dt, 1e-3), Math.min(1, dt * 8));
    const ant = this.pos.clone();
    this.pos.x += Math.sin(this.rumbo) * this.vel * dt; this.pos.z += Math.cos(this.rumbo) * this.vel * dt;
    choques.resolver(this.pos, RADIO);
    const L = relieve.max - 20; this.pos.x = Math.max(-L, Math.min(L, this.pos.x)); this.pos.z = Math.max(-L, Math.min(L, this.pos.z));
    // cuestas muy fuertes no se suben andando (más de ~50°)
    const g = relieve.altura(this.pos.x, this.pos.z), paso = Math.hypot(this.pos.x - ant.x, this.pos.z - ant.z);
    if (this.suelo && paso > 1e-4 && (g - relieve.altura(ant.x, ant.z)) / paso > 1.2) { this.pos.x = ant.x; this.pos.z = ant.z; this.vel *= 0.5; }
    // en el embalse se puede entrar hasta las rodillas, no más (nadar vendrá después)
    else if (nivelAgua != null && g < nivelAgua - 0.6 && g < relieve.altura(ant.x, ant.z)) { this.pos.x = ant.x; this.pos.z = ant.z; this.vel *= 0.5; }
    const gy = relieve.altura(this.pos.x, this.pos.z);
    if (this.suelo && c.saltar) { this.vy = SALTO; this.suelo = false; }
    if (!this.suelo) { this.vy -= GRAV * dt; this.pos.y += this.vy * dt; if (this.pos.y <= gy) { this.aterriza = Math.min(1, -this.vy / 8); this.pos.y = gy; this.vy = 0; this.suelo = true; } }
    else if (gy < this.pos.y - 0.6) { this.suelo = false; this.vy = 0; }
    else this.pos.y = gy;
    this.animar(dt);
    this.obj.position.copy(this.pos); this.obj.rotation.y = this.rumbo;
  }

  animar(dt) {
    const h = this.h, v = this.vel, m = this.mezcla, k = Math.min(1, dt * 6);
    this.t += dt; this.aterriza = Math.max(0, this.aterriza - dt * 3);
    m.andar = suave(m.andar, this.suelo ? THREE.MathUtils.clamp(v / 1.2, 0, 1) : 0, k);
    m.correr = suave(m.correr, this.suelo ? THREE.MathUtils.smoothstep(v, 2.6, 5.2) : 0, k);
    m.aire = suave(m.aire, this.suelo ? 0 : 1, Math.min(1, dt * 10));
    // la fase avanza con la distancia recorrida: un ciclo (dos pasos) mide ~1,6 m andando y 2,9 m corriendo
    const ciclo = suave(1.3 + v * 0.13, 2.9, m.correr);
    if (this.suelo) this.fase = (this.fase + v * dt / ciclo * Math.PI * 2) % (Math.PI * 2);
    const f = this.fase, a = m.andar, r = m.correr, s = Math.sin(f), c2 = Math.cos(2 * f);
    for (const b of Object.values(h)) { b.rotation.set(0, 0, 0); b.position.copy(b.userData.reposo); }

    // amplitudes que van de andar a correr
    const muslo = suave(0.42, 0.85, r) * a, rodSw = suave(0.9, 1.7, r) * a, rodApoyo = suave(0.12, 0.35, r) * a, brazo = suave(0.35, 0.9, r) * a, codo = suave(0.25, 1.35, r);
    const respira = Math.sin(this.t * 1.6) * (1 - a) * 0.012;
    // cadera: sube y baja (andando más alta a mitad de apoyo; corriendo al revés), se balancea y gira con cada paso
    const bote = suave(0.018 * c2, -0.045 * c2, r) * a, flex = this.aterriza * 0.18;
    h.cadera.position.y += bote - 0.015 * r - flex * 0.6;
    h.cadera.position.x += Math.sin(f) * 0.022 * a * (1 - r);
    h.cadera.rotation.y = s * 0.12 * a; h.cadera.rotation.z = -Math.cos(f) * 0.05 * a * (1 - r * 0.5);
    // tronco: inclinado al correr, al acelerar y hacia dentro en las curvas; contrarrota a la cadera
    const incl = 0.05 * a + 0.2 * r + THREE.MathUtils.clamp(this.acel * 0.03, -0.12, 0.18) + m.aire * 0.08;
    const curva = THREE.MathUtils.clamp(-this.giroV * v * 0.03, -0.25, 0.25);
    h.cadera.rotation.x = incl * 0.4; h.columna.rotation.x = incl * 0.3 + respira; h.pecho.rotation.x = incl * 0.3 - respira * 1.5;
    h.columna.rotation.z = curva * 0.6; h.columna.rotation.y = -s * 0.08 * a; h.pecho.rotation.y = -s * 0.12 * a;
    h.cadera.rotation.z += curva * 0.5;
    // cabeza: compensa para mirar al frente; en reposo mira un poco alrededor
    h.cuello.rotation.x = -incl * 0.55; h.cabeza.rotation.x = -incl * 0.35; h.cuello.rotation.y = s * 0.09 * a; h.cabeza.rotation.z = -curva * 0.6;
    h.cabeza.rotation.y = Math.sin(this.t * 0.3) * 0.15 * (1 - a);

    for (const [lado, sg, fl] of [['I', 1, 0], ['D', -1, Math.PI]]) {
      const ff = f + fl, sn = Math.sin(ff), cs = Math.cos(ff);
      // pierna: el muslo va hacia delante cuando sn > 0 (rotación x negativa = hacia delante, el personaje mira a +z)
      const swing = Math.max(0, cs) ** 1.3; // fase de vuelo: la pierna avanza con la rodilla doblada
      h['muslo' + lado].rotation.x = -sn * muslo - swing * 0.12 * a - flex * 0.9;
      h['pierna' + lado].rotation.x = swing * rodSw + Math.max(0, -cs) * Math.max(0, sn) * rodApoyo * 2 + rodApoyo * 0.3 + flex * 1.6;
      // pie: plano en el apoyo, punta arriba antes de pisar, despegue con la punta al final
      const despegue = Math.max(0, -sn) * Math.max(0, -cs);
      h['pie' + lado].rotation.x = -h['muslo' + lado].rotation.x * 0.25 - h['pierna' + lado].rotation.x * 0.55 + despegue * 0.5 * a - Math.max(0, sn) * (cs > 0 ? 0.25 : 0) * a - flex * 0.6;
      h['dedos' + lado].rotation.x = -despegue * 0.6 * a;
      h['muslo' + lado].rotation.z = sg * (0.02 + 0.04 * r);
      // brazo: al revés que la pierna de su lado, el codo más doblado al correr; caídos y algo separados del cuerpo
      h['brazo' + lado].rotation.x = sn * brazo - 0.05 * r - m.aire * 0.4;
      h['brazo' + lado].rotation.z = sg * (0.07 + 0.05 * r + m.aire * 0.5);
      h['antebrazo' + lado].rotation.x = -(0.12 + codo * (0.6 + 0.4 * Math.max(0, sn)) * Math.max(a, 0.15)) - m.aire * 0.5;
      h['mano' + lado].rotation.z = sg * 0.1; h['mano' + lado].rotation.y = -sg * 0.2;
      h['clav' + lado].rotation.y = -sg * sn * 0.06 * a; h['clav' + lado].rotation.z = sg * respira * 2;
      // en el aire: una pierna recogida y la otra estirada
      if (m.aire > 0.01) {
        const up = this.vy > 0 ? 1 : 0.6;
        h['muslo' + lado].rotation.x = suave(h['muslo' + lado].rotation.x, (sg > 0 ? -0.7 : 0.15) * up, m.aire);
        h['pierna' + lado].rotation.x = suave(h['pierna' + lado].rotation.x, sg > 0 ? 1.1 : 0.35, m.aire);
      }
    }
  }
}
