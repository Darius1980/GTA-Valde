// (1.47) Lanchas en los embalses: amarradas en un embarcadero de madera en la orilla, junto a un camino o carretera.
// Se sube con E / 🚪 como a un coche; solo navega por el agua (embalses y lagunas de outer.js) y para bajarse hay que
// arrimarla a la orilla. Si se deja lejos, al rato vuelve sola a su embarcadero.
import { reflejar } from './reflejos.js';
import * as THREE from 'three';
import { makeCharacter } from './models.js';

// orillas de los embalses junto a una vía (sacadas de outer.json: vértice de la orilla a menos de 20 m de un camino)
export const BOAT_SPOTS = [
  { x: -1659, z: -1839, name: 'Embalse de Agavanzal (N-630)' },
  { x: 3057, z: -857, name: 'Embalse de Agavanzal (Villar de Farfón)' },
  { x: -4766, z: -2956, name: 'Embalse de Valparaíso (El Cabezo)' },
  { x: -7251, z: -3458, name: 'Embalse de Valparaíso (Valparaíso)' },
];

const mat = (c, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
function box(g, w, h, d, m, x, y, z) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; }

// casco: secciones en V de popa (z = -2.3) a proa (z = +2.5); la proa se estrecha y se levanta
function hullGeometry() {
  const N = 14, pos = [], col = [], idx = [], white = [0.95, 0.95, 0.93], blue = [0.1, 0.32, 0.6], red = [0.55, 0.12, 0.1];
  const sec = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, z = -2.3 + 4.8 * t;
    const w = 0.95 * (t < 0.55 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.55) / 0.45) ** 2))) + 0.02;
    const top = 0.55 + 0.25 * Math.max(0, t - 0.6) ** 2 * 6, keel = -0.32 + 0.62 * Math.max(0, t - 0.65) ** 1.5 / 0.35 ** 1.5;
    // gunwale, franja, pantoque, quilla (de babor a estribor)
    sec.push([[-w, top], [-w * 0.98, top - 0.16], [-w * 0.86, 0.02], [0, keel], [w * 0.86, 0.02], [w * 0.98, top - 0.16], [w, top]].map(([x, y]) => [x, y, z]));
  }
  const cols = [blue, blue, white, red, red, white, blue];
  for (const s of sec) s.forEach((p, k) => { pos.push(...p); col.push(...cols[k]); });
  const M = 7;
  for (let i = 0; i < N; i++) for (let k = 0; k < M - 1; k++) {
    const a = i * M + k, b = a + 1, c = a + M, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  // espejo de popa
  const o = pos.length / 3; for (const p of sec[0]) { pos.push(...p); col.push(...white); }
  for (let k = 1; k < M - 1; k++) idx.push(o, o + k + 1, o + k);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals(); return g;
}
export function makeBoat(personScale = 1) {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(hullGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, side: THREE.DoubleSide }));
  hull.castShadow = true; g.add(hull);
  const wood = mat(0x9a7a52, 0.8), grey = mat(0x30343a, 0.5), glass = new THREE.MeshStandardMaterial({ color: 0x9fc4d8, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.45 });
  box(g, 1.6, 0.04, 3.6, wood, 0, 0.12, -0.25); // suelo
  // consola con parabrisas y volante
  box(g, 0.7, 0.75, 0.55, mat(0xeeeeea, 0.4), 0.3, 0.5, 0.35);
  const ws = box(g, 0.74, 0.32, 0.03, glass, 0.3, 1.0, 0.58); ws.rotation.x = -0.35; ws.castShadow = false;
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 6, 16), grey); wheel.position.set(0.3, 0.98, 0.06); wheel.rotation.x = -0.6;
  const spoke = box(wheel, 0.32, 0.03, 0.03, grey, 0, 0, 0); spoke.castShadow = false; g.add(wheel);
  // asientos
  box(g, 0.55, 0.4, 0.5, mat(0xe8e2d4, 0.7), 0.3, 0.32, -0.45); box(g, 0.55, 0.45, 0.12, mat(0xe8e2d4, 0.7), 0.3, 0.6, -0.72);
  box(g, 1.5, 0.35, 0.5, mat(0xe8e2d4, 0.7), 0, 0.3, -1.8); // banco de popa
  // fueraborda
  const mot = new THREE.Group(); mot.position.set(0, 0.6, -2.42); g.add(mot);
  box(mot, 0.38, 0.5, 0.45, mat(0x16181c, 0.35, 0.2), 0, 0.15, -0.1); box(mot, 0.1, 0.9, 0.16, grey, 0, -0.45, -0.18);
  const prop = box(mot, 0.36, 0.06, 0.04, mat(0x888888, 0.3, 0.8), 0, -0.82, -0.12);
  // barandilla de proa
  const rail = mat(0xcfd4d8, 0.25, 0.9);
  for (const sx of [-1, 1]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 5), rail); r.rotation.x = Math.PI / 2 - 0.1; r.rotation.z = sx * 0.3; r.position.set(sx * 0.5, 0.84, 1.55); g.add(r); }
  // piloto (solo cuando la llevas)
  const rider = makeCharacter({ shirt: 0x2a5d8a, pants: 0x2e2e33 }); rider.scale.setScalar(personScale); rider.position.set(0.3, 0.14, -0.25); rider.visible = false; g.add(rider);
  g.userData = { cabin: true, seat: [0.3, 1.6, -0.3], wheelMesh: wheel, prop, rider };
  return g;
}

// estela: dos franjas de espuma en V y la espuma de popa, más visibles cuanto más corre.
// (3.3.89) Las burbujas (map) se desplazan alejándose de la popa a la velocidad de la lancha (quedan quietas en el agua)
// y el difuminado (alphaMap) va aparte y fijo: antes el degradado iba dentro de la misma textura que se movía y la
// espuma corría hacia la lancha, al revés.
let _foam, _fade;
function foamTex() {
  if (_foam) return _foam;
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d');
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${0.9 * Math.random()})`; g.beginPath(); g.arc(Math.random() * 64, Math.random() * 256, 1 + Math.random() * 3, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return (_foam = t);
}
// arriba de la textura (v = 1) es el lado de la popa: opaco; se apaga hacia la cola de la estela
function fadeTex() {
  if (_fade) return _fade;
  const c = document.createElement('canvas'); c.width = 4; c.height = 128; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#fff'); gr.addColorStop(0.15, '#eee'); gr.addColorStop(1, '#000');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 128); return (_fade = new THREE.CanvasTexture(c));
}
function makeWake() {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ map: foamTex(), alphaMap: fadeTex(), transparent: true, opacity: 0, depthWrite: false });
  const arms = [];
  for (const sx of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 18), m); p.rotation.x = -Math.PI / 2; p.rotation.z = Math.PI - sx * 0.32; // (1.64) los brazos salen juntos de la popa y se abren hacia atrás
    p.position.set(sx * 3.4, 0.05, -10.5); p.renderOrder = 3; g.add(p); arms.push(p);
  }
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 14), m); back.rotation.x = -Math.PI / 2; back.rotation.z = Math.PI; back.position.set(0, 0.06, -9.2); back.renderOrder = 3; g.add(back); arms.push(back);
  // remolino de la hélice justo detrás del espejo de popa: se ve también al arrancar y en marcha atrás
  const ct = foamTex().clone(); ct.needsUpdate = true; ct.repeat.set(1, 0.6);
  const cm = new THREE.MeshBasicMaterial({ map: ct, alphaMap: fadeTex(), transparent: true, opacity: 0, depthWrite: false });
  const churn = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 4), cm); churn.rotation.x = -Math.PI / 2; churn.rotation.z = Math.PI; churn.position.set(0, 0.07, -4.4); churn.renderOrder = 3; g.add(churn);
  g.userData = { mat: m, arms, churn, cmat: cm }; return g;
}

// (3.3.89) tres marchas como los coches (Q / botón de marcha / X del mando): punta de cada una en m/s y lo rápido que llega
const TOP = [0, 9.7, 18, 26.4], RATE = [0, 0.9, 0.42, 0.26]; // 35, 65 y 95 km/h

export class Boat {
  constructor({ world, outer, spot, personScale = 1 }) {
    this.world = world; this.outer = outer; this.name = spot.name; this.boat = true;
    this.kind = 'lancha'; this.color = 0xffffff; this.s = 0.85; this.fuel = 1; this.health = 100; this.driver = false;
    this.pos = new THREE.Vector3(); this.heading = 0; this.speed = 0; this.steer = 0; this.throttle = 0; this.t = Math.random() * 10; this.marcha = 1;
    this.mesh = reflejar(makeBoat(personScale)); this.wake = makeWake(); // va aparte (en la escena), plana sobre el agua aunque la lancha cabecee
    this.ok = this.#moor(spot);
  }
  get wrecked() { return false; }
  get gear() { return this.marcha; } // (3.3.89) marcha elegida: 1ª, 2ª o 3ª
  set gear(g) { this.marcha = Math.max(1, Math.min(3, g | 0)) || 1; }
  // agua navegable: dentro de un embalse y con el fondo por debajo de la lámina (la orilla del mapa suele quedar
  // más afuera que el agua que se ve: allí asoma el terreno y la lancha encallaría en seco)
  water(x, z) { const wy = this.outer.waterAt(x, z); const T = this.world.terrain; return wy != null && (T.meshGround ? T.meshGround(x, z) : T.height(x, z)) < wy - 0.25 ? wy : null; } // (1.64) el suelo sin los puentes: por debajo se pasa
  // busca el agua junto al punto de la orilla, la dirección que más se adentra y pone el embarcadero
  #moor(spot) {
    let sx = spot.x, sz = spot.z, found = this.water(sx, sz) != null;
    for (let r = 4; r <= 400 && !found; r += 4) for (let a = 0, A = Math.max(16, r / 3 | 0); a < A && !found; a++) { const x = spot.x + Math.cos(a / A * 6.283) * r, z = spot.z + Math.sin(a / A * 6.283) * r; if (this.water(x, z) != null) { sx = x; sz = z; found = true; } }
    if (!found) return false;
    let best = -1, ba = 0;
    for (let a = 0; a < 32; a++) {
      const ux = Math.sin(a / 32 * 6.283), uz = Math.cos(a / 32 * 6.283); let n = 0;
      for (let d = 4; d <= 60; d += 4) if (this.water(sx + ux * d, sz + uz * d) != null) n++; else break;
      if (n > best) { best = n; ba = a / 32 * 6.283; }
    }
    const ux = Math.sin(ba), uz = Math.cos(ba);
    // la orilla: hacia atrás hasta salir del agua
    let shore = 0; while (shore > -30 && this.water(sx + ux * (shore - 1), sz + uz * (shore - 1)) != null) shore--;
    const x0 = sx + ux * shore, z0 = sz + uz * shore, wy = this.water(sx, sz);
    this.wy = wy; this.shore = [x0 - ux * 2.5, z0 - uz * 2.5]; // donde se baja uno
    // embarcadero de tablas sobre postes, de la orilla hacia dentro
    const L = 11, jetty = new THREE.Group(), wood = mat(0x8a6a44, 0.9), post = mat(0x5a4630, 0.9);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, L + 6), wood); deck.position.set(0, 0.55, L / 2 - 3); deck.castShadow = deck.receiveShadow = true; jetty.add(deck);
    for (let k = 0; k <= L; k += 2.75) for (const s of [-0.72, 0.72]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 3, 6), post); p.position.set(s, -0.85, k); p.castShadow = true; jetty.add(p); }
    jetty.position.set(x0 - ux * 1.5, wy, z0 - uz * 1.5); jetty.rotation.y = ba; this.jetty = jetty;
    // la lancha, amarrada a un lado del embarcadero, con la proa hacia el agua
    const rx = Math.cos(ba), rz = -Math.sin(ba);
    this.home = [x0 + ux * (L - 3.5) + rx * 2.1, z0 + uz * (L - 3.5) + rz * 2.1, ba];
    this.dock(); return true;
  }
  dock() { const [x, z, h] = this.home; this.pos.set(x, this.wy, z); this.heading = h; this.speed = 0; this.marcha = 1; this.steer = 0; this.place(0); }
  // ¿puede bajarse aquí? el punto de tierra firme más cercano (o null si está lejos de la orilla)
  exitPoint() {
    if (this.docked) return this.shore; // en el embarcadero
    let best = null, bd = 1e9;
    for (let a = 0; a < 24; a++) {
      const ux = Math.sin(a / 24 * 6.283), uz = Math.cos(a / 24 * 6.283);
      for (let d = 1; d <= 9; d++) {
        const x = this.pos.x + ux * d, z = this.pos.z + uz * d;
        if (this.water(x, z) == null) { if (d < bd && !this.world.colliders.inside(x + ux * 1.5, z + uz * 1.5)) { bd = d; best = [x + ux * 1.5, z + uz * 1.5]; } break; }
      }
    }
    return best;
  }
  get docked() { return Math.hypot(this.pos.x - this.home[0], this.pos.z - this.home[1]) < 6; }
  update(dt, input) {
    this.t += dt;
    if (input && this.driver) {
      const a = input.axes(); this.throttle = a.y;
      this.steer += (a.x * 0.55 - this.steer) * Math.min(1, dt * 4);
      if ((input.brake || (a.y < 0 && this.speed > 0)) && this.marcha > 1 && this.speed < TOP[this.marcha - 1] * 0.85) this.marcha--; // al frenar baja sola, como los coches
      if (input.brake) this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), 6 * dt);
      else if (a.y > 0) { // (3.3.89) se acerca a la punta de la marcha; en 3ª arranca perezosa, por encima de la punta (al reducir) frena el agua
        const top = TOP[this.marcha] * a.y, v = this.speed;
        if (v < top) this.speed += Math.min(6.5, (top - v) * RATE[this.marcha] * (this.marcha === 3 && v < 9 ? 0.45 + 0.55 * Math.max(0, v) / 9 : 1)) * dt;
      }
      else if (a.y < 0) this.speed += a.y * (this.speed > 0 ? 5 : 1.8 * (1 + this.speed / 4)) * dt; // marcha atrás despacio
    } else { this.throttle = 0; this.steer *= 0.9; }
    if (!(this.driver && this.throttle > 0 && this.speed > 0 && this.speed <= TOP[this.marcha] * this.throttle)) this.speed -= (0.006 * this.speed * Math.abs(this.speed) + 0.06 * this.speed) * dt; // el agua frena (sin gas, en marcha atrás o pasado de la punta)
    if (Math.abs(this.speed) < 0.03 && !this.throttle) this.speed = 0;
    // gira más cuanto más corre (el timón necesita agua), y al revés en marcha atrás
    const turn = -this.steer * Math.min(1, Math.abs(this.speed) / 4) * Math.sign(this.speed || 1) * 1.15;
    this.heading += turn * dt;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading), nx = this.pos.x + fx * this.speed * dt, nz = this.pos.z + fz * this.speed * dt;
    // la proa (o la popa, marcha atrás) toca tierra: encalla y rebota un poco
    const tip = Math.sign(this.speed) * 2.6;
    if (this.speed && this.water(nx + fx * tip, nz + fz * tip) == null) {
      if (this.driver && Math.abs(this.speed) > 4 && this.onBump) this.onBump();
      this.speed *= -0.15;
    } else { this.pos.x = nx; this.pos.z = nz; }
    const wy = this.water(this.pos.x, this.pos.z); if (wy != null) this.wy = wy;
    this.place(dt);
  }
  // flota: balanceo con las olas, levanta la proa al planear y se inclina en las curvas
  place(dt) {
    const v = Math.abs(this.speed), t = this.t;
    const plane = Math.min(1, v / 9) * (1 - Math.max(0, v - 12) / 20), w = this.world.wind ?? 0.5;
    this.pos.y = this.wy - 0.12 + Math.sin(t * 1.7) * 0.04 * (1 + w) + plane * 0.12;
    this.mesh.position.copy(this.pos);
    const pitch = -plane * 0.09 - Math.max(0, this.throttle) * 0.02 + Math.sin(t * 1.3) * 0.015 * (1 + w), roll = this.steer * Math.min(1, v / 8) * 0.18 + Math.sin(t * 1.1 + 1) * 0.02 * (1 + w);
    this.mesh.rotation.set(pitch, this.heading, roll, 'YXZ');
    const u = this.mesh.userData; if (u.wheelMesh) u.wheelMesh.rotation.z = -this.steer * 3;
    if (u.prop) u.prop.rotation.z += dt * (this.driver ? 8 + v * 4 : 0);
    this.wake.position.set(this.pos.x, this.wy, this.pos.z); this.wake.rotation.y = this.heading;
    const W = this.wake.userData, wm = W.mat, fwd = this.speed > 0.5, thr = this.driver ? Math.abs(this.throttle) : 0;
    wm.opacity = fwd ? Math.min(0.8, v / 10) : 0; for (const p of W.arms) p.visible = fwd;
    // la espuma queda quieta en el agua: se aleja de la popa a la velocidad de la lancha (brazos de 18 m, textura de 1 vuelta)
    if (fwd) wm.map.offset.y = (wm.map.offset.y + dt * this.speed / 17) % 1;
    // remolino de popa: con gas (también parado o marcha atrás); en marcha atrás el agua de la hélice va hacia la lancha
    W.cmat.opacity = Math.min(0.75, thr * 0.5 + v / 14); W.churn.visible = W.cmat.opacity > 0.03;
    W.cmat.map.offset.y = (W.cmat.map.offset.y + dt * (this.speed < -0.2 || this.throttle < 0 ? -1.6 : 0.8 + Math.max(0, this.speed) / 6)) % 1;
    this.wake.visible = fwd || W.churn.visible;
  }
}
