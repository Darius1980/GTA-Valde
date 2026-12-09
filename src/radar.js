// (1.48) Controles de velocidad de la Guardia Civil en la autovía (A-52, 120 km/h) y las nacionales (N-525, N-631, 90 km/h).
// Aparecen al azar en el arcén, lejos del jugador: un coche patrulla parado, un guardia y el radar en su trípode.
// Si pasas por delante por encima del límite, el coche sale detrás de ti; si te para, multa según el exceso (police.js).
import * as THREE from 'three';
import { Car } from './car.js';
import { makeCharacter } from './models.js';

const LIMIT = { motorway: 120, trunk: 90 };
const MARGIN = 7; // margen del radar (km/h) antes de saltar

function roadLabel(r) {
  const n = r.name || '';
  if (r.k === 'motorway') return 'la A-52';
  if (/Benavente|Santiago/i.test(n)) return 'la N-525';
  if (/Conexi/i.test(n)) return 'la N-631';
  return 'la nacional';
}

// multa por exceso de velocidad (cuadro de sanciones de la DGT para vías de 90 y 120 km/h)
export function speedFine(kmh, limit) {
  const e = kmh - limit;
  return e <= 30 ? { fine: 100, pts: 0 } : e <= 50 ? { fine: 300, pts: 2 } : e <= 60 ? { fine: 400, pts: 4 } : e <= 70 ? { fine: 500, pts: 6 } : { fine: 600, pts: 6 };
}

function radarMesh() {
  const g = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: 0x1d2126, roughness: 0.5 }), grey = new THREE.MeshStandardMaterial({ color: 0x8a9096, roughness: 0.6, metalness: 0.4 });
  for (let i = 0; i < 3; i++) { // trípode
    const a = i * Math.PI * 2 / 3, leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 5), grey);
    leg.position.set(Math.sin(a) * 0.22, 0.56, Math.cos(a) * 0.22); leg.rotation.set(Math.cos(a) * 0.38, 0, -Math.sin(a) * 0.38); g.add(leg);
  }
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.3), dark); box.position.y = 1.22; g.add(box);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 14), new THREE.MeshStandardMaterial({ color: 0x0b0b10, roughness: 0.1, metalness: 0.8 }));
  lens.rotation.x = Math.PI / 2; lens.position.set(0, 1.22, 0.17); g.add(lens);
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 4), new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff2020, emissiveIntensity: 3 }));
  led.position.set(0.12, 1.33, 0.12); g.add(led); g.userData.led = led;
  return g;
}

export class SpeedTraps {
  constructor({ scene, world, region, police, cars, scale, isMobile, toast, sound, avoid = [] }) {
    Object.assign(this, { scene, world, region, police, cars, scale, toast, sound, avoid }); // avoid: radares de los retos (no un control al lado)
    this.max = isMobile ? 1 : 2; this.traps = []; this.nextT = 15 + Math.random() * 25;
    // tramos de autovía y nacional, en una rejilla de 100 m para buscar rápido el más cercano
    this.segs = []; this.grid = new Map(); this.G = 100;
    for (const r of region ? region.all : []) {
      if (!LIMIT[r.k] || r.bridge) continue;
      const label = roadLabel(r);
      for (let i = 1; i < r.p.length; i++) {
        const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i], s = { ax, az, bx, bz, k: r.k, w: r.w || 7.5, label, L: Math.hypot(bx - ax, bz - az) };
        if (s.L < 1) continue;
        const n = this.segs.push(s) - 1, steps = Math.ceil(s.L / 50);
        const cells = new Set();
        for (let t = 0; t <= steps; t++) cells.add(this.key(ax + (bx - ax) * t / steps, az + (bz - az) * t / steps));
        for (const c of cells) { if (!this.grid.has(c)) this.grid.set(c, []); this.grid.get(c).push(n); }
      }
    }
  }
  key(x, z) { return `${Math.floor(x / this.G)},${Math.floor(z / this.G)}`; }
  // tramo de autovía o nacional más cercano a (x, z), a menos de maxD metros
  roadAt(x, z, maxD = 14) {
    let best = null, bd = maxD;
    const gx = Math.floor(x / this.G), gz = Math.floor(z / this.G);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const n of this.grid.get(`${gx + a},${gz + b}`) || []) {
      const s = this.segs[n], dx = s.bx - s.ax, dz = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (s.L * s.L)));
      const d = Math.hypot(x - s.ax - dx * t, z - s.az - dz * t); if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  // otro tramo (la otra calzada de la autovía) cerca de un punto: para no poner el control en la mediana
  crowded(x, z, self) {
    const gx = Math.floor(x / this.G), gz = Math.floor(z / this.G);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const n of this.grid.get(`${gx + a},${gz + b}`) || []) {
      const s = this.segs[n]; if (s === self) continue;
      const dx = s.bx - s.ax, dz = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (s.L * s.L)));
      if (Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) < s.w / 2 + 6) return true;
    }
    return false;
  }
  // siguiente tramo de la misma vía que empieza (dir > 0) o acaba (dir < 0) en (x, z), el más alineado con cur
  link(x, z, cur, dir) {
    const gx = Math.floor(x / this.G), gz = Math.floor(z / this.G), ux = (cur.bx - cur.ax) / cur.L, uz = (cur.bz - cur.az) / cur.L;
    let best = null, bd = -0.5;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const n of this.grid.get(`${gx + a},${gz + b}`) || []) {
      const q = this.segs[n]; if (q === cur || q.k !== cur.k) continue;
      if (Math.hypot((dir > 0 ? q.ax : q.bx) - x, (dir > 0 ? q.az : q.bz) - z) > 1.5) continue;
      const al = ((q.bx - q.ax) * ux + (q.bz - q.az) * uz) / q.L; if (al > bd) { bd = al; best = q; }
    }
    return best;
  }
  // punto a D metros por la carretera desde el punto t del tramo s, hacia delante (dir 1) o hacia atrás (dir -1)
  walk(s, t, dir, D) {
    let cur = s, pos = t * s.L, left = D;
    for (let n = 0; n < 300; n++) {
      const avail = dir > 0 ? cur.L - pos : pos;
      if (left <= avail) {
        const u = (dir > 0 ? pos + left : pos - left) / cur.L;
        return { s: cur, t: u, x: cur.ax + (cur.bx - cur.ax) * u, z: cur.az + (cur.bz - cur.az) * u, ux: (cur.bx - cur.ax) / cur.L * dir, uz: (cur.bz - cur.az) / cur.L * dir };
      }
      left -= avail;
      const nx = this.link(dir > 0 ? cur.bx : cur.ax, dir > 0 ? cur.bz : cur.az, cur, dir); if (!nx) return null;
      cur = nx; pos = dir > 0 ? 0 : cur.L;
    }
    return null;
  }
  // sitio en el arcén junto a (x, z) del tramo s: del lado que no da a la otra calzada y sin desnivel (ni terraplén ni puente)
  shoulder(s, x, z, extra = 0) {
    const terrain = this.world.terrain, ux = (s.bx - s.ax) / s.L, uz = (s.bz - s.az) / s.L, off = s.w / 2 + 2.2, y0 = terrain.height(x, z);
    for (const sd of Math.random() < 0.5 ? [1, -1] : [-1, 1]) {
      const cx = x - uz * off * sd, cz = z + ux * off * sd, gx = x - uz * (off + 4) * sd, gz = z + ux * (off + 4) * sd;
      if (this.crowded(cx, cz, s) || (extra && this.crowded(gx, gz, s))) continue;
      if (Math.abs(terrain.height(cx, cz) - y0) > 0.8 || (extra && Math.abs(terrain.height(gx, gz) - y0) > 1.6)) continue;
      if (extra && this.world.colliders?.nearest?.(gx, gz, 3)) continue;
      return { cx, cz, gx, gz };
    }
    return null;
  }
  spawn(focus, list = this.segs) {
    for (let k = 0; k < 40; k++) {
      const s = list[Math.random() * list.length | 0], t = Math.random(), x = s.ax + (s.bx - s.ax) * t, z = s.az + (s.bz - s.az) * t;
      const d = Math.hypot(x - focus.x, z - focus.z);
      if (d < 600 || d > 2600) continue;
      if (this.police.inTown?.(x, z) || this.avoid.some(o => Math.hypot(o.x - x, o.z - z) < 700) || this.traps.some(o => Math.hypot(o.x - x, o.z - z) < 1500)) continue;
      if (Math.abs(x) > 9300 || Math.abs(z) > 9300) continue;
      const sp = this.shoulder(s, x, z, 1); if (!sp) continue;
      // la patrulla que persigue espera 500-900 m más adelante en el sentido de la marcha (en la autovía, cada calzada
      // es de un sentido; en la nacional hay una a cada lado del control)
      const chasers = [];
      for (const dir of s.k === 'motorway' ? [1] : [1, -1]) {
        for (let tries = 0; tries < 4; tries++) {
          const w = this.walk(s, t, dir, 500 + Math.random() * 400); if (!w) break;
          if (this.police.inTown?.(w.x, w.z)) break;
          const q = this.shoulder(w.s, w.x, w.z); if (q) { chasers.push({ x: q.cx, z: q.cz, ux: w.ux, uz: w.uz }); break; }
        }
      }
      return this.build(s, sp, Math.atan2((s.bx - s.ax), (s.bz - s.az)) + (Math.random() < 0.5 ? 0 : Math.PI), chasers);
    }
    return null;
  }
  patrol(x, z, h) {
    const c = new Car(this.world, 0xf4f4f2, 'police', this.scale);
    c.place(x, z, h); c.police = true; c.radarCar = true; c.speed = 0;
    const sir = c.mesh.userData.siren; if (sir) for (const m of sir) m.emissiveIntensity = 0.2;
    this.scene.add(c.mesh); this.cars.push(c); return c;
  }
  build(s, { cx, cz, gx, gz }, h, chasers) {
    const terrain = this.world.terrain, c = this.patrol(cx, cz, h);
    const props = new THREE.Group(), ps = this.world.personScale || 1;
    const guard = makeCharacter({ shirt: 0x3d5a3c, pants: 0x3d5a3c, hair: 0x1c1712, long: false, skin: 0xc49377 });
    guard.scale.setScalar(ps); guard.position.set(gx, terrain.height(gx, gz), gz); guard.rotation.y = Math.atan2(cx - gx, cz - gz) + 0.9;
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.1, 10), new THREE.MeshStandardMaterial({ color: 0x2f4630, roughness: 0.8 }));
    hat.position.y = 1.83; guard.add(hat);
    const radar = radarMesh(), ax = gx + Math.sin(h) * 1.6, az = gz + Math.cos(h) * 1.6;
    radar.scale.setScalar(ps); radar.position.set(ax, terrain.height(ax, az), az); radar.rotation.y = Math.atan2(cx - gx, cz - gz);
    props.add(guard, radar); this.scene.add(props);
    // coches que persiguen: parados en el arcén mirando hacia delante, listos para salir
    for (const q of chasers) q.car = this.patrol(q.x, q.z, Math.atan2(q.ux, q.uz));
    const trap = { x: cx, z: cz, s, car: c, chasers, props, radar, age: 0, fired: false, pending: null };
    this.traps.push(trap); return trap;
  }
  remove(t) {
    this.scene.remove(t.props);
    for (const c of [t.car, ...t.chasers.map(q => q.car)]) {
      if (c.chasing) continue; // la que persigue la quita police.js cuando se retira
      this.scene.remove(c.mesh); const i = this.cars.indexOf(c); if (i >= 0) this.cars.splice(i, 1);
    }
    this.traps.splice(this.traps.indexOf(t), 1);
  }
  update(dt, target, driving) {
    if (!this.segs.length) return;
    this.nextT -= dt;
    if (this.nextT <= 0) {
      this.nextT = 25 + Math.random() * 50;
      if (this.traps.length < this.max) this.spawn(target);
    }
    for (const t of [...this.traps]) {
      t.age += dt;
      const d = Math.hypot(target.x - t.x, target.z - t.z);
      // se recoge cuando ya queda muy lejos, o pasado un rato y fuera de la vista
      if (!t.pending && (d > 3500 || (t.age > 420 && d > 500))) { this.remove(t); continue; }
      for (const c of [t.car, ...t.chasers.map(q => q.car)]) if (!c.chasing && Math.hypot(target.x - c.pos.x, target.z - c.pos.z) < 400) c.update(dt, null); // asentados en el arcén (y empujables)
      if (d < 400) { const led = t.radar.userData.led; led.material.emissiveIntensity = (t.age * 2 | 0) % 2 ? 3 : 0.3; }
      // la patrulla de más adelante sale cuando pasas por su lado (o si tardas mucho en llegar, va a buscarte)
      if (t.pending) {
        const p = t.pending, c = p.q.car; p.t += dt;
        const ahead = (target.x - c.pos.x) * p.q.ux + (target.z - c.pos.z) * p.q.uz, dc = Math.hypot(target.x - c.pos.x, target.z - c.pos.z);
        if (ahead > -8 && dc < 120 || p.t > 40 || this.police.cool > 0 && p.t > 3) { if (!(this.police.cool > 0)) this.release(c, p.info); t.pending = null; }
        continue;
      }
      if (d > 220) { t.fired = false; continue; }
      if (t.fired || !driving || driving.police || d > 45) continue;
      const road = this.roadAt(target.x, target.z); if (!road) continue;
      const kmh = Math.round(Math.abs(driving.speed) * 3.6), limit = LIMIT[road.k];
      t.fired = true;
      if (kmh <= limit + MARGIN) continue;
      this.caught(t, kmh, limit, road.label, driving);
    }
  }
  caught(t, kmh, limit, label, driving) {
    const f = speedFine(kmh, limit), info = { kmh, limit, label, fine: f.fine, pts: f.pts };
    this.sound?.('fail');
    // ¿hay una patrulla esperando más adelante en tu sentido de la marcha?
    const sg = Math.sign(driving.speed) || 1, vx = Math.sin(driving.heading) * sg, vz = Math.cos(driving.heading) * sg;
    let q = null, bd = Infinity;
    for (const o of t.chasers) {
      const dx = o.car.pos.x - driving.pos.x, dz = o.car.pos.z - driving.pos.z, d = Math.hypot(dx, dz);
      if (dx * vx + dz * vz > 0 && o.ux * vx + o.uz * vz > 0.3 && d < bd) { bd = d; q = o; }
    }
    if (q) {
      this.toast('📸 ¡Radar de la Guardia Civil!', `${kmh} km/h en ${label} (máx. ${limit}). Te han cazado: una patrulla te espera más adelante`);
      t.pending = { q, info, t: 0 };
    } else { // ninguna por delante (vas en sentido contrario): sale el coche del radar
      this.toast('📸 ¡Radar de la Guardia Civil!', `${kmh} km/h en ${label} (máx. ${limit}). La patrulla del control sale detrás de ti`);
      this.release(t.car, info);
    }
  }
  release(c, info) { if (c.stolenPolice) return; c.chasing = true; this.police.radar({ car: c, ...info }); }
}
