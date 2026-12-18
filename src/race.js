// Carreras contra otros coches: varios circuitos (pueblo, callejas, nacional y monte), con puntos de control.
import * as THREE from 'three';
import { beam } from './missions.js';
import { RoadNet } from './traffic.js';
import { act } from './actividad.js';
import { buildPad, inPad, PAD_D } from './competicion.js';

// Recorrido: paseo por la red de calles sin repetir cruces, con semilla fija (siempre el mismo trazado)
function buildRoute(net, start, length, seed = 7) { const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let best = null, bestD = Infinity;
  net.roads.forEach((r, ri) => r.p.forEach((p, i) => { const d = Math.hypot(p[0] - start[0], p[1] - start[1]); if (d < bestD) { bestD = d; best = [ri, i]; } }));
  for (let attempt = 0; attempt < 40; attempt++) {
    let [ri, i] = best, dir = attempt % 2 ? -1 : 1;
    if (i + dir < 0 || i + dir >= net.roads[ri].p.length) dir = -dir;
    const pts = [net.roads[ri].p[i]], seen = new Set([net.key(net.roads[ri].p[i])]); let L = 0;
    for (let k = 0; k < 400 && L < length; k++) {
      const P = net.roads[ri].p; let ni = i + dir;
      if (ni < 0 || ni >= P.length || (net.at.get(net.key(P[i])) || []).length > 1) {
        const opts = [];
        for (const [rj, j] of net.at.get(net.key(P[i])) || []) for (const d of [1, -1]) {
          const q = net.roads[rj].p[j + d]; if (q && !seen.has(net.key(q))) opts.push([rj, j, d]);
        }
        if (!opts.length) break;
        [ri, i, dir] = opts[Math.floor(rnd() * opts.length)]; ni = i + dir;
      }
      const q = net.roads[ri].p[ni], last = pts[pts.length - 1];
      if (Math.abs(q[0]) > RoadNet.limit || Math.abs(q[1]) > RoadNet.limit) break;
      L += Math.hypot(q[0] - last[0], q[1] - last[1]); pts.push(q); seen.add(net.key(q)); i = ni;
    }
    if (L >= length * 0.8) return pts;
  }
  return null;
}

// polilínea con longitudes acumuladas y muestreo por distancia
class Path {
  constructor(pts) {
    this.p = pts; this.cum = [0];
    for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    this.length = this.cum[this.cum.length - 1];
  }
  at(s, lane = 0) {
    s = Math.max(0, Math.min(this.length - 0.01, s));
    let i = 1; while (this.cum[i] < s) i++;
    const a = this.p[i - 1], b = this.p[i], L = this.cum[i] - this.cum[i - 1] || 1, t = (s - this.cum[i - 1]) / L;
    const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    return { x: a[0] + (b[0] - a[0]) * t - dz * lane, z: a[1] + (b[1] - a[1]) * t + dx * lane, dx, dz };
  }
  // curvatura aproximada por delante (para frenar antes de las curvas)
  turn(s, ahead) {
    const a = this.at(s), b = this.at(s + ahead);
    return Math.abs(Math.atan2(a.dx * b.dz - a.dz * b.dx, a.dx * b.dx + a.dz * b.dz));
  }
}

// (3.3.27) vuelta por la red de la comarca: paseo sin repetir cruces, sin alejarse más de maxR del centro del pueblo
function loopRoute(R, n0, kinds, length, maxR, c, seed) {
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let attempt = 0; attempt < 30; attempt++) {
    let n = n0; const pts = [R.nodePos(n)], seen = new Set([n]); let L = 0;
    for (let k = 0; k < 600 && L < length; k++) {
      const opts = [];
      for (let q = R.off[n]; q < R.off[n + 1]; q++) { const m = R.to[q]; if (seen.has(m) || !kinds.has(R.kindOf[m]) || Math.hypot(R.X[m] - c[0], R.Z[m] - c[1]) > maxR) continue; opts.push(m); }
      if (!opts.length) break;
      // mejor seguir de frente que girar en cada cruce
      const a = pts[pts.length - 2], b = pts[pts.length - 1];
      let m = opts[Math.floor(rnd() * opts.length)];
      if (a && opts.length > 1 && rnd() < 0.6) { const ux = b[0] - a[0], uz = b[1] - a[1]; let best = -2; for (const o of opts) { const vx = R.X[o] - b[0], vz = R.Z[o] - b[1], cs = (ux * vx + uz * vz) / (Math.hypot(ux, uz) * Math.hypot(vx, vz) || 1); if (cs > best) { best = cs; m = o; } } }
      const q = R.nodePos(m); L += Math.hypot(q[0] - b[0], q[1] - b[1]); pts.push(q); seen.add(m); n = m;
    }
    if (L >= length * 0.75) return pts;
  }
  return null;
}
// caminos más cortos desde un nodo a varios a la vez (un solo Dijkstra, que para pasado maxD)
function manyPaths(R, a, targets, maxD) {
  const dist = new Map([[a, 0]]), prev = new Map(), left = new Set(targets), H = [[0, a]];
  const push = (d, n) => { H.push([d, n]); let i = H.length - 1; while (i) { const p = (i - 1) >> 1; if (H[p][0] <= H[i][0]) break; [H[p], H[i]] = [H[i], H[p]]; i = p; } };
  const pop = () => { const top = H[0], last = H.pop(); if (H.length) { H[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < H.length && H[l][0] < H[m][0]) m = l; if (r < H.length && H[r][0] < H[m][0]) m = r; if (m === i) break; [H[m], H[i]] = [H[i], H[m]]; i = m; } } return top; };
  while (H.length && left.size) {
    const [d, n] = pop(); if (d > maxD) break; if (d > dist.get(n)) continue; left.delete(n);
    for (let q = R.off[n]; q < R.off[n + 1]; q++) { const m = R.to[q], nd = d + R.wt[q]; if (nd < (dist.get(m) ?? Infinity)) { dist.set(m, nd); prev.set(m, n); push(nd, m); } }
  }
  return targets.map(b => { if (left.has(b) || !dist.has(b)) return null; const pts = []; for (let n = b; n !== undefined; n = prev.get(n)) pts.push(R.nodePos(n)); return pts.reverse(); });
}

// Rival: avanza por el recorrido a su ritmo (cinemático)
class RaceDriver {
  constructor(car, path, lane, pace, s0) {
    Object.assign(this, { car, path, lane, pace, s: s0, go: false, done: false, stun: 0, slip: 0, slipDir: 1 });
    this.baseLane = lane; this.nextMistake = 6 + Math.random() * 10; this.nextLane = 3 + Math.random() * 4;
    car.speed = 0; this.place();
  }
  place() {
    const p = this.path.at(this.s, this.lane), q = this.path.at(this.s + 3, this.lane);
    this.car.pos.x = p.x; this.car.pos.z = p.z; this.car.heading = Math.atan2(q.x - p.x, q.z - p.z);
  }
  // le han dado un golpe: pierde velocidad y tarda en recuperarse
  bump(rel) { if (rel > 6) this.stun = Math.max(this.stun, 0.5 + Math.min(1, rel * 0.05)); this.slip = Math.max(this.slip, 0.5); this.slipDir = Math.random() < 0.5 ? -1 : 1; } // la velocidad ya la cambia el choque
  // (3.3.40) un empujón de lado lo saca de su carril (se mueve por el recorrido, no por la física)
  shove(dx, dz) {
    const o = this.path.at(this.s, 0), n = this.path.at(this.s, 1);
    this.lane = THREE.MathUtils.clamp(this.lane + (dx * (n.x - o.x) + dz * (n.z - o.z)), -2.6, 2.6);
  }
  // lateral (en metros, como lane) de un punto respecto al recorrido a la altura de este rival
  latOf(x, z) { const o = this.path.at(this.s, 0), n = this.path.at(this.s, 1); return (x - o.x) * (n.x - o.x) + (z - o.z) * (n.z - o.z); }
  update(dt) {
    const c = this.car;
    if (this.go && !this.done) this.tGo = (this.tGo || 0) + dt;
    if (this.held > 0) this.held -= dt; // (3.3.40) parado por la Guardia Civil
    // (3.3.40, Darío) salida tranquila: los primeros 25 s (o 500 m) ni taponan ni embisten; luego, a por todas
    const calm = (this.tGo || 0) < 25 && this.s < 500;
    let cap = Infinity;
    if (this.go && !this.done) {
      // errores: a veces se va largo en una curva o se distrae
      this.nextMistake -= dt;
      if (this.nextMistake <= 0) { this.nextMistake = 20 + Math.random() * 18; this.slip = 0.6 + Math.random() * 0.5; /* (1.99) menos errores y más cortos */ this.slipDir = Math.random() < 0.5 ? -1 : 1; }
      this.nextLane -= dt;
      if (this.nextLane <= 0) { this.nextLane = 3 + Math.random() * 5; this.baseLane = (Math.random() * 2 - 1) * 1.1; }
      // tapona: si el jugador viene pegado detrás, se cruza en su trayectoria para que no le adelante
      const P = this.player, gap = this.playerS - this.s;
      this.blocking = false;
      if (P && calm && gap > -1 && gap < 10 + c.speed * 0.6) {
        // en la salida, si vas justo delante, se abre al otro lado para adelantarte limpio y, si no cabe, no te embiste
        const lat = this.latOf(P.pos.x, P.pos.z);
        if (Math.abs(lat - this.lane) < 2.4) {
          this.baseLane = lat > 0 ? Math.min(lat - 2.5, -1.1) : Math.max(lat + 2.5, 1.1); this.baseLane = THREE.MathUtils.clamp(this.baseLane, -2.2, 2.2); this.nextLane = 2;
          if (Math.abs(lat - this.lane) < 2.1 && gap < 7 + c.speed * 0.3) cap = Math.max(0, (P.speed || 0) - 1);
        }
      } else if (P && gap < 4 && gap > -35) { // (1.99) tapona desde más lejos y, si vas a su lado, te cierra el hueco
        this.blocking = true;
        const o = this.path.at(this.s, 0), n = this.path.at(this.s, 1), nx = n.x - o.x, nz = n.z - o.z, nn = nx * nx + nz * nz || 1;
        this.baseLane = THREE.MathUtils.clamp(((P.pos.x - o.x) * nx + (P.pos.z - o.z) * nz) / nn, -1.1, 1.1); this.nextLane = 1.2;
      }
      // (3.3.40) coches del tráfico por delante: intenta esquivarlos por el otro lado, pero reacciona tarde y a veces les da
      if (this.others && (this.scanT = (this.scanT || 0) - dt) <= 0) {
        this.scanT = 0.15; this.dodge = null;
        const fx = Math.sin(c.heading), fz = Math.cos(c.heading), reach = 6 + c.speed * 0.9;
        for (const o of this.others) {
          if (o === c || o.racer || o === P || !o.mesh?.visible) continue;
          const ox = o.pos.x - c.pos.x, oz = o.pos.z - c.pos.z; if (ox * ox + oz * oz > reach * reach) continue;
          const ahead = ox * fx + oz * fz; if (ahead < 0) continue;
          const lat = this.latOf(o.pos.x, o.pos.z); if (Math.abs(lat - this.lane) > 2.3) continue;
          this.dodge = lat > 0 ? lat - 2.6 : lat + 2.6; break;
        }
      }
      if (this.dodge != null && !this.blocking) { this.baseLane = THREE.MathUtils.clamp(this.dodge, -2.4, 2.4); this.nextLane = 1.5; }
    }
    this.stun = Math.max(0, this.stun - dt); this.slip = Math.max(0, this.slip - dt);
    const health = 0.55 + 0.45 * c.health / 100;
    let target = !this.go || this.done || c.wrecked ? 0 : this.pace * health * (1 - Math.min(0.45, this.path.turn(this.s, 10 + c.speed) * 0.38));
    // si se queda atrás aprieta (hasta un 20 % más), para que no baste con una buena salida
    const behind = (this.playerS ?? this.s) - this.s; if (behind > 15 && !calm) target *= 1 + Math.min(0.3, (behind - 15) / 200);
    target = Math.min(target, cap);
    if (this.stun > 0) target *= 0.3;
    if (this.held > 0) target = 0;
    if (this.slip > 0) target *= 0.55;
    c.speed += THREE.MathUtils.clamp(target - c.speed, -9 * dt, 7 * dt); // (3.3.28) aceleran un 20 % más
    if (c.speed < 0) c.speed *= 0.9;
    this.s += Math.max(0, c.speed) * dt;
    // carril: cambia de vez en cuando y, al equivocarse, se abre hacia fuera
    const laneT = this.baseLane + (this.slip > 0 ? this.slipDir * 1.4 : 0);
    this.lane += (laneT - this.lane) * Math.min(1, dt * (this.blocking ? 2.6 : this.dodge != null ? 2 : 1.5));
    const p = this.path.at(this.s, this.lane), q = this.path.at(this.s + 2 + c.speed * 0.3, this.lane);
    c.pos.x += (p.x - c.pos.x) * Math.min(1, dt * 4); c.pos.z += (p.z - c.pos.z) * Math.min(1, dt * 4);
    let e = Math.atan2(q.x - c.pos.x, q.z - c.pos.z) - c.heading; e = Math.atan2(Math.sin(e), Math.cos(e));
    c.heading += e * Math.min(1, dt * 6); c.steer = THREE.MathUtils.clamp(-e * 2, -0.6, 0.6);
    if (this.s >= this.path.length - 1) this.done = true;
  }
}

// (3.3.40) golpe entre un rival y otro coche (otro rival o uno del tráfico): se separan, se reparten el impulso
// según la masa, se abollan los dos y el rival pierde ritmo y se sale de su carril
function crash(A, B) {
  let best = null;
  for (const [ax, az] of A.circles()) for (const [bx, bz] of B.circles()) {
    const dx = ax - bx, dz = az - bz, d = Math.hypot(dx, dz), D = A.R + B.R;
    if (d < D && d > 1e-6 && (!best || D - d > best.pen)) best = { dx, dz, d, pen: D - d, ax, az, bx, bz };
  }
  if (!best) return;
  const nx = best.dx / best.d, nz = best.dz / best.d, ma = A.spec.mass || 1, mb = B.spec.mass || 1, wa = mb / (ma + mb), wb = 1 - wa;
  const pa = best.pen * wa, pb = best.pen * wb;
  A.pos.x += nx * pa; A.pos.z += nz * pa; A.ai.shove(nx * pa * 1.6, nz * pa * 1.6);
  B.pos.x -= nx * pb; B.pos.z -= nz * pb; if (B.racer) B.ai.shove(-nx * pb * 1.6, -nz * pb * 1.6);
  const fa = [Math.sin(A.heading), Math.cos(A.heading)], fb = [Math.sin(B.heading), Math.cos(B.heading)];
  const vax = fa[0] * A.speed, vaz = fa[1] * A.speed, vbx = fb[0] * B.speed, vbz = fb[1] * B.speed;
  const vrel = (vax - vbx) * nx + (vaz - vbz) * nz; if (vrel >= 0) return; // ya se separan
  const j = -1.25 * vrel / (1 / ma + 1 / mb), hitV = -vrel;
  const along = (vx, vz, f) => vx * f[0] + vz * f[1];
  A.speed = Math.max(0, along(vax + nx * j / ma, vaz + nz * j / ma, fa));
  const bs = along(vbx - nx * j / mb, vbz - nz * j / mb, fb); B.speed = B.ai?.bump ? Math.max(0, bs) : Math.max(0, bs) * 0.5;
  if (!B.racer) { // el del tráfico da un bandazo y se queda parado un rato
    const side = (-nx * fb[1] + nz * fb[0]); B.heading += THREE.MathUtils.clamp(side * hitV * 0.04, -0.5, 0.5);
    if (B.ai) B.ai.wait = -3;
  }
  A.ai.bump(hitV + 2); if (B.ai?.bump) B.ai.bump(hitV + 2);
  if (hitV > 1.5) {
    const heavy = Math.sqrt(Math.max(ma, mb)), base = (Math.max(0, hitV - 1.5) * 1.6 + 1.5) * heavy;
    A.damage(base * 2 * mb / (ma + mb), ...localPt(A, best.bx, best.bz)); B.damage(base * 2 * ma / (ma + mb), ...localPt(B, best.ax, best.az));
  }
}
function localPt(car, x, z) {
  const dx = (x - car.pos.x) / car.s, dz = (z - car.pos.z) / car.s, fx = Math.sin(car.heading), fz = Math.cos(car.heading);
  return [dx * fz - dz * fx, dx * fx + dz * fz];
}

export class Race {
  constructor({ scene, world, roads, start, center, makeCar, ui, sound, toast }) {
    Object.assign(this, { scene, world, makeCar, ui, sound, toast });
    this.cp = beam(0x3aa0e2, true); scene.add(this.cp);
    this.state = 'idle'; this.cool = 0; this.rivals = [];
    this.SP = 45; // distancia entre puntos de control
    // varios circuitos, cada uno con su salida (círculo rojo) en un sitio distinto
    const nets = {
      village: new RoadNet(roads, new Set(['residential', 'tertiary', 'unclassified', 'living_street', 'trunk'])),
      streets: new RoadNet(roads, new Set(['residential', 'living_street'])),
      trunk: new RoadNet(roads, new Set(['trunk', 'tertiary'])),
      dirt: new RoadNet(roads, new Set(['track', 'unclassified'])),
    };
    // punto de la red más cercano a un sitio, opcionalmente a cierta distancia del centro
    const nearest = (net, [x, z], minC = 0, maxC = Infinity) => {
      let best = null, bd = Infinity;
      for (const r of net.roads) for (const q of r.p) {
        const dc = Math.hypot(q[0] - center[0], q[1] - center[1]); if (dc < minC || dc > maxC || Math.abs(q[0]) > RoadNet.limit - 50 || Math.abs(q[1]) > RoadNet.limit - 50) continue;
        const d = Math.hypot(q[0] - x, q[1] - z); if (d < bd) { bd = d; best = q; }
      }
      return best;
    };
    const defs = [
      { name: 'Vuelta al pueblo', net: 'village', start, length: 1100, seed: 7, pace: 1, prize: 1 },
      { name: 'Callejas del centro', net: 'streets', start: nearest(nets.streets, [center[0] + 60, center[1] - 60], 40, 140), length: 650, seed: 11, pace: 0.8, prize: 0.8 },
      { name: 'Sprint por la nacional', net: 'trunk', start: nearest(nets.trunk, center, 0, 900), length: 1900, seed: 3, pace: 1.75, prize: 1.4 },
      { name: 'Rally del monte', net: 'dirt', start: nearest(nets.dirt, center, 120, 500), length: 1400, seed: 5, pace: 0.9, prize: 1.2 },
    ];
    this.circuits = []; this.centers = [];
    const local = [];
    for (const d of defs) {
      if (!d.start) continue;
      let pts = null; for (let k = 0; k < 4 && !pts; k++) pts = buildRoute(nets[d.net], d.start, d.length * (1 - k * 0.15), d.seed + k);
      if (!pts) continue;
      local.push({ ...d, path: new Path(pts) });
    }
    this.circuits.push(...local);
    // (3.3.27, Darío) un centro de competición en cada pueblo: ahí se eligen todas las carreras y contrarrelojes que salen de él.
    // El de Valde, donde estaba la salida de la «Vuelta al pueblo»
    const v0 = local[0]?.path, a = v0 ? v0.at(24) : { x: start[0], z: start[1], dx: 1, dz: 0 };
    this.centers.push({ name: 'Valde', full: 'Val de Santa María', main: true, x: a.x, z: a.z, dx: a.dx, dz: a.dz, local, circuits: null });
    this.circuit = this.circuits[0]; this.path = this.circuit?.path; this.records = {};
  }
  // un centro en cada pueblo de la comarca (no en las aldeas); sus carreras se calculan la primera vez que entras.
  // (3.3.28) cada uno en su explanada (sites: competicion.js findCompSites, o el sitio puesto en el plano)
  addCenters(region, sites = {}) {
    this.region = region;
    const use = (ct, f) => { if (f) Object.assign(ct, { f, x: f.x, z: f.z, dx: f.ux, dz: f.uz }); return ct; };
    const main = region.villages.find(v => v.main); if (main) { this.centers[0].v = main; use(this.centers[0], sites[main.name] || sites[this.centers[0].full]); }
    for (const v of region.villages) {
      if (v.main || !v.big) continue;
      const n = v.node, m = region.neighbor(n), [x, z] = region.nodePos(n), [x2, z2] = region.nodePos(m), L = Math.hypot(x2 - x, z2 - z) || 1;
      const ct = use({ name: v.short || v.name, full: v.name, v, x, z, dx: (x2 - x) / L, dz: (z2 - z) / L, circuits: null }, sites[v.name]);
      if (this.centers.some(c => Math.hypot(c.x - ct.x, c.z - ct.z) < 150)) continue;
      this.centers.push(ct);
    }
    this.centers.forEach((c, i) => (c.i = i));
  }
  // dentro de la explanada (o junto a la columna, si el pueblo no tiene)
  #at(ct, x, z, m = 2) { return ct.f ? inPad(ct.f, x, z, m) : Math.hypot(x - ct.x, z - ct.z) < 6 + m; }
  // las pruebas de un centro: vueltas por el pueblo y el monte y carreras a los pueblos de alrededor
  #build(ct) {
    if (ct.circuits) return ct.circuits;
    const R = this.region, out = [...(ct.local || [])], v = ct.v;
    if (R && v && !v.main) {
      const street = new Set(['residential', 'living_street', 'unclassified', 'tertiary', 'secondary', 'primary', 'trunk']);
      const seed = Math.abs(Math.round(ct.x * 7 + ct.z * 13)) % 9973 + 1;
      let pts = loopRoute(R, v.node, street, 900, 650, v.c, seed);
      if (pts) out.push({ name: `Vuelta a ${ct.name}`, path: new Path(pts), pace: 0.95, prize: 0.9, net: 'village' });
      const t0 = R.nearest(v.c[0], v.c[1], 700, k => k === 'track');
      pts = t0 >= 0 ? loopRoute(R, t0, new Set(['track', 'unclassified']), 1400, 1600, v.c, seed + 5) : null;
      if (pts) out.push({ name: `Rally de ${ct.name}`, path: new Path(pts), pace: 0.9, prize: 1.2, net: 'dirt' });
    }
    if (R && v) {
      // destinos: los pueblos más cercanos (y Valde, si está a menos de 14 km)
      const others = R.villages.filter(w => w !== v && w.big).map(w => [w, Math.hypot(w.c[0] - v.c[0], w.c[1] - v.c[1])]).filter(([w, d]) => d > 1200 && d < (w.main || v.main ? 14000 : 9000)).sort((p, q) => p[1] - q[1]);
      const dest = others.filter(([w]) => !w.main).slice(0, v.main ? 7 : 4).map(([w]) => w);
      const home = others.find(([w]) => w.main); if (home) dest.unshift(home[0]);
      const paths = manyPaths(R, v.node, dest.map(w => w.node), 26000);
      dest.forEach((w, i) => {
        const pts = paths[i]; if (!pts) return;
        let path = new Path(pts); if (path.length < 1200 || path.length > 14000) return;
        const s0 = v.main ? 160 : 60, P = [[path.at(s0).x, path.at(s0).z]]; for (let k = 0; k < pts.length; k++) if (path.cum[k] > s0) P.push(pts[k]);
        path = new Path(P);
        out.push({ name: `${v.short || v.name} → ${w.short || w.name}`, to: w.name, path, pace: 1.45, prize: +(1 + path.length / 3000).toFixed(2), sp: 70, long: true });
      });
    }
    for (const c of out) if (!this.circuits.includes(c)) this.circuits.push(c);
    return (ct.circuits = out);
  }
  // marca del centro: explanada de asfalto, columna dorada en medio y un cartel de cuadros al fondo
  #mark(ct) {
    const g = new THREE.Group(), T = this.world.terrain, b = beam(0xffb21f, true); b.visible = false; b.position.set(ct.x, T.height(ct.x, ct.z), ct.z); g.add(b); ct.beam = b;
    if (ct.f) g.add(buildPad(ct.f, T));
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const x = cv.getContext('2d');
    x.fillStyle = '#10151c'; x.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 32; i++) for (let j = 0; j < 3; j++) { x.fillStyle = (i + j) % 2 ? '#fff' : '#111'; x.fillRect(i * 16, j * 16, 16, 16); x.fillRect(i * 16, 208 + j * 16, 16, 16); }
    x.fillStyle = '#f5c542'; x.textAlign = 'center'; x.font = '900 50px "Valde Titulo", Valde, sans-serif'; x.fillText('CENTRO DE', 256, 104); x.fillText('COMPETICIÓN', 256, 154);
    x.fillStyle = '#fff'; x.font = '700 30px Valde, sans-serif'; x.fillText(ct.name.toUpperCase().slice(0, 26), 256, 194);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const big = !!ct.f, W = big ? 6.4 : 3.2, H = big ? 3.2 : 1.6;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex }));
    const post = new THREE.Mesh(new THREE.CylinderGeometry(big ? 0.1 : 0.06, big ? 0.1 : 0.06, 1, 8), new THREE.MeshStandardMaterial({ color: 0x777777 }));
    const nx = ct.f ? ct.f.nx : -ct.dz, nz = ct.f ? ct.f.nz : ct.dx, off = ct.f ? PAD_D / 2 + 0.8 : 6, sx = ct.x + nx * off, sz = ct.z + nz * off, hy = T.height(sx, sz), top = hy + (big ? 3.6 : 2.4);
    for (const o of [-W / 2 + 0.3, W / 2 - 0.3]) { const p = post.clone(), px = sx + ct.dx * o, pz = sz + ct.dz * o, py = T.height(px, pz) - 0.3; p.scale.y = top - py; p.position.set(px, (top + py) / 2, pz); g.add(p); }
    sign.position.set(sx, top + H / 2 - 0.1, sz); sign.rotation.y = Math.atan2(-nx, -nz); g.add(sign);
    const back = sign.clone(); back.rotation.y += Math.PI; g.add(back); // se lee por los dos lados
    this.scene.add(g); ct.marker = g;
  }
  // menú del centro: elige prueba y contra quién (la CPU ya, o esperar a otros jugadores en la explanada)
  show(ct) {
    document.getElementById('rankbox')?.remove();
    const list = this.#build(ct), esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const mp = !!this.online;
    const row = (c, i) => `<div class="ii"><i>${c.long ? '🛣️' : c.net === 'dirt' ? '🌲' : '🏘️'}</i><div><b>${esc(c.name)}</b><small>${(c.path.length / 1000).toFixed(1)} km · récord ${this.rec(c.name)} · gana hasta ${Math.round(150 * c.prize)} €</small></div><div class="cb"><button data-i="${i}" data-t="cpu">🤖 Contra la CPU</button>${mp ? `<button data-i="${i}" data-t="wait">👥 Esperar jugadores</button>` : ''}<button data-i="${i}" data-t="trial">⏱️ Contrarreloj</button></div></div>`;
    const loc = list.filter(c => !c.long), lng = list.filter(c => c.long);
    const open = this.#lobbies(ct);
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox centrobox';
    box.innerHTML = `<div class="rk"><div class="rkh"><b>🏆 Centro de competición</b><button data-r="x">✕</button></div>
      <p><small><b>${esc(ct.full)}</b>. Elige prueba y contra quién: contra tres rivales de la CPU ya mismo, o ${mp ? 'espera aquí en la explanada a que lleguen otros jugadores y salid todos a la vez. En la' : 'en la'} contrarreloj vas solo contra tu récord. ${this.lend ? 'Si vienes andando, te prestamos un coche.' : ''}</small></p>
      ${open.length ? `<h4>👥 Esperando rivales aquí</h4><div class="it">${open.map(o => `<div class="ii"><i>👥</i><div><b>${esc(o.name)}</b><small>${esc(list[o.i]?.name || '¿?')} · ${o.n} esperando</small></div><div class="cb"><button data-j="${esc(o.h)}">🏁 Unirme</button></div></div>`).join('')}</div>` : ''}
      ${loc.length ? `<h4>🏘️ Por el pueblo y el monte</h4><div class="it">${loc.map(c => row(c, list.indexOf(c))).join('')}</div>` : ''}
      ${lng.length ? `<h4>🛣️ Hasta otros pueblos</h4><div class="it">${lng.map(c => row(c, list.indexOf(c))).join('')}</div>` : ''}
      ${list.length ? '' : '<p>Aquí no hay calles para hacer carreras.</p>'}</div>`;
    box.querySelector('[data-r=x]').addEventListener('click', () => box.remove());
    const needCar = () => { let car = this.driver?.(); if (!car || car.boat || car.wrecked) car = this.lend?.(); if (!car) this.toast('🏁 Necesitas un coche', 'Ven al centro con un coche para correr'); return car; };
    box.querySelectorAll('[data-i]').forEach(bt => bt.addEventListener('click', () => {
      box.remove(); const i = +bt.dataset.i, c = list[i], t = bt.dataset.t, car = needCar(); if (!car) return;
      if (t === 'wait') return this.#host(ct, i, car);
      this.begin(car, c, t === 'trial');
    }));
    box.querySelectorAll('[data-j]').forEach(bt => bt.addEventListener('click', () => {
      box.remove(); const o = open.find(o => o.h === bt.dataset.j), car = o && needCar(); if (!car) return;
      this.lobby = { ct, i: o.i, host: o.h, car, at: 0 }; this.#lobbyBox(); this.sound?.('ok');
    }));
    document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  }
  // ---- (3.3.28, Darío) carreras entre jugadores: sala de espera en la explanada y salida a la vez para todos.
  // Va en el aviso de presencia (presencia.php 'cr'): { c: centro, i: prueba, st: 'w' espera | 'go' salida | 'run' | 'end', h: quien la abre,
  // t0: hora de salida (reloj del servidor), ps: los que corren (por orden de parrilla), p: metros recorridos, f: tiempo de llegada (-1 abandona) }
  get me() { return this.online?.myId || ''; }
  #crs() { const out = []; for (const r of this.online?.remotes?.values() || []) if (r.cr && typeof r.cr === 'object') out.push(r); return out; }
  #lobbies(ct) { // salas abiertas en este centro por otros
    const rs = this.#crs(), out = [];
    for (const r of rs) if (r.cr.st === 'w' && r.cr.h === r.id && r.cr.c === ct.i) out.push({ h: r.id, name: r.name, i: r.cr.i, n: 1 + rs.filter(o => o.cr.st === 'w' && o.cr.h === r.id && o.id !== r.id).length });
    return out;
  }
  #host(ct, i, car) { this.lobby = { ct, i, host: this.me, car, at: 0 }; this.#lobbyBox(); this.sound?.('ok'); act('sala', `${ct.full}: ${this.#build(ct)[i]?.name || ''}`); }
  leaveLobby(msg) { if (!this.lobby) return; this.lobby = null; document.getElementById('lobbybox')?.remove(); if (msg) this.toast(...msg); }
  // los que están en mi sala (yo incluido), por orden de llegada
  #mates() {
    const L = this.lobby; if (!L) return [];
    const others = this.#crs().filter(r => r.cr.c === L.ct.i && r.cr.i === L.i && (r.cr.h === L.host || r.id === L.host) && (r.cr.st === 'w' || r.cr.st === 'go'));
    const ids = [...new Set([L.host, ...others.map(r => r.id).sort(), this.me])].filter(id => id === this.me || others.some(r => r.id === id));
    return ids.map(id => ({ id, name: id === this.me ? 'Tú' : this.online.remotes.get(id)?.name || '…' }));
  }
  #lobbyBox() {
    const L = this.lobby; if (!L) return;
    let box = document.getElementById('lobbybox');
    if (!box) {
      box = document.createElement('div'); box.id = 'lobbybox';
      box.addEventListener('click', (e) => { const a = e.target.closest('[data-l]')?.dataset.l; if (!a) return;
        if (a === 'out') this.leaveLobby(['👥 Has salido de la espera', 'Ya no esperas rivales']);
        else if (a === 'go') this.#go();
        else if (a === 'cpu') { const L2 = this.lobby, c = this.#build(L2.ct)[L2.i], car = L2.car; this.leaveLobby(); if (c && car) this.begin(car, c, false); } });
      for (const ev of ['touchstart', 'mousedown', 'pointerdown']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
      document.body.appendChild(box);
    }
    const c = this.#build(L.ct)[L.i], m = this.#mates(), host = L.host === this.me, esc = (t) => String(t).replace(/[&<>"]/g, q => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[q]);
    const hostName = host ? 'tú' : this.online.remotes.get(L.host)?.name || '…';
    const html = `<b>👥 Esperando rivales</b><small>${esc(c?.name || '')} · ${(c?.path.length / 1000 || 0).toFixed(1)} km</small>
      <div class="lm">${m.map((p, k) => `<span>${k + 1}. ${esc(p.name)}${p.id === L.host ? ' 👑' : ''}</span>`).join('')}</div>
      <small>${host ? (m.length > 1 ? 'Cuando estéis todos, da la salida.' : 'Quédate en la explanada: los que estén cerca reciben un aviso.') : `Da la salida ${esc(hostName)}.`}</small>
      <div class="lb">${host ? `<button data-l="go" ${m.length > 1 ? '' : 'disabled'}>🏁 ¡Salida!</button><button data-l="cpu">🤖 Mejor contra la CPU</button>` : ''}<button data-l="out">Salir</button></div>`;
    if (box.dataset.h !== html) { box.innerHTML = html; box.dataset.h = html; }
  }
  #go() { // el que abrió la sala da la salida: dentro de 6 s, igual para todos
    const L = this.lobby; if (!L || L.host !== this.me) return;
    const ps = this.#mates().map(p => p.id); if (ps.length < 2) return;
    this.#startMP(L.ct, L.i, L.car, ps, Math.round((this.online.srvNow() + 6) * 100) / 100);
  }
  #startMP(ct, i, car, ps, t0) {
    const c = this.#build(ct)[i]; this.leaveLobby(); if (!c) return;
    this.mp = { c: ct.i, i, h: ps[0] === this.me ? this.me : null, host: null, ps, t0, f: 0, res: null };
    this.begin(car, c, false, ps.indexOf(this.me));
  }
  #lobbyTick(pos, driving) {
    const L = this.lobby; if (!L) return;
    if (driving !== L.car || !this.#at(L.ct, pos.x, pos.z, 60)) return this.leaveLobby(['👥 Has salido de la espera', driving !== L.car ? 'Te has bajado del coche' : 'Te has ido del centro de competición']);
    if (L.host !== this.me) {
      const h = this.online.remotes.get(L.host), cr = h?.cr;
      if (!h || !cr || cr.c !== L.ct.i || cr.i !== L.i || cr.st === 'end') return this.leaveLobby(['👥 Se ha cerrado la sala', `${h?.name || 'El que la abrió'} ya no espera`]);
      if (cr.st === 'go' && Array.isArray(cr.ps)) { if (cr.ps.includes(this.me)) return this.#startMP(L.ct, L.i, L.car, cr.ps, cr.t0); return this.leaveLobby(['👥 Han salido sin ti', 'Llegaste tarde a la parrilla']); }
    }
    this.#lobbyBox();
  }
  // lo que va en el aviso de presencia
  get crPayload() {
    const L = this.lobby, M = this.mp;
    if (L) return { c: L.ct.i, i: L.i, st: 'w', h: L.host };
    if (M && (this.state !== 'idle' || performance.now() - (M.endAt || 0) < 60000)) {
      const run = this.state === 'countdown' || this.state === 'running';
      return { c: M.c, i: M.i, st: run && !M.f ? (this.state === 'countdown' && M.ps[0] === this.me ? 'go' : 'run') : 'end', h: M.ps[0], t0: M.t0, ps: M.ps, p: run ? Math.max(0, Math.round(this.playerS())) : 0, f: M.f };
    }
    return null;
  }
  // los demás de mi carrera: [{ id, name, p, f }]
  #rivalsMP() { const M = this.mp; if (!M) return []; return M.ps.filter(id => id !== this.me).map(id => { const r = this.online?.remotes.get(id), cr = r?.cr, ok = cr && cr.c === M.c && cr.i === M.i && cr.t0 === M.t0; return { id, name: r?.name || '…', p: ok ? cr.p || 0 : 0, f: ok ? cr.f || 0 : r ? 0 : -1 }; }); }
  // avisos de salas que se abren cerca
  #news(pos) {
    if (!this.online) return; this.seenLobby ||= new Set();
    for (const r of this.#crs()) { const cr = r.cr; if (cr.st !== 'w' || cr.h !== r.id) continue; const k = r.id + ':' + cr.c + ':' + cr.i; if (this.seenLobby.has(k)) continue; this.seenLobby.add(k);
      const ct = this.centers[cr.c]; if (!ct || Math.hypot(ct.x - pos.x, ct.z - pos.z) > 4000 || this.lobby?.host === r.id) continue;
      this.toast(`👥 ${r.name} busca rivales`, `En el centro de competición de ${ct.name}: ${this.#build(ct)[cr.i]?.name || ''}. Ve con un coche y únete`); }
  }
  get starts() { const P = this.lastPos; return this.state === 'idle' && this.cool <= 0 ? this.centers.filter(c => !P || Math.hypot(c.x - P.x, c.z - P.z) < 6000).map(c => [c.x, c.z, 'race', '🏆 Centro de competición de ' + c.full]) : []; }
  rec(name) { const r = this.records[name]; return r ? `${r.toFixed(1)} s` : 'sin récord'; }
  get active() { return this.state !== 'idle'; }
  get target() { return this.state === 'running' ? [this.cp.position.x, this.cp.position.z] : null; }
  // ruta que se dibuja en el minimapa (lo que queda de las carreras largas)
  get route() {
    if (this.state === 'idle' || !this.circuit?.long) return null;
    const s = Math.min(this.next, this.ncp) * this.SP, P = this.path, out = [];
    for (let i = 0; i < P.p.length; i++) if (P.cum[i] >= s - this.SP) out.push(P.p[i]);
    return out;
  }
  begin(car, circuit, trial = false, slot = -1) {
    if (slot < 0) this.mp = null; this.leaveLobby();
    document.getElementById('rankbox')?.remove();
    this.circuit = circuit; this.path = circuit.path; this.trial = trial; this.SP = circuit.sp || 45;
    this.state = 'countdown'; this.t = 3.5; this.car = car; this.away = 0; this.away10 = false; for (const c of this.centers) if (c.beam) c.beam.visible = false;
    // parrilla: tres rivales delante y el jugador cuarto, detrás a la derecha
    const lanes = [-1.3, 1.3]; // (3.3.28) más separados: en la parrilla se tocaban y el coche salía girado
    const place = (c, s, lane) => { const p = this.path.at(s, lane), q = this.path.at(s + 3, lane), h = Math.atan2(q.x - p.x, q.z - p.z); if (c.place) c.place(p.x, p.z, h); else { c.pos.x = p.x; c.pos.z = p.z; c.heading = h; } c.speed = 0; };
    if (slot >= 0) place(car, 14 - Math.floor(slot / 2) * 8, lanes[1 - slot % 2]); else place(car, 14, lanes[1]); // (3.3.40, Darío) sale cuarto, detrás de los tres rivales, para no llevarse los golpes de atrás · (3.3.28) entre jugadores, cada uno en su hueco de la parrilla
    const cols = [0xf2c200, 0x1b7f3a, 0xe8e8e8];
    this.rivals = (trial || slot >= 0 ? [] : [[22, lanes[0], 17.3 * 1.2], [22, lanes[1], 18.6 * 1.2], [14, lanes[0], 16.1 * 1.2]]).map(([s, lane, pace], k) => {
      const c = this.makeCar(cols[k]); c.ai = new RaceDriver(c, this.path, lane, pace * circuit.pace, s); c.racer = true; return c;
    });
    this.onStart?.(car);
    this.phist = []; this.pmax = 0; this.boardHtml = null; this.next = 1; this.ncp = Math.floor(this.path.length / this.SP); this.placeCp();
    if (slot >= 0) this.toast(`👥 ${circuit.name}`, `${(this.path.length / 1000).toFixed(1)} km · carrera entre ${this.mp.ps.length} jugadores: sigue los círculos azules`);
    else if (trial) this.toast(`⏱️ Contrarreloj: ${circuit.name}`, `${(this.path.length / 1000).toFixed(1)} km · récord: ${this.rec(circuit.name)}`);
    else this.toast(`🏁 ${circuit.name}`, `${(this.path.length / 1000).toFixed(1)} km · ${circuit.long ? `carrera hasta ${circuit.to}: ` : ''}sigue los círculos azules y llega el primero`);
  }
  placeCp() {
    const s = Math.min(this.path.length - 1, this.next * this.SP), p = this.path.at(s);
    this.cp.position.set(p.x, this.world.terrain.height(p.x, p.z), p.z); this.cp.visible = this.state === 'running' || this.state === 'countdown';
  }
  playerS() { return Math.min(this.next, this.ncp) * this.SP - Math.hypot(this.car.pos.x - this.cp.position.x, this.car.pos.z - this.cp.position.z); }
  update(dt, driving, pos) {
    if (this.cool > 0) this.cool -= dt;
    this.offer = null; this.lastPos = pos;
    if (this.state === 'idle') {
      const show = this.cool <= 0 && !this.busy?.(); let near = null; this.nearName = null;
      this.#lobbyTick(pos, driving); this.#news(pos); this.#results();
      for (const c of this.centers) {
        const d = Math.hypot(pos.x - c.x, pos.z - c.z);
        if (!c.marker && d < 1200) this.#mark(c);
        if (c.beam) c.beam.visible = show && d < 2500 && !this.lobby;
        if (show && !near && d < 40 && this.#at(c, pos.x, pos.z)) near = c;
        if (show && d < 40) this.nearName = this.lobby ? null : `Centro de competición de ${c.full}: ${this.#lobbies(c).length ? '👥 hay jugadores esperando rivales' : 'carreras y contrarrelojes'}`;
      }
      if (near && !this.lobby && !(driving && (driving.boat || driving.wrecked))) { const ct = near; this.offer = { id: `centro:${ct.full}`, text: `🏆 Centro de competición de ${ct.name}`, go: () => this.show(ct) }; }
      this.nearOnFoot = false;
      return;
    }
    if (this.state === 'countdown') {
      this.t -= dt; this.car.speed = 0; if (this.mp) this.t = this.mp.t0 - this.online.srvNow() + 0.5; // entre jugadores, la misma salida para todos
      const n = Math.ceil(this.t - 0.5); this.write(n > 0 ? `🏁 <b>${n}</b>` : '🏁 <b>¡YA!</b>');
      if (this.t <= 0.5) { this.state = 'running'; this.rivals.forEach(r => (r.ai.go = true)); this.sound?.('ok'); this.time = 0; }
      return;
    }
    this.time = this.mp ? this.online.srvNow() - this.mp.t0 : this.time + dt;
    { const ps = this.playerS(); for (const r of this.rivals) { r.ai.playerS = ps; r.ai.player = this.car; r.ai.SP = this.SP; r.ai.clock = this.time; } }
    // (3.3.40) los rivales chocan entre ellos y con los coches del tráfico (con el del jugador ya lo hace car.js)
    for (const r of this.rivals) r.ai.others = this.world.cars;
    for (let i = 0; i < this.rivals.length; i++) { const A = this.rivals[i]; if (A.ai.done) continue;
      for (const B of this.world.cars) {
        if (B === A || B === this.car || !B.mesh?.visible || B.boat || (B.racer && (this.rivals.indexOf(B) <= i || B.ai?.done))) continue;
        if (Math.abs(A.pos.x - B.pos.x) > 8 || Math.abs(A.pos.z - B.pos.z) > 8) continue;
        crash(A, B);
      }
    }
    // fuera del coche: 20 s para volver a subir antes de perder la carrera
    if (driving !== this.car) {
      if (this.car.burnt) return this.end('Carrera perdida', 'Tu coche ha explotado', false);
      if (!this.away) this.toast?.('🏁 ¡Vuelve al coche!', 'Tienes 20 segundos para subirte otra vez o pierdes la carrera');
      this.away = (this.away || 0) + dt;
      if (this.away > 10 && !this.away10) { this.away10 = true; this.toast?.('🏁 ¡Quedan 10 segundos!', 'Súbete al coche de la carrera'); }
      if (this.away > 20) return this.end('Has abandonado la carrera', 'No has vuelto al coche a tiempo', false);
    } else { this.away = 0; this.away10 = false; }
    if (Math.hypot(pos.x - this.cp.position.x, pos.z - this.cp.position.z) < 9) {
      this.next++; this.sound?.('ok');
      if (this.next > this.ncp) {
        const name = this.circuit.name, old = this.records[name], record = !old || this.time < old;
        if (record) { this.records[name] = this.time; this.onRecord?.(); if (this.trial && old) act('record', `${name} (${this.time.toFixed(1)} s)`); }
        const rtxt = record ? ' · ¡nuevo récord!' : ` · récord ${old.toFixed(1)} s`;
        if (this.trial) {
          this.onResult?.({ name, time: this.time, place: 1, trial: true });
          const prize = Math.round((record ? 60 : 10) * this.circuit.prize);
          return this.end(record ? '⏱️ ¡Nuevo récord!' : '⏱️ Contrarreloj terminada', `${this.time.toFixed(1)} s${rtxt} · +${prize} €`, true, prize);
        }
        if (this.mp) { // (3.3.28) entre jugadores: puesto según quién ha llegado antes
          const M = this.mp, R = this.#rivalsMP(), place = 1 + R.filter(r => r.f > 0 && r.f < this.time).length, n = M.ps.length, prize = Math.round(([0, 150, 75, 30][place] || 0) * this.circuit.prize * (n > 2 ? 1.5 : 1.2));
          M.f = +this.time.toFixed(2); M.endAt = performance.now();
          this.onResult?.({ name, time: this.time, place, trial: false }); if (place === 1) act('carrera', `${name}, ganando a ${n - 1} jugador${n > 2 ? 'es' : ''}`);
          return this.end(place === 1 ? '🏆 ¡Has ganado a los demás jugadores!' : `Has llegado ${place}º de ${n}`, `${this.time.toFixed(1)} s${rtxt}${prize ? ` · +${prize} €` : ''}`, true, prize);
        }
        const place = 1 + this.rivals.filter(r => r.ai.done).length, prize = Math.round([0, 150, 75, 30, 0][place] * this.circuit.prize);
        this.onResult?.({ name, time: this.time, place, trial: false }); if (place === 1) act('carrera', name);
        return this.end(place === 1 ? '¡Has ganado la carrera!' : `Has llegado ${place}º`, `${this.time.toFixed(1)} s${rtxt}${prize ? ` · +${prize} €` : ''}`, true, prize);
      }
      this.placeCp();
    }
    if (this.rivals.length && this.rivals.every(r => r.ai.done) && this.time > 0) { this.waitLast = (this.waitLast || 0) + dt; if (this.waitLast > 25) return this.end('Has llegado el último', 'Los rivales ya han cruzado la meta', false); }
    const ps = this.playerS();
    if (this.mp) {
      const R = this.#rivalsMP(), pos1 = 1 + R.filter(r => r.f > 0 || (r.f === 0 && r.p > ps)).length;
      if (R.every(r => r.f !== 0)) { this.waitLast = (this.waitLast || 0) + dt; if (this.waitLast > 45) return this.end('Has llegado el último', 'Los demás ya han cruzado la meta', false); }
      return this.write(`👥 ${this.circuit.long ? this.circuit.to + ' · quedan ' + (Math.max(0, this.path.length - ps) / 1000).toFixed(1) + ' km' : `Punto <b>${Math.min(this.next, this.ncp)}/${this.ncp}</b>`} · <b>${pos1}º de ${this.mp.ps.length}</b> · ${Math.max(0, this.time).toFixed(0)} s`);
    }
    const pos1 = 1 + this.rivals.filter(r => r.ai.s > ps).length;
    if (this.trial) this.write(`⏱️ Punto <b>${Math.min(this.next, this.ncp)}/${this.ncp}</b> · <b>${this.time.toFixed(1)} s</b> · récord ${this.rec(this.circuit.name)}`);
    else {
      const line = this.circuit.long ? `🏁 ${this.circuit.to} · <b>${pos1}º de 4</b> · quedan ${(Math.max(0, this.path.length - ps) / 1000).toFixed(1)} km · ${this.time.toFixed(0)} s` : `🏁 Punto <b>${Math.min(this.next, this.ncp)}/${this.ncp}</b> · ${pos1}º de 4 · ${this.time.toFixed(0)} s`;
      this.write(line + this.#board(ps, dt));
    }
  }
  // (3.3.40, Darío) marcador de diferencias: cada corredor con los segundos que te lleva (+, rojo) o que le llevas (−, verde).
  // Se estima con el historial de paso: cuándo pasó el de delante por donde estás tú ahora, o cuándo pasaste tú por donde va el de detrás
  #board(ps, dt) {
    const rec = (h, s) => { if (!h.length || s > h[h.length - 1][0] + 0.5) h.push([s, this.time]); };
    this.boardT = (this.boardT || 0) - dt;
    this.pmax = Math.max(this.pmax || 0, ps); rec(this.phist, this.pmax);
    for (const r of this.rivals) rec(r.ai.hist ||= [[r.ai.s, 0]], r.ai.s);
    if (this.boardT > 0 && this.boardHtml != null) return this.boardHtml;
    this.boardT = 0.25;
    const at = (h, s) => { // momento en que ese corredor pasó por s (interpolado)
      if (s <= h[0][0]) return h[0][1]; let lo = 0, hi = h.length - 1; if (s >= h[hi][0]) return null;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (h[m][0] <= s) lo = m; else hi = m; }
      const [s0, t0] = h[lo], [s1, t1] = h[hi]; return t0 + (t1 - t0) * (s - s0) / (s1 - s0 || 1);
    };
    const rows = [{ me: true, s: this.pmax, gap: 0 }];
    this.rivals.forEach((r, k) => {
      let gap;
      if (r.ai.s >= this.pmax) { const t = at(r.ai.hist, this.pmax); gap = t != null ? this.time - t : (r.ai.s - this.pmax) / Math.max(8, r.speed); }
      else { const t = at(this.phist, r.ai.s); gap = -(t != null ? this.time - t : (this.pmax - r.ai.s) / Math.max(8, this.car.speed)); }
      rows.push({ k, s: r.ai.done ? Infinity : r.ai.s, gap, held: r.ai.held > 0 });
    });
    rows.sort((a, b) => b.s - a.s || (a.me ? 1 : -1));
    const NAMES = ['🟡 Amarillo', '🟢 Verde', '⚪ Blanco'];
    return (this.boardHtml = `<span class="rgaps">${rows.map((r, i) => r.me ? `<span class="me">${i + 1}. 🔴 Tú</span>`
      : `<span>${i + 1}. ${NAMES[r.k]}${r.held ? ' 🚓' : ''} <b style="color:${r.gap > 0 ? '#ff6b5e' : '#6fe08a'}">${r.gap > 0 ? '+' : '−'}${Math.abs(r.gap).toFixed(1)} s</b></span>`).join('')}</span>`);
  }
  // clasificación de la carrera entre jugadores, cuando han llegado todos (o al minuto)
  #results() {
    const M = this.mp; if (!M || M.res !== 'pend') return;
    const R = this.#rivalsMP(), since = performance.now() - M.endAt; if (since < 4500 || (since < 60000 && R.some(r => r.f === 0))) return; // deja ver antes tu resultado
    M.res = 'done';
    const all = [{ name: 'Tú', f: M.f }, ...R].sort((a, b) => (a.f > 0 ? a.f : 1e9) - (b.f > 0 ? b.f : 1e9));
    this.toast('🏆 Clasificación', all.map((r, k) => `${k + 1}. ${r.name} ${r.f > 0 ? r.f.toFixed(1) + ' s' : r.f < 0 ? 'abandona' : 'sin llegar'}`).join(' · '));
  }
  write(t) { if (this.ui.mission.innerHTML !== t) this.ui.mission.innerHTML = t; }
  end(title, sub, ok, prize = 0) {
    this.toast(title, sub); this.sound?.(ok && prize ? 'ok' : 'fail'); if (prize) this.onPrize?.(prize);
    this.state = 'idle'; this.cp.visible = false; this.cool = 6; this.waitLast = 0; this.write('');
    if (this.mp) { if (!this.mp.f) this.mp.f = -1; this.mp.endAt = performance.now(); this.mp.res = this.mp.res || 'pend'; }
    // los rivales se van al acabar
    const rivals = this.rivals; this.rivals = [];
    setTimeout(() => rivals.forEach(c => this.onRemove?.(c)), 4000);
  }
}
