// Carreras contra otros coches: varios circuitos (pueblo, callejas, nacional y monte), con puntos de control.
import * as THREE from 'three';
import { beam } from './missions.js';
import { RoadNet } from './traffic.js';
import { act } from './actividad.js';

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
  update(dt) {
    const c = this.car;
    if (this.go && !this.done) {
      // errores: a veces se va largo en una curva o se distrae
      this.nextMistake -= dt;
      if (this.nextMistake <= 0) { this.nextMistake = 20 + Math.random() * 18; this.slip = 0.6 + Math.random() * 0.5; /* (1.99) menos errores y más cortos */ this.slipDir = Math.random() < 0.5 ? -1 : 1; }
      this.nextLane -= dt;
      if (this.nextLane <= 0) { this.nextLane = 3 + Math.random() * 5; this.baseLane = (Math.random() * 2 - 1) * 1.1; }
      // tapona: si el jugador viene pegado detrás, se cruza en su trayectoria para que no le adelante
      const P = this.player, gap = this.playerS - this.s;
      this.blocking = false;
      if (P && gap < 4 && gap > -35) { // (1.99) tapona desde más lejos y, si vas a su lado, te cierra el hueco
        this.blocking = true;
        const o = this.path.at(this.s, 0), n = this.path.at(this.s, 1), nx = n.x - o.x, nz = n.z - o.z, nn = nx * nx + nz * nz || 1;
        this.baseLane = THREE.MathUtils.clamp(((P.pos.x - o.x) * nx + (P.pos.z - o.z) * nz) / nn, -1.1, 1.1); this.nextLane = 1.2;
      }
    }
    this.stun = Math.max(0, this.stun - dt); this.slip = Math.max(0, this.slip - dt);
    const health = 0.55 + 0.45 * c.health / 100;
    let target = !this.go || this.done || c.wrecked ? 0 : this.pace * health * (1 - Math.min(0.45, this.path.turn(this.s, 10 + c.speed) * 0.38));
    // si se queda atrás aprieta (hasta un 20 % más), para que no baste con una buena salida
    const behind = (this.playerS ?? this.s) - this.s; if (behind > 15) target *= 1 + Math.min(0.3, (behind - 15) / 200);
    if (this.stun > 0) target *= 0.3;
    if (this.slip > 0) target *= 0.55;
    c.speed += THREE.MathUtils.clamp(target - c.speed, -8 * dt, 5.8 * dt);
    if (c.speed < 0) c.speed *= 0.9;
    this.s += Math.max(0, c.speed) * dt;
    // carril: cambia de vez en cuando y, al equivocarse, se abre hacia fuera
    const laneT = this.baseLane + (this.slip > 0 ? this.slipDir * 1.4 : 0);
    this.lane += (laneT - this.lane) * Math.min(1, dt * (this.blocking ? 2.6 : 1.5));
    const p = this.path.at(this.s, this.lane), q = this.path.at(this.s + 2 + c.speed * 0.3, this.lane);
    c.pos.x += (p.x - c.pos.x) * Math.min(1, dt * 4); c.pos.z += (p.z - c.pos.z) * Math.min(1, dt * 4);
    let e = Math.atan2(q.x - c.pos.x, q.z - c.pos.z) - c.heading; e = Math.atan2(Math.sin(e), Math.cos(e));
    c.heading += e * Math.min(1, dt * 6); c.steer = THREE.MathUtils.clamp(-e * 2, -0.6, 0.6);
    if (this.s >= this.path.length - 1) this.done = true;
  }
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
  // un centro en cada pueblo de la comarca (no en las aldeas); sus carreras se calculan la primera vez que entras
  addCenters(region) {
    this.region = region;
    const main = region.villages.find(v => v.main); if (main) this.centers[0].v = main;
    for (const v of region.villages) {
      if (v.main || !v.big) continue;
      const n = v.node, m = region.neighbor(n), [x, z] = region.nodePos(n), [x2, z2] = region.nodePos(m), L = Math.hypot(x2 - x, z2 - z) || 1;
      if (this.centers.some(c => Math.hypot(c.x - x, c.z - z) < 150)) continue;
      this.centers.push({ name: v.short || v.name, full: v.name, v, x, z, dx: (x2 - x) / L, dz: (z2 - z) / L, circuits: null });
    }
  }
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
  // marca del centro: columna dorada y un cartel de cuadros a un lado de la calle
  #mark(ct) {
    const g = new THREE.Group(), b = beam(0xffb21f, true); b.visible = true; g.add(b);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const x = cv.getContext('2d');
    x.fillStyle = '#10151c'; x.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 32; i++) for (let j = 0; j < 3; j++) { x.fillStyle = (i + j) % 2 ? '#fff' : '#111'; x.fillRect(i * 16, j * 16, 16, 16); x.fillRect(i * 16, 208 + j * 16, 16, 16); }
    x.fillStyle = '#f5c542'; x.textAlign = 'center'; x.font = '900 50px "Valde Titulo", Valde, sans-serif'; x.fillText('CENTRO DE', 256, 104); x.fillText('COMPETICIÓN', 256, 154);
    x.fillStyle = '#fff'; x.font = '700 30px Valde, sans-serif'; x.fillText(ct.name.toUpperCase().slice(0, 26), 256, 194);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), new THREE.MeshBasicMaterial({ map: tex }));
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8), new THREE.MeshStandardMaterial({ color: 0x777777 }));
    const nx = -ct.dz, nz = ct.dx, sx = ct.x + nx * 6, sz = ct.z + nz * 6, T = this.world.terrain, hy = T.height(sx, sz);
    for (const o of [-1.3, 1.3]) { const p = post.clone(); p.position.set(sx + ct.dx * o - ct.x, hy - T.height(ct.x, ct.z) + 1.2, sz + ct.dz * o - ct.z); g.add(p); }
    sign.position.set(sx - ct.x, hy - T.height(ct.x, ct.z) + 2.9, sz - ct.z); sign.rotation.y = Math.atan2(-nx, -nz); g.add(sign);
    const back = sign.clone(); back.rotation.y += Math.PI; g.add(back); // se lee por los dos lados
    g.position.set(ct.x, T.height(ct.x, ct.z), ct.z); g.visible = false; this.scene.add(g); ct.marker = g;
  }
  // menú del centro: elige prueba (carrera contra tres rivales o contrarreloj contra tu récord)
  show(ct) {
    document.getElementById('rankbox')?.remove();
    const list = this.#build(ct), esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const row = (c, i) => `<div class="ii"><i>${c.long ? '🛣️' : c.net === 'dirt' ? '🌲' : '🏘️'}</i><div><b>${esc(c.name)}</b><small>${(c.path.length / 1000).toFixed(1)} km · récord ${this.rec(c.name)} · gana hasta ${Math.round(150 * c.prize)} €</small></div><div class="cb"><button data-i="${i}" data-t="0">🏁 Carrera</button><button data-i="${i}" data-t="1">⏱️ Contrarreloj</button></div></div>`;
    const loc = list.filter(c => !c.long), lng = list.filter(c => c.long);
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox centrobox';
    box.innerHTML = `<div class="rk"><div class="rkh"><b>🏆 Centro de competición</b><button data-r="x">✕</button></div>
      <p><small><b>${esc(ct.full)}</b>. Elige prueba. En la carrera corres contra tres rivales y sigues los círculos azules; en la contrarreloj vas solo contra tu récord. ${this.lend ? 'Si vienes andando, te prestamos un coche.' : ''}</small></p>
      ${loc.length ? `<h4>🏘️ Por el pueblo y el monte</h4><div class="it">${loc.map(c => row(c, list.indexOf(c))).join('')}</div>` : ''}
      ${lng.length ? `<h4>🛣️ Hasta otros pueblos</h4><div class="it">${lng.map(c => row(c, list.indexOf(c))).join('')}</div>` : ''}
      ${list.length ? '' : '<p>Aquí no hay calles para hacer carreras.</p>'}</div>`;
    box.querySelector('[data-r=x]').addEventListener('click', () => box.remove());
    box.querySelectorAll('[data-i]').forEach(bt => bt.addEventListener('click', () => {
      box.remove(); const c = list[+bt.dataset.i], trial = bt.dataset.t === '1';
      let car = this.driver?.(); if (!car || car.boat || car.wrecked) car = this.lend?.();
      if (!car) return this.toast('🏁 Necesitas un coche', 'Ven al centro con un coche para correr');
      this.begin(car, c, trial);
    }));
    document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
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
  begin(car, circuit, trial = false) {
    this.circuit = circuit; this.path = circuit.path; this.trial = trial; this.SP = circuit.sp || 45;
    this.state = 'countdown'; this.t = 3.5; this.car = car; this.away = 0; this.away10 = false; for (const c of this.centers) if (c.marker) c.marker.visible = false;
    // parrilla: el jugador delante a la derecha, tres rivales
    const lanes = [-0.9, 0.9];
    const place = (c, s, lane) => { const p = this.path.at(s, lane), q = this.path.at(s + 3, lane); c.pos.x = p.x; c.pos.z = p.z; c.heading = Math.atan2(q.x - p.x, q.z - p.z); c.speed = 0; };
    place(car, 14, lanes[1]);
    const cols = [0xf2c200, 0x1b7f3a, 0xe8e8e8];
    this.rivals = (trial ? [] : [[14, lanes[0], 17.3], [6, lanes[1], 18.6], [6, lanes[0], 16.1]]).map(([s, lane, pace], k) => {
      const c = this.makeCar(cols[k]); c.ai = new RaceDriver(c, this.path, lane, pace * circuit.pace, s); c.racer = true; return c;
    });
    this.onStart?.(car);
    this.next = 1; this.ncp = Math.floor(this.path.length / this.SP); this.placeCp();
    if (trial) this.toast(`⏱️ Contrarreloj: ${circuit.name}`, `${(this.path.length / 1000).toFixed(1)} km · récord: ${this.rec(circuit.name)}`);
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
      const show = this.cool <= 0 && !this.busy?.(); let near = null, bd = 6; this.nearName = null;
      for (const c of this.centers) {
        const d = Math.hypot(pos.x - c.x, pos.z - c.z);
        if (!c.marker && d < 1200) this.#mark(c);
        if (c.marker) c.marker.visible = show && d < 2500;
        if (show && d < bd) { bd = d; near = c; }
        if (show && d < 30) this.nearName = `Centro de competición de ${c.full}: carreras y contrarrelojes`;
      }
      if (near && !(driving && (driving.boat || driving.wrecked))) { const ct = near; this.offer = { id: `centro:${ct.full}`, text: `🏆 Centro de competición de ${ct.name}`, go: () => this.show(ct) }; }
      this.nearOnFoot = false;
      return;
    }
    if (this.state === 'countdown') {
      this.t -= dt; this.car.speed = 0;
      const n = Math.ceil(this.t - 0.5); this.write(n > 0 ? `🏁 <b>${n}</b>` : '🏁 <b>¡YA!</b>');
      if (this.t <= 0.5) { this.state = 'running'; this.rivals.forEach(r => (r.ai.go = true)); this.sound?.('ok'); this.time = 0; }
      return;
    }
    this.time += dt;
    { const ps = this.playerS(); for (const r of this.rivals) { r.ai.playerS = ps; r.ai.player = this.car; } }
    // los rivales también se tocan entre ellos
    for (let i = 0; i < this.rivals.length; i++) for (let j = i + 1; j < this.rivals.length; j++) {
      const A = this.rivals[i], B = this.rivals[j], d = Math.hypot(A.pos.x - B.pos.x, A.pos.z - B.pos.z);
      if (d < 2.1 * A.s && !A.ai.done && !B.ai.done) {
        const rel = Math.abs(A.speed - B.speed) + 2;
        const back = A.ai.s < B.ai.s ? A : B, front = back === A ? B : A; back.ai.bump(rel); back.ai.baseLane = front.ai.lane > 0 ? -1 : 1; back.ai.nextLane = 4; (back === A ? B : A).ai.slip = Math.max((back === A ? B : A).ai.slip, 0.4);
        A.damage(rel, 0, A.ai.s < B.ai.s ? 1.8 : -1.8); B.damage(rel, 0, A.ai.s < B.ai.s ? -1.8 : 1.8);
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
        const place = 1 + this.rivals.filter(r => r.ai.done).length, prize = Math.round([0, 150, 75, 30, 0][place] * this.circuit.prize);
        this.onResult?.({ name, time: this.time, place, trial: false }); if (place === 1) act('carrera', name);
        return this.end(place === 1 ? '¡Has ganado la carrera!' : `Has llegado ${place}º`, `${this.time.toFixed(1)} s${rtxt}${prize ? ` · +${prize} €` : ''}`, true, prize);
      }
      this.placeCp();
    }
    if (this.rivals.length && this.rivals.every(r => r.ai.done) && this.time > 0) { this.waitLast = (this.waitLast || 0) + dt; if (this.waitLast > 25) return this.end('Has llegado el último', 'Los rivales ya han cruzado la meta', false); }
    const ps = this.playerS(), pos1 = 1 + this.rivals.filter(r => r.ai.s > ps).length;
    if (this.trial) this.write(`⏱️ Punto <b>${Math.min(this.next, this.ncp)}/${this.ncp}</b> · <b>${this.time.toFixed(1)} s</b> · récord ${this.rec(this.circuit.name)}`);
    else if (this.circuit.long) this.write(`🏁 ${this.circuit.to} · <b>${pos1}º de 4</b> · quedan ${(Math.max(0, this.path.length - ps) / 1000).toFixed(1)} km · ${this.time.toFixed(0)} s`);
    else this.write(`🏁 Punto <b>${Math.min(this.next, this.ncp)}/${this.ncp}</b> · ${pos1}º de 4 · ${this.time.toFixed(0)} s`);
  }
  write(t) { if (this.ui.mission.innerHTML !== t) this.ui.mission.innerHTML = t; }
  end(title, sub, ok, prize = 0) {
    this.toast(title, sub); this.sound?.(ok && prize ? 'ok' : 'fail'); if (prize) this.onPrize?.(prize);
    this.state = 'idle'; this.cp.visible = false; this.cool = 6; this.waitLast = 0; this.write('');
    // los rivales se van al acabar
    const rivals = this.rivals; this.rivals = [];
    setTimeout(() => rivals.forEach(c => this.onRemove?.(c)), 4000);
  }
}
