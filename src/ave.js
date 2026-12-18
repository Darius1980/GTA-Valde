// (3.3.5, Darío: «que el AVE también sea utilizable, que me pueda montar en Puebla para ir a Zamora») el AVE entre la
// estación de Zamora y Sanabria AV (la de alta velocidad de Puebla de Sanabria, en Otero de Sanabria). Andenes de 200 m
// en las dos; en el andén, E / 🚪 compra el billete y sube: el tren sale a los pocos segundos, a 270 km/h, y para en la
// otra estación. «Llegar ⏭» adelanta el viaje. Las vías del AVE en el mapa empiezan a 2 km de la estación de Zamora
// (la playa de vías no viene en los datos): addAveLink añade ese enlace antes de nivelar el terreno.
import * as THREE from 'three';
import { GeoBuilder } from './world.js';
import { textTex } from './models.js';
import { stationKit } from './rail.js';
import { buildInterior, FLOOR, ROWS } from './tren.js';

const FARE = 15, VMAX = 75, ACC = 0.7, DEC = 0.9, HALF = 110, CAR = 25.1;
const ZAMORA = [37549, 51342], SANABRIA = [-28714, -9896]; // edificios de las estaciones (OSM)
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const nearest = (t, x, z) => { let b = 0, bd = Infinity; for (let k = 0; k < t.p.length; k++) { const d = (t.p[k][0] - x) ** 2 + (t.p[k][1] - z) ** 2; if (d < bd) { bd = d; b = k; } } return [b, Math.sqrt(bd)]; };

export function addAveLink(rail) {
  const hs = rail?.tracks?.filter(t => t.hs); if (!hs || hs.length < 2) return;
  const A = hs[0]; let st = null;
  for (const t of rail.tracks) { if (t === A || !t.hs) continue; const [k, d] = nearest(t, ...ZAMORA); if (d < 150 && (!st || d < st.d)) st = { t, k, d }; }
  if (!st) return;
  if (aveLinkAlongReg(rail, A, st)) return;
  const p0 = st.t.p[st.k], B = A.p[0], unit = (x, z) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
  let ua = unit(st.t.p[Math.min(st.t.p.length - 1, st.k + 3)][0] - st.t.p[Math.max(0, st.k - 3)][0], st.t.p[Math.min(st.t.p.length - 1, st.k + 3)][1] - st.t.p[Math.max(0, st.k - 3)][1]);
  if (ua[0] * (B[0] - p0[0]) + ua[1] * (B[1] - p0[1]) < 0) ua = [-ua[0], -ua[1]]; // hacia el principio de la vía larga
  const ub = unit(A.p[3][0] - B[0], A.p[3][1] - B[1]), L = Math.hypot(B[0] - p0[0], B[1] - p0[1]) / 3;
  const c1 = [p0[0] + ua[0] * L, p0[1] + ua[1] * L], c2 = [B[0] - ub[0] * L, B[1] - ub[1] * L];
  const bz = (t) => { const u = 1 - t; return [0, 1].map(i => u * u * u * p0[i] + 3 * u * u * t * c1[i] + 3 * u * t * t * c2[i] + t * t * t * B[i]); };
  const fine = []; for (let i = 0; i <= 400; i++) fine.push(bz(i / 400));
  const acc = [0]; for (let i = 1; i < fine.length; i++) acc.push(acc[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const tot = acc[acc.length - 1], P = []; let j = 0;
  for (let s = 0; s < tot - 5; s += 10) { while (acc[j + 1] < s) j++; const u = (s - acc[j]) / (acc[j + 1] - acc[j] || 1); P.push([fine[j][0] + (fine[j + 1][0] - fine[j][0]) * u, fine[j][1] + (fine[j + 1][1] - fine[j][1]) * u, 0]); }
  P.push([B[0], B[1], 0]); P.forEach((p, i) => { p[2] = p0[2] + (B[2] - p0[2]) * i / (P.length - 1); });
  rail.tracks.push({ name: 'Enlace AVE estación de Zamora', p: P, f: 'n'.repeat(P.length), hs: false, ave: true, gmax: 0 });
}

// (3.3.8, reporte de Darío: «hay casas por medio de las vías» al llegar a Zamora) el enlace era una curva inventada que
// cruzaba el barrio. El AVE de verdad sale de la estación por la misma traza que la vía convencional hacia Puebla y se
// separa de ella donde empieza la vía larga del mapa (la vía larga arranca justo encima de la convencional). Así que
// el enlace sigue la vía del andén hasta su arranque y luego la convencional, punto por punto, hasta ese desvío.
function aveLinkAlongReg(rail, A, st) {
  const R = rail.tracks.find(t => t.reg); if (!R) return false;
  const B = A.p[0], [jB, dB] = nearest(R, B[0], B[1]); if (dB > 15) return false;
  const T = st.t, d0 = Math.hypot(T.p[0][0] - R.p[0][0], T.p[0][1] - R.p[0][1]), d1 = Math.hypot(T.p[T.p.length - 1][0] - R.p[0][0], T.p[T.p.length - 1][1] - R.p[0][1]);
  if (Math.min(d0, d1) > 150) return false;
  const Q = [], F = [];
  if (d0 <= d1) for (let k = st.k; k >= 0; k--) { Q.push([...T.p[k]]); F.push(T.f?.[k] || 'n'); } // del andén al arranque de su vía
  else for (let k = st.k; k < T.p.length; k++) { Q.push([...T.p[k]]); F.push(T.f?.[k] || 'n'); }
  const g = Q[Q.length - 1], r0 = R.p[0], n = Math.max(1, Math.round(Math.hypot(r0[0] - g[0], r0[1] - g[1]) / 10)); // hueco entre las dos vías
  for (let i = 1; i < n; i++) { const u = i / n; Q.push([g[0] + (r0[0] - g[0]) * u, g[1] + (r0[1] - g[1]) * u, g[2] + (r0[2] - g[2]) * u]); F.push('n'); }
  for (let k = 0; k <= jB; k++) { Q.push([...R.p[k]]); F.push(R.f?.[k] || 'n'); }
  Q[Q.length - 1] = [B[0], B[1], B[2]];
  // la altura de la vía larga en el desvío no casa del todo con la convencional: se reparte en los últimos 400 m
  const dy = B[2] - R.p[jB][2], m = Math.min(40, Q.length - 1);
  for (let i = 1; i < m; i++) Q[Q.length - 1 - i][2] += dy * (1 - i / m);
  rail.tracks.push({ name: 'Enlace AVE estación de Zamora', p: Q, f: F.join(''), hs: false, ave: true, gmax: 0 });
  return true;
}

export class Ave {
  constructor(o) {
    Object.assign(this, o); this.ride = null; this.hint = ''; this.act = ''; this.here = null; this.stations = [];
    const R = this.rail, Lk = R?.tracks.find(t => t.ave), A = R?.tracks.find(t => t.hs); if (!Lk || !A) return;
    const [kS, dS] = nearest(A, ...SANABRIA); if (dS > 200) return;
    this.L = Lk; this.A = A; this.len = Lk.len + A.acc[kS];
    const side = (s) => { // el andén, al lado donde no hay otra vía
      const o = this.pose(s, {}), n = [-Math.cos(o.h), Math.sin(o.h)];
      for (const t of R.tracks) { if (t === Lk || t === A) continue; const [k, d] = nearest(t, o.x, o.z); const q = t.p[k], lat = (q[0] - o.x) * n[0] + (q[1] - o.z) * n[1]; if (d < 14 && Math.abs(lat) > 2.5) return lat > 0 ? -1 : 1; }
      return 1;
    };
    this.stations = [{ name: 'Zamora', s: HALF + 20 }, { name: 'Sanabria AV', s: this.len - 60 }];
    for (const st of this.stations) { st.side = side(st.s); this.#build(st); }
  }
  pose(s, o) { return s < this.L.len ? this.rail.pose(this.L, s, o) : this.rail.pose(this.A, s - this.L.len, o); }
  get riding() { return !!this.ride; }
  get canAlight() { return !!this.ride && this.ride.tr.mode !== 'run'; }
  #build(st) {
    const R = this.rail, o = {}, plat = new GeoBuilder(), line = new GeoBuilder(), sd = st.side;
    const at = (s, off, dy) => { this.pose(s, o); const n = [-Math.cos(o.h), Math.sin(o.h)]; return [o.x + n[0] * off * sd, o.y + dy, o.z + n[1] * off * sd]; };
    this.pose(st.s, o); st.y = o.y + 0.55; st.h = o.h; { const n = [-Math.cos(o.h), Math.sin(o.h)]; st.px = o.x + n[0] * 3.25 * sd; st.pz = o.z + n[1] * 3.25 * sd; }
    for (let s = st.s - HALF; s < st.s + HALF - 0.1; s += 5) {
      const A = (off, dy) => at(s, off, dy), B = (off, dy) => at(s + 5, off, dy), v0 = (s - st.s) / 3, v1 = v0 + 5 / 3;
      plat.quad(A(1.75, 0.55), A(5.75, 0.55), B(5.75, 0.55), B(1.75, 0.55), [0, v0], [1, v0], [1, v1], [0, v1]);
      plat.quad(A(1.75, -0.9), A(1.75, 0.55), B(1.75, 0.55), B(1.75, -0.9), [0, v0], [0.3, v0], [0.3, v1], [0, v1]);
      plat.quad(A(5.75, 0.55), A(5.75, -1.5), B(5.75, -1.5), B(5.75, 0.55), [0, v0], [0.3, v0], [0.3, v1], [0, v1]);
      line.quad(A(1.9, 0.56), A(2.05, 0.56), B(2.05, 0.56), B(1.9, 0.56), [0, 0], [1, 0], [1, 1], [0, 1]);
      const a = A(3.75, 0.55), b = B(3.75, 0.55); this.terrain.addDeck?.(a[0], a[2], b[0], b[2], a[1], b[1], 2);
    }
    for (const e of [st.s - HALF, st.s + HALF]) plat.quad(at(e, 1.75, -1.5), at(e, 5.75, -1.5), at(e, 5.75, 0.55), at(e, 1.75, 0.55), [0, 0], [1, 0], [1, 0.3], [0, 0.3]);
    const pm = new THREE.MeshStandardMaterial({ color: 0xb9b6ae, roughness: 0.9 }), lm = new THREE.MeshBasicMaterial({ color: 0xf2d33a });
    const g = new THREE.Group(); for (const [b, m] of [[plat, pm]]) { // (3.3.8) sin la línea amarilla: la pone stationKit
      const mesh = new THREE.Mesh(b.build(), m); mesh.receiveShadow = true; g.add(mesh); }
    // letreros con el nombre y marquesinas
    const metal = new THREE.MeshStandardMaterial({ color: 0x5d6670, metalness: 0.5, roughness: 0.5 }), roof = new THREE.MeshStandardMaterial({ color: 0x8a949c, metalness: 0.4, roughness: 0.5, side: THREE.DoubleSide });
    const tex = textTex(st.name + ' · AVE', '#5b2a7a', '#ffffff', 1024, 120), sm = new THREE.MeshBasicMaterial({ map: tex }), sdm = new THREE.MeshBasicMaterial({ color: 0x5b2a7a });
    for (const ds of [-75, 0, 75]) { if (!ds) continue; // (3.3.8) el del centro, bajo la marquesina
      const [x, y, z] = at(st.s + ds, 5.1, 0.55), sg = new THREE.Group(); sg.position.set(x, y, z); this.pose(st.s + ds, o); sg.rotation.y = o.h;
      for (const zz of [-1.7, 1.7]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.6, 0.08), metal); p.position.set(0, 1.3, zz); sg.add(p); }
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 4), [sm, sm, sdm, sdm, sdm, sdm]); sign.position.set(0, 2.45, 0); sg.add(sign); g.add(sg);
    }
    { // (3.3.8) marquesina de 60 m con bancos, farolas y reloj, como en las estaciones del regional
      const [x, y, z] = at(st.s, 3.75, 0.55), kg = new THREE.Group(); kg.position.set(x, y, z); this.pose(st.s, o); kg.rotation.y = o.h + (sd > 0 ? 0 : Math.PI); kg.updateMatrixWorld();
      kg.add(stationKit({ len: 2 * HALF, w: 4, cLen: 60, colliders: this.colliders, place: (a, b) => { const v = new THREE.Vector3(a, 0, b).applyMatrix4(kg.matrixWorld); return [v.x, v.z]; } })); g.add(kg);
    }
    R.group.add(g);
  }
  stationAt(p) {
    for (const [i, st] of this.stations.entries()) {
      const dx = p.x - st.px, dz = p.z - st.pz; if (dx * dx + dz * dz > 130 * 130) continue;
      const al = dx * Math.sin(st.h) + dz * Math.cos(st.h), lat = (dx * -Math.cos(st.h) + dz * Math.sin(st.h)) * st.side + 3.25;
      if (Math.abs(al) < HALF + 5 && lat > -0.5 && lat < 7 && Math.abs(p.y - st.y) < 4) return [i, al];
    }
    return null;
  }
  look(player, busy) {
    this.hint = ''; this.act = ''; this.here = null;
    if (busy || this.ride || !this.stations.length) return;
    const at = this.stationAt(player.pos); if (!at) return;
    const to = this.stations[1 - at[0]];
    if (this.outer?.reducido && !this.outer.inside(to.px, to.pz)) { this.hint = `🚄 AVE a ${to.name}: queda fuera de la versión ligera (empieza allí para ir)`; return; } // (3.3.37)
    this.here = { i: at[0], al: at[1] };
    this.hint = `🚄 AVE a ${to.name} · billete ${FARE} € · (E / 🚪) para subir`; this.act = '🚄';
  }
  use(player) {
    const h = this.here; if (!h) return false;
    if (this.wallet.money < FARE) { this.toast('🚄 Billete', `Cuesta ${FARE} € y no te llega`); this.sound?.('fail'); return true; }
    this.wallet.money -= FARE;
    const from = this.stations[h.i], to = this.stations[1 - h.i], dir = h.i === 0 ? 1 : -1;
    const tr = { dir, s: from.s + dir * 100, v: 0, target: to.s + dir * 100, mode: 'dwell', timer: 6, cars: this.rail.makeTrain() };
    this.#place(tr);
    const ci = Math.max(0, Math.min(7, Math.round((dir * (tr.s - (from.s + dir * h.al)) - 12.3) / CAR))), car = tr.cars[ci];
    if (!car.userData.inside) car.add(car.userData.inside = buildInterior());
    const zs = ROWS[(Math.random() * (ROWS.length - 2) | 0) + 1], xs = Math.random() < 0.5 ? -1.03 : 1.03;
    this.ride = { tr, car, from: h.i, to: 1 - h.i, seat: [xs, FLOOR + 0.45, zs], yaw0: car.rotation.y, t: performance.now() };
    this.camState.yaw = car.rotation.y + 0.9 * Math.sign(xs); this.camState.pitch = 0.2;
    player.mesh.visible = false; player.speed = 0;
    this.sound?.('ok'); this.toast(`🚄 AVE a ${to.name}`, `Billete: ${FARE} €. Sale en unos segundos; «Llegar ⏭» adelanta el viaje`);
    this.#panel(); return true;
  }
  #place(tr) {
    const o = {};
    tr.cars.forEach((c, i) => {
      const s = tr.s - tr.dir * (12.3 + i * CAR); this.pose(Math.max(0, Math.min(this.len, s)), o);
      c.position.set(o.x, o.y, o.z); c.rotation.set(0, 0, 0); c.rotation.y = o.h + (tr.dir < 0 ? Math.PI : 0); c.rotateX(-o.pitch * tr.dir);
    });
  }
  #panel() {
    document.getElementById('trenov')?.remove();
    const el = this.ov = document.createElement('div'); el.id = 'trenov';
    el.innerHTML = `<b></b><span class="nx"></span><div><button data-a="skip">Llegar ⏭</button><button data-a="out">🚪 Bajar</button></div>`;
    for (const b of el.querySelectorAll('button')) {
      const go = (e) => { e.stopPropagation(); e.preventDefault?.(); if (b.dataset.a === 'skip') this.skipNext(); else this.alight(); };
      b.addEventListener('click', go); b.addEventListener('touchstart', go, { passive: false });
    }
    for (const ev of ['touchstart', 'mousedown', 'pointerdown']) el.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    document.body.appendChild(el);
  }
  skipNext() {
    const tr = this.ride?.tr; if (!tr || tr.mode === 'arr') return;
    const left = (tr.target - tr.s) * tr.dir; if (left > 900) { tr.s = tr.target - tr.dir * 900; tr.v = Math.sqrt(2 * DEC * 900) * 0.98; }
    tr.mode = 'run'; this.#place(tr); this.update(0);
    this.outer?.prime(this.player.pos, this.dayNight.far);
  }
  alight(auto = false) {
    const r = this.ride; if (!r) return;
    const tr = r.tr;
    if (tr.mode === 'run') { this.toast('🚄 En marcha', 'Espera a llegar a la estación (o pulsa «Llegar ⏭»)'); return; }
    const st = this.stations[tr.mode === 'arr' ? r.to : r.from], p = this.player;
    if (tr.mode !== 'arr') this.wallet.money += FARE; // aún no había salido: se devuelve el billete
    const al = Math.max(-HALF + 5, Math.min(HALF - 5, (r.car.position.x - st.px) * Math.sin(st.h) + (r.car.position.z - st.pz) * Math.cos(st.h)));
    const n = [-Math.cos(st.h) * st.side, Math.sin(st.h) * st.side], x = st.px + Math.sin(st.h) * al + n[0] * 0.5, z = st.pz + Math.cos(st.h) * al + n[1] * 0.5;
    p.pos.set(x, this.terrain.height(x, z, st.y + 1), z); p.heading = Math.atan2(n[0], n[1]); p.mesh.visible = true; p.speed = 0;
    this.camState.yaw = p.heading + Math.PI; this.outer?.prime(p.pos, this.dayNight.far);
    for (const c of tr.cars) this.rail.group.remove(c);
    this.ride = null; this.ov?.remove(); this.ov = null;
    if (this.placeEl) this.placeEl.textContent = st.name;
    this.toast(`🚉 ${st.name}`, tr.mode === 'arr' ? `Has llegado en AVE (${(Math.abs(r.tr.target - (this.stations[r.from].s + tr.dir * 100)) / 1000).toFixed(0)} km)` : 'Te has bajado antes de salir: te devuelven el billete');
    this.onArrive?.(st);
  }
  update(dt0) {
    const r = this.ride; if (!r) return;
    const now = performance.now(), dt = typeof dt0 === 'number' ? dt0 : Math.min(0.1, (now - r.t) / 1000); r.t = now;
    const tr = r.tr;
    if (tr.mode === 'dwell') { tr.timer -= dt; if (tr.timer <= 0) { tr.mode = 'run'; this.toast('🚄 Salimos', `Próxima parada: ${this.stations[r.to].name}`); } }
    else if (tr.mode === 'run') {
      const left = (tr.target - tr.s) * tr.dir;
      tr.v = Math.min(tr.v + ACC * dt, VMAX, Math.sqrt(2 * DEC * Math.max(0, left)) + 0.3);
      tr.s += tr.dir * Math.min(tr.v * dt, Math.max(0, left));
      if (left - tr.v * dt <= 0.3) { tr.s = tr.target; tr.v = 0; tr.mode = 'arr'; tr.timer = 2.5; }
    } else if (tr.mode === 'arr') { tr.timer -= dt; if (tr.timer <= 0) { this.alight(true); return; } }
    this.#place(tr);
    const p = this.player, c = r.car; c.updateMatrixWorld(true); p.pos.set(...r.seat); c.localToWorld(p.pos); p.heading = c.rotation.y; p.mesh.visible = false; p.mesh.position.copy(p.pos);
    if (!this.ov) return;
    const to = this.stations[r.to], title = `🚄 AVE a ${to.name} · ${Math.round(tr.v * 3.6)} km/h`;
    const line = tr.mode === 'dwell' ? `En <b>${esc(this.stations[r.from].name)}</b> · sale en ${Math.ceil(tr.timer)} s` : tr.mode === 'arr' ? `Llegando a <b>${esc(to.name)}</b>` : `Próxima parada: <b>${esc(to.name)}</b> · ${(Math.abs(tr.target - tr.s) / 1000).toFixed(1).replace('.', ',')} km`;
    if (this.ov.dataset.t !== title + line) { this.ov.dataset.t = title + line; this.ov.querySelector('b').textContent = title; this.ov.querySelector('.nx').innerHTML = line; }
    this.ov.classList.toggle('stop', tr.mode !== 'run');
  }
  camera(camera, camState, terrain, fp) {
    const c = this.ride?.car; if (!c) return;
    if (c.userData.inside) c.userData.inside.visible = !!fp;
    if (fp) {
      const r = this.ride; c.updateMatrixWorld(true);
      camera.position.set(r.seat[0] * 0.98, r.seat[1] + 0.86, r.seat[2] + 0.05); c.localToWorld(camera.position);
      const Y = Math.PI + (camState.yaw - r.yaw0), P = Math.max(-0.8, Math.min(0.6, camState.pitch - 0.15)), cp = Math.cos(P);
      const d = new THREE.Vector3(-Math.sin(Y) * cp, -Math.sin(P), -Math.cos(Y) * cp).transformDirection(c.matrixWorld);
      camera.up.set(0, 1, 0); camera.lookAt(camera.position.x + d.x, camera.position.y + d.y, camera.position.z + d.z); return;
    }
    const cp = Math.cos(camState.pitch), d = 18, tx = c.position.x, ty = c.position.y + 2.6, tz = c.position.z;
    let x = tx + Math.sin(camState.yaw) * cp * d, y = ty + Math.sin(camState.pitch) * d + 1.5, z = tz + Math.cos(camState.yaw) * cp * d;
    y = Math.max(y, terrain.height(x, z) + 1.2);
    camera.position.set(x, y, z); camera.lookAt(tx, ty, tz);
  }
}

// el regional y el AVE con la misma cara para main.js
export class Trenes {
  constructor(list) { this.list = list.filter(Boolean); }
  get cur() { return this.list.find(t => t.riding); }
  get riding() { return !!this.cur; }
  get canAlight() { return !!this.cur?.canAlight; }
  get here() { return this.list.find(t => t.here)?.here || null; }
  get hint() { return this.list.map(t => t.hint).find(Boolean) || ''; }
  get act() { return this.list.map(t => t.act).find(Boolean) || ''; }
  set onArrive(f) { for (const t of this.list) t.onArrive = f; }
  look(p, busy) { for (const t of this.list) t.look(p, busy); }
  use(p) { for (const t of this.list) if (t.here && t.use(p)) return true; return false; }
  alight() { this.cur?.alight(); }
  skipNext() { this.cur?.skipNext(); }
  update(dt) { for (const t of this.list) t.update(dt); }
  camera(...a) { this.cur?.camera(...a); }
}
