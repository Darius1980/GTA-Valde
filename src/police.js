// Guardia Civil: si atropellas a alguien o corres demasiado por el pueblo, te busca un coche patrulla
// con sirena. Te detiene si te para; si le das esquinazo un rato, se olvida de ti.
import * as THREE from 'three';
import { Car, SPEC } from './car.js';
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
class Pursuer {
  constructor(unit, graph) { this.unit = unit; this.graph = graph; this.path = null; this.wp = 0; this.repath = 0; this.stuck = 0; this.reverse = 0; this._a = { x: 0, y: 0 }; this.brake = false; }
  axes() { return this._a; }
  update(dt, target, leaving) {
    const c = this.unit, a = this._a;
    let tx = target.x, tz = target.z;
    const dT = Math.hypot(tx - c.pos.x, tz - c.pos.z);
    this.repath -= dt;
    if (leaving) { tx = c.pos.x + Math.sin(c.heading) * 50; tz = c.pos.z + Math.cos(c.heading) * 50; }
    else if (dT > 35) {
      if (this.repath <= 0 || !this.path) {
        this.repath = 1.5;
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
        while (this.wp < this.path.length - 1 && Math.hypot(this.path[this.wp][0] - c.pos.x, this.path[this.wp][1] - c.pos.z) < 7) this.wp++;
        [tx, tz] = this.path[Math.min(this.wp, this.path.length - 1)];
      }
    }
    let e = Math.atan2(tx - c.pos.x, tz - c.pos.z) - c.heading; e = Math.atan2(Math.sin(e), Math.cos(e));
    // atascado contra algo: marcha atrás un momento girando al revés
    if (this.reverse > 0) { this.reverse -= dt; a.x = Math.sign(e) || 1; a.y = -1; this.brake = false; c.gear = 1; return; }
    if (Math.abs(c.speed) < 0.8 && !leaving && dT > 7) { this.stuck += dt; if (this.stuck > 1.6) { this.stuck = 0; this.reverse = 1.3; } } else this.stuck = 0;
    a.x = THREE.MathUtils.clamp(-e * 2.2, -1, 1);
    const close = dT < 5 && !leaving, slow = dT < 20 && !leaving, sharp = Math.abs(e) > 1.2 && c.speed > 7;
    a.y = close ? (c.speed > 1 ? -1 : 0) : slow ? (c.speed > 4 + dT * 0.3 ? -0.6 : 0.6) : sharp ? 0.2 : 1;
    this.brake = close && c.speed > 3;
    c.gear = c.speed > 27 ? 3 : c.speed > 12.5 ? (c.gear === 3 && c.speed > 24 ? 3 : 2) : c.speed < 10 ? 1 : c.gear;
  }
}

export class Police {
  constructor({ scene, world, net, cars, scale, isMobile, ui, toast, sound, wallet }) {
    Object.assign(this, { scene, world, cars, scale, ui, toast, sound, wallet });
    this.graph = new Graph(net); this.net = net;
    this.wanted = 0; this.units = []; this.maxUnits = isMobile ? 3 : 5; this.nSpawn = 0; this.heli = null;
    this.speedT = 0; this.lostT = 0; this.bustT = 0; this.cool = 0; this.flash = 0;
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
    const corps = SPEC[c.kind]?.name || 'Guardia Civil', before = this.wanted;
    c.police = false; c.radarCar = false; c.chasing = true; c.pursuer = null; c.leaving = false; c.stolenPolice = true; c.health = Math.max(c.health, 60);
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
  spawnUnit(target) {
    const cl = CORPS(this.wanted), kind = cl[this.nSpawn++ % cl.length];
    // aparece por una calle a 110-220 m, fuera de la vista inmediata
    let best = null;
    if (this.region && this.far(target.x, target.z)) {
      // en otro pueblo: sale de una calle de ese pueblo
      const sp = this.region.spotsNear(target.x, target.z, 110, 230);
      if (sp.length) {
        const p = sp[Math.floor(Math.random() * sp.length)];
        const c = new Car(this.world, 0xf4f4f2, kind, this.scale);
        c.place(p[0], p[1], Math.atan2(target.x - p[0], target.z - p[1]));
        c.police = true; c.driver = true; c.pursuer = new Pursuer(c, this.graph); c.pursuer.region = this.region; c.pursuer.far = this.far; c.leaveT = 0;
        this.scene.add(c.mesh); this.cars.push(c); this.units.push(c);
        return;
      }
    }
    for (let k = 0; k < 60; k++) {
      const sp = this.net.randomSpot(), p = this.net.roads[sp.ri].p[sp.i], d = Math.hypot(p[0] - target.x, p[1] - target.z);
      if (d > 110 && d < 220) { best = { sp, p }; break; }
      if (!best || Math.abs(d - 160) < Math.abs(Math.hypot(best.p[0] - target.x, best.p[1] - target.z) - 160)) best = { sp, p };
    }
    const r = this.net.roads[best.sp.ri], q = r.p[Math.min(r.p.length - 1, best.sp.i + 1)];
    const c = new Car(this.world, 0xf4f4f2, kind, this.scale);
    c.place(best.p[0], best.p[1], Math.atan2(q[0] - best.p[0], q[1] - best.p[1]));
    c.police = true; c.driver = true; c.pursuer = new Pursuer(c, this.graph); c.pursuer.region = this.region; c.pursuer.far = this.far; c.leaveT = 0;
    this.scene.add(c.mesh); this.cars.push(c); this.units.push(c);
  }
  removeUnit(c) {
    this.scene.remove(c.mesh); for (const sp of c.smoke) this.scene.remove(sp);
    const i = this.cars.indexOf(c); if (i >= 0) this.cars.splice(i, 1);
    this.units.splice(this.units.indexOf(c), 1);
  }
  update(dt, target, driving, center, inside) {
    if (this.cool > 0) this.cool -= dt;
    // exceso de velocidad en el casco urbano (más de 60 km/h)
    if (driving && Math.abs(driving.speed) > 16.7 && (this.inTown ? this.inTown(target.x, target.z) : Math.hypot(target.x - center[0], target.z - center[1]) < 260)) {
      this.speedT += dt; if (this.speedT > 2.5) { this.report('velocidad'); this.speedT = 0; }
    } else this.speedT = Math.max(0, this.speedT - dt);

    const want = inside ? 0 : Math.min(this.maxUnits, this.wanted);
    const chasing = this.units.filter(u => !u.leaving);
    if (chasing.length < want && (this._spawnT = (this._spawnT || 0) - dt) <= 0) { this.spawnUnit(target); this._spawnT = 4; }
    let nearest = Infinity, nearU = null;
    this.flash += dt;
    this.#heliStep(dt, target);
    // (3.2.48) el coche patrulla robado lleva las luces puestas
    if (driving?.stolenPolice) { const s = driving.mesh.userData.siren; if (s) { const on = (this.flash * 6 | 0) % 2; s[0].emissiveIntensity = on ? 6 : 0.2; s[1].emissiveIntensity = on ? 0.2 : 6; } }
    for (const u of [...this.units]) {
      if (u.wrecked && !u.leaving) { u.leaving = true; }
      u.pursuer.update(dt, target, u.leaving);
      u.update(dt, u.pursuer);
      const d = Math.hypot(u.pos.x - target.x, u.pos.z - target.z);
      if (!u.leaving && d < nearest) { nearest = d; nearU = u; }
      // luces azules alternas
      const s = u.mesh.userData.siren; if (s) { const on = !u.leaving && (this.flash * 6 | 0) % 2; s[0].emissiveIntensity = on ? 6 : 0.2; s[1].emissiveIntensity = on ? 0.2 : 6; }
      if (u.leaving) { u.leaveT += dt; if (u.leaveT > 8 && d > 60 || u.leaveT > 30) this.removeUnit(u); }
      // embestir a la patrulla
      if (driving && !u.leaving && d < 2.6 * u.s + 1 && Math.abs(driving.speed - u.speed) > 6 && (this._hitT = (this._hitT || 0) - dt) <= 0) { this.report('golpe'); this._hitT = 3; }
    }
    this.nearest = nearest;
    if (this.wanted > 0) {
      // detenido: la patrulla está a tu lado y tú parado
      const still = driving ? Math.abs(driving.speed) < 1.5 : true;
      if (nearest < (driving ? 8 : 7) && still) this.bustT += dt; else this.bustT = Math.max(0, this.bustT - dt * 0.5);
      if (this.bustT > 2.5) {
        const tk = this.ticket, fine = 40 * this.wanted + (tk ? tk.fine : 0), paid = Math.min(this.wallet.money, fine); this.wallet.money -= paid;
        const why = !tk ? '' : tk.why ? `${tk.why}. ` : `${tk.kmh} km/h en ${tk.label} (máx. ${tk.limit})${tk.pts ? ` y ${tk.pts} puntos menos del carné` : ''}. `;
        this.toast(`🚓 Te ha detenido la ${SPEC[nearU?.kind]?.name || 'Guardia Civil'}`, `${why}Multa de ${fine} €${paid < fine ? ` (solo tenías ${paid} €)` : ''}`); this.sound?.('fail');
        this.clear(); this.cool = 20;
      }
      // despistarlos: lejos de todas las patrullas un buen rato
      // (3.2.48) con el helicóptero encima cuesta el doble; a partir de 3 estrellas bajan de una en una
      if (nearest > 140) { this.lostT += dt * (this.heli && !this.heli.leaving ? 0.5 : 1); if (this.lostT > 14) { this.wanted--; this.lostT = 0; if (!this.wanted) { this.toast('😮‍💨 Les has dado esquinazo', 'La policía deja de buscarte'); this.clear(); } else this.toast('😮‍💨 Pierden tu pista', `${'★'.repeat(this.wanted)} Baja una estrella: sigue escondiéndote`); } }
      else this.lostT = 0;
    }
    const stars = '★'.repeat(this.wanted) + '☆'.repeat(Math.max(3, this.wanted) - this.wanted); // (3.2.48) hasta 5
    const t = this.wanted ? stars : ''; if (this.ui.wanted.textContent !== t) this.ui.wanted.textContent = t;
    this.ui.wanted.classList.toggle('busted', this.bustT > 0.5);
  }
  // (3.2.48) helicóptero de la policía con 5 estrellas: da vueltas encima de ti a 45 m y se va cuando bajan
  #heliStep(dt, target) {
    let H = this.heli;
    if (this.wanted >= MAXW && (!H || H.leaving)) {
      if (!H) { const m = makeHeli(), u = m.userData;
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
  clear() { this.ticket = null; this.wanted = 0; this.bustT = 0; this.lostT = 0; for (const u of this.units) { u.leaving = true; u.leaveT = 0; } }
  // volumen de la sirena según la patrulla más cercana
  get siren() { return this.units.some(u => !u.leaving) ? Math.max(0, 1 - this.nearest / 250) : 0; }
}
