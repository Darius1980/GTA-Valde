import { PackedMap } from './spatial.js';
// Comarca: red de carreteras completa (pueblo + entorno de 10 km) para ir de un pueblo a otro,
// y tráfico que circula por el pueblo o la carretera más cercana al jugador.
import { RoadNet, Driver } from './traffic.js';

const DRIVE = { motorway: 0.8, motorway_link: 1, trunk: 0.85, trunk_link: 1, primary: 0.9, primary_link: 1, secondary: 0.95, secondary_link: 1,
  tertiary: 1, tertiary_link: 1, unclassified: 1.15, residential: 1.25, living_street: 1.5, service: 1.6, track: 1.7 };

// cola de prioridad mínima (montículo binario)
class Heap {
  constructor() { this.a = []; }
  push(k, v) { const a = this.a; a.push([k, v]); let i = a.length - 1; while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l][0] < a[m][0]) m = l; if (r < a.length && a[r][0] < a[m][0]) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return top;
  }
  get size() { return this.a.length; }
}

export class Region {
  constructor({ roads, outerRoads, places, center, title }) {
    this.all = [...roads, ...outerRoads].filter(r => DRIVE[r.k] && r.p.length > 1);
    // nodos: vértices de las vías (unidos si coinciden a medio metro)
    const id = new Map(), X = [], Z = [], adj = [], key = (p) => `${Math.round(p[0] * 2)},${Math.round(p[1] * 2)}`;
    const node = (p) => { const k = key(p); let n = id.get(k); if (n === undefined) { n = X.length; id.set(k, n); X.push(p[0]); Z.push(p[1]); adj.push([]); } return n; };
    const link = (a, b, w) => { if (a === b) return; adj[a].push([b, w]); adj[b].push([a, w]); };
    this.kindOf = [];
    for (const r of this.all) {
      let prev = node(r.p[0]);
      for (let i = 1; i < r.p.length; i++) { const n = node(r.p[i]); link(prev, n, Math.hypot(X[n] - X[prev], Z[n] - Z[prev]) * DRIVE[r.k]); prev = n; }
      for (const p of r.p) { const n = id.get(key(p)); const c = DRIVE[this.kindOf[n]] ?? 9; if (DRIVE[r.k] < c) this.kindOf[n] = r.k; }
    }
    // la simplificación de las vías a veces quita el vértice del cruce: los extremos sueltos se unen al vértice más cercano
    const G = 20, grid = new Map(), gk = (x, z) => `${Math.floor(x / G)},${Math.floor(z / G)}`;
    for (let n = 0; n < X.length; n++) { const k = gk(X[n], Z[n]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(n); }
    for (let n = 0; n < X.length; n++) {
      if (adj[n].length !== 1) continue;
      const gx = Math.floor(X[n] / G), gz = Math.floor(Z[n] / G), nb = adj[n][0][0]; let best = -1, bd = 14;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const m of grid.get(`${gx + a},${gz + b}`) || []) {
        if (m === n || m === nb) continue; const d = Math.hypot(X[m] - X[n], Z[m] - Z[n]); if (d < bd) { bd = d; best = m; }
      }
      if (best >= 0) link(n, best, bd * 1.2 + 2);
    }
    // (3.3) con el mapa de 96 x 80 km (unos 150.000 nodos) los vecinos van en arrays compactos (CSR) y la rejilla con claves numéricas
    const N = X.length, off = new Int32Array(N + 1); for (let n = 0; n < N; n++) off[n + 1] = off[n] + adj[n].length;
    const to = new Int32Array(off[N]), wt = new Float32Array(off[N]); for (let n = 0; n < N; n++) adj[n].forEach(([m, w], q) => { to[off[n] + q] = m; wt[off[n] + q] = w; });
    const grid1 = new Map(); for (const [k, l] of grid) { const [a, b] = k.split(',').map(Number); grid1.set(a * 100003 + b, l); } const grid2 = new PackedMap(grid1); // (3.3.10) una sola tabla con tipo (antes un Int32Array por celda)
    Object.assign(this, { X: Float64Array.from(X), Z: Float64Array.from(Z), off, to, wt, grid: grid2, G });
    // pueblos: el principal y los de alrededor (con su punto de llegada en una calle asfaltada cerca del centro)
    this.villages = [{ name: title, short: 'Valde', c: center, main: true, big: true }, ...places.filter(p => p.kind === 'village' || p.kind === 'hamlet' || p.kind === 'town' || p.kind === 'city').map(p => ({ name: p.name, c: p.c, big: p.kind !== 'hamlet', town: p.kind === 'town' || p.kind === 'city' }))];
    for (const v of this.villages) v.node = this.nearest(v.c[0], v.c[1], 400, k => k !== 'track' && k !== 'service' && k !== 'motorway' && k !== 'motorway_link');
    this.villages = this.villages.filter(v => v.node >= 0);
    this.cache = new Map();
  }
  nearest(x, z, maxD = 400, ok = () => true) {
    let best = -1, bd = maxD;
    const R = Math.ceil(maxD / this.G), gx = Math.floor(x / this.G), gz = Math.floor(z / this.G);
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (const m of this.grid.get((gx + a) * 100003 + gz + b) || []) {
      if (!ok(this.kindOf[m])) continue; const d = Math.hypot(this.X[m] - x, this.Z[m] - z); if (d < bd) { bd = d; best = m; }
    }
    return best;
  }
  // camino más corto (Dijkstra) entre dos nodos: lista de puntos [x, z]
  neighbor(n) { return this.off[n + 1] > this.off[n] ? this.to[this.off[n]] : n; }
  // maxD: se deja de buscar pasado ese coste (las carreras largas no pasan de 14 km)
  path(a, b, maxD = Infinity) {
    const k = `${a}>${b}`; if (this.cache.has(k)) return this.cache.get(k);
    const N = this.X.length, dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), h = new Heap();
    dist[a] = 0; h.push(0, a);
    while (h.size) {
      const [d, n] = h.pop(); if (n === b || d > maxD) break; if (d > dist[n]) continue;
      for (let q = this.off[n]; q < this.off[n + 1]; q++) { const m = this.to[q], nd = d + this.wt[q]; if (nd < dist[m]) { dist[m] = nd; prev[m] = n; h.push(nd, m); } }
    }
    if (!isFinite(dist[b])) { if (maxD === Infinity) this.cache.set(k, null); return null; }
    const pts = []; for (let n = b; n >= 0; n = prev[n]) pts.push([this.X[n], this.Z[n]]);
    pts.reverse(); this.cache.set(k, pts); return pts;
  }
  // caminos desde un punto a todos los pueblos con un solo Dijkstra: [[pueblo, puntos, metros]]
  toVillages(from) {
    const a = this.nearest(from[0], from[1], 300, k => k !== 'track'); if (a < 0) return [];
    const N = this.X.length, dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), h = new Heap();
    dist[a] = 0; h.push(0, a);
    while (h.size) { const [d, n] = h.pop(); if (d > dist[n]) continue; for (let q = this.off[n]; q < this.off[n + 1]; q++) { const m = this.to[q], nd = d + this.wt[q]; if (nd < dist[m]) { dist[m] = nd; prev[m] = n; h.push(nd, m); } } }
    const out = [];
    for (const v of this.villages) {
      if (!isFinite(dist[v.node])) continue;
      const pts = []; for (let n = v.node; n >= 0; n = prev[n]) pts.push([this.X[n], this.Z[n]]);
      pts.reverse(); out.push([v, pts, Region.length(pts)]);
    }
    return out;
  }
  route(from, to) {
    // si no hay carretera cerca (campo a través), vale una pista o la carretera más cercana a menos de 2,5 km
    const near = (x, z) => { const n = this.nearest(x, z, 300, k => k !== 'track'); return n >= 0 ? n : this.nearest(x, z, 2500); };
    const a = near(from[0], from[1]), b = typeof to === 'number' ? to : near(to[0], to[1]);
    return a >= 0 && b >= 0 ? this.path(a, b) : null;
  }
  static length(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; }
  villageAt(x, z, maxD = 900) { let best = null, bd = maxD; for (const v of this.villages) { const d = Math.hypot(v.c[0] - x, v.c[1] - z); if (d < bd) { bd = d; best = v; } } return best; }
  // puntos de calle (vértices de vías de pueblo) entre rmin y rmax metros de (x, z)
  spotsNear(x, z, rmin, rmax, any = false) { // any (3.3.28): cualquier carretera menos las pistas de tierra
    const out = [], R = Math.ceil(rmax / this.G), gx = Math.floor(x / this.G), gz = Math.floor(z / this.G), ok = new Set(['residential', 'living_street', 'unclassified', 'tertiary']);
    for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (const m of this.grid.get((gx + a) * 100003 + gz + b) || []) {
      if (any ? this.kindOf[m] === 'track' : !ok.has(this.kindOf[m])) continue; const d = Math.hypot(this.X[m] - x, this.Z[m] - z); if (d > rmin && d < rmax) out.push([this.X[m], this.Z[m]]);
    }
    return out;
  }
  nodePos(n) { return [this.X[n], this.Z[n]]; }
}

// Tráfico de la comarca: unos coches que circulan por el pueblo de alrededor o la carretera por la que va el jugador.
// Fuera del pueblo principal (que ya tiene su tráfico) se recolocan al cambiar de zona, siempre lejos de la vista.
const LOCAL = new Set(['residential', 'living_street', 'unclassified', 'tertiary', 'service', 'secondary', 'trunk']);
const OPEN = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'unclassified']);
// distancia de (x, z) al tramo cercano de una ruta (los primeros n puntos, que ya se van recortando al avanzar)
export function distToRoute(rt, x, z, n = 40) {
  let best = Infinity;
  for (let i = 1; i < Math.min(rt.length, n); i++) {
    const [ax, az] = rt[i - 1], [bx, bz] = rt[i], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)); best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return rt.length === 1 ? Math.hypot(x - rt[0][0], z - rt[0][1]) : best;
}
// si te sales de la ruta más de 45 m, se vuelve a calcular desde donde estás (como mucho cada 3 s)
export function rerouteIfOff(holder, key, region, x, z, dest, toast) {
  const rt = holder[key]; if (!rt || !region) return;
  const now = performance.now(); if (now - (holder._rr || 0) < 3000) return;
  if (distToRoute(rt, x, z) < 45) return;
  holder._rr = now;
  const r = region.route([x, z], dest); if (!r || r.length < 2) return;
  holder[key] = [...r, dest]; toast?.('🔄 Recalculando ruta', 'Te has salido del camino: nueva ruta en el mapa');
}

export class RegionTraffic {
  constructor({ region, outerRoads, innerRoads = [], inner, makeCar, count, parked = 0 }) {
    // (1.43) con las calles del mapa de Val que quedan fuera de su tráfico (Villanueva de Valrojo cae a caballo del borde): sin
    // ellas la carretera de fuera acababa en seco en el borde y los coches daban media vuelta allí
    const extra = innerRoads.filter(r => r.p.some(p => Math.max(Math.abs(p[0]), Math.abs(p[1])) > inner - 100));
    Object.assign(this, { region, roads: [...outerRoads, ...extra], inner, makeCar });
    this.cars = []; this.area = null; this.nets = new Map();
    for (let i = 0; i < count; i++) {
      const c = makeCar(i); c.aiKind = 'region'; c.npcId = 'r' + i; c.aiRespawn = () => this.spawn(c, this.focus || c.pos); this.sleep(c); this.cars.push(c);
    }
    // coches aparcados en los otros pueblos: al acercarte a uno se colocan junto a la acera de sus calles
    this.parked = [];
    for (let i = 0; i < parked; i++) { const c = makeCar(i, true); c.aiKind = 'parked'; c.npcId = 'p' + i; c.aiRespawn = () => this.repark(c); this.sleep(c); this.parked.push(c); }
  }
  // sitios de aparcamiento de un pueblo: cada 11 m a lo largo de sus calles, a un lado u otro, junto al bordillo
  parkSpots(area) {
    const net = this.net(area); if (!net) return [];
    const ok = new Set(['residential', 'living_street', 'unclassified', 'tertiary', 'service']), out = [];
    for (const r of net.roads) {
      if (!ok.has(r.k)) continue;
      for (let i = 1; i < r.p.length; i++) {
        const [ax, az] = r.p[i - 1], [bx, bz] = r.p[i], L = Math.hypot(bx - ax, bz - az); if (L < 6) continue;
        const ux = (bx - ax) / L, uz = (bz - az) / L, off = (r.w || 5) / 2 + 0.95;
        for (let d = 4; d < L - 4; d += 11) {
          const sd = Math.random() < 0.5 ? 1 : -1, x = ax + ux * d - uz * off * sd, z = az + uz * d + ux * off * sd;
          if (Math.hypot(x - area[0], z - area[1]) < area[2] * 0.75) out.push([x, z, Math.atan2(ux, uz) + (Math.random() < 0.5 ? Math.PI : 0)]);
        }
      }
    }
    for (let i = out.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }
  repark(c) {
    const f = this.focus || c.pos, spots = this.area && this.area[3] ? this.parkSpots(this.area) : [];
    const s = spots.find(p => Math.hypot(p[0] - f.x, p[1] - f.z) > 60 && !this.parked.some(o => o !== c && !o.asleep && Math.hypot(o.pos.x - p[0], o.pos.z - p[1]) < 9));
    if (!s) return this.sleep(c);
    c.place(s[0], s[1], s[2]); c.mesh.visible = true; c.asleep = false; c.speed = 0; c.parkedIn = this.area.join(',');
  }
  updateParked(focus, driving) {
    const key = this.area && this.area[3] ? this.area.join(',') : null;
    let spots = null, used = [];
    for (const c of this.parked) {
      if (c === driving || c.driver || c.puppet) continue; // (3.2) puppet: lo mueve el juego de otro jugador (npcsync.js)
      const d = Math.hypot(c.pos.x - focus.x, c.pos.z - focus.z);
      if (!key) { if (!c.asleep && d > 700) this.sleep(c); continue; }
      if (c.parkedIn === key && !c.asleep) { used.push([c.pos.x, c.pos.z]); continue; }
      if (!c.asleep && d < 150) continue; // a la vista: no se mueve
      spots ??= this.parkSpots(this.area);
      const s = spots.find(p => Math.hypot(p[0] - focus.x, p[1] - focus.z) > 60 && !used.some(u => Math.hypot(u[0] - p[0], u[1] - p[1]) < 9));
      if (!s) { this.sleep(c); continue; }
      used.push([s[0], s[1]]); c.place(s[0], s[1], s[2]); c.mesh.visible = true; c.asleep = false; c.speed = 0; c.parkedIn = key;
    }
  }
  sleep(c) { c.ai = null; c.speed = 0; c.place(1e5 + Math.random() * 1e3, 1e5, 0); c.mesh.visible = false; c.asleep = true; c.parkedIn = null; }
  net(area) {
    const k = area.join(','); if (this.nets.has(k)) return this.nets.get(k);
    const [cx, cz, R] = area, kinds = area[3] ? LOCAL : OPEN;
    const roads = this.roads.filter(r => kinds.has(r.k) && r.p.some(p => Math.hypot(p[0] - cx, p[1] - cz) < R));
    const net = roads.length ? new RoadNet(roads, kinds, [cx, cz, R]) : null;
    this.nets.set(k, net); if (this.nets.size > 20) this.nets.delete(this.nets.keys().next().value);
    return net;
  }
  // zona de tráfico según dónde está el jugador: el pueblo cercano o un tramo de carretera de 1,5 km
  pickArea(pos) {
    if (Math.abs(pos.x) < this.inner && Math.abs(pos.z) < this.inner) return null;
    const v = this.region.villageAt(pos.x, pos.z, 1000);
    if (v && !v.main) return [Math.round(v.c[0]), Math.round(v.c[1]), 450, 1];
    if (this.area && !this.area[3] && Math.hypot(pos.x - this.area[0], pos.z - this.area[1]) < 900) return this.area;
    return [Math.round(pos.x / 50) * 50, Math.round(pos.z / 50) * 50, 1500, 0];
  }
  spawn(c, pos) {
    const net = this.area && this.net(this.area);
    if (!net || !net.roads.length) return this.sleep(c);
    // en campo abierto todas las calles pueden quedar lejos: con -Infinity siempre se elige alguna
    let spot = null, best = -Infinity; const want = this.area[3] ? 80 + Math.random() * 300 : 200 + Math.random() * 700;
    for (let k = 0; k < 12; k++) { // lejos del jugador, pero no tanto que no se vea nunca
      const s = net.randomSpot(), p = net.roads[s.ri].p[s.i], d = Math.hypot(p[0] - pos.x, p[1] - pos.z);
      const score = d > 70 ? 1000 - Math.abs(d - want) : d;
      if (score > best) { best = score; spot = s; }
    }
    const open = !this.area[3], r = net.roads[spot.ri];
    c.ai = new Driver(net, c, spot, open ? (r.k === 'trunk' || r.k === 'secondary' ? 18 : 13) : 6.5);
    c.mesh.visible = true; c.asleep = false; c.speed = 0;
  }
  update(focus, driving) {
    this.focus = focus;
    if ((this._t = (this._t || 0) + 1) % 30) return;
    const a = this.pickArea(focus), same = a && this.area && a.join(',') === this.area.join(',');
    if (!same) this.area = a;
    if (!same || (this._t % 300) === 0) this.updateParked(focus, driving);
    for (const c of this.cars) {
      if (c === driving || c.driver || c.puppet) continue;
      if (!c.ai && !c.asleep) continue; // el jugador lo ha dejado aparcado: se queda donde está
      const d = Math.hypot(c.pos.x - focus.x, c.pos.z - focus.z);
      if (!this.area) { if (!c.asleep && d > 250) this.sleep(c); continue; }
      if (c.asleep || (!same && d > 250) || d > 2200 || (!c.ai.f.net.inArea(c.pos.x, c.pos.z) && d > 200)) this.spawn(c, focus); // (1.43) a la vista no desaparece
    }
  }
}
