// Helicóptero ligero (tipo Bell 206 / Robinson) aparcado en la explanada de cada aeródromo, junto a la avioneta.
// Se pilota como un dron grande: ▲/▼ (Shift/Espacio, gatillos) suben y bajan, el joystick adelante/atrás
// lo inclina para avanzar o retroceder y a los lados lo gira. Hay que esperar a que el rotor coja vueltas.
import { reflejar } from './reflejos.js';
import * as THREE from 'three';
import { textTex } from './models.js';
import { marcar, reparar, vuelo } from './aerodanos.js';

const mat = (c, r = 0.6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
function rod(g, a, b, r, m, seg = 8) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, seg), m); o.position.copy(A).add(B).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); o.castShadow = true; g.add(o); return o;
}

const R_MAIN = 5.0; // radio del rotor principal (m, antes de escalar)
// +z es el morro; el patín toca el suelo en y = 0
export function makeHeli() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const paint = mat(0x1d4f91, 0.35, 0.1), white = mat(0xf2f2ee, 0.35, 0.05), yellow = mat(0xf5c542, 0.4), gray = mat(0x8a8e92, 0.35, 0.7), dark = mat(0x22262a, 0.6, 0.3);
  const glass = new THREE.MeshStandardMaterial({ color: 0x1a2a38, roughness: 0.08, metalness: 0.6, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
  const add = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; body.add(o); return o; };
  // cabina: huevo pintado; delante y por arriba la burbuja de cristal
  const paintD = paint.clone(); paintD.side = THREE.DoubleSide; // por dentro también (vista del piloto)
  const CS = [0.95, 0.92, 1.75], CY = 1.45, CZ = 0.3, F0 = Math.PI / 2 - 1.65, FL = 3.3, GT = 1.67; // la burbuja: por delante y los lados (puertas de cristal), hasta algo bajo el ecuador
  for (const [ps, pl, ts, tl] of [[F0 + FL, Math.PI * 2 - FL, 0, Math.PI], [F0, FL, GT, Math.PI - GT]]) { const o = add(new THREE.SphereGeometry(1, 28, 18, ps, pl, ts, tl), paintD, 0, CY, CZ); o.scale.set(...CS); }
  const bub = new THREE.Mesh(new THREE.SphereGeometry(1.005, 28, 18, F0, FL, 0, GT), glass); bub.position.set(0, CY, CZ); bub.scale.set(...CS); bub.renderOrder = 2; body.add(bub);
  const band = add(new THREE.CylinderGeometry(0.965, 0.965, 0.14, 28, 1, true), yellow, 0, 1.28, CZ); band.scale.set(1, 1, 1.78); // franja amarilla
  // carenado del motor y el mástil
  const eng = add(new THREE.BoxGeometry(0.9, 0.55, 1.7), paint, 0, 2.35, -0.6); eng.scale.set(1, 1, 1);
  const engC = add(new THREE.CylinderGeometry(0.42, 0.45, 1.7, 16), paint, 0, 2.38, -0.6); engC.rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.22, 0.12, 0.5, 12), gray, 0, 2.15, -1.55).rotation.x = Math.PI / 2; // escape
  add(new THREE.CylinderGeometry(0.08, 0.1, 0.65, 10), gray, 0, 2.95, -0.25); // mástil
  // cola: botalón que se estrecha, deriva, estabilizador y rotor de cola
  const boom = rod(body, [0, 2.0, -1.4], [0, 2.05, -6.3], 0.2, white, 12); boom.geometry = new THREE.CylinderGeometry(0.11, 0.26, 4.95, 12);
  const finSh = new THREE.Shape(); finSh.moveTo(0, 0); finSh.lineTo(-0.9, 1.1); finSh.lineTo(-1.25, 1.1); finSh.lineTo(-0.75, 0); finSh.lineTo(-1.0, -0.55); finSh.lineTo(-0.7, -0.55); finSh.lineTo(0, 0);
  const fin = add(new THREE.ExtrudeGeometry(finSh, { depth: 0.06, bevelEnabled: false }), paint, -0.03, 2.05, -5.7); fin.rotation.y = -Math.PI / 2;
  const stab = add(new THREE.BoxGeometry(1.9, 0.05, 0.5), paint, 0, 2.02, -4.9);
  for (const sd of [-1, 1]) add(new THREE.BoxGeometry(0.05, 0.4, 0.45), white, sd * 0.95, 2.1, -4.9);
  void stab;
  const tail = new THREE.Group(); tail.position.set(0.18, 2.35, -6.35); body.add(tail);
  for (const sd of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.75, 0.12), dark); b.position.y = sd * 0.38; tail.add(b); const t = new THREE.Mesh(new THREE.BoxGeometry(0.031, 0.1, 0.121), mat(0xd23a2a)); t.position.y = sd * 0.7; tail.add(t); }
  const tdisc = new THREE.Mesh(new THREE.CircleGeometry(0.78, 20), new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); tdisc.rotation.y = Math.PI / 2; tdisc.position.copy(tail.position); body.add(tdisc);
  // matrícula a los dos lados del botalón
  const regM = new THREE.MeshBasicMaterial({ map: textTex('EC-HVL', null, '#1d4f91', 512, 96), transparent: true, side: THREE.DoubleSide });
  for (const sd of [-1, 1]) { const r = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.3), regM); r.position.set(sd * 0.21, 2.02, -3.2); r.rotation.y = sd * Math.PI / 2; body.add(r); }
  // patines
  for (const sd of [-1, 1]) {
    rod(body, [sd * 1.05, 0.07, -1.35], [sd * 1.05, 0.07, 1.55], 0.05, gray);
    rod(body, [sd * 1.05, 0.07, 1.55], [sd * 1.05, 0.3, 1.95], 0.05, gray);
    for (const z of [-0.6, 1.05]) rod(body, [sd * 1.05, 0.07, z], [sd * 0.55, 0.85, z], 0.045, gray);
  }
  // rotor principal: dos palas largas y un disco borroso cuando gira deprisa
  const rotor = new THREE.Group(); rotor.position.set(0, 3.28, -0.25); body.add(rotor);
  rotor.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.16, 12), gray));
  for (const sd of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, R_MAIN), dark); b.position.z = sd * R_MAIN / 2; b.castShadow = true; rotor.add(b); const t = new THREE.Mesh(new THREE.BoxGeometry(0.301, 0.041, 0.25), mat(0xd23a2a)); t.position.z = sd * (R_MAIN - 0.15); rotor.add(t); }
  const disc = new THREE.Mesh(new THREE.CircleGeometry(R_MAIN, 40), new THREE.MeshBasicMaterial({ color: 0x1a1a1a, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); disc.rotation.x = -Math.PI / 2; disc.position.copy(rotor.position); disc.position.y += 0.02; body.add(disc);
  // luces: navegación (roja a la izquierda, verde a la derecha) y la baliza roja de la cola que destella
  for (const sd of [-1, 1]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: sd > 0 ? 0xff3020 : 0x30ff60 })); l.position.set(sd * 0.98, 1.95, -4.9); body.add(l); }
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2010 })); beacon.position.set(0, 2.7, -0.9); body.add(beacon);
  // cabina por dentro: consola, palanca, asientos (vista del piloto)
  { const pm = mat(0x3a3e44, 0.8), seatM = mat(0x4a3a2a, 0.9), dial = new THREE.MeshBasicMaterial({ color: 0xe8ecef });
    const con = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.22, 0.18), pm); con.position.set(0, 1.08, 1.6); con.rotation.x = -0.5; body.add(con);
    for (let i = 0; i < 6; i++) { const r = new THREE.Mesh(new THREE.RingGeometry(0.045, 0.058, 18), dial); r.position.set(0.22 - (i % 3) * 0.1, 1.13 - Math.floor(i / 3) * 0.08, 1.69 - Math.floor(i / 3) * 0.04); r.rotation.set(-0.5, Math.PI, 0); body.add(r); }
    rod(body, [0.35, 0.75, 1.0], [0.35, 1.15, 1.05], 0.02, pm); // cíclico
    for (const sd of [-1, 1]) { const se = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.6, 0.1), seatM); se.position.set(sd * 0.35, 1.3, -0.2); se.rotation.x = -0.12; body.add(se); const sb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 0.5), seatM); sb.position.set(sd * 0.35, 0.95, 0.05); body.add(sb); } }
  g.userData = { body, rotor, disc, tail, tdisc, beacon, parts: { fin, boom }, seat: [0.35, 1.6, 0.25] };
  return g;
}

// la H pintada en la explanada del aeródromo, y dónde aparca el helicóptero
export function buildHelipad(f, terrain) {
  const u = 58, v = f.w / 2 + 16, x = f.ax + f.ux * u + f.nx * v, z = f.az + f.uz * u + f.nz * v;
  f.heliPark = { x, z, h: Math.atan2(-f.nx, -f.nz) };
  const c = document.createElement('canvas'); c.width = c.height = 256; const q = c.getContext('2d');
  q.strokeStyle = '#f2f2ee'; q.lineWidth = 10; q.beginPath(); q.arc(128, 128, 112, 0, 7); q.stroke();
  q.fillStyle = '#f5c542'; q.font = 'bold 150px Valde, system-ui, sans-serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('H', 128, 136);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const R = 6.5, N = 12, pos = [], uv = [], idx = [];
  const ang = Math.atan2(f.ux, f.uz), ca = Math.cos(ang), sa = Math.sin(ang);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const lx = (i / N - 0.5) * 2 * R, lz = (j / N - 0.5) * 2 * R, wx = x + lx * ca + lz * sa, wz = z - lx * sa + lz * ca;
    pos.push(wx, terrain.height(wx, wz) + 0.13, wz); uv.push(i / N, 1 - j / N);
    if (i && j) { const a = (j - 1) * (N + 1) + i - 1, b = a + 1, d = a + N + 1, e = d + 1; idx.push(a, d, b, b, d, e); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.8, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6 }));
  m.receiveShadow = true; m.renderOrder = 1;
  return m;
}

export class Heli {
  constructor({ world, f, scale = 0.85 }) {
    this.world = world; this.f = f; this.s = scale; this.heli = true;
    this.mesh = reflejar(makeHeli()); this.mesh.scale.setScalar(scale);
    this.pos = new THREE.Vector3(); this.rpm = 0; this.t = 0;
    this.reset();
  }
  reset() {
    const p = this.f.heliPark; this.pos.set(p.x, this.world.terrain.height(p.x, p.z), p.z);
    this.heading = p.h; this.pitch = 0; this.roll = 0; this.speed = 0; this.side = 0; this.vy = 0; this.yawRate = 0;
    this.throttle = 0; this.onGround = true; this.engine = false; this.rpm = 0;
    this.health = 100; this.hitCool = 0; this.pendingCrash = null; reparar(this); // (1.72) daños como la avioneta: los golpes pequeños abollan, uno fuerte lo estrella
    this.#pose(0);
  }
  get canExit() { return this.onGround && Math.abs(this.speed) < 3; }
  // (1.99) en el círculo de encargos de un aeródromo: incendios con el helibalde
  get atJob() { if (!this.onGround || Math.abs(this.speed) >= 3) return false; return (this.fields || [this.f]).some(f => f.job && Math.hypot(this.pos.x - f.job.x, this.pos.z - f.job.z) < 12); }
  get altitude() { return this.pos.y - this.world.terrain.height(this.pos.x, this.pos.z, this.pos.y); }
  get ready() { return this.rpm > 0.95; }
  #controls(input) {
    if (!input) return { x: 0, yaw: 0, strafe: 0, y: 0, up: 0, down: 0 };
    const k = input.keys, b = input.buttons, p = input.pad;
    const x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + input.move.x + (p?.lx || 0) + (b.right ? 1 : 0) - (b.left ? 1 : 0) + input.tilt.x; // (3.3.21) giroscopio
    const y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + input.move.y + (p?.ly || 0) + input.tilt.y;
    const up = Math.min(1, (b.gas ? 1 : 0) + (p?.rt || 0) + (k.has('ShiftLeft') || k.has('ShiftRight') ? 1 : 0));
    const down = Math.min(1, (b.rev ? 1 : 0) + (p?.lt || 0) + (k.has('Space') ? 1 : 0) + (p?.brake ? 1 : 0));
    const c = v => Math.max(-1, Math.min(1, v));
    // (3.1.8, Darío) con mando: stick izquierdo inclina (adelante/atrás avanza, a los lados se desplaza de lado) y el
    // derecho gira sobre el rotor a izquierda y derecha. Con teclado o pantalla táctil, como antes (los lados giran)
    if (p) { const kx = x - (p.lx || 0); return { x: c((p.rx || 0) + kx), yaw: c((p.rx || 0) + kx), strafe: c(p.lx || 0), y: c(y), up, down, pad: true }; }
    return { x: c(x), yaw: c(x), strafe: 0, y: c(y), up, down };
  }
  // puntas del rotor (en cruz), morro, cola y patines en el mundo
  #points() {
    const s = this.s, h = this.heading, fx = Math.sin(h), fz = Math.cos(h), rx = -fz, rz = fx, P = this.pos, sp = Math.sin(this.pitch), sr = Math.sin(this.roll);
    const R = R_MAIN * s * 0.95, ry = P.y + 3.28 * s, cz = -0.25 * s;
    const at = (f, r, y, part) => ({ x: P.x + fx * f + rx * r, z: P.z + fz * f + rz * r, y: y + sp * f - sr * r, part });
    return [at(cz + R, 0, ry, 'rotor'), at(cz - R, 0, ry, 'rotor'), at(cz, R, ry, 'rotor'), at(cz, -R, ry, 'rotor'),
      at(cz + R * 0.7, R * 0.7, ry, 'rotor'), at(cz + R * 0.7, -R * 0.7, ry, 'rotor'), at(cz - R * 0.7, R * 0.7, ry, 'rotor'), at(cz - R * 0.7, -R * 0.7, ry, 'rotor'),
      at(1.9 * s, 0, P.y + 1.2 * s, 'morro'), at(-6.5 * s, 0, P.y + 2.3 * s, 'cola'), at(0, 0, P.y + 0.3 * s, 'patín')];
  }
  #hit() {
    const C = this.world.colliders, T = this.world.terrain;
    for (const q of this.#points()) {
      const agl = q.y - T.height(q.x, q.z, q.y), part = q.part === 'rotor' ? 'el rotor' : q.part === 'cola' ? 'la cola' : 'el helicóptero';
      if (q.part === 'rotor' && agl < 0.2) return { why: 'Has tocado el suelo con el rotor', k: 1.6, q };
      if (q.part === 'cola' && agl < 0.05 && !this.onGround) return { why: 'Has tocado el suelo con la cola', k: 0.6, q };
      const a = C.inside?.(q.x, q.z);
      if (a && (a.roofY ? q.y < a.roofY(q.x, q.z) - 0.3 : agl < 11)) return { why: `Has chocado ${part} contra una casa`, k: 1.4, q };
      if (!a && agl < 3 && C.nearest(q.x, q.z, 0.3, 'building')) return { why: `Has chocado ${part} contra una casa`, k: 1.4, q };
      if (agl < 7 && C.nearest(q.x, q.z, 0.6, 'tree')) return { why: `Has chocado ${part} contra un árbol`, k: q.part === 'rotor' ? 0.9 : 1, q };
      if (C.wallAt ? C.wallAt(q.x, q.z, q.y, 0.9, agl) : agl < 2.5 && C.nearest(q.x, q.z, 0.4, 'wall')) return { why: `Has chocado ${part} contra un muro`, k: 0.9, q };
    }
    return null;
  }
  update(dt, input, toast) {
    const T = this.world.terrain, c = this.#controls(input);
    if (this.pendingCrash) { const why = this.pendingCrash; this.pendingCrash = null; return this.#crash(toast, why); } // (3.3.64) golpe fatal contra un coche u otro aparato
    const dv = vuelo(this, dt); // (3.3.64) rotor tocado: sustenta menos y vibra; sin rotor de cola se va girando
    this.t += dt;
    this.hitCool = Math.max(0, this.hitCool - dt); const pw = 0.55 + 0.45 * Math.max(0, this.health) / 100; // muy dañado sube y corre menos
    if (this.onGround && this.health < 100 && Math.hypot(this.pos.x - this.f.heliPark.x, this.pos.z - this.f.heliPark.z) < 40) { this.health = Math.min(100, this.health + dt * 12); if (this.health >= 100) reparar(this); if (this.health >= 100 && input) toast?.('🔧 Helicóptero reparado', 'Los mecánicos del aeródromo lo han dejado como nuevo'); }
    // el rotor tarda unos 5 s en coger vueltas y se para poco a poco al apagarlo
    this.rpm = THREE.MathUtils.clamp(this.rpm + (this.engine ? dt / 5 : -dt / 9), 0, 1);
    const lift = c.up - c.down; // colectivo
    this.throttle = this.engine ? THREE.MathUtils.clamp(0.45 + lift * 0.5 + Math.min(0.15, Math.abs(this.speed) / 300), 0, 1) * this.rpm : 0;
    if (this.onGround) {
      this.speed *= Math.max(0, 1 - dt * 4); this.side = 0; this.vy = 0;
      this.pitch += (0 - this.pitch) * Math.min(1, dt * 4); this.roll += (0 - this.roll) * Math.min(1, dt * 4);
      if (this.ready && Math.abs(c.yaw) > 0.2 && c.up > 0.1) this.heading -= c.yaw * 0.6 * dt; // ya ligero, gira sobre los patines
      this.pos.y = T.height(this.pos.x, this.pos.z);
      if (c.up > 0.2 && input) {
        if (this.ready) { this.onGround = false; this.vy = 1.5; this.airT = 0; toast?.('🚁 ¡Despegando!', this.#help(input)); }
        else if (!this.spoolWarn) { this.spoolWarn = true; toast?.('🚁 Arrancando el rotor', `Espera a que coja vueltas (${Math.round(this.rpm * 100)} %)`); }
      }
      if (c.up < 0.1) this.spoolWarn = false;
    } else {
      this.airT = (this.airT || 0) + dt;
      const MAXV = 62, k = Math.min(1, dt * 1.6);
      // vertical: el colectivo manda la velocidad vertical; sin tocar nada se queda a la misma altura
      const vyT = !input ? 0 : lift > 0 ? lift * 9 * pw * dv.lift : lift * 7;
      this.vy += (vyT * this.rpm - (1 - this.rpm) * 8 - this.vy) * Math.min(1, dt * 2);
      // cerca del suelo baja solo despacio (como mucho 2 m/s), para posarse sin golpe aunque se mantenga ▼
      const agl0 = this.pos.y - T.height(this.pos.x, this.pos.z, this.pos.y);
      if (agl0 < 9 && this.vy < -2) this.vy += (-2 - this.vy) * Math.min(1, dt * 5);
      // adelante/atrás: inclinar el morro acelera; soltar frena poco a poco
      const want = c.y >= 0 ? c.y * MAXV * pw : c.y * 12, acc = THREE.MathUtils.clamp((want - this.speed) * 0.45, -8, 7);
      this.speed += acc * dt;
      // giro: a poca velocidad gira sobre sí mismo; deprisa vira inclinándose
      this.yawRate += (c.yaw * (1.15 - Math.min(0.55, Math.abs(this.speed) / 100)) - this.yawRate) * Math.min(1, dt * 3);
      this.heading -= (this.yawRate + dv.yaw) * dt;
      this.side += ((c.strafe || 0) * 18 * pw - this.side) * Math.min(1, dt * (c.strafe ? 1.2 : 1.5)); // (3.1.8) de lado con el stick izquierdo; si no, el derrape se va
      this.pitch += (-acc / 30 - Math.min(0.1, this.speed / 600) - this.pitch) * k;
      this.roll += (this.yawRate * Math.min(1, Math.abs(this.speed) / 25) * 0.45 + this.side / 18 * 0.3 - this.roll) * k; // se tumba hacia donde va
      const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
      this.pos.x += (fx * this.speed - fz * this.side) * dt; this.pos.z += (fz * this.speed + fx * this.side) * dt; this.pos.y += this.vy * dt;
      const gy = T.height(this.pos.x, this.pos.z, this.pos.y);
      if (this.pos.y - gy > 700) { this.pos.y = gy + 700; this.vy = Math.min(0, this.vy); }
      const lim = (this.world.edge || 9000);
      if (this.world.outside ? this.world.outside(this.pos.x, this.pos.z) : Math.max(Math.abs(this.pos.x), Math.abs(this.pos.z)) > lim) {
        const wantH = Math.atan2(-this.pos.x, -this.pos.z); let d = wantH - this.heading; d = Math.atan2(Math.sin(d), Math.cos(d));
        this.heading += Math.sign(d) * Math.min(Math.abs(d), dt * 0.9);
        if (!this.edgeWarn) { this.edgeWarn = true; toast?.('Fin del mapa', 'El helicóptero da la vuelta hacia Val de Santa María'); }
      } else this.edgeWarn = false;
      if (this.pos.y - gy < 16 && this.airT > 0.4 && this.hitCool <= 0) { const h = this.#hit(); if (h && this.#knock(h, toast)) return this.#crash(toast, h.why); }
      { const why = this.world.molinos?.hit(this.pos) || this.world.molinos?.hit({ x: this.pos.x, y: this.pos.y + 3 * this.s, z: this.pos.z }); if (why) return this.#crash(toast, why); }
      if (this.pos.y <= gy) {
        if (this.airT < 1.5) { this.pos.y = gy; this.vy = Math.max(this.vy, 0.5); }
        else {
          const soft = this.vy > -5 && Math.abs(this.speed) < 9 && Math.abs(this.roll) < 0.35;
          if (!soft) { // (1.72) un aterrizaje duro rompe algo; muy duro o muy deprisa es fatal
            const why = Math.abs(this.speed) >= 9 ? 'Has tocado tierra demasiado deprisa: frena antes de bajar' : 'Has bajado muy de golpe: baja poco a poco';
            const dmg = Math.max(8, (-this.vy - 4) * 9 + Math.max(0, Math.abs(this.speed) - 8) * 3 + Math.max(0, Math.abs(this.roll) - 0.35) * 60);
            if (this.vy < -12 || Math.abs(this.speed) > 25 || (this.health -= dmg) <= 0) return this.#crash(toast, why);
            marcar(this, new THREE.Vector3(this.pos.x, this.pos.y + 0.1 * this.s, this.pos.z), dmg, new THREE.Vector3(0, 1, 0), null);
            toast?.('💥 Aterrizaje duro', `Patines y chapa tocados: daños ${Math.round(100 - this.health)} %. Repáralo posándolo junto a su H`); this.onHit?.(dmg);
          }
          this.onGround = true; this.pos.y = gy; this.vy = 0; this.speed = 0;
          const pad = Math.hypot(this.pos.x - this.f.heliPark.x, this.pos.z - this.f.heliPark.z) < 8;
          toast?.('🚁 Aterrizaje', pad ? '¡En plena H! Muy bien' : '¡Bien posado!');
        }
      }
    }
    this.#pose(dt);
  }
  #help(input) {
    return input?.pad ? 'Gatillo derecho sube, el izquierdo baja · stick izquierdo: adelante avanza, a los lados se desplaza · stick derecho gira' : input?.touch ? '▲ sube, ▼ baja · joystick adelante avanza, atrás frena, a los lados gira' : 'Shift sube, Espacio baja · W avanza, S frena · A/D giran';
  }
  // golpe: si aguanta, se abolla, se aparta del obstáculo y sigue volando; devuelve true si es un accidente fatal
  #knock(h, toast) {
    const v = Math.max(5, Math.abs(this.speed) + Math.abs(this.vy) * 0.5), dmg = v * h.k * 1.2;
    if (v > 40 || (this.health -= dmg) <= 0) return true;
    this.hitCool = 0.8;
    const dx = this.pos.x - h.q.x, dz = this.pos.z - h.q.z, d = Math.hypot(dx, dz) || 1; // fuera del obstáculo
    const z = marcar(this, new THREE.Vector3(h.q.x, h.q.y, h.q.z), dmg, /suelo/.test(h.why) ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(dx / d, 0, dz / d)); // (3.3.64) se abolla donde ha sido
    this.pos.x += dx / d * 1.5; this.pos.z += dz / d * 1.5;
    this.speed *= -0.3; this.vy = Math.max(this.vy, 1.5); this.yawRate += (Math.random() - 0.5) * 1.2; this.roll += (Math.random() - 0.5) * 0.4;
    toast?.('💥 ¡Golpe!', `${h.why}${z && h.q.part === 'patín' ? ` (${z.name})` : ''}: daños ${Math.round(100 - this.health)} %. ${this.health < 35 ? 'Está muy tocado: aterriza en cuanto puedas' : 'Puedes seguir volando'}`);
    this.onHit?.(dmg); return false;
  }
  #crash(toast, why) {
    toast?.('💥 Te has estrellado', why + '. Accidente grave: el helicóptero vuelve al aeródromo, reparado.');
    this.crashed = true; this.reset(); return 'crash';
  }
  #pose(dt) {
    const m = this.mesh, T = this.world.terrain;
    m.position.copy(this.pos);
    let gp = 0;
    if (this.onGround) { const fx = Math.sin(this.heading), fz = Math.cos(this.heading); gp = -Math.atan2(T.height(this.pos.x + fx * 1.5, this.pos.z + fz * 1.5) - T.height(this.pos.x - fx * 1.5, this.pos.z - fz * 1.5), 3); }
    m.rotation.order = 'YXZ'; m.rotation.set(-this.pitch + gp, this.heading, this.roll);
    const u = m.userData, spin = this.rpm * 42;
    u.rotor.rotation.y += spin * dt; u.tail.rotation.x += spin * 5 * dt;
    u.rotor.visible = spin < 25; u.disc.material.opacity = spin > 12 ? 0.1 + this.rpm * 0.12 : 0;
    u.tail.visible = spin < 20; u.tdisc.material.opacity = spin > 12 ? 0.25 : 0;
    u.beacon.visible = this.engine && (this.t % 1.2) < 0.12;
  }
  forward(v = new THREE.Vector3()) { return v.set(Math.sin(this.heading) * Math.cos(this.pitch), Math.sin(this.pitch) * 0, Math.cos(this.heading) * Math.cos(this.pitch)); }
}
