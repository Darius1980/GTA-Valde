// (3.1.9) Coger el regional de la vía convencional (Zamora – Puebla de Sanabria) en las estaciones del mapa: Abejera,
// Sarracín de Aliste, Cabañas de Aliste y San Pedro de las Herrerías. En el andén: E / 🚪 para subir cuando está parado
// (billete 2 €); si no hay tren, E / 🚪 para esperar al próximo. Dentro: se ve el viaje (la cámara alrededor del tren o,
// en primera persona, desde el asiento), «Siguiente parada ⏭» adelanta hasta la próxima estación y en cada parada E / 🚪 baja.
// Los trenes los mueve Rail (rail.js: regState / regNext).
const FARE = 2;
const DEST = { 1: 'Puebla de Sanabria', '-1': 'Zamora' };
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mins = (s) => s < 60 ? 'menos de 1 min' : `${Math.round(s / 60)} min`;

export class Tren {
  constructor(o) { Object.assign(this, o); this.ride = null; this.hint = ''; this.act = ''; }
  get riding() { return !!this.ride; }
  get stations() { return this.rail?.stations || []; }
  // estación cuyo andén (o la vía junto a él) pisa el jugador: [índice, a lo largo, al través desde el eje de la vía]
  stationAt(p) {
    for (const [i, st] of this.stations.entries()) {
      const dx = p.x - st.px, dz = p.z - st.pz; if (dx * dx + dz * dz > 70 * 70) continue;
      const al = dx * Math.sin(st.h) + dz * Math.cos(st.h), n = [-Math.cos(st.h), Math.sin(st.h)], lat = (dx * n[0] + dz * n[1]) * st.side + 3.25;
      if (Math.abs(al) < 56 && lat > -7 && lat < 7.5 && Math.abs(p.y - st.y) < 4) return [i, al, lat];
    }
    return null;
  }
  dirsAt(i) { const n = this.stations.length, d = []; if (i < n - 1) d.push(1); if (i > 0) d.push(-1); return d; } // al final del mapa no se sigue
  // tren parado en la estación i junto al jugador
  boardable(i, al) {
    for (const tr of this.rail.regTrains) if (tr.seg?.k === 'w' && tr.seg.st === i && Math.abs(al) < 28) return tr;
    return null;
  }
  // cada fotograma, a pie: el texto de ayuda y el icono del botón
  look(player, busy) {
    this.hint = ''; this.act = ''; this.here = null;
    if (busy || this.ride || !this.rail?.regTrains) return;
    const at = this.stationAt(player.pos); if (!at) return;
    const [i, al] = at, st = this.stations[i], tr = this.boardable(i, al); this.here = { i, al, tr };
    if (tr) {
      const ok = this.dirsAt(i).includes(tr.dir);
      this.hint = ok ? `🚆 Regional a ${DEST[tr.dir]} · billete ${FARE} € · (E / 🚪) para subir` : `🚆 Este tren no para más en esta zona: coge el del otro sentido`;
      this.act = ok ? '🚆' : '';
    } else {
      const nx = this.dirsAt(i).map(d => { const w = this.rail.regNext(i, d); return w ? `a ${DEST[d]} en ${mins(w.wait)}` : ''; }).filter(Boolean);
      this.hint = `🚉 ${st.name} · próximo tren ${nx.join(' · ')} · (E / 🚪) para esperarlo`; this.act = '⏳';
    }
  }
  // E / 🚪 en el andén: subir o esperar. Devuelve true si lo ha usado
  use(player) {
    const h = this.here; if (!h) return false;
    const st = this.stations[h.i];
    if (h.tr) {
      if (!this.dirsAt(h.i).includes(h.tr.dir)) { this.toast('🚆 Fin de trayecto', 'Este tren ya no para en la zona: espera al del otro sentido'); return true; }
      if (this.wallet.money < FARE) { this.toast('🚆 Billete', `Cuesta ${FARE} € y no te llega`); this.sound?.('fail'); return true; }
      this.wallet.money -= FARE; this.board(h.tr, h.i, player); return true;
    }
    // esperar: el próximo de cualquier sentido llega en unos segundos
    let best = null; for (const d of this.dirsAt(h.i)) { const w = this.rail.regNext(h.i, d); if (w && (!best || w.wait < best.wait)) best = w; }
    if (!best) return false;
    if (best.wait > 28) { this.rail.rt += best.wait - 25; this.toast('⏳ Esperando al tren', `El regional a ${DEST[best.dir]} está entrando en ${st.name}`); }
    else this.toast('🚆 Ya llega', `El regional a ${DEST[best.dir]} entra en la estación`);
    return true;
  }
  board(tr, i, player) {
    const st = this.stations[i];
    // al coche más cercano al jugador, en un asiento junto a la ventana
    const car = tr.cars.reduce((b, c) => c.position.distanceToSquared(player.pos) < b.position.distanceToSquared(player.pos) ? c : b, tr.cars[0]);
    this.ride = { tr, car, from: i, km0: tr.s }; this.rail.riding = tr;
    player.mesh.visible = false; player.speed = 0;
    this.camState.yaw = car.rotation.y + Math.PI / 2 * (st.side > 0 ? -1 : 1); this.camState.pitch = 0.2;
    this.sound?.('ok'); this.toast(`🚆 Regional a ${DEST[tr.dir]}`, `Billete: ${FARE} €. En cada estación puedes bajarte con ${this.touch?.() ? '🚪' : 'E'}; «Siguiente parada ⏭» adelanta el viaje`);
    this.#panel();
  }
  #panel() {
    document.getElementById('trenov')?.remove();
    const el = this.ov = document.createElement('div'); el.id = 'trenov';
    el.innerHTML = `<b></b><span class="nx"></span><div><button data-a="skip">Siguiente parada ⏭</button><button data-a="out">🚪 Bajar</button></div>`;
    for (const b of el.querySelectorAll('button')) {
      const go = (e) => { e.stopPropagation(); e.preventDefault?.(); if (b.dataset.a === 'skip') this.skipNext(); else this.alight(); };
      b.addEventListener('click', go); b.addEventListener('touchstart', go, { passive: false });
    }
    for (const ev of ['touchstart', 'mousedown', 'pointerdown']) el.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    document.body.appendChild(el);
  }
  // adelanta hasta que el tren está parado en la próxima estación
  skipNext() {
    const r = this.ride; if (!r) return;
    const s = this.rail.regState(r.tr.k), seg = this.rail.regSeg, j = seg.indexOf(s.seg);
    if (s.seg.k === 'w') { this.toast('🚆 Parado', `Estás en ${this.stations[s.seg.st].name}: bájate o espera a que arranque`); return; }
    const nx = seg.slice(j + 1).find(g => g.k === 'w'); if (!nx) return;
    const now = s.seg.t1 - s.left; this.rail.rt += nx.t0 - now + 0.3;
    this.rail.update(0, this.dayNight.hour, this.player.pos); this.update(0);
    this.outer?.prime(this.player.pos, this.dayNight.far);
  }
  alight(auto = false) {
    const r = this.ride; if (!r) return;
    const s = this.rail.regState(r.tr.k);
    if (s.seg.k !== 'w') { this.toast('🚆 En marcha', 'Espera a la próxima estación para bajarte (o pulsa «Siguiente parada ⏭»)'); return; }
    const st = this.stations[s.seg.st], p = this.player, al = Math.max(-45, Math.min(45, (r.car.position.x - st.px) * Math.sin(st.h) + (r.car.position.z - st.pz) * Math.cos(st.h)));
    const x = st.px + Math.sin(st.h) * al, z = st.pz + Math.cos(st.h) * al;
    p.pos.set(x, this.terrain.height(x, z, st.y + 1), z); p.heading = st.h + Math.PI / 2 * st.side; p.mesh.visible = true; p.speed = 0;
    this.camState.yaw = p.heading + Math.PI;
    this.ride = null; this.rail.riding = null; this.ov?.remove(); this.ov = null;
    const km = Math.abs(r.tr.s - r.km0) / 1000;
    if (this.placeEl) this.placeEl.textContent = st.name;
    this.toast(`🚉 ${st.name}`, auto ? 'Fin de trayecto en esta zona: el tren sigue fuera del mapa' : `Has bajado del tren (${km.toFixed(1).replace('.', ',')} km de viaje)`);
    this.onArrive?.(st);
  }
  // cada fotograma: con el jugador dentro, lo lleva en su asiento y pone el panel al día
  update() {
    const r = this.ride; if (!r) return;
    const p = this.player, c = r.car, s = this.rail.regState(r.tr.k);
    c.updateMatrixWorld(true); p.pos.set(0.7, 1.15, c === r.tr.cars[0] ? -3 : 3); c.localToWorld(p.pos);
    p.heading = c.rotation.y; p.mesh.visible = false; p.mesh.position.copy(p.pos);
    if (s.seg.k === 'h' || r.tr.s < 0 || r.tr.s > this.rail.regT.len) { this.ride = null; this.rail.riding = null; this.ov?.remove(); const st = this.stations[r.from]; p.pos.set(st.px, st.y, st.pz); p.mesh.visible = true; return; } // no debería pasar
    if (s.seg.k === 'w' && s.seg.last && s.left < 1.2) { this.alight(true); return; }
    if (!this.ov) return;
    const stop = s.seg.k === 'w', nx = stop ? null : this.rail.regSeg.slice(this.rail.regSeg.indexOf(s.seg)).find(g => g.k === 'w');
    const title = `🚆 Regional a ${DEST[r.tr.dir]} · ${Math.round(Math.abs(s.v) * 3.6)} km/h`;
    const line = stop ? `Parado en <b>${esc(this.stations[s.seg.st].name)}</b> · sale en ${Math.ceil(s.left)} s` : nx ? `Próxima parada: <b>${esc(this.stations[nx.st].name)}</b> · ${(Math.abs(nx.s0 - r.tr.s) / 1000).toFixed(1).replace('.', ',')} km` : '';
    if (this.ov.dataset.t !== title + line) { this.ov.dataset.t = title + line; this.ov.querySelector('b').textContent = title; this.ov.querySelector('.nx').innerHTML = line; }
    this.ov.classList.toggle('stop', stop);
  }
  // cámara en tercera persona: alrededor del coche donde vas, más lejos que andando
  camera(camera, camState, terrain, fp, eye) {
    const c = this.ride?.car; if (!c) return;
    if (fp) { // desde el asiento, mirando hacia donde mires
      const cp = Math.cos(camState.pitch), p = this.player.pos;
      camera.position.set(p.x, p.y + eye * 0.85, p.z); camera.up.set(0, 1, 0);
      camera.lookAt(p.x - Math.sin(camState.yaw) * cp, p.y + eye * 0.85 - Math.sin(camState.pitch), p.z - Math.cos(camState.yaw) * cp); return;
    }
    const cp = Math.cos(camState.pitch), d = 15, tx = c.position.x, ty = c.position.y + 2.6, tz = c.position.z;
    let x = tx + Math.sin(camState.yaw) * cp * d, y = ty + Math.sin(camState.pitch) * d + 1.5, z = tz + Math.cos(camState.yaw) * cp * d;
    y = Math.max(y, terrain.height(x, z) + 1.2);
    camera.position.set(x, y, z); camera.lookAt(tx, ty, tz);
  }
}
