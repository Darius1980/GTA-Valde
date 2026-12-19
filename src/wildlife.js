// Fauna del monte: lobos, zorros, jabalíes, corzos, conejos y buitres. Salen en grupos alrededor del jugador,
// lejos de pueblos, carreteras y casas, cada uno a sus horas, y huyen si te acercas. Se pueden fotografiar (álbum).
import * as THREE from 'three';
import { quadruped, animate, mat } from './animals.js';
import { fox, wolf, boar, roe, stag, badger, wildcat, partridge } from './beasts.js';

// hours: [desde, hasta) en horas del juego (pueden cruzar la medianoche); w: lo frecuentes que son
export const SPECIES = {
  lobo: { name: 'Lobo', icon: '🐺', n: [2, 4], flee: 55, run: 9, walk: 1.1, size: 0.9, hours: [[19, 8.5]], w: 0.6,
    hint: 'De noche, al atardecer y al amanecer, en el monte lejos de los pueblos. Desconfían: acércate despacio y usa el zoom.' },
  zorro: { name: 'Zorro', icon: '🦊', n: [1, 1], flee: 28, run: 8, walk: 0.9, size: 0.5, hours: [[17, 10]], w: 1,
    hint: 'Al caer la tarde y por la noche, en el campo. Va solo.' },
  jabali: { name: 'Jabalí', icon: '🐗', n: [3, 5], flee: 22, run: 7, walk: 0.7, size: 0.8, hours: [[19, 7.5]], w: 0.9,
    hint: 'Por la noche y al anochecer, en grupos que hozan en el monte.' },
  corzo: { name: 'Corzo', icon: '🦌', n: [1, 3], flee: 45, run: 11, walk: 0.6, size: 0.9, hours: [[6, 11], [17, 22]], w: 1,
    hint: 'Por la mañana temprano y al atardecer, pastando en claros del monte.' },
  conejo: { name: 'Conejo', icon: '🐇', n: [2, 5], flee: 12, run: 7, walk: 0.5, size: 0.25, hours: [[7, 21.5]], w: 1.2,
    hint: 'De día en el campo, cerca de los caminos. Corren en zigzag: hace falta rapidez.' },
  buitre: { name: 'Buitre', icon: '🦅', n: [2, 4], flee: 0, run: 0, walk: 0, size: 2.4, hours: [[9, 18.5]], w: 0.8,
    hint: 'De día, planeando en círculos muy alto sobre el monte. Desde la avioneta es más fácil.' },
  // (2.0, Darío) más fauna de la Culebra y la Carballeda
  venado: { name: 'Ciervo (venado)', icon: '🦌', n: [2, 5], flee: 70, run: 12, walk: 0.7, size: 1.3, hours: [[6, 10], [18, 23]], w: 0.55,
    hint: 'Manadas al amanecer y al anochecer en los claros del monte. Muy desconfiados: agáchate y usa el zoom.' },
  liebre: { name: 'Liebre', icon: '🐇', n: [1, 2], flee: 18, run: 10, walk: 0.5, size: 0.35, hours: [[6, 22]], w: 0.9,
    hint: 'En los campos abiertos y rastrojos, sola o en pareja. Más grande y rápida que el conejo.' },
  perdiz: { name: 'Perdiz roja', icon: '🐦', n: [4, 8], flee: 20, run: 6, walk: 0.35, size: 0.3, hours: [[7, 20]], w: 0.9,
    hint: 'Bandos en los cultivos y los bordes de los caminos. Salen corriendo en cuanto te ven.' },
  tejon: { name: 'Tejón', icon: '🦡', n: [1, 2], flee: 15, run: 4, walk: 0.4, size: 0.45, hours: [[21, 5]], w: 0.6,
    hint: 'Solo de noche cerrada, hozando cerca de los arroyos y del monte bajo.' },
  gatomontes: { name: 'Gato montés', icon: '🐈', n: [1, 1], flee: 35, run: 9, walk: 0.6, size: 0.45, hours: [[18, 7]], w: 0.35,
    hint: 'Muy escaso: al anochecer en el monte más cerrado, lejos de todo.' },
  aguila: { name: 'Águila real', icon: '🦅', n: [1, 2], flee: 0, run: 0, walk: 0, size: 1.8, hours: [[9, 18]], w: 0.4, fly: true,
    hint: 'De día, en parejas, planeando sobre las sierras. Más pequeña y oscura que el buitre.' },
};
// peso relativo para el golpe de un atropello
const MASS = { jabali: 1, corzo: 0.8, lobo: 0.6, zorro: 0.2, conejo: 0.05, venado: 1.4, liebre: 0.08, perdiz: 0.03, tejon: 0.2, gatomontes: 0.1 };
const inHours = (sp, h) => sp.hours.some(([a, b]) => a < b ? h >= a && h < b : h >= a || h < b);

function vulture(eagle = false) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const brown = mat(eagle ? 0x3a2a1c : 0x4e3b2a), dark = mat(0x2a2018), pale = mat(eagle ? 0xb3823e : 0xd9ccb2); // el águila: más oscura con la nuca dorada
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), brown); b.scale.set(0.9, 0.75, 2.1); body.add(b);
  const ruff = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), pale); ruff.position.set(0, 0.06, 0.48); body.add(ruff);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), pale); head.position.set(0, 0.1, 0.72); body.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 5), dark); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.08, 0.84); body.add(beak);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.4), dark); tail.position.set(0, 0, -0.65); body.add(tail);
  const wings = [];
  for (const s of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(s * 0.2, 0.05, 0.05); body.add(w);
    const inner = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.05, 0.62), brown); inner.position.x = s * 0.45; w.add(inner);
    const tip = new THREE.Group(); tip.position.x = s * 0.9; w.add(tip);
    const outer = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.5), dark); outer.position.set(s * 0.27, 0, -0.04); tip.add(outer);
    wings.push({ w, tip, s });
  }
  root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  root.userData = { wings, body };
  return root;
}

// conejo: cuerpo de pera encorvado, patas traseras grandes, orejas largas de punta y cola blanca de algodón
function rabbit() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const fur = mat(0x8b7a63), belly = mat(0xcfc4b0), dark = mat(0x3a3128), white = mat(0xf4f1ea), pink = mat(0xc9a39a);
  const e = (r, m, x, y, z, sx, sy, sz, par = body) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = true; par.add(o); return o; };
  e(0.11, fur, 0, 0.13, -0.03, 1, 0.95, 1.25);          // grupa grande y redonda
  e(0.075, fur, 0, 0.15, 0.08, 0.9, 1, 1.1);            // pecho
  e(0.06, belly, 0, 0.09, 0.04, 0.9, 0.6, 1.3);         // vientre
  e(0.035, white, 0, 0.16, -0.17, 1, 1, 1);             // cola
  const head = new THREE.Group(); head.position.set(0, 0.22, 0.14); body.add(head);
  e(0.055, fur, 0, 0, 0, 0.9, 0.95, 1.15, head);
  e(0.03, belly, 0, -0.02, 0.05, 1.1, 0.8, 0.9, head); // hocico
  e(0.008, pink, 0, -0.005, 0.078, 1.2, 1, 1, head);   // nariz
  for (const s of [-1, 1]) {
    e(0.011, dark, s * 0.032, 0.012, 0.035, 1, 1, 0.8, head); // ojos a los lados
    const ear = new THREE.Group(); ear.position.set(s * 0.018, 0.04, -0.015); ear.rotation.set(-0.35, 0, s * 0.18); head.add(ear);
    e(0.022, fur, 0, 0.07, 0, 0.75, 3.4, 0.35, ear); e(0.016, pink, 0, 0.07, 0.006, 0.6, 2.9, 0.2, ear);
  }
  const legs = [];
  for (const [x, z, front] of [[-1, 1, 1], [1, 1, 1], [-1, -1, 0], [1, -1, 0]]) {
    const hip = new THREE.Group(); hip.position.set(x * 0.045, front ? 0.1 : 0.1, front ? 0.1 : -0.06); body.add(hip);
    if (front) e(0.018, fur, 0, -0.05, 0.01, 1, 2.6, 1, hip);
    else { e(0.045, fur, 0, -0.03, 0, 0.8, 1.1, 1.4, hip); e(0.02, fur, 0, -0.085, 0.04, 1, 0.6, 2.4, hip); } // muslo y pie largo
    legs.push({ hip, knee: null, front: !!front, side: x });
  }
  const tailG = new THREE.Group(), neckG = new THREE.Group();
  root.userData = { legs, headG: head, neckG, tailG, body, phase: Math.random() * 6, legLen: 0.1 };
  return root;
}

function model(kind, k) {
  switch (kind) {
    case 'lobo': return wolf();
    case 'zorro': return fox();
    case 'jabali': return boar(k > 2);
    case 'corzo': return roe(k === 0);
    case 'conejo': return rabbit();
    case 'buitre': return vulture();
    case 'aguila': { const v = vulture(true); v.scale.setScalar(0.75); return v; }
    case 'venado': return stag(k === 0);
    case 'liebre': { const r = rabbit(); r.scale.setScalar(1.45); return r; }
    case 'perdiz': return partridge();
    case 'tejon': return badger();
    case 'gatomontes': return wildcat();
  }
}

export class Wildlife {
  // ok(x, z): si se puede poner un animal ahí (campo abierto); ground(x, z): altura del suelo
  constructor({ scene, ground, ok, colliders = null, scale = 1, isMobile = false, sound = null }) {
    Object.assign(this, { scene, ground, ok, colliders, scale, sound });
    this.groups = []; this.max = isMobile ? 4 : 6; this.t = 0; this.howl = 20;
  }
  get list() { const out = []; for (const g of this.groups) for (const a of g.a) out.push(a); return out; }
  // para el álbum: lo que se puede fotografiar ahora
  targets() { return this.list.filter(a => a.mesh.visible && a.dead === undefined).map(a => ({ kind: a.kind, pos: a.mesh.position, size: SPECIES[a.kind].size * this.scale })); }

  #spawn(focus, hour, force = null, dist = null) {
    const elig = Object.entries(SPECIES).filter(([k, sp]) => force ? k === force : inHours(sp, hour));
    if (!elig.length) return;
    let r = Math.random() * elig.reduce((s, [, sp]) => s + sp.w, 0), kind = elig[0][0];
    for (const [k, sp] of elig) { if ((r -= sp.w) <= 0) { kind = k; break; } }
    const sp = SPECIES[kind];
    for (let tries = 0; tries < 12; tries++) {
      const ang = Math.random() * Math.PI * 2, d = dist ? dist[0] + Math.random() * (dist[1] - dist[0]) : this.hidden ? 55 + Math.random() * 90 : 160 + Math.random() * 200, x = focus.x + Math.cos(ang) * d, z = focus.z + Math.sin(ang) * d;
      if (!this.ok(x, z) || this.groups.some(g => Math.hypot(g.c.x - x, g.c.z - z) < (this.hidden ? 50 : 120))) continue;
      const n = sp.n[0] + Math.floor(Math.random() * (sp.n[1] - sp.n[0] + 1)), g = { kind, c: new THREE.Vector3(x, 0, z), a: [], flee: 0, h: Math.random() * 6 };
      for (let k = 0; k < n; k++) {
        const mesh = model(kind, k); mesh.scale.multiplyScalar(this.scale); this.scene.add(mesh);
        const a = { kind, mesh, pos: new THREE.Vector3(x + (Math.random() - 0.5) * 10, 0, z + (Math.random() - 0.5) * 10), heading: Math.random() * 6, speed: 0, t: Math.random() * 4, zig: 0 };
        if (kind === 'buitre' || kind === 'aguila') { a.r = 40 + Math.random() * 50; a.ang = Math.random() * 6; a.alt = 70 + Math.random() * 90; a.w = (0.12 + Math.random() * 0.08) * (Math.random() < 0.5 ? 1 : -1); }
        g.a.push(a);
      }
      this.groups.push(g); return g;
    }
    return null;
  }
  spawnNear(focus, kind) { this.#spawn(focus, 12, kind); } // pruebas
  // (3.3.42, Darío) reclamos de la armería: los grupos de esa especie que lo oyen (y no están huyendo) vienen hacia
  // ti despacio hasta quedarse a unos metros, mirando, con menos miedo; si no hay ninguno cerca, a veces sale uno
  // del monte. Fuera de su hora no contesta nadie. o = { r: hasta dónde se oye, chance: de que salga uno nuevo }
  inHours(kind, hour) { return inHours(SPECIES[kind], hour); }
  lure(kind, p, hour, o = {}) {
    const sp = SPECIES[kind]; if (!sp || sp.fly || !inHours(sp, hour)) return null;
    const r = o.r || 450, stop = Math.max(14, sp.flee * 0.6), v = Math.max(2.2, Math.min(3.2, sp.run * 0.28));
    const got = this.groups.filter(g => g.kind === kind && !g.carcass && g.flee <= 0 && Math.hypot(g.c.x - p.x, g.c.z - p.z) < r);
    if (!got.length && Math.random() < (o.chance ?? 0.85)) { const g = this.#spawn(p, hour, kind, [150, Math.min(r - 40, 260)]); if (g) got.push(g); }
    for (const g of got) {
      g.lure = { x: p.x, z: p.z, stop: stop + Math.random() * 6, v, t: Math.hypot(g.c.x - p.x, g.c.z - p.z) / v * 1.6 + 25 }; // tiempo de sobra para llegar g.cur = 0;
      for (const a of g.a) a.off = [(Math.random() - 0.5) * 7, (Math.random() - 0.5) * 7];
    }
    if (!got.length) return { n: 0 };
    const d = Math.min(...got.map(g => Math.hypot(g.c.x - p.x, g.c.z - p.z)));
    return { n: got.length, d, g: got.find(g => Math.hypot(g.c.x - p.x, g.c.z - p.z) === d) };
  }
  // (1.76) pieza abatida: sale de su grupo y queda quieta en el suelo hasta que la recojas (el resto huye sin ella)
  carcass(a, t = 900) {
    const g = this.groups.find(g => g.a.includes(a)); if (!g) return;
    g.a.splice(g.a.indexOf(a), 1); a.dead = t; a.speed = 0;
    this.groups.push({ kind: a.kind, c: a.pos.clone(), a: [a], flee: 0, h: 0, carcass: true });
  }
  // (3.3.46) el jabalí se revuelve: embiste al jugador durante unos segundos
  charge(a, t = 14) { if (a.dead !== undefined) return; a.charge = t; a.hits = 0; a.pass = 0; }
  #drop(g) { for (const a of g.a) { this.scene.remove(a.mesh); a.mesh.traverse(o => o.geometry?.dispose()); } this.groups.splice(this.groups.indexOf(g), 1); }

  update(dt, focus, hour, cars, night) {
    // aparecen y desaparecen alrededor del jugador
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 2.5;
      for (const g of [...this.groups]) if (Math.hypot(g.c.x - focus.x, g.c.z - focus.z) > 650 || (!g.carcass && g.flee <= 0 && !inHours(SPECIES[g.kind], hour) && Math.hypot(g.c.x - focus.x, g.c.z - focus.z) > 480)) this.#drop(g); // (1.76) fuera de su hora se van cuando ya no se ven (antes a 200 m: desaparecían a la vista)
      if (this.groups.filter(g => !g.carcass).length < this.max + (this.hidden ? 2 : 0)) this.#spawn(focus, hour);
    }
    // aullidos de verdad: de los lobos que hay cerca
    this.howl -= dt;
    if (this.howl <= 0 && night > 0.4) {
      this.howl = 35 + Math.random() * 50;
      const g = this.groups.find(g => g.kind === 'lobo' && Math.hypot(g.c.x - focus.x, g.c.z - focus.z) < 600) || this.groups.find(g => g.kind === 'zorro' && Math.hypot(g.c.x - focus.x, g.c.z - focus.z) < 300);
      if (g) this.sound?.(g.kind, g.c.x, g.c.z, g.kind === 'lobo' ? 0.9 : 0.6);
    }
    for (const g of this.groups) {
      const sp = SPECIES[g.kind], gd = Math.hypot(g.c.x - focus.x, g.c.z - focus.z), show = gd < 480;
      if (g.kind === 'buitre' || g.kind === 'aguila') {
        for (const a of g.a) {
          a.mesh.visible = show; a.ang += a.w * dt;
          const x = g.c.x + Math.cos(a.ang) * a.r, z = g.c.z + Math.sin(a.ang) * a.r;
          a.pos.set(x, this.ground(g.c.x, g.c.z) + a.alt + Math.sin(a.ang * 2) * 4, z); a.heading = a.ang + (a.w > 0 ? Math.PI : 0);
          if (!show) continue;
          a.mesh.position.copy(a.pos); a.mesh.rotation.set(0, Math.atan2(-Math.sin(a.ang) * a.w, Math.cos(a.ang) * a.w), 0); a.mesh.rotateZ(-Math.sign(a.w) * 0.35);
          const f = Math.sin(performance.now() / 900 + a.r) * 0.08; for (const wg of a.mesh.userData.wings) { wg.w.rotation.z = wg.s * (0.08 + f); wg.tip.rotation.z = wg.s * 0.12; }
        }
        g.c.x += Math.sin(g.h) * dt * 1.5; g.c.z += Math.cos(g.h) * dt * 1.5; // la térmica se desplaza
        continue;
      }
      if (g.carcass) { for (const a of g.a) { a.dead -= dt; a.mesh.visible = show; if (a.dead <= 0) { this.scene.remove(a.mesh); a.gone = true; } } if (g.a.some(a => a.gone)) g.a = g.a.filter(a => !a.gone); continue; }
      // ¿algo los asusta? el jugador (a pie o en coche) o un coche rápido
      let scare = null; const calm = g.lure || g.cur > 0 ? 0.45 : 1; // (3.3.42) los que vienen al reclamo se fían más
      for (const a of g.a) {
        if (!this.hidden && Math.hypot(a.pos.x - focus.x, a.pos.z - focus.z) < sp.flee * calm * (this.stealth?.() ? 0.4 : 1)) scare = focus; // (1.99) agachado te ven mucho más tarde // en el mirador no te ven
        for (const c of cars) if (Math.abs(c.speed) > 3 && Math.hypot(a.pos.x - c.pos.x, a.pos.z - c.pos.z) < sp.flee * 0.8) scare = c.pos;
      }
      if (scare) { if (g.flee <= 0) g.h = Math.atan2(g.c.x - scare.x, g.c.z - scare.z); g.flee = 6 + Math.random() * 2; g.lure = null; g.cur = 0; }
      if (g.flee > 0) g.flee -= dt;
      else if (g.lure) { // (3.3.42) hacia el reclamo
        const L = g.lure, dx = L.x - g.c.x, dz = L.z - g.c.z, d = Math.hypot(dx, dz); L.t -= dt;
        if (d < L.stop || L.t <= 0) { g.cur = 20 + Math.random() * 15; g.fx = L.x; g.fz = L.z; g.lure = null; }
        else g.h = Math.atan2(dx, dz);
      } else { if (g.cur > 0) g.cur -= dt; g.h += (Math.random() - 0.5) * dt * 0.4; }
      const gv = g.flee > 0 ? sp.run * 0.95 : g.lure ? g.lure.v : g.cur > 0 ? 0 : sp.walk * 0.3;
      const nx = g.c.x + Math.sin(g.h) * gv * dt, nz = g.c.z + Math.cos(g.h) * gv * dt, pass = g.lure && this.pass ? this.pass : this.ok; // al reclamo cruzan los caminos y las carreteras
      if (pass(nx, nz)) { g.c.x = nx; g.c.z = nz; }
      else if (g.lure) { // rodea lo que estorba; si no hay por dónde, se queda donde está, mirando
        let moved = false;
        for (const s of [0.8, -0.8, 1.6, -1.6]) { const h = g.h + s, x = g.c.x + Math.sin(h) * gv * dt, z = g.c.z + Math.cos(h) * gv * dt; if (pass(x, z)) { g.c.x = x; g.c.z = z; moved = true; break; } }
        if (!moved && (g.lure.stuck = (g.lure.stuck || 0) + dt) > 3) { g.cur = 25; g.fx = g.lure.x; g.fz = g.lure.z; g.lure = null; }
      } else g.h += Math.PI * (0.5 + Math.random() * 0.5) * (Math.random() < 0.5 ? 1 : -1); // ni al pueblo ni contra las casas, ni huyendo
      for (const a of g.a) {
        if (a.dead !== undefined) { a.dead -= dt; a.mesh.visible = show; if (a.dead <= 0) { this.scene.remove(a.mesh); a.gone = true; } continue; } // atropellado: queda tumbado un rato
        a.mesh.visible = show; a.t -= dt;
        const ox = g.c.x - a.pos.x, oz = g.c.z - a.pos.z, od = Math.hypot(ox, oz);
        if (a.charge > 0) { // (3.3.46, Darío) jabalí que embiste: va derecho a por ti; al darte sigue de largo y vuelve (hasta 2 veces)
          a.charge -= dt; const dx = focus.x - a.pos.x, dz = focus.z - a.pos.z, d = Math.hypot(dx, dz) || 1;
          if (a.pass > 0) a.pass -= dt;
          else { const h = Math.atan2(dx, dz); a.heading += Math.atan2(Math.sin(h - a.heading), Math.cos(h - a.heading)) * Math.min(1, dt * 5); }
          a.speed += (8.5 - a.speed) * Math.min(1, dt * 3);
          if (!(a.pass > 0) && d < 1.3 + 0.35 * sp.size * this.scale && this.onAttack?.(a, dx / d, dz / d)) { a.hits = (a.hits || 0) + 1; a.pass = 1.6; if (a.hits >= 2) a.charge = Math.min(a.charge, 1.6); }
          if (a.charge <= 0 || d > 120) { a.charge = 0; g.flee = 6 + Math.random() * 2; g.h = Math.atan2(g.c.x - focus.x, g.c.z - focus.z); }
        } else if (g.flee > 0) {
          let h = g.h + (od > 6 ? Math.atan2(ox, oz) - g.h : 0) * 0.3;
          if (g.kind === 'conejo' || g.kind === 'liebre' || g.kind === 'perdiz') { a.zig -= dt; if (a.zig <= 0) { a.zig = 0.3 + Math.random() * 0.4; a.zo = (Math.random() - 0.5) * 1.6; } h += a.zo; }
          a.heading += Math.atan2(Math.sin(h - a.heading), Math.cos(h - a.heading)) * Math.min(1, dt * 6);
          a.speed += (sp.run - a.speed) * Math.min(1, dt * 4);
        } else if (g.lure) { // vienen al reclamo, cada uno a su sitio alrededor del grupo
          const tx = ox + (a.off?.[0] || 0), tz = oz + (a.off?.[1] || 0), td = Math.hypot(tx, tz), h = td > 1.5 ? Math.atan2(tx, tz) : g.h;
          a.heading += Math.atan2(Math.sin(h - a.heading), Math.cos(h - a.heading)) * Math.min(1, dt * 3);
          a.speed += (g.lure.v * (td > 4 ? 1.3 : td > 1.5 ? 1 : 0.2) - a.speed) * Math.min(1, dt * 2); a.walk = true;
        } else if (g.cur > 0) { // se quedan quietos mirando de dónde venía la llamada
          const h = Math.atan2(g.fx - a.pos.x, g.fz - a.pos.z); a.heading += Math.atan2(Math.sin(h - a.heading), Math.cos(h - a.heading)) * Math.min(1, dt * 2);
          a.speed += (0 - a.speed) * Math.min(1, dt * 3); a.walk = false; a.t = 1;
        } else {
          if (a.t <= 0) { a.t = 2 + Math.random() * 5; a.walk = Math.random() < 0.45; a.heading = od > 9 ? Math.atan2(ox, oz) : a.heading + (Math.random() - 0.5) * 2; }
          a.speed += ((a.walk ? sp.walk : 0) - a.speed) * Math.min(1, dt * 2);
        }
        const px = a.pos.x, pz = a.pos.z;
        // (3.3.46, Darío) rodean lo que tienen delante: con un árbol, una tapia o una casa en medio se desvían hacia el
        // lado que más les acerca a donde iban, y si aun así no avanzan, prueban por otro lado (antes se quedaban clavados)
        if (a.avoid > 0) a.avoid -= dt;
        const mh = a.heading + (a.avoid > 0 ? a.avoidH : 0), step = a.speed * dt;
        a.pos.x += Math.sin(mh) * step; a.pos.z += Math.cos(mh) * step; a.mh = mh;
        // las paredes de casas, corrales y tapias no se atraviesan
        if (this.colliders && a.speed > 0) {
          const hit = this.colliders.resolve(a.pos, 0.35 * SPECIES[g.kind].size * this.scale + 0.1);
          let blocked = !!hit;
          if (this.colliders.inside(a.pos.x, a.pos.z)) { a.pos.x = px; a.pos.z = pz; blocked = true; }
          if (blocked && step > 0.005) {
            const got = Math.hypot(a.pos.x - px, a.pos.z - pz);
            a.stuck = got < step * 0.5 ? (a.stuck || 0) + dt : Math.max(0, (a.stuck || 0) - dt);
            if (!(a.avoid > 0)) { // de lado, por la tangente del obstáculo que más se parece a hacia dónde iba
              const nx = hit ? hit.x : -Math.sin(mh), nz = hit ? hit.z : -Math.cos(mh), side = Math.cos(a.heading) * nx - Math.sin(a.heading) * nz >= 0 ? 1 : -1; // girar hacia donde se aleja del obstáculo
              a.avoidH = side * (1.1 + Math.random() * 0.4); a.avoid = 0.6 + Math.random() * 0.5;
            }
            if (a.stuck > 0.5) { a.avoidH = -Math.sign(a.avoidH || 1) * (1.6 + Math.random() * 0.8); a.avoid = 1 + Math.random() * 0.6; a.stuck = 0; } // por ahí no: al otro lado
          } else if (a.stuck) a.stuck = Math.max(0, a.stuck - dt);
        }
        // atropello: un coche rápido que lo pilla. El animal muere y el coche se lleva el golpe según lo grande que sea
        // (un jabalí o un corzo a 90 km/h destrozan el morro)
        for (const c of cars) {
          if (Math.abs(c.speed) < 4 || c.asleep || !c.circles) continue;
          const r = 0.45 * sp.size * this.scale;
          if (!c.circles().some(([cx, cz]) => Math.hypot(a.pos.x - cx, a.pos.z - cz) < c.R + r)) continue;
          const v = Math.abs(c.speed), m = MASS[g.kind] || 0.3, fwd = (a.pos.x - c.pos.x) * Math.sin(c.heading) + (a.pos.z - c.pos.z) * Math.cos(c.heading);
          c.damage?.(m * v * 1.6, 0, Math.sign(fwd || 1) * 1.6); c.speed *= 1 - Math.min(0.5, m * 0.35);
          a.dead = 25; a.speed = 0; a.pos.y = this.ground(a.pos.x, a.pos.z) + r * 0.4; a.mesh.position.copy(a.pos); a.mesh.rotation.set(0, a.heading, Math.PI / 2, 'YXZ');
          this.onRunOver?.(g.kind, c, m * v, a); break;
        }
        if (a.dead !== undefined || !show) continue;
        a.pos.y = this.ground(a.pos.x, a.pos.z) + ((g.kind === 'conejo' || g.kind === 'liebre') && a.speed > 1 ? Math.abs(Math.sin(performance.now() / 70)) * 0.15 : 0);
        a.mesh.position.copy(a.pos); a.mesh.rotation.y = a.avoid > 0 ? a.mh : a.heading;
        animate(a.mesh, a.speed, dt, g.flee > 0 || a.walk ? 0 : (g.kind === 'lobo' ? 0.4 : 1));
      }
      if (g.a.some(a => a.gone)) g.a = g.a.filter(a => !a.gone);
    }
    for (const g of [...this.groups]) if (!g.a.length) this.#drop(g);
  }
}
