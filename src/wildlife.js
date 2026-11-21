// Fauna del monte: lobos, zorros, jabalíes, corzos, conejos y buitres. Salen en grupos alrededor del jugador,
// lejos de pueblos, carreteras y casas, cada uno a sus horas, y huyen si te acercas. Se pueden fotografiar (álbum).
import * as THREE from 'three';
import { quadruped, animate, mat } from './animals.js';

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
};
const inHours = (sp, h) => sp.hours.some(([a, b]) => a < b ? h >= a && h < b : h >= a || h < b);

function vulture() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const brown = mat(0x4e3b2a), dark = mat(0x2a2018), pale = mat(0xd9ccb2);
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

function model(kind, k) {
  switch (kind) {
    case 'lobo': return quadruped({ len: 1.05, h: 0.42, w: 0.32, legLen: 0.56, color: 0x5c574f, belly: 0xbdb3a0, face: 0x7a7268, head: 0.15, neck: 0.2, tail: 0.45, ears: 'cat' });
    case 'zorro': return quadruped({ len: 0.6, h: 0.24, w: 0.2, legLen: 0.26, color: 0xb85a24, belly: 0xf2eadf, head: 0.1, neck: 0.1, tail: 0.42, ears: 'cat' });
    case 'jabali': { const m = quadruped({ len: 1.0, h: 0.55, w: 0.45, legLen: 0.3, color: k ? 0x3b3029 : 0x2a221d, belly: 0x2e2620, head: 0.2, neck: 0, tail: 0.15, ears: 'deer' }); if (k > 2) m.scale.setScalar(0.6); return m; }
    case 'corzo': return quadruped({ len: 0.9, h: 0.38, w: 0.3, legLen: 0.62, color: 0x8e5f37, belly: 0xe8dcc6, head: 0.12, neck: 0.38, tail: 0.05, ears: 'deer', antlers: k === 0 });
    case 'conejo': return quadruped({ len: 0.3, h: 0.17, w: 0.15, legLen: 0.1, color: 0x8a7a66, belly: 0xd8cfc0, head: 0.08, neck: 0.03, tail: 0.05, ears: 'deer' });
    case 'buitre': return vulture();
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
  targets() { return this.list.filter(a => a.mesh.visible).map(a => ({ kind: a.kind, pos: a.mesh.position, size: SPECIES[a.kind].size * this.scale })); }

  #spawn(focus, hour, force = null) {
    const elig = Object.entries(SPECIES).filter(([k, sp]) => force ? k === force : inHours(sp, hour));
    if (!elig.length) return;
    let r = Math.random() * elig.reduce((s, [, sp]) => s + sp.w, 0), kind = elig[0][0];
    for (const [k, sp] of elig) { if ((r -= sp.w) <= 0) { kind = k; break; } }
    const sp = SPECIES[kind];
    for (let tries = 0; tries < 12; tries++) {
      const ang = Math.random() * Math.PI * 2, d = 160 + Math.random() * 200, x = focus.x + Math.cos(ang) * d, z = focus.z + Math.sin(ang) * d;
      if (!this.ok(x, z) || this.groups.some(g => Math.hypot(g.c.x - x, g.c.z - z) < 120)) continue;
      const n = sp.n[0] + Math.floor(Math.random() * (sp.n[1] - sp.n[0] + 1)), g = { kind, c: new THREE.Vector3(x, 0, z), a: [], flee: 0, h: Math.random() * 6 };
      for (let k = 0; k < n; k++) {
        const mesh = model(kind, k); mesh.scale.multiplyScalar(this.scale); this.scene.add(mesh);
        const a = { kind, mesh, pos: new THREE.Vector3(x + (Math.random() - 0.5) * 10, 0, z + (Math.random() - 0.5) * 10), heading: Math.random() * 6, speed: 0, t: Math.random() * 4, zig: 0 };
        if (kind === 'buitre') { a.r = 40 + Math.random() * 50; a.ang = Math.random() * 6; a.alt = 70 + Math.random() * 90; a.w = (0.12 + Math.random() * 0.08) * (Math.random() < 0.5 ? 1 : -1); }
        g.a.push(a);
      }
      this.groups.push(g); return;
    }
  }
  spawnNear(focus, kind) { this.#spawn(focus, 12, kind); } // pruebas
  #drop(g) { for (const a of g.a) { this.scene.remove(a.mesh); a.mesh.traverse(o => o.geometry?.dispose()); } this.groups.splice(this.groups.indexOf(g), 1); }

  update(dt, focus, hour, cars, night) {
    // aparecen y desaparecen alrededor del jugador
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 2.5;
      for (const g of [...this.groups]) if (Math.hypot(g.c.x - focus.x, g.c.z - focus.z) > 650 || (!inHours(SPECIES[g.kind], hour) && Math.hypot(g.c.x - focus.x, g.c.z - focus.z) > 200)) this.#drop(g);
      if (this.groups.length < this.max) this.#spawn(focus, hour);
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
      if (g.kind === 'buitre') {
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
      // ¿algo los asusta? el jugador (a pie o en coche) o un coche rápido
      let scare = null;
      for (const a of g.a) {
        if (Math.hypot(a.pos.x - focus.x, a.pos.z - focus.z) < sp.flee) scare = focus;
        for (const c of cars) if (Math.abs(c.speed) > 3 && Math.hypot(a.pos.x - c.pos.x, a.pos.z - c.pos.z) < sp.flee * 0.8) scare = c.pos;
      }
      if (scare) { if (g.flee <= 0) g.h = Math.atan2(g.c.x - scare.x, g.c.z - scare.z); g.flee = 6 + Math.random() * 2; }
      if (g.flee > 0) g.flee -= dt;
      else { g.h += (Math.random() - 0.5) * dt * 0.4; }
      const gv = g.flee > 0 ? sp.run * 0.95 : sp.walk * 0.3;
      const nx = g.c.x + Math.sin(g.h) * gv * dt, nz = g.c.z + Math.cos(g.h) * gv * dt;
      if (this.ok(nx, nz)) { g.c.x = nx; g.c.z = nz; } else g.h += Math.PI * (0.5 + Math.random() * 0.5) * (Math.random() < 0.5 ? 1 : -1); // ni al pueblo ni contra las casas, ni huyendo
      for (const a of g.a) {
        a.mesh.visible = show; a.t -= dt;
        const ox = g.c.x - a.pos.x, oz = g.c.z - a.pos.z, od = Math.hypot(ox, oz);
        if (g.flee > 0) {
          let h = g.h + (od > 6 ? Math.atan2(ox, oz) - g.h : 0) * 0.3;
          if (g.kind === 'conejo') { a.zig -= dt; if (a.zig <= 0) { a.zig = 0.3 + Math.random() * 0.4; a.zo = (Math.random() - 0.5) * 1.6; } h += a.zo; }
          a.heading += Math.atan2(Math.sin(h - a.heading), Math.cos(h - a.heading)) * Math.min(1, dt * 6);
          a.speed += (sp.run - a.speed) * Math.min(1, dt * 4);
        } else {
          if (a.t <= 0) { a.t = 2 + Math.random() * 5; a.walk = Math.random() < 0.45; a.heading = od > 9 ? Math.atan2(ox, oz) : a.heading + (Math.random() - 0.5) * 2; }
          a.speed += ((a.walk ? sp.walk : 0) - a.speed) * Math.min(1, dt * 2);
        }
        const px = a.pos.x, pz = a.pos.z;
        a.pos.x += Math.sin(a.heading) * a.speed * dt; a.pos.z += Math.cos(a.heading) * a.speed * dt;
        // las paredes de casas, corrales y tapias no se atraviesan
        if (this.colliders && a.speed > 0) {
          this.colliders.resolve(a.pos, 0.35 * SPECIES[g.kind].size * this.scale + 0.1);
          if (this.colliders.inside(a.pos.x, a.pos.z)) { a.pos.x = px; a.pos.z = pz; a.heading += Math.PI * 0.6; }
        }
        if (!show) continue;
        a.pos.y = this.ground(a.pos.x, a.pos.z) + (g.kind === 'conejo' && a.speed > 1 ? Math.abs(Math.sin(performance.now() / 70)) * 0.15 : 0);
        a.mesh.position.copy(a.pos); a.mesh.rotation.y = a.heading;
        animate(a.mesh, a.speed, dt, g.flee > 0 || a.walk ? 0 : (g.kind === 'lobo' ? 0.4 : 1));
      }
    }
  }
}
