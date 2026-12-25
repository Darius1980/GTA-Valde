// Guardia Civil: si atropellas a alguien o corres demasiado por el pueblo, te busca un coche patrulla
// con sirena. Te detiene si te para; si le das esquinazo un rato, se olvida de ti.
import { reflejar } from './reflejos.js';
import * as THREE from 'three';
import { Car, SPEC, TUNE_K } from './car.js';
import { makeHeli } from './heli.js';
import { textTex } from './models.js';
import { act } from './actividad.js';

// (3.2.48, Darío) cuantas más estrellas, más patrullas y otros cuerpos: 1-2 Guardia Civil; 3 llega la Policía Nacional;
// 4 también la Local; 5 además el helicóptero de la policía encima de ti (con él cuesta el doble darles esquinazo)
const MAXW = 5, CORPS = w => w <= 2 ? ['police'] : w === 3 ? ['police', 'policia'] : ['police', 'policia', 'local'];

// grafo de la red de calles para buscar el camino más corto hasta el jugador
class Graph {
  constructor(net) {
    this.net = net; this.nodes = new Map(); // clave -> { p, nb: [clave, dist] }
    for (const r of net.roads) for (let i = 0; i < r.p.length; i++) {
      const k = net.key(r.p[i]); if (!this.nodes.has(k)) this.nodes.set(k, { p: r.p[i], nb: [] });
      if (i > 0) {
        const a = net.key(r.p[i - 1]), d = Math.hypot(r.p[i][0] - r.p[i - 1][0], r.p[i][1] - r.p[i - 1][1]);
        this.nodes.get(k).nb.push([a, d]); this.nodes.get(a).nb.push([k, d]);
      }
    }
    this.list = [...this.nodes.entries()];
  }
  nearest(x, z) {
    let best = null, bd = Infinity;
    for (const [k, n] of this.list) { const d = (n.p[0] - x) ** 2 + (n.p[1] - z) ** 2; if (d < bd) { bd = d; best = k; } }
    return best;
  }
  path(from, to) {
    const dist = new Map([[from, 0]]), prev = new Map(), heap = [[0, from]], goal = this.nodes.get(to).p;
    const push = (e) => { heap.push(e); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    let n = 0;
    while (heap.length && n++ < 20000) {
      const [, k] = pop(); if (k === to) break;
      const dk = dist.get(k);
      for (const [j, d] of this.nodes.get(k).nb) {
        const nd = dk + d; if (nd < (dist.get(j) ?? Infinity)) {
          dist.set(j, nd); prev.set(j, k);
          const p = this.nodes.get(j).p; push([nd + Math.hypot(p[0] - goal[0], p[1] - goal[1]), j]);
        }
      }
    }
    if (!prev.has(to) && from !== to) return null;
    const out = []; let k = to; while (k !== undefined) { out.unshift(this.nodes.get(k).p); k = prev.get(k); }
    return out;
  }
}

// conductor de la patrulla: sigue el camino por las calles y, cuando ya te ve cerca, va directo
// (3.3.28, Darío) más incisivos: miran por delante en las curvas, apuntan a donde vas a estar (no a donde estás),
// no levantan el pie al alcanzarte si sigues corriendo y, pegados a tu coche, te empujan por la aleta trasera para
// cruzarte (maniobra PIT). En la autovía y las nacionales llevan más motor y te igualan aunque lleves un deportivo.
class Pursuer {
  constructor(unit, graph) { this.unit = unit; this.graph = graph; this.path = null; this.wp = 0; this.repath = 0; this.stuck = 0; this.reverse = 0; this._a = { x: 0, y: 0 }; this.brake = false; this.side = Math.random() < 0.5 ? 1 : -1; }
  axes() { return this._a; }
  // tv: velocidad del jugador { vx, vz, v } (parado o a pie: v = 0)
  update(dt, target, leaving, tv) {
    const c = this.unit, a = this._a, v = Math.abs(c.speed);
    let tx = target.x, tz = target.z;
    const dT = Math.hypot(tx - c.pos.x, tz - c.pos.z), pv = tv ? tv.v : 0;
    this.repath -= dt;
    let direct = dT <= 35;
    const tr = this.traps, rs = !leaving && !direct && this.main && this.youMain && tr ? tr.roadAt(c.pos.x, c.pos.z, 18) : null;
    if (leaving) { tx = c.pos.x + Math.sin(c.heading) * 50; tz = c.pos.z + Math.cos(c.heading) * 50; }
    else if (rs) {
      // (3.3.28) los dos en la autovía o la nacional: va por la propia carretera hacia ti, mirando lejos para trazar
      const ux = (rs.bx - rs.ax) / rs.L, uz = (rs.bz - rs.az) / rs.L, t0 = Math.max(0, Math.min(1, ((c.pos.x - rs.ax) * ux + (c.pos.z - rs.az) * uz) / rs.L));
      const dir = (tx - c.pos.x) * ux + (tz - c.pos.z) * uz >= 0 ? 1 : -1, w = tr.walk(rs, t0, dir, Math.max(14, v * 0.7));
      if (w) { tx = w.x; tz = w.z; } else direct = true;
      this.path = null;
    }
    else if (!direct) {
      if (this.repath <= 0 || !this.path) {
        this.repath = this.main ? 1 : 1.5;
        const reg = this.region;
        if (reg && this.far(c.pos.x, c.pos.z, target.x, target.z)) {
          // fuera de Valde: camino por la red de carreteras de toda la comarca
          if (reg.cache.size > 400) reg.cache.clear();
          this.path = reg.route([c.pos.x, c.pos.z], [target.x, target.z]);
        } else {
          const from = this.graph.nearest(c.pos.x, c.pos.z), to = this.graph.nearest(target.x, target.z);
          this.path = from && to ? this.graph.path(from, to) : null;
        }
        this.wp = 0;
      }
      if (this.path) {
        // a más velocidad, mira más lejos por el camino: traza las curvas en vez de ir de punto en punto
        const look = Math.max(7, v * 0.55);
        const hx = Math.sin(c.heading), hz = Math.cos(c.heading);
        while (this.wp < this.path.length - 1) {
          const q = this.path[this.wp], dx = q[0] - c.pos.x, dz = q[1] - c.pos.z;
          // ya alcanzado, o se ha quedado detrás (el primer nudo del camino suele estar a la espalda)
          if (Math.hypot(dx, dz) < look || (this.wp === 0 && dx * hx + dz * hz < 0 && v > 5)) this.wp++; else break;
        }
        [tx, tz] = this.path[Math.min(this.wp, this.path.length - 1)];
      } else direct = true;
    }
    if (direct && !leaving && pv > 4) {
      // apunta a donde vas a estar dentro de un momento
      const lead = THREE.MathUtils.clamp(dT / Math.max(10, v), 0, this.main ? 1.4 : 0.9);
      tx += tv.vx * lead; tz += tv.vz * lead;
      // pegado detrás de ti: a tu aleta trasera de su lado, para empujarte y cruzarte el coche
      const fx = tv.vx / pv, fz = tv.vz / pv, behind = ((c.pos.x - target.x) * fx + (c.pos.z - target.z) * fz);
      if (this.pit && dT < 16 && behind < -1 && pv > 8) { // (con 2 estrellas o más; con 1, solo te sigue y te para)
        const lat = (c.pos.x - target.x) * fz - (c.pos.z - target.z) * fx; if (Math.abs(lat) > 0.6) this.side = Math.sign(lat);
        tx = target.x + fx * (dT < 7 ? 0.2 : 1.5) + fz * this.side * 1.1; tz = target.z + fz * (dT < 7 ? 0.2 : 1.5) - fx * this.side * 1.1;
      }
    }
    let e = Math.atan2(tx - c.pos.x, tz - c.pos.z) - c.heading; e = Math.atan2(Math.sin(e), Math.cos(e));
    // atascado contra algo: marcha atrás un momento girando al revés
    if (this.reverse > 0) { this.reverse -= dt; a.x = Math.sign(e) || 1; a.y = -1; this.brake = false; c.gear = 1; return; }
    if (v < 0.8 && !leaving && dT > 7) { this.stuck += dt; if (this.stuck > 1.2) { this.stuck = 0; this.reverse = 1.1; } } else this.stuck = 0;
    a.x = THREE.MathUtils.clamp(-e * 2.4, -1, 1);
    const close = dT < 5 && !leaving && pv < 4, sharp = Math.abs(e) > 1.2 && v > 7;
    // cerca de ti: velocidad para alcanzarte (la tuya y algo más), no frenazo
    const want = pv + 3 + dT * 0.5, slow = dT < 25 && !leaving && v > want;
    // curva cerrada por delante a mucha velocidad: frena un poco antes de entrar
    const bend = !direct && Math.abs(e) > 0.55 && v > 16 + 18 * (1 - Math.min(1, Math.abs(e)));
    // sin pasarse: como mucho tu velocidad y algo más según lo lejos que estés (nada de patrullas a 300 km/h)
    const cap = !leaving && pv > 4 && v > pv + 7 + dT * 0.05; // (3.3.40) menos margen para echársete encima
    a.y = close ? (v > 1 ? -1 : 0) : slow ? -0.5 : sharp ? 0.2 : bend ? -0.35 : cap ? 0 : 1;
    this.brake = close && v > 3;
    c.gear = c.speed > 27 ? 3 : c.speed > 12.5 ? (c.gear === 3 && c.speed > 24 ? 3 : 2) : c.speed < 10 ? 1 : c.gear;
  }
}

export class Police {
  constructor({ scene, world, net, cars, scale, isMobile, ui, toast, sound, wallet }) {
    Object.assign(this, { scene, world, cars, scale, ui, toast, sound, wallet });
    this.graph = new Graph(net); this.net = net;
    this.wanted = 0; this.units = []; this.maxUnits = isMobile ? 3 : 5; this.nSpawn = 0; this.heli = null;
    this.speedT = 0; this.lostT = 0; this.bustT = 0; this.cool = 0; this.flash = 0;
    this.block = null; this.blockT = 20; this.chaseT = 0; this.onMain = null; this._mainT = 0; // (3.3.28) controles en la carretera
  }
  get active() { return this.wanted > 0; }
  // delitos: atropello, exceso de velocidad, golpear a la patrulla
  report(what) {
    if (this.cool > 0) return;
    const before = this.wanted;
    if (what === 'atropello') this.wanted = Math.min(MAXW, this.wanted + 1);
    else if (what === 'velocidad') this.wanted = Math.max(this.wanted, 1);
    else if (what === 'robo') { // (1.58) alarma de un coche robado: multa aparte si te detienen
      this.wanted = Math.max(this.wanted, 1); this.lostT = 0;
      if (!this.ticket || this.ticket.fine < 150) this.ticket = { fine: 150, why: 'Por robar un coche' };
      this.toast('🚓 La Guardia Civil ha oído la alarma', 'Viene una patrulla a por ti: escapa o te multarán');
      return;
    }
    else if (what === 'golpe') this.wanted = Math.min(MAXW, Math.max(1, this.wanted + 1)); // (3.2.48) cada embestida, una estrella más
    if (this.wanted !== before) {
      this.lostT = 0;
      if (!this.#more(before)) this.toast('🚨 Guardia Civil', what === 'atropello' ? 'Has atropellado a un vecino: te buscan' : what === 'velocidad' ? 'Vas demasiado rápido por el pueblo' : 'Has embestido a la patrulla');
    }
  }
  // (3.2.48) aviso cuando entra otro cuerpo
  #more(before) {
    const w = this.wanted; if (w <= before || w < 3) return false;
    if (w >= 5 && before < 5) act('estrellas');
    if (w >= 5 && before < 5) this.toast('🚁 ¡Helicóptero de la policía!', `${'★'.repeat(w)} Te sigue desde el aire: así es mucho más difícil escapar`);
    else if (w >= 4 && before < 4) this.toast('🚨 Policía Local y más patrullas', `${'★'.repeat(w)} Todos los cuerpos te buscan`);
    else if (w >= 3 && before < 3) this.toast('🚔 Llega la Policía Nacional', `${'★'.repeat(w)} Ya no es solo la Guardia Civil`);
    else return false;
    this.sound?.('fail'); return true;
  }
  // (3.2.48, Darío) robar un coche patrulla parado: se puede, pero son 2 estrellas más y 600 € de multa si te pillan
  steal(c) {
    const i = this.units.indexOf(c); if (i >= 0) this.units.splice(i, 1);
    if (this.block) this.block.cars = this.block.cars.filter(b => b !== c);
    const corps = SPEC[c.kind]?.name || 'Guardia Civil', before = this.wanted;
    c.police = false; c.radarCar = false; c.chasing = true; c.pursuer = null; c.tuneK = 0; c.hold = false; c.leaving = false; c.stolenPolice = true; c.health = Math.max(c.health, 60);
    this.cool = 0; this.wanted = Math.min(MAXW, Math.max(2, this.wanted + 2)); this.lostT = 0;
    if (!this.ticket || this.ticket.fine < 600) this.ticket = { fine: 600, why: `Por robar un coche de la ${corps}` }; act('robo', corps);
    if (!this.#more(before)) this.toast(`🚔 ¡Has robado un coche de la ${corps}!`, `${'★'.repeat(this.wanted)} Ahora te buscan más. Con él, la sirena va puesta`);
  }
  // (1.48) control de velocidad en la autovía o la nacional: su coche sale detrás del jugador con la sirena
  radar(t) {
    const c = t.car;
    c.radarCar = false; c.driver = true; c.pursuer = new Pursuer(c, this.graph); c.pursuer.region = this.region; c.pursuer.far = this.far; c.leaveT = 0;
    this.units.push(c);
    if (!this.ticket || t.fine > this.ticket.fine) this.ticket = t;
    this.cool = 0; this.wanted = Math.max(this.wanted, 1); this.lostT = 0;
  }
  #unit(kind, x, z, h) {
    const c = new Car(this.world, 0xf4f4f2, kind, this.scale);
    c.place(x, z, h);
    c.police = true; c.driver = true; c.pursuer = new Pursuer(c, this.graph); c.pursuer.region = this.region; c.pursuer.far = this.far; c.leaveT = 0;
    this.scene.add(c.mesh); this.cars.push(c); this.units.push(c);
    return c;
  }
  spawnUnit(target, driving) {
    const cl = CORPS(this.wanted), kind = cl[this.nSpawn++ % cl.length];
    // aparece por una calle a 110-220 m, fuera de la vista inmediata
    let best = null;
    if (this.region && this.far(target.x, target.z)) {
      // (3.3.28) en la autovía o una nacional: llega por tu misma calzada desde 220-300 m por detrás, ya lanzada
      const tr = this.traps, s = this.onMain && driving && tr?.roadAt(target.x, target.z);
      if (s) {
        const ux = (s.bx - s.ax) / s.L, uz = (s.bz - s.az) / s.L, sg = driving.speed < 0 ? -1 : 1;
        const dir = Math.sin(driving.heading) * sg * ux + Math.cos(driving.heading) * sg * uz >= 0 ? 1 : -1, t0 = Math.max(0, Math.min(1, ((target.x - s.ax) * ux + (target.z - s.az) * uz) / s.L));
        const w = tr.walk(s, t0, -dir, 180 + Math.random() * 60);
        if (w) { const c = this.#unit(kind, w.x, w.z, Math.atan2(-w.ux, -w.uz)); c.speed = Math.min(36, Math.abs(driving.speed) + 4); c.gear = c.speed > 27 ? 3 : 2; return; }
        // sin carretera por detrás (empalme): viene de frente, desde más adelante
        const f = tr.walk(s, t0, dir, 260 + Math.random() * 60);
        if (f && !this.inTown?.(f.x, f.z)) { this.#unit(kind, f.x, f.z, Math.atan2(-f.ux, -f.uz)); return; }
      }
      // en otro pueblo: sale de una calle de ese pueblo; en el campo, de la carretera o el camino más cercano
      let sp = this.region.spotsNear(target.x, target.z, 110, 230);
      if (!sp.length) sp = this.region.spotsNear(target.x, target.z, 110, 320, true);
      if (!sp.length) sp = this.region.spotsNear(target.x, target.z, 110, 700, true);
      if (sp.length) {
        const p = sp[Math.floor(Math.random() * sp.length)];
        this.#unit(kind, p[0], p[1], Math.atan2(target.x - p[0], target.z - p[1]));
        return;
      }
    }
    for (let k = 0; k < 60; k++) {
      const sp = this.net.randomSpot(), p = this.net.roads[sp.ri].p[sp.i], d = Math.hypot(p[0] - target.x, p[1] - target.z);
      if (d > 110 && d < 220) { best = { sp, p }; break; }
      if (!best || Math.abs(d - 160) < Math.abs(Math.hypot(best.p[0] - target.x, best.p[1] - target.z) - 160)) best = { sp, p };
    }
    const r = this.net.roads[best.sp.ri], q = r.p[Math.min(r.p.length - 1, best.sp.i + 1)];
    this.#unit(kind, best.p[0], best.p[1], Math.atan2(q[0] - best.p[0], q[1] - best.p[1]));
  }
  removeUnit(c) {
    this.scene.remove(c.mesh); for (const sp of c.smoke) this.scene.remove(sp);
    const i = this.cars.indexOf(c); if (i >= 0) this.cars.splice(i, 1);
    this.units.splice(this.units.indexOf(c), 1);
    if (this.block) this.block.cars = this.block.cars.filter(b => b !== c);
  }
  // (3.3.40, Darío) la Guardia Civil también va a por los rivales de las carreras: si uno pasa por un pueblo a más de
  // 60 km/h un rato, sale una patrulla a por él; si se le pega unos segundos, lo para (pierde 10 s) y se va
  #racers(dt, inside) {
    const R = this.racers?.() || [], mine = this.units.filter(u => u.alt && !u.leaving);
    for (const u of mine) {
      const r = u.alt, d = Math.hypot(u.pos.x - r.pos.x, u.pos.z - r.pos.z);
      u.altT = (u.altT || 0) + dt;
      if (!R.includes(r) || r.ai?.done || u.altT > 90 || d > 600 || u.wrecked) { u.leaving = true; continue; }
      u.bustR = d < 7 ? (u.bustR || 0) + dt : Math.max(0, (u.bustR || 0) - dt * 0.5);
      if (u.bustR > 2.5 && !(r.ai.held > 0)) {
        r.ai.held = 10; u.leaving = true;
        if (Math.hypot(r.pos.x - this.focus.x, r.pos.z - this.focus.z) < 900) this.toast?.(`🚓 La ${SPEC[u.kind]?.name || 'Guardia Civil'} para a un rival`, 'Le ha pillado corriendo por el pueblo: pierde 10 segundos');
      }
    }
    if (inside || !R.length || !this.inTown) return;
    if ((this._rT = (this._rT || 0) - dt) > 0) return;
    for (const r of R) {
      if (r.ai?.done || r.ai?.held > 0 || mine.some(u => u.alt === r)) { r.copT = 0; continue; }
      if (Math.abs(r.speed) > 16.7 && this.inTown(r.pos.x, r.pos.z)) r.copT = (r.copT || 0) + dt; else r.copT = Math.max(0, (r.copT || 0) - dt);
      if (r.copT > 3 && mine.length < (this.maxUnits > 3 ? 2 : 1)) {
        const n = this.units.length; this.spawnUnit(r.pos, r); const u = this.units.length > n ? this.units[this.units.length - 1] : null;
        if (u) { u.alt = r; u.altT = 0; r.copT = 0; this._rT = 20; if (Math.hypot(r.pos.x - this.focus.x, r.pos.z - this.focus.z) < 900) this.toast?.('🚨 ¡La Guardia Civil va a por los rivales!', 'Una patrulla persigue a un corredor que iba demasiado rápido por el pueblo'); }
        break;
      }
    }
  }
  update(dt, target, driving, center, inside) {
    this.focus = target;
    if (this.cool > 0) this.cool -= dt;
    // exceso de velocidad en el casco urbano (más de 60 km/h)
    if (driving && Math.abs(driving.speed) > 16.7 && (this.inTown ? this.inTown(target.x, target.z) : Math.hypot(target.x - center[0], target.z - center[1]) < 260)) {
      this.speedT += dt; if (this.speedT > 2.5) { this.report('velocidad'); this.speedT = 0; }
    } else this.speedT = Math.max(0, this.speedT - dt);

    const want = inside ? 0 : Math.min(this.maxUnits, this.wanted);
    const chasing = this.units.filter(u => !u.leaving && !u.hold && !u.alt);
    this.#racers(dt, inside);
    // (3.3.28) ¿vas por la autovía o una nacional? (allí te ven de lejos y te cortan el paso más adelante)
    if ((this._mainT -= dt) <= 0) { this._mainT = 0.4; this.onMain = this.mainRoad?.(target.x, target.z) || null; }
    if (chasing.length < want && (this._spawnT = (this._spawnT || 0) - dt) <= 0) { this.spawnUnit(target, driving); this._spawnT = 8; } // (3.3.40) cada 8 s // (3.3.35, Darío: «menos tercos») refuerzos cada 5 s (eran 3)
    const pv = driving ? Math.abs(driving.speed) : 0, sg = driving && driving.speed < 0 ? -1 : 1;
    const tv = driving ? { vx: Math.sin(driving.heading) * driving.speed, vz: Math.cos(driving.heading) * driving.speed, v: pv } : { vx: 0, vz: 0, v: 0 };
    // potencia de las patrullas: algo más que un turismo en el pueblo; en la autovía y las nacionales, la que haga
    // falta para alcanzar tu coche (aunque lleves un deportivo trucado en el taller)
    const yourV = driving?.spec?.g3 ? driving.spec.g3[1] * (driving.tuneK || TUNE_K[driving.tune || 0] || 1) : 0;
    this.chaseT = this.wanted > 0 ? this.chaseT + dt : 0;
    this.#blockStep(dt, target, driving, sg);
    let nearest = Infinity, nearU = null;
    this.flash += dt;
    this.#heliStep(dt, target);
    // (3.2.48) el coche patrulla robado lleva las luces puestas
    if (driving?.stolenPolice) { const s = driving.mesh.userData.siren; if (s) { const on = (this.flash * 6 | 0) % 2; s[0].emissiveIntensity = on ? 6 : 0.2; s[1].emissiveIntensity = on ? 0.2 : 6; } }
    for (const u of [...this.units]) {
      if (u.wrecked && !u.leaving) { u.leaving = true; }
      const d = Math.hypot(u.pos.x - target.x, u.pos.z - target.z);
      if (u.hold) u.update(dt, null); // control de carretera: parados cruzados en la calzada hasta que llegas
      else {
        const P = u.pursuer; P.traps = this.traps; P.youMain = !!this.onMain; P.pit = this.wanted >= 4; // (3.3.40) empujones para cruzarte solo con 4 estrellas // (3.3.35) empujar para cruzarte, solo con 3 estrellas o más (eran 2)
        if ((P.mainT = (P.mainT || 0) - dt) <= 0) { P.mainT = 0.5 + Math.random() * 0.3; P.main = !!this.mainRoad?.(u.pos.x, u.pos.z); }
        const V = SPEC[u.kind].g3[1], need = yourV ? yourV * 1.0 / V : 1; // (3.3.40) tu punta, no un 8 % más
        u.tuneK = u.leaving ? 1 : P.main || this.onMain ? Math.max(1.15, need) : Math.max(1, Math.min(need, 1.12));
        if (u.alt) { // (3.3.40) va a por un rival de la carrera, no a por ti
          const R = u.alt, rv = { vx: Math.sin(R.heading) * R.speed, vz: Math.cos(R.heading) * R.speed, v: Math.abs(R.speed) };
          P.youMain = !!this.mainRoad?.(R.pos.x, R.pos.z); u.tuneK = u.leaving ? 1 : Math.max(1.1, (R.ai?.pace || 20) * 1.15 / SPEC[u.kind].g3[1]); P.pit = false;
          P.update(dt, R.pos, u.leaving, rv);
        } else P.update(dt, target, u.leaving, tv);
        u.update(dt, P);
      }
      if (u.alt) { const s = u.mesh.userData.siren; if (s) { const on = !u.leaving && (this.flash * 6 | 0) % 2; s[0].emissiveIntensity = on ? 6 : 0.2; s[1].emissiveIntensity = on ? 0.2 : 6; } if (u.leaving) { u.leaveT += dt; if (u.leaveT > 8 && d > 60 || u.leaveT > 30) this.removeUnit(u); } continue; }
      if (!u.leaving && d < nearest && (!u.hold || d < 30)) { nearest = d; nearU = u; }
      // luces azules alternas
      const s = u.mesh.userData.siren; if (s) { const on = !u.leaving && (this.flash * 6 | 0) % 2; s[0].emissiveIntensity = on ? 6 : 0.2; s[1].emissiveIntensity = on ? 0.2 : 6; }
      if (u.leaving) { u.leaveT += dt; if (u.leaveT > 8 && d > 60 || u.leaveT > 30) this.removeUnit(u); }
      // embestir a la patrulla
      // (3.3.28) solo cuenta si eres tú quien va contra ella (cuando te empuja la patrulla para cruzarte, no)
      const into = driving && ((u.pos.x - driving.pos.x) * tv.vx + (u.pos.z - driving.pos.z) * tv.vz) > 0 && pv > Math.abs(u.speed) + 3;
      if (driving && into && !u.leaving && d < 2.6 * u.s + 1 && Math.abs(driving.speed - u.speed) > 6 && (this._hitT = (this._hitT || 0) - dt) <= 0) { this.report('golpe'); this._hitT = 3; }
    }
    this.nearest = nearest;
    if (this.wanted > 0) {
      // detenido: la patrulla está a tu lado y tú parado
      const still = driving ? Math.abs(driving.speed) < 1.5 : true;
      // (3.3.28) rodeado: dos patrullas pegadas y tú casi parado también es detención
      const boxed = driving && pv < 3 && this.units.filter(u => !u.leaving && Math.hypot(u.pos.x - target.x, u.pos.z - target.z) < 9).length >= 2;
      if (nearest < (driving ? 8 : 7) && (still || boxed)) this.bustT += dt * (boxed ? 1.4 : 1); else this.bustT = Math.max(0, this.bustT - dt * 0.5);
      if (this.bustT > 2.5) {
        const tk = this.ticket, fine = 40 * this.wanted + (tk ? tk.fine : 0), paid = Math.min(this.wallet.money, fine); this.wallet.money -= paid;
        const why = !tk ? '' : tk.why ? `${tk.why}. ` : `${tk.kmh} km/h en ${tk.label} (máx. ${tk.limit})${tk.pts ? ` y ${tk.pts} puntos menos del carné` : ''}. `;
        act('detenido', String(fine)); this.toast(`🚓 Te ha detenido la ${SPEC[nearU?.kind]?.name || 'Guardia Civil'}`, `${why}Multa de ${fine} €${paid < fine ? ` (solo tenías ${paid} €)` : ''}`); this.sound?.('fail');
        this.clear(); this.cool = 20;
      }
      // despistarlos: lejos de todas las patrullas un buen rato
      // (3.2.48) con el helicóptero encima cuesta el doble; a partir de 3 estrellas bajan de una en una
      // (3.3.28) en la autovía y las nacionales se ve de lejos: hay que sacarles más ventaja y durante más rato
      const lostD = this.onMain ? 200 : 110, lostS = this.onMain ? 11 : 9; // (3.3.40) eran 230/120 m y 13/11 s // (3.3.35, Darío: «demasiado tercos») eran 320/140 m y 18/14 s
      if (nearest > lostD) { this.lostT += dt * (this.heli && !this.heli.leaving ? 0.5 : 1); if (this.lostT > lostS) { this.wanted--; this.lostT = 0; if (!this.wanted) { act('escapa'); this.toast('😮‍💨 Les has dado esquinazo', 'La policía deja de buscarte'); this.clear(); } else this.toast('😮‍💨 Pierden tu pista', `${'★'.repeat(this.wanted)} Baja una estrella: sigue escondiéndote`); } }
      else this.lostT = 0;
    }
    const stars = '★'.repeat(this.wanted) + '☆'.repeat(Math.max(3, this.wanted) - this.wanted); // (3.2.48) hasta 5
    const t = this.wanted ? stars : ''; if (this.ui.wanted.textContent !== t) this.ui.wanted.textContent = t;
    this.ui.wanted.classList.toggle('busted', this.bustT > 0.5);
  }
  // (3.3.28, Darío) control en la carretera: si huyes por la autovía o una nacional, otras dos patrullas te esperan
  // cruzadas en la calzada 450-650 m más adelante en tu sentido (queda un hueco por el arcén para quien sepa pasar).
  // Cuando llegas a su altura salen detrás de ti.
  #blockStep(dt, target, driving, sg) {
    const B = this.block;
    if (B) {
      B.t += dt;
      const go = this.wanted === 0 || B.t > 70;
      for (const c of [...B.cars]) {
        if (!c.hold) continue;
        const dx = target.x - c.pos.x, dz = target.z - c.pos.z, d = Math.hypot(dx, dz), past = dx * B.ux + dz * B.uz;
        if (go || d < 32 || past > 12 && d < 120) { c.hold = false; c.leaveT = 0; if (this.wanted === 0) c.leaving = true; }
      }
      // se recoge cuando ya nadie lo necesita
      if (B.cars.every(c => !c.hold)) this.block = null;
      else if (Math.hypot(target.x - B.x, target.z - B.z) > 1200) { for (const c of B.cars) if (c.hold) { c.hold = false; c.leaving = true; } this.block = null; }
      return;
    }
    const tr = this.traps; this.blockT -= dt;
    if (!tr || !driving || this.wanted === 0 || this.blockT > 0 || this.chaseT < 40 || !this.onMain || this.wanted < 3) return; // (3.3.40, Darío «van a saco») con 3 estrellas y tras 40 s // (3.3.35) controles solo con 2 estrellas y tras 25 s de persecución
    if (Math.abs(driving.speed) < 18) return;
    this.blockT = 8; // si no hay sitio, prueba enseguida otra vez
    const s = tr.roadAt(target.x, target.z); if (!s) return;
    const ux = (s.bx - s.ax) / s.L, uz = (s.bz - s.az) / s.L, hx = Math.sin(driving.heading) * sg, hz = Math.cos(driving.heading) * sg;
    const dir = hx * ux + hz * uz >= 0 ? 1 : -1, t0 = Math.max(0, Math.min(1, ((target.x - s.ax) * ux + (target.z - s.az) * uz) / s.L));
    const w = tr.walk(s, t0, dir, 450 + Math.random() * 200); if (!w) return;
    if (this.inTown?.(w.x, w.z)) return;
    // en la autovía cada calzada es de un sentido: el tramo ya es la tuya; en la nacional ocupan los dos carriles
    const half = (w.s.w || 7.5) / 2, nx = -w.uz, nz = w.ux, cl = this.wanted >= 3 ? CORPS(this.wanted) : ['police'];
    const cars = [];
    // uno a cada lado del centro, en cuña: tapan la calzada y solo queda un hueco por el arcén de un lado
    const sd = Math.random() < 0.5 ? 1 : -1;
    for (const [k, off] of [[0, -1.1], [1, Math.min(1.4, half - 1.2)]]) { // metros desde el centro de la calzada
      const x = w.x + nx * off * sd, z = w.z + nz * off * sd;
      const c = this.#unit(cl[k % cl.length], x, z, Math.atan2(w.ux, w.uz) + Math.PI + (k ? 1.15 : -1.15) * sd);
      c.hold = true; c.speed = 0; cars.push(c);
    }
    this.block = { cars, x: w.x, z: w.z, ux: w.ux, uz: w.uz, t: 0 };
    this.blockT = 90 + Math.random() * 40;
    this.toast('🚧 Control de la Guardia Civil', `Te cortan el paso más adelante en ${w.s.label || 'la carretera'}`);
  }
  // (3.2.48) helicóptero de la policía con 5 estrellas: da vueltas encima de ti a 45 m y se va cuando bajan
  #heliStep(dt, target) {
    let H = this.heli;
    if (this.wanted >= MAXW && (!H || H.leaving)) {
      if (!H) { const m = reflejar(makeHeli()), u = m.userData;
        m.traverse(o => { if (o.isMesh && o.material?.color && !o.material.transparent) { const c = o.material.color.getHex(); if (c === 0x1d4f91) { o.material = o.material.clone(); o.material.color.setHex(0xf2f2ee); } else if (c === 0xf5c542) { o.material = o.material.clone(); o.material.color.setHex(0x163e8c); } } });
        u.rotor.visible = false; u.tail.visible = false; u.disc.material = u.disc.material.clone(); u.disc.material.opacity = 0.18; u.tdisc.material = u.tdisc.material.clone(); u.tdisc.material.opacity = 0.25;
        const lab = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.3), new THREE.MeshBasicMaterial({ map: textTex('POLICÍA', '#163e8c', '#ffffff'), transparent: true, side: THREE.DoubleSide }));
        for (const sd of [-1, 1]) { const l = lab.clone(); l.position.set(0.6 * sd, 2.0, -2.4); l.rotation.y = sd * Math.PI / 2; u.body.add(l); }
        // foco: cono de luz hacia abajo (sin luces de verdad, que recompilan los sombreadores)
        const cone = new THREE.Mesh(new THREE.ConeGeometry(9, 45, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff4c8, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
        cone.position.y = -22; m.add(cone); u.cone = cone;
        m.scale.setScalar(0.85); m.position.set(target.x + 300, target.y + 80, target.z + 300); this.scene.add(m);
        H = this.heli = { mesh: m, a: Math.random() * 6, leaving: false, t: 0 };
      }
      H.leaving = false; H.t = 0;
    } else if (H && this.wanted < MAXW) H.leaving = true;
    if (!H) return;
    const m = H.mesh; H.a += dt * 0.25; H.t += dt;
    const gx = H.leaving ? m.position.x + Math.sin(H.a) * 400 : target.x + Math.cos(H.a) * 28, gz = H.leaving ? m.position.z + Math.cos(H.a) * 400 : target.z + Math.sin(H.a) * 28, gy = target.y + (H.leaving ? 140 : 45);
    const k = 1 - Math.exp(-dt * 0.8), px = m.position.x, pz = m.position.z;
    m.position.x += (gx - px) * k; m.position.z += (gz - pz) * k; m.position.y += (gy - m.position.y) * k;
    const vx = m.position.x - px, vz = m.position.z - pz; if (vx * vx + vz * vz > 1e-6) m.rotation.y = Math.atan2(vx, vz);
    m.rotation.z = Math.sin(H.t * 0.7) * 0.05;
    m.userData.beacon && (m.userData.beacon.visible = (H.t * 2 | 0) % 2 === 0);
    if (m.userData.cone) m.userData.cone.visible = !H.leaving;
    if (H.leaving && H.t > 25) { this.scene.remove(m); this.heli = null; }
  }
  get heliPos() { return this.heli && !this.heli.leaving ? this.heli.mesh.position : null; }
  clear() { this.ticket = null; this.wanted = 0; this.bustT = 0; this.lostT = 0; this.chaseT = 0; for (const u of this.units) { if (u.alt) continue; u.leaving = true; u.hold = false; u.leaveT = 0; } this.block = null; }
  // volumen de la sirena según la patrulla más cercana
  get siren() { return this.units.some(u => !u.leaving) ? Math.max(0, 1 - this.nearest / 250) : 0; }
}
