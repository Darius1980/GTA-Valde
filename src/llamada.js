// (1.93, Darío) coche eléctrico que viene a buscarte: desde donde estés lo llamas (L, ▼ de la cruceta del mando, el
// botón 📲 o el menú de pausa) y viene solo, sin conductor, por las calles y carreteras de la comarca hasta ti.
// Si está muy lejos, para no tenerte esperando, aparece de camino por la carretera (siempre fuera de tu vista).
import { Region } from './region.js';

const VIEW = 150;   // a más de esto no se le ve aparecer
const FAR = 1300;   // con más camino que esto, sale ya de camino a unos 600 m
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// piloto automático: sigue un camino de puntos [x, z] como el conductor de la patrulla (axes() + brake), frena
// antes de las curvas y de lo que tenga delante, y para al final
class Autopilot {
  constructor(car, path) {
    this.car = car; this._a = { x: 0, y: 0 }; this.brake = false; this.stuck = 0; this.reverse = 0; this.fails = 0; this.vcap = 25;
    this.setPath(path);
  }
  setPath(path) {
    this.path = path; this.i = 0; this.cum = [0];
    for (let k = 1; k < path.length; k++) this.cum.push(this.cum[k - 1] + Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]));
  }
  axes() { return this._a; }
  #offPath(x, z, w) {
    const P = this.path, c = this.car.pos;
    for (let k = this.i; k < Math.min(P.length - 1, this.i + 6); k++) {
      const [ax, az] = k === this.i ? [c.x, c.z] : P[k], [bx, bz] = P[k + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)); if (Math.hypot(x - ax - dx * t, z - az - dz * t) < w) return false;
    }
    return true;
  }
  get left() { const P = this.path, j = Math.min(this.i + 1, P.length - 1), c = this.car.pos; return Math.hypot(P[j][0] - c.x, P[j][1] - c.z) + this.cum[P.length - 1] - this.cum[j]; }
  // lo que queda del camino (para el mapa)
  rest() { const c = this.car.pos; return [[c.x, c.z], ...this.path.slice(this.i + 1)]; }
  update(dt, obstacles, player) {
    const c = this.car, a = this._a, P = this.path, x = c.pos.x, z = c.pos.z, N = P.length;
    // tramo por el que va: se pasa al siguiente al dejar atrás el final del actual
    while (this.i < N - 1) {
      const [ax, az] = P[this.i], [bx, bz] = P[this.i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
      if (((x - ax) * dx + (z - az) * dz) / L2 > 1 || (this.i < N - 2 && Math.hypot(bx - x, bz - z) < 3)) this.i++; else break;
    }
    const left = this.left, v = Math.max(0, c.speed);
    // punto al que mirar: un poco por delante en el camino (más lejos cuanto más rápido)
    const look = Math.max(5, v * 0.8); let tx = P[N - 1][0], tz = P[N - 1][1];
    for (let k = this.i + 1, acc = 0, px = x, pz = z; k < N; k++) {
      const d = Math.hypot(P[k][0] - px, P[k][1] - pz);
      if (acc + d >= look) { const f = (look - acc) / d; tx = px + (P[k][0] - px) * f; tz = pz + (P[k][1] - pz) * f; break; }
      acc += d; px = P[k][0]; pz = P[k][1];
    }
    // velocidad: la de la vía (en los pueblos más despacio), frenando a tiempo para cada curva y para parar al final
    let vT = this.vcap;
    for (let k = this.i + 1, d = Math.hypot(P[Math.min(k, N - 1)][0] - x, P[Math.min(k, N - 1)][1] - z); k < N - 1 && d < 120; k++) {
      const h1 = Math.atan2(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]), h2 = Math.atan2(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]);
      const turn = Math.abs(wrap(h2 - h1)), vc = 5.5 + 20 * Math.max(0, 1 - turn / 1.2);
      vT = Math.min(vT, Math.sqrt(vc * vc + 2 * 3.5 * d));
      d += Math.hypot(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]);
    }
    vT = Math.min(vT, Math.sqrt(2 * 3 * Math.max(0, left - 1.5)));
    // lo que tiene delante (coches, gente, tú): frena o se para
    const fx = Math.sin(c.heading), fz = Math.cos(c.heading), reach = 6 + v * 1.4;
    for (const o of obstacles) {
      if (o === c || !o.pos || o.asleep || (o.mesh && !o.mesh.visible && !o.inCar)) continue;
      const dx = o.pos.x - x, dz = o.pos.z - z; if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
      const f = dx * fx + dz * fz, lat = Math.abs(dx * fz - dz * fx);
      if (!(f > 1 && f < reach && lat < (o === player ? 1.6 : 2.3))) continue;
      // un coche parado que no pisa el camino (aparcado al lado, los del concesionario) no le corta el paso
      if (o !== player && !o.ai && Math.abs(o.speed || 0) < 0.5 && this.#offPath(o.pos.x, o.pos.z, (o.R || 0.6) + 1.1)) continue;
      vT = Math.min(vT, Math.max(0, (f - 4.5) * 0.9));
    }
    let e = wrap(Math.atan2(tx - x, tz - z) - c.heading);
    // atascado contra algo: marcha atrás un momento girando al revés
    if (this.reverse > 0) { this.reverse -= dt; a.x = Math.sign(e) || 1; a.y = -0.8; this.brake = false; return null; }
    if (v < 0.6 && vT > 2.5) { this.stuck += dt; if (this.stuck > 1.8) { this.stuck = 0; this.reverse = 1.4; this.fails++; } } else this.stuck = Math.max(0, this.stuck - dt);
    a.x = Math.max(-1, Math.min(1, -e * 2.2));
    if (Math.abs(e) > 1.3 && v > 6) vT = Math.min(vT, 6); // muy torcido: despacio hasta enderezar
    const dv = vT - c.speed;
    a.y = dv > 0.3 ? Math.min(1, dv * 0.25) : dv < -0.8 ? -1 : 0;
    this.brake = dv < -4 || (vT < 0.5 && v > 0.3);
    if (vT < 0.5 && v < 0.3) a.y = 0;
    c.gear = 1;
    return left < 3 && v < 0.6 ? 'ok' : null;
  }
}

export class Llamada {
  constructor({ cars, region, casas, spawnVehicle, toast, sound, chirp, terrain }) {
    Object.assign(this, { cars, region, casas, spawnVehicle, toast, sound, chirp, terrain });
    this.job = null; this.hasT = 0; this._has = false;
  }
  isEv(c) { return c.owned && c.spec?.ev && !c.burnt && !c.wrecked && !c.otherOwner; }
  // ¿tienes alguno? (en la calle o en el garaje), para enseñar el botón
  has() {
    if ((this.hasT -= 1) > 0) return this._has; this.hasT = 30;
    return (this._has = this.cars.some(c => this.isEv(c)) || !!this.#inGarage());
  }
  #inGarage() {
    for (const p of this.casas?.list || []) if (this.casas.own(p)) { const i = this.casas.carsIn(p).findIndex(v => v.kind === 'ev'); if (i >= 0) return [p, i]; }
    return null;
  }
  #fromGarage() {
    const g = this.#inGarage(); if (!g) return null;
    const [p, i] = g, v = this.casas.carsIn(p).splice(i, 1)[0], [sx, sz, sh] = p.out || p.spot;
    const busy = this.cars.some(o => Math.hypot(o.pos.x - sx, o.pos.z - sz) < 3.5), k = busy ? 6.5 : 0;
    const c = this.spawnVehicle(v.kind, v.color, sx + Math.sin(sh) * k, sz + Math.cos(sh) * k, sh);
    c.owned = true; c.papeles = v.pp !== 0; c.radio = v.radio ?? undefined; c.fuel = this.casas.fuelOf?.(v) ?? v.fuel ?? 1; c.tune = v.tune || 0; if (v.deco) c.setDeco(v.deco);
    if (v.health < 100) { c.lastHit = 0; c.damage(100 - v.health, 0, 1.8); }
    this.casas.save(); this.hasT = 0; c.garage = p.name; return c;
  }
  // a dónde va: la calle o carretera más cercana a ti y, si estás al lado, hasta 4 m de ti
  #dest(px, pz) {
    const reg = this.region; if (!reg) return { end: [px, pz], node: null };
    let n = reg.nearest(px, pz, 120, k => k !== 'motorway' && k !== 'motorway_link');
    if (n < 0) n = reg.nearest(px, pz, 500, k => k !== 'motorway' && k !== 'motorway_link');
    if (n < 0) return null;
    const [nx, nz] = reg.nodePos(n), d = Math.hypot(px - nx, pz - nz);
    if (d < 5) return { end: [nx, nz], node: [nx, nz], walk: 0 };
    if (d < 40) { const f = (d - 4) / d; return { end: [nx + (px - nx) * f, nz + (pz - nz) * f], node: [nx, nz], walk: 0 }; }
    return { end: [nx, nz], node: [nx, nz], walk: Math.round(d) };
  }
  #plan(c, px, pz) {
    const dst = this.#dest(px, pz); if (!dst) return null;
    let path = null;
    if (dst.node) { const r = this.region.route([c.pos.x, c.pos.z], dst.node); if (r?.length) path = [[c.pos.x, c.pos.z], ...r, dst.end]; }
    if (!path && !dst.node) path = [[c.pos.x, c.pos.z], dst.end];
    return path ? { path, dst } : null;
  }
  // E/L/▼/📲: llamar al coche. ctx: { player, driving, flying, inside }
  call({ player, driving, flying, inside }) {
    if (this.job) { const j = this.job; this.toast('⚡ Ya viene de camino', `Le quedan ${this.#eta(j.car.auto.left)}${j.walk ? `. Te espera en la carretera, a ${j.walk} m de ti` : ''}`); return; }
    if (driving || flying) { this.toast('⚡ Coche eléctrico', 'Bájate del vehículo para llamarlo'); return; }
    if (inside) { this.toast('⚡ Coche eléctrico', 'Sal a la calle para llamarlo'); return; }
    const px = player.pos.x, pz = player.pos.z;
    let list = this.cars.filter(c => this.isEv(c)), c = null;
    for (const k of list) if (!c || k.pos.distanceToSquared(player.pos) < c.pos.distanceToSquared(player.pos)) c = k;
    if (!c) c = this.#fromGarage();
    if (!c) { this.toast('⚡ No tienes coche eléctrico', 'Cómpralo en el Concesionario Valde (2500 €): luego lo llamas y viene solo a buscarte'); this.sound?.('fail'); return; }
    if (c.pos.distanceTo(player.pos) < 10) { this.toast('⚡ Tu eléctrico', 'Lo tienes aquí al lado: súbete con E / 🚪'); return; }
    let plan = this.#plan(c, px, pz);
    if (!plan) { // sin camino desde donde está: sale de una calle cercana a ti
      const sp = this.region?.spotsNear(px, pz, VIEW, 260) || [];
      const s = sp[Math.random() * sp.length | 0]; if (s) { c.place(s[0], s[1], Math.atan2(px - s[0], pz - s[1])); plan = this.#plan(c, px, pz); }
    }
    if (!plan) { this.toast('⚡ Aquí no llega', 'No hay ninguna calle ni carretera cerca: acércate a una y vuelve a llamarlo'); this.sound?.('fail'); return; }
    let { path, dst } = plan, L = Region.length(path);
    // muy lejos: aparece ya de camino, a unos 600 m de ti por la carretera y fuera de la vista
    if (L > FAR && c.pos.distanceTo(player.pos) > VIEW) {
      let acc = 0, k = 0;
      for (; k < path.length - 2; k++) {
        acc += Math.hypot(path[k + 1][0] - path[k][0], path[k + 1][1] - path[k][1]);
        if (L - acc < 600 && Math.hypot(path[k + 1][0] - px, path[k + 1][1] - pz) > VIEW) break;
      }
      k = Math.min(k + 1, path.length - 2);
      if (Math.hypot(path[k][0] - px, path[k][1] - pz) > VIEW) {
        const [ax, az] = path[k], [bx, bz] = path[k + 1]; c.place(ax, az, Math.atan2(bx - ax, bz - az)); c.speed = 0;
        path = path.slice(k); L = Region.length(path);
      }
    }
    c.ai = null; c.driver = true; c.idleT = 0; c.auto = new Autopilot(c, path);
    this.job = { car: c, t: 0, walk: dst.walk, end: dst.end, rr: 0, max: 60 + L / 6 };
    this.onStart?.(c);
    this.chirp?.(0.07); this.sound?.('ok');
    this.toast(`⚡ Tu eléctrico viene a por ti${c.garage ? ` (sale de tu garaje)` : ''}`, `Llega en ${this.#eta(L)}${dst.walk ? `. Te esperará en la carretera más cercana, a ${dst.walk} m` : ''}. Lo ves en el mapa`);
    c.garage = null;
  }
  #eta(L) { const s = Math.max(5, Math.round(L / 11 / 5) * 5); return s < 60 ? `unos ${s} s` : `unos ${Math.round(s / 60)} min`; }
  cancel(why) {
    const j = this.job; if (!j) return; this.job = null;
    const c = j.car; if (c.auto) { c.auto = null; if (why !== 'subido') { c.driver = false; c.speed = 0; } }
    if (why === 'perdido') this.toast('⚡ Tu eléctrico no llega', 'Se ha quedado sin poder seguir. Míralo en el mapa');
    if (why !== 'subido') this.onEnd?.(c);
  }
  update(dt, { player, driving, obstacles }) {
    const j = this.job; if (!j) return;
    const c = j.car;
    if (c === driving) { this.cancel('subido'); return; } // te has subido antes de que pare
    if (!this.cars.includes(c) || c.burnt || c.wrecked || !c.owned) { this.job = null; c.auto = null; c.driver = false; if (c.wrecked) this.toast('⚡ Tu eléctrico', 'Ha tenido un accidente por el camino'); return; }
    if (c.fuel <= 0) { this.cancel(); this.toast('🔋 Sin batería', 'Tu eléctrico se ha quedado sin batería por el camino'); return; }
    j.t += dt; j.rr -= dt;
    // si te has movido, recalcula hasta donde estás ahora (como mucho cada 4 s)
    if (j.rr <= 0 && Math.hypot(player.pos.x - j.end[0], player.pos.z - j.end[1]) > 35) {
      j.rr = 4; const p = this.#plan(c, player.pos.x, player.pos.z);
      if (p) { c.auto.setPath(p.path); j.end = p.dst.end; j.walk = p.dst.walk; }
    }
    if ((j.vT = (j.vT || 0) - dt) <= 0) { j.vT = 0.5; c.auto.vcap = this.region?.villageAt(c.pos.x, c.pos.z, 380) ? 12.5 : 24; }
    const r = c.auto.update(dt, obstacles, player);
    const far = c.pos.distanceTo(player.pos) > VIEW;
    // atascado de verdad (o tardando demasiado): si no lo ves, salta un trozo de camino; si lo ves, se queda ahí
    if ((c.auto.fails > 4 || j.t > j.max) && far) {
      const a = c.auto, P = a.path, k = Math.min(P.length - 2, a.i + 3);
      if (k > a.i) { const [ax, az] = P[k], [bx, bz] = P[k + 1]; c.place(ax, az, Math.atan2(bx - ax, bz - az)); c.speed = 0; a.i = k; a.fails = 0; j.t = Math.min(j.t, j.max - 20); }
      else { c.place(j.end[0], j.end[1], c.heading); }
      return;
    }
    if (c.auto.fails > 6) { this.cancel('perdido'); return; }
    if (r === 'ok') {
      this.job = null; c.auto = null; c.driver = false; c.speed = 0; c.steer = 0;
      this.chirp?.(); this.onEnd?.(c);
      const d = Math.round(c.pos.distanceTo(player.pos));
      this.toast('⚡ Tu eléctrico ha llegado', d > 15 ? `Te espera en la carretera, a ${d} m. Súbete con E / 🚪` : 'Súbete con E / 🚪');
    }
  }
  // en el mapa: dónde está tu eléctrico (y por dónde viene)
  get flags() { const out = []; for (const c of this.cars) if (this.isEv(c)) out.push([c.pos.x, c.pos.z, 'ev', c.auto ? '⚡ Tu eléctrico (viene a por ti)' : '⚡ Tu coche eléctrico']); return out; }
  get route() { const r = this.job?.car.auto?.rest(); return r ? r.reverse() : null; } // desde ti hasta el coche
}
