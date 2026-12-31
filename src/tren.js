// (3.1.9) Coger el regional de la vía convencional (Zamora – Puebla de Sanabria) en las estaciones del mapa: Abejera,
// Sarracín de Aliste, Cabañas de Aliste y San Pedro de las Herrerías. En el andén: E / 🚪 para subir cuando está parado
// (billete 2 €); si no hay tren, E / 🚪 para esperar al próximo. Dentro: se ve el viaje (la cámara alrededor del tren o,
// en primera persona, desde el asiento), «Siguiente parada ⏭» adelanta hasta la próxima estación y en cada parada E / 🚪 baja.
// Los trenes los mueve Rail (rail.js: regStep / regNext). (3.1.11) Vía única: se cruzan en las estaciones; los que van
// hacia Zamora paran en la vía de cruce, con su propio andén al otro lado.
import * as THREE from 'three';
import { cine } from './cine.js';
import { act } from './actividad.js';
const FARE = 2;
// (3.1.14) interior del coche (en sus coordenadas: x a lo ancho, y arriba, z a lo largo): suelo, techo con luces, paredes con
// las ventanas abiertas (la carrocería por fuera no se ve desde dentro, así que se ve el paisaje), testeros y filas de asientos 2+2
export const FLOOR = 1.15; const WIN0 = 2.05, WIN1 = 3.0, ROOF = 3.5, HW = 1.36, ZE = 11.4;
const WINS = []; for (let x = 150; x < 880; x += 62) WINS.push([-12.1 + x / 1024 * 23.2, -12.1 + (x + 50) / 1024 * 23.2]); // como en la textura de fuera
export const ROWS = []; for (let z = -8.6; z <= 8.7; z += 0.95) ROWS.push(z);
let interiorGeo = null;
export function buildInterior() {
  const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o });
  if (!interiorGeo) interiorGeo = { wall: M(0xd9d6cf, { side: THREE.DoubleSide, emissive: 0x2a2926 }), floor: M(0x4b4f55), roof: M(0xe8e6e0, { side: THREE.DoubleSide, emissive: 0x77746c }), seat: M(0x2c4f86), seatB: M(0x3a3f47), lamp: new THREE.MeshBasicMaterial({ color: 0xfffbe8 }), frame: M(0x9aa0a6, { metalness: 0.4, roughness: 0.4 }) };
  const G = interiorGeo, g = new THREE.Group(), box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
  box(HW * 2, 0.05, ZE * 2, G.floor, 0, FLOOR - 0.025, 0);
  box(HW * 2, 0.05, ZE * 2, G.roof, 0, ROOF + 0.025, 0);
  box(0.25, 0.03, ZE * 1.8, G.lamp, -0.55, ROOF - 0.01, 0); box(0.25, 0.03, ZE * 1.8, G.lamp, 0.55, ROOF - 0.01, 0);
  for (const sx of [-1, 1]) {
    const x = sx * HW;
    box(0.06, WIN0 - FLOOR, ZE * 2, G.wall, x, (FLOOR + WIN0) / 2, 0);   // bajo las ventanas
    box(0.06, ROOF - WIN1, ZE * 2, G.wall, x, (WIN1 + ROOF) / 2, 0);     // sobre ellas
    let z0 = -ZE; for (const [a, b] of WINS) { if (a > z0) box(0.06, WIN1 - WIN0, a - z0, G.wall, x, (WIN0 + WIN1) / 2, (a + z0) / 2); z0 = b; }
    box(0.06, WIN1 - WIN0, ZE - z0, G.wall, x, (WIN0 + WIN1) / 2, (ZE + z0) / 2);
    box(0.09, 0.05, ZE * 2, G.frame, x - sx * 0.02, WIN0, 0); box(0.04, 0.04, ZE * 2, G.frame, x - sx * 0.35, ROOF - 0.35, 0); // marco y portaequipajes
  }
  for (const z of [-ZE, ZE]) { box(HW * 2, ROOF - FLOOR, 0.06, G.wall, 0, (FLOOR + ROOF) / 2, z); box(0.9, 2.0, 0.07, G.frame, 0, FLOOR + 1.0, z - Math.sign(z) * 0.01); }
  // asientos: cojín, respaldo y reposacabezas, mirando hacia el morro (+z)
  const n = ROWS.length * 4, cush = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.12, 0.46), G.seat, n), back = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.72, 0.1), G.seat, n), foot = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.4, 0.06), G.seatB, n);
  const m = new THREE.Matrix4(); let k = 0;
  for (const z of ROWS) for (const x of [-1.03, -0.55, 0.55, 1.03]) {
    m.makeTranslation(x, FLOOR + 0.45, z); cush.setMatrixAt(k, m); m.makeTranslation(x, FLOOR + 0.84, z - 0.25); back.setMatrixAt(k, m); m.makeTranslation(x, FLOOR + 0.2, z); foot.setMatrixAt(k, m); k++;
  }
  g.add(cush, back, foot); g.visible = false; return g;
}
const DEST = { 1: 'Puebla de Sanabria', '-1': 'Zamora' };
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mins = (s) => s < 60 ? 'menos de 1 min' : `${Math.round(s / 60)} min`;

export class Tren {
  constructor(o) { Object.assign(this, o); this.ride = null; this.hint = ''; this.act = ''; }
  get riding() { return !!this.ride; }
  get canAlight() { const m = this.ride?.tr.mode; return m === 'dwell' || m === 'ready'; } // (3.3.8) el botón 🚪 solo con el tren parado
  get stations() { return this.rail?.stations || []; }
  // estación cuyo andén (o la vía junto a él) pisa el jugador: [índice, a lo largo, al través desde el eje de la vía]
  stationAt(p) {
    for (const [i, st] of this.stations.entries()) {
      const dx = p.x - st.px, dz = p.z - st.pz; if (dx * dx + dz * dz > 70 * 70) continue;
      const al = dx * Math.sin(st.h) + dz * Math.cos(st.h), n = [-Math.cos(st.h), Math.sin(st.h)], lat = (dx * n[0] + dz * n[1]) * st.side + 3.25;
      if (Math.abs(al) < 56 && lat > -11.5 && lat < 7.5 && Math.abs(p.y - st.y) < 4) return [i, al, lat];
    }
    return null;
  }
  dirsAt(i) { const n = this.stations.length, d = []; if (i < n - 1) d.push(1); if (i > 0) d.push(-1); return d; } // al final del mapa no se sigue
  // tren parado en la estación i junto al jugador
  boardable(i, al, lat) {
    let best = null, bd = 5.5;
    for (const tr of this.rail.regTrains) if (this.rail.regAt(tr, i) && Math.abs(al) < 28) { const d = Math.abs(lat - (tr.dir > 0 ? 0 : -4.3)); if (d < bd) { bd = d; best = tr; } }
    return best;
  }
  // cada fotograma, a pie: el texto de ayuda y el icono del botón
  look(player, busy) {
    this.hint = ''; this.act = ''; this.here = null;
    if (busy || this.ride || !this.rail?.regTrains) return;
    const at = this.stationAt(player.pos); if (!at) return;
    const [i, al, lat] = at, st = this.stations[i], tr = this.boardable(i, al, lat); this.here = { i, al, tr };
    if (tr) {
      const ok = this.dirsAt(i).includes(tr.dir);
      this.hint = ok ? `🚆 Regional a ${DEST[tr.dir]} · billete ${FARE} € · (E / 🚪) para subir` : `🚆 Este tren no para más en esta zona: coge el del otro sentido`;
      this.act = ok ? '🚆' : '';
    } else if (this.rail.regTrains.some(q => this.rail.regAt(q, i) && Math.abs(al) < 40 && this.dirsAt(i).includes(q.dir))) {
      const q = this.rail.regTrains.find(q => this.rail.regAt(q, i) && this.dirsAt(i).includes(q.dir));
      this.hint = `🚆 El regional a ${DEST[q.dir]} está parado en el ${q.dir > 0 ? 'andén de la estación' : 'andén de enfrente'}: ponte a su lado para subir`;
    } else {
      const nx = this.dirsAt(i).map(d => { const w = this.rail.regNext(i, d); return w ? `a ${DEST[d]} (${d > 0 ? 'andén de la estación' : 'andén de enfrente'}) en ${mins(w.wait)}` : ''; }).filter(Boolean);
      this.hint = `🚉 ${st.name} · próximo tren ${nx.join(' · ')} · (E / 🚪) ver el horario`; this.act = '⏳';
    }
  }
  // E / 🚪 en el andén: subir o esperar. Devuelve true si lo ha usado
  use(player) {
    const h = this.here; if (!h) return false;
    const st = this.stations[h.i];
    if (h.tr) {
      if (!this.dirsAt(h.i).includes(h.tr.dir)) { this.toast('🚆 Fin de trayecto', 'Este tren ya no para en la zona: espera al del otro sentido'); return true; }
      if (this.wallet.money < FARE) { this.toast('🚆 Billete', `Cuesta ${FARE} € y no te llega`); this.sound?.('fail'); return true; }
      this.wallet.money -= FARE; this.board(h.tr, h.i, player); act('tren', DEST[h.tr.dir] || ''); return true;
    }
    // (3.3.38) los trenes son los mismos para todos y van con horario: no se puede adelantar el tiempo para esperar
    let best = null; for (const d of this.dirsAt(h.i)) { const w = this.rail.regNext(h.i, d); if (w && (!best || w.wait < best.wait)) best = w; }
    if (!best) return false;
    this.toast('🕐 Horario del regional', `El próximo, a ${DEST[best.dir]}, entra en ${st.name} en ${mins(best.wait)}. Sale uno cada ${Math.round(this.rail.regH.H / 60)} minutos en cada sentido, a la misma hora para todos los jugadores`);
    return true;
  }
  board(tr, i, player) {
    const st = this.stations[i];
    // al coche más cercano al jugador, en un asiento junto a la ventana
    const car = tr.cars.reduce((b, c) => c.position.distanceToSquared(player.pos) < b.position.distanceToSquared(player.pos) ? c : b, tr.cars[0]);
    if (!car.userData.inside) car.add(car.userData.inside = buildInterior());
    const zs = ROWS[(Math.random() * (ROWS.length - 2) | 0) + 1], xs = Math.random() < 0.5 ? -1.03 : 1.03; // un asiento de ventanilla libre
    this.ride = { tr, car, from: i, km0: tr.s, seat: [xs, FLOOR + 0.45, zs], yaw0: car.rotation.y }; this.rail.riding = tr;
    this.camState.yaw = car.rotation.y + 0.9 * Math.sign(xs); this.camState.pitch = 0.2; // mirando por la ventanilla, algo hacia delante
    player.mesh.visible = false; player.speed = 0;
    this.sound?.('ok'); this.toast(`🚆 Regional a ${DEST[tr.dir]}`, `Billete: ${FARE} €. En cada estación puedes bajarte con ${this.touch?.() ? '🚪' : 'E'}; «Siguiente parada ⏭» te deja ya en la próxima`);
    this.#panel();
  }
  #panel() {
    document.getElementById('trenov')?.remove();
    const el = this.ov = document.createElement('div'); el.id = 'trenov';
    el.innerHTML = `<b></b><span class="nx"></span><div><button data-a="cine" title="Vista de cine">🎬</button><button data-a="skip">Siguiente parada ⏭</button><button data-a="out">🚪 Bajar</button></div>`;
    for (const b of el.querySelectorAll('button')) {
      const go = (e) => { e.stopPropagation(); e.preventDefault?.(); if (b.dataset.a === 'cine') { const on = cine.toggle(); b.classList.toggle('off', !on); this.toast('🎬 Vista de cine', on ? 'La cámara va haciendo planos alrededor del tren (si la mueves tú, se para un rato)' : 'Apagada: la cámara normal'); } else if (b.dataset.a === 'skip') this.skipNext(); else this.alight(); };
      b.addEventListener('click', go); b.addEventListener('touchstart', go, { passive: false });
    }
    for (const ev of ['touchstart', 'mousedown', 'pointerdown']) el.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    el.querySelector('[data-a=cine]').classList.toggle('off', !cine.on); cine.reset();
    document.body.appendChild(el);
  }
  // (3.3.38) el tren es de todos y no se puede adelantar: «Siguiente parada ⏭» te deja ya en el andén de la próxima
  // estación (el tren sigue su horario y llega allí cuando le toca)
  skipNext() {
    const r = this.ride; if (!r) return;
    const tr = r.tr;
    if (tr.mode !== 'run') { this.toast('🚆 Parado', `Estás en ${this.stations[tr.node - 1]?.name || 'la estación'}: bájate o espera a que arranque`); return; }
    const i = tr.target - 1, st = this.stations[i]; if (!st) return;
    if (this.outer?.reducido && !this.outer.inside(st.px, st.pz)) { this.toast('🚆 Versión ligera', `${st.name} queda fuera: bájate en la próxima que esté dentro`); return; }
    this.alight(false, { i, dir: tr.dir });
  }
  alight(auto = false, jump = null) {
    const r = this.ride; if (!r) return;
    const tr = r.tr, stopped = tr.mode === 'dwell' || tr.mode === 'ready';
    if (!stopped && !jump) { this.toast('🚆 En marcha', 'Espera a la próxima estación para bajarte (o pulsa «Siguiente parada ⏭»)'); return; }
    const st = this.stations[jump ? jump.i : tr.node - 1], dir = jump ? jump.dir : tr.dir, p = this.player, al = jump ? 0 : Math.max(-45, Math.min(45, (r.car.position.x - st.px) * Math.sin(st.h) + (r.car.position.z - st.pz) * Math.cos(st.h)));
    const off = dir > 0 ? 0 : -(4.3 + 6.5) * st.side, x = st.px + Math.sin(st.h) * al - Math.cos(st.h) * off, z = st.pz + Math.cos(st.h) * al + Math.sin(st.h) * off; // al andén de su vía
    p.pos.set(x, this.terrain.height(x, z, st.y + 1), z); p.heading = st.h + Math.PI / 2 * st.side; p.mesh.visible = true; p.speed = 0;
    this.camState.yaw = p.heading + Math.PI;
    if (r.car.userData.inside) r.car.userData.inside.visible = false;
    this.ride = null; this.rail.riding = null; this.ov?.remove(); this.ov = null;
    const km = Math.abs((jump ? st.s : r.tr.s) - r.km0) / 1000;
    if (this.placeEl) this.placeEl.textContent = st.name;
    this.toast(`🚉 ${st.name}`, auto ? 'Fin de trayecto en esta zona: el tren sigue fuera del mapa' : jump ? `Viaje adelantado (${km.toFixed(1).replace('.', ',')} km): el tren sigue su horario para los demás` : `Has bajado del tren (${km.toFixed(1).replace('.', ',')} km de viaje)`);
    this.onArrive?.(st);
  }
  // cada fotograma: con el jugador dentro, lo lleva en su asiento y pone el panel al día
  update() {
    const r = this.ride; if (!r) return;
    const p = this.player, c = r.car, tr = r.tr, nS = this.stations.length;
    c.updateMatrixWorld(true); p.pos.set(...r.seat); c.localToWorld(p.pos);
    p.heading = c.rotation.y; p.mesh.visible = false; p.mesh.position.copy(p.pos);
    if (tr.gone || tr.s < 0 || tr.s > this.rail.regT.len) { const i = Math.max(0, Math.min(nS - 1, tr.dir > 0 ? tr.node - 1 : tr.node - 1)); this.alight(true, { i: Math.max(0, Math.min(nS - 1, i)), dir: tr.dir }); return; } // (3.3.38) con la pestaña oculta el tren pudo acabar su viaje
    const stop = tr.mode === 'dwell' || tr.mode === 'ready', lastSt = tr.dir > 0 ? tr.node === nS : tr.node === 1;
    // (3.3.37) en la versión ligera el viaje acaba en la última estación dentro del círculo del pueblo de salida
    const nxSt = this.stations[tr.node - 1 + tr.dir], outNext = stop && this.outer?.reducido && nxSt && !this.outer.inside(nxSt.px, nxSt.pz);
    if (stop && (lastSt || outNext) && (tr.mode === 'ready' || tr.timer < 1.2)) { this.alight(true); return; }
    if (!this.ov) return;
    const nx = stop ? null : this.stations[tr.target - 1];
    const title = `🚆 Regional a ${DEST[tr.dir]} · ${Math.round(Math.abs(tr.v) * 3.6)} km/h`;
    const here = stop ? esc(this.stations[tr.node - 1]?.name || '') : '';
    const line = tr.mode === 'dwell' ? `Parado en <b>${here}</b> · sale en ${Math.ceil(tr.timer)} s` : tr.mode === 'ready' ? `Parado en <b>${here}</b> · esperando el cruce con el de sentido contrario · sale en ${Math.ceil(tr.timer)} s` : nx ? `${tr.cruce > 0 ? `Parado en un apartadero · esperando el cruce con el de sentido contrario · sale en ${Math.ceil(tr.cruce)} s · ` : ''}Próxima parada: <b>${esc(nx.name)}</b> · ${(Math.abs(nx.s - tr.s) / 1000).toFixed(1).replace('.', ',')} km` : '';
    if (this.ov.dataset.t !== title + line) { this.ov.dataset.t = title + line; this.ov.querySelector('b').textContent = title; this.ov.querySelector('.nx').innerHTML = line; }
    this.ov.classList.toggle('stop', stop);
  }
  // cámara en tercera persona: alrededor del coche donde vas, más lejos que andando
  camera(camera, camState, terrain, fp, eye) {
    const c = this.ride?.car; if (!c) return;
    if (c.userData.inside) c.userData.inside.visible = !!fp;
    if (fp) { // sentado: los ojos a 1,2 m del asiento; la mirada gira con el vagón (como quien va sentado)
      const r = this.ride; c.updateMatrixWorld(true);
      camera.position.set(r.seat[0] * 0.98, r.seat[1] + 0.86, r.seat[2] + 0.05); c.localToWorld(camera.position);
      const Y = Math.PI + (camState.yaw - r.yaw0), P = Math.max(-0.8, Math.min(0.6, camState.pitch - 0.15)), cp = Math.cos(P);
      const d = new THREE.Vector3(-Math.sin(Y) * cp, -Math.sin(P), -Math.cos(Y) * cp).transformDirection(c.matrixWorld);
      camera.up.set(0, 1, 0); camera.lookAt(camera.position.x + d.x, camera.position.y + d.y, camera.position.z + d.z); return;
    }
    if (cine.apply(camera, camState, terrain, this.ride.tr.cars, Math.abs(this.ride.tr.v || 0))) return; // (3.3.38) vista de cine
    const cp = Math.cos(camState.pitch), d = 15, tx = c.position.x, ty = c.position.y + 2.6, tz = c.position.z;
    let x = tx + Math.sin(camState.yaw) * cp * d, y = ty + Math.sin(camState.pitch) * d + 1.5, z = tz + Math.cos(camState.yaw) * cp * d;
    y = Math.max(y, terrain.height(x, z) + 1.2);
    camera.position.set(x, y, z); camera.lookAt(tx, ty, tz);
  }
}
