// Viaje en taxi a otro pueblo (menú de pausa → «Desplazarme a otro pueblo»). Se cobra como una carrera de taxi
// (3,50 € de bajada de bandera + 2,20 €/km por carretera). Animación: llega el taxi, el jugador se sube, el taxi
// arranca, un mapa con la ruta y el taxímetro mientras se viaja, y al llegar se baja y el taxi se va.
// «Saltar viaje» lleva directamente al final.
import { reflejar } from './reflejos.js';
import * as THREE from 'three';
import { act } from './actividad.js';
import { makeCar, textTex } from './models.js';
import { makeHeli } from './heli.js';

export const tripFare = (m) => Math.round((3.5 + 2.2 * m / 1000) * 10) / 10;
// (3.1.19, Darío) rescate del 112 cuando te quedas tirado lejos de todo: 40 € + 3 €/km en línea recta; si no te llega, pagas lo que tengas
export const rescueFare = (m) => Math.round(40 + 3 * m / 1000);
const H = { arrive: 5, board: 6.6, up: 9.4, ride: 16, land: 20, drop: 21, end: 26 }; // el helicóptero de rescate
const T = { arrive: 2.6, board: 3.4, leave: 5.4, ride: 12.4, drop: 13.4, end: 17 }; // segundos desde que se pide el taxi
const ease = (x) => x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x);
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Trip {
  constructor(o) { Object.assign(this, o); this.t = -1; this.lock = false; }
  get money() { return this.wallet.money; }
  // lista de pueblos con el precio del viaje desde donde estás
  choose() {
    const p = this.player.pos, here = this.region.villageAt(p.x, p.z, 650);
    const list = this.region.toVillages([p.x, p.z]).filter(([v]) => v !== here).sort((a, b) => a[2] - b[2]);
    document.getElementById('rankbox')?.remove();
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox';
    const m = this.money;
    box.innerHTML = `<div class="rk"><div class="rkh"><b>🚕 Taxi</b><button data-r="x">✕</button></div>
      ${list.length ? `<p>¿A qué pueblo vas? Se paga como una carrera de taxi: 3,50 € más 2,20 € por kilómetro. Tienes <b>${m} €</b>.</p>` : '<p><b>Aquí no llega el taxi:</b> no hay ninguna carretera cerca. Llama al 112 y te recoge el helicóptero de rescate.</p>'}
      <p><button data-r="sos" class="sos">🚁 Llamar al 112: rescate en helicóptero</button></p>
      <div class="it" style="overflow-y:auto">${list.map(([v, , L], i) => { const f = tripFare(L);
        return `<div class="ii"><i>${v.main ? '⛪' : v.big ? '🏘️' : '🏠'}</i><div><b>${esc(v.name)}</b><small>${(L / 1000).toFixed(1).replace('.', ',')} km por carretera</small></div><button data-go="${i}" ${m < f ? 'disabled' : ''}>${String(f).replace('.', ',')} €</button></div>`; }).join('') || '<p>No hay pueblos a los que ir desde aquí.</p>'}</div></div>`;
    box.querySelector('[data-r=x]').addEventListener('click', () => box.remove());
    for (const b of box.querySelectorAll('[data-go]')) b.addEventListener('click', () => { const [v, pts, L] = list[+b.dataset.go]; box.remove(); this.start(v, pts, L); });
    box.querySelector('[data-r=sos]').addEventListener('click', () => { box.remove(); this.rescue(); });
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    document.body.appendChild(box);
  }
  // (3.1.19) 112: el helicóptero de rescate te recoge donde estés y te deja en el pueblo que elijas
  rescue() {
    const p = this.player.pos, here = this.region.villageAt(p.x, p.z, 650), m = this.money;
    const list = this.region.villages.filter(v => v !== here).map(v => [v, Math.hypot(v.c[0] - p.x, v.c[1] - p.z)]).sort((a, b) => a[1] - b[1]).slice(0, 40);
    document.getElementById('rankbox')?.remove();
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox';
    box.innerHTML = `<div class="rk"><div class="rkh"><b>🚁 112 · Rescate</b><button data-r="x">✕</button></div>
      <p>El helicóptero de rescate viene a por ti y te deja en el pueblo que digas. Cuesta 40 € más 3 € por kilómetro; si no te llega, pagas lo que tengas. Tienes <b>${m} €</b>.</p>
      <div class="it" style="overflow-y:auto">${list.map(([v, L], i) => { const f = rescueFare(L);
        return `<div class="ii"><i>${v.main ? '⛪' : v.big ? '🏘️' : '🏠'}</i><div><b>${esc(v.name)}</b><small>${(L / 1000).toFixed(1).replace('.', ',')} km en línea recta</small></div><button data-go="${i}">${f} €${m < f ? ' (pagas ' + Math.max(0, Math.floor(m)) + ' €)' : ''}</button></div>`; }).join('')}</div></div>`;
    box.querySelector('[data-r=x]').addEventListener('click', () => box.remove());
    for (const b of box.querySelectorAll('[data-go]')) b.addEventListener('click', () => { const [v, L] = list[+b.dataset.go]; box.remove(); this.startHeli(v, L); });
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    document.body.appendChild(box);
  }
  #heli() {
    if (this.heliM) return this.heliM;
    const g = reflejar(makeHeli()); g.traverse(o => { if (o.isMesh && o.material?.color?.getHex() === 0x1d4f91) o.material.color.setHex(0xd42a2a); }); // rojo de salvamento
    g.scale.setScalar(0.95); return (this.heliM = g);
  }
  #putH(x, y, z, h, pitch = 0) { const g = this.heliM; g.position.set(x, y, z); g.rotation.order = 'YXZ'; g.rotation.set(pitch, h, 0); }
  startHeli(v, L) {
    const fare = Math.min(rescueFare(L), Math.max(0, Math.floor(this.money))); this.wallet.money -= fare;
    const p = this.player.pos, T = this.terrain, n = this.region.villages.includes(v) ? v.node : -1;
    const D = n >= 0 ? [this.region.X[n], this.region.Z[n]] : v.c.slice();
    // se posa a 9 m de ti, hacia donde mira la cámara, y llega desde el pueblo de destino
    const cy = this.camState.yaw, lx = p.x - Math.sin(cy) * 9, lz = p.z - Math.cos(cy) * 9, dx = D[0] - p.x, dz = D[1] - p.z, l = Math.hypot(dx, dz) || 1, u = [dx / l, dz / l];
    const hIn = Math.atan2(-u[0], -u[1]), hOut = Math.atan2(u[0], u[1]);
    this.job = { kind: 'heli', v, L, fare, Lp: [lx, lz], u, hIn, hOut, D, moved: false, pts: [[p.x, p.z], D] };
    this.scene.add(this.#heli()); this.#putH(lx + u[0] * 300, T.height(lx, lz) + 120, lz + u[1] * 300, hIn);
    this.t = 0; this.lock = true; this.sound?.('ok'); this.toast('🚁 112', `El helicóptero de rescate está en camino${fare ? ' · ' + fare + ' €' : ''}`);
    this.#overlay(); this.ov.querySelector('.tb > b').textContent = '🚁 Rescate a ' + v.name;
  }
  #spin(dt, on = 1) { const u = this.heliM.userData; u.rotor.rotation.y += 38 * on * dt; u.tail.rotation.x += 190 * on * dt; u.rotor.visible = on < 0.6; u.disc.material.opacity = on > 0.3 ? 0.22 : 0; u.tail.visible = on < 0.5; u.tdisc.material.opacity = on > 0.3 ? 0.25 : 0; u.beacon.visible = (this.t % 1) < 0.15; }
  #heliStep(dt) {
    const j = this.job, t = this.t, pl = this.player, T = this.terrain, ov = this.ov, [lx, lz] = j.Lp, gy = T.height(lx, lz);
    if (t < H.arrive) { const k = ease(t / H.arrive), x = lx + j.u[0] * 300 * (1 - k), z = lz + j.u[1] * 300 * (1 - k); this.#putH(x, gy + 120 * (1 - k) * (1 - k) + 0.05, z, j.hIn, 0.18 * (1 - k)); this.#spin(dt); }
    else if (t < H.board) { // corre hasta él y se sube
      this.#spin(dt); const k = (t - H.arrive) / (H.board - H.arrive);
      if (k < 0.75) { pl.heading = Math.atan2(lx - pl.pos.x, lz - pl.pos.z); pl.pos.x += (lx - pl.pos.x) * Math.min(1, dt * 2.2); pl.pos.z += (lz - pl.pos.z) * Math.min(1, dt * 2.2); pl.pos.y = T.height(pl.pos.x, pl.pos.z); }
      else { this.hidden = true; pl.mesh.visible = false; }
    } else if (t < H.up) { // despega
      this.#spin(dt); const k = (t - H.board) / (H.up - H.board), y = gy + 60 * k * k, f = 40 * k * k * k, x = lx + j.u[0] * f, z = lz + j.u[1] * f;
      this.heliM.rotation.y += (j.hOut - this.heliM.rotation.y) * Math.min(1, dt * 1.5); this.#putH(x, y, z, this.heliM.rotation.y, -0.15 * k);
      pl.pos.set(x, y, z); ov.style.opacity = ease((k - 0.5) / 0.5);
    } else if (t < H.ride) { this.#arriveH(); ov.style.opacity = 1; this.#drawMap(ease((t - H.up) / (H.ride - H.up))); this.#spin(dt); }
    else if (t < H.land) { // baja en el pueblo
      this.#arriveH(); this.#drawMap(1); this.#spin(dt); const k = ease((t - H.ride) / (H.land - H.ride)), [x, z] = j.D, y = T.height(x, z) + 70 * (1 - k) + 0.05;
      this.#putH(x - j.u[0] * 40 * (1 - k), y, z - j.u[1] * 40 * (1 - k), j.hOut, -0.12 * (1 - k)); pl.pos.set(x, y, z); ov.style.opacity = 1 - ease(Math.min(1, (t - H.ride) * 1.5));
    } else if (t < H.drop) { this.#spin(dt, 0.6); if (this.hidden) { const [x, z] = j.P; this.hidden = false; pl.mesh.visible = true; pl.pos.set(x, T.height(x, z), z); pl.heading = j.hOut + Math.PI / 2; this.placeEl.textContent = j.v.name; } }
    else { // se va
      if (this.lock) { this.lock = false; ov.remove(); pl.mesh.visible = true; this.toast(`🚁 ${j.v.name}`, `Rescate terminado${j.fare ? `: ${j.fare} €` : ' (no tenías dinero: gratis)'}`); this.onArrive?.(j.v); }
      this.#spin(dt); const k = (t - H.drop) / (H.end - H.drop), [x, z] = j.D; this.#putH(x + j.u[0] * 200 * k * k, T.height(x, z) + 90 * k, z + j.u[1] * 200 * k * k, j.hOut, -0.2);
      if (t >= H.end) { this.scene.remove(this.heliM); this.t = -1; }
    }
  }
  #arriveH() { // durante el vuelo el jugador pasa al pueblo de destino
    const j = this.job; if (j.moved) return; j.moved = true;
    const [x, z] = j.D, sx = Math.cos(j.hOut) * 5, sz = -Math.sin(j.hOut) * 5; j.P = [x + sx, z + sz];
    this.player.pos.set(x, this.terrain.height(x, z) + 70, z); this.outer?.prime(this.player.pos, this.dayNight.far);
    this.#putH(x - this.job.u[0] * 40, this.terrain.height(x, z) + 70, z - this.job.u[1] * 40, j.hOut);
    this.camState.yaw = j.hOut + Math.PI; const cy = this.camState.yaw; this.camera?.position.set(x + Math.sin(cy) * 8, this.player.pos.y + 3, z + Math.cos(cy) * 8);
  }
  #taxi() {
    if (this.taxi) return this.taxi;
    const g = reflejar(makeCar(0xf4f4f0, 'sedan')), sign = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.2, 0.32), [0, 0, 0, 0, 0, 0].map((_, i) => i === 0 || i === 1 || i === 4 || i === 5 ? new THREE.MeshBasicMaterial({ map: textTex('TAXI', '#f5c542', '#111', 256, 90) }) : new THREE.MeshBasicMaterial({ color: 0xf5c542 })));
    sign.position.set(0, 1.6, -0.6); g.add(sign);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0x30ff50 })); lamp.position.set(0, 1.74, -0.6); g.add(lamp);
    g.scale.setScalar(this.scale || 1); return (this.taxi = g);
  }
  // coloca el taxi en p (x, z) mirando a h
  #put(x, z, h) { const g = this.taxi; g.position.set(x, this.terrain.height(x, z), z); g.rotation.y = h; } // el coche mira a +z (antes iba girado 90° y parecía que iba de lado)
  start(v, pts, L) {
    const fare = tripFare(L); if (this.money < fare) { this.toast('🚕 Taxi', 'No te llega el dinero'); return; }
    this.wallet.money -= fare;
    const p = this.player.pos, a = pts[Math.min(pts.length - 1, 3)], dx = a[0] - p.x, dz = a[1] - p.z, l = Math.hypot(dx, dz) || 1;
    const u = [dx / l, dz / l], side = [u[1], -u[0]], S = [p.x + side[0] * 2.4, p.z + side[1] * 2.4], h = Math.atan2(u[0], u[1]);
    const e = pts[pts.length - 1], f = pts[Math.max(0, pts.length - 4)], ex = e[0] - f[0], ez = e[1] - f[1], el = Math.hypot(ex, ez) || 1, u2 = [ex / el, ez / el], s2 = [u2[1], -u2[0]];
    this.job = { kind: 'taxi', v, pts, L, fare, u, side, S, h, D: e, u2, s2, h2: Math.atan2(u2[0], u2[1]), moved: false };
    this.scene.add(this.#taxi()); this.#put(S[0] - u[0] * 40, S[1] - u[1] * 40, h);
    this.camState.yaw = h + Math.PI * 0.75; this.player.heading = Math.atan2(side[0], side[1]);
    this.t = 0; this.lock = true; this.sound?.('ok');
    this.#overlay();
  }
  #overlay() {
    const el = this.ov = document.createElement('div'); el.id = 'tripov';
    el.innerHTML = `<div class="tb"><b>🚕 Taxi a ${esc(this.job.v.name)}</b><canvas width="360" height="360"></canvas><div class="tm"><span class="km"></span><span class="fare"></span></div><button>Saltar viaje ⏭</button></div>`;
    el.querySelector('button').addEventListener('click', e => { e.stopPropagation(); this.skip(); });
    el.querySelector('button').addEventListener('touchstart', e => { e.stopPropagation(); e.preventDefault(); this.skip(); }, { passive: false });
    document.body.appendChild(el);
  }
  skip() { if (this.job?.kind === 'heli') { if (this.t >= 0 && this.t < H.ride) { this.#arriveH(); this.t = H.ride; } return; } if (this.t >= 0 && this.t < T.ride) { this.#arrive(); this.t = T.ride; } }
  // al empezar el viaje (o al saltarlo) el jugador pasa al pueblo de destino, ya montado en el taxi
  #arrive() {
    const j = this.job; if (j.moved) return; j.moved = true;
    const [x, z] = j.D, px = x + j.s2[0] * 2.4, pz = z + j.s2[1] * 2.4;
    this.player.pos.set(x, this.terrain.height(x, z), z); this.outer?.prime(this.player.pos, this.dayNight.far);
    this.#put(x, z, j.h2); j.P = [px, pz];
    this.camState.yaw = j.h2 + Math.PI * 1.25; this.player.heading = Math.atan2(j.s2[0], j.s2[1]);
    const cy = this.camState.yaw; this.camera?.position.set(x + Math.sin(cy) * 6, this.player.pos.y + 3, z + Math.cos(cy) * 6); // la cámara salta con él
  }
  #drawMap(k) {
    const c = this.ov.querySelector('canvas'), g = c.getContext('2d'), P = this.job.pts, W = c.width;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (const [x, z] of P) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const s = (W - 60) / Math.max(x1 - x0, z1 - z0, 200), ox = W / 2 - (x0 + x1) / 2 * s, oz = W / 2 - (z0 + z1) / 2 * s, X = (x) => ox + x * s, Z = (z) => oz + z * s;
    g.clearRect(0, 0, W, W); g.fillStyle = '#1b2a1c'; g.beginPath(); g.roundRect?.(0, 0, W, W, 14) ?? g.rect(0, 0, W, W); g.fill();
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = '#ffffff40'; g.lineWidth = 7; g.beginPath(); P.forEach(([x, z], i) => i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))); g.stroke();
    // lo recorrido, y el taxi
    const want = k * this.job.L; let acc = 0, tx = P[0][0], tz = P[0][1];
    g.strokeStyle = '#f5c542'; g.lineWidth = 7; g.beginPath(); g.moveTo(X(P[0][0]), Z(P[0][1]));
    for (let i = 1; i < P.length; i++) { const d = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (acc + d >= want) { const f = (want - acc) / (d || 1); tx = P[i - 1][0] + (P[i][0] - P[i - 1][0]) * f; tz = P[i - 1][1] + (P[i][1] - P[i - 1][1]) * f; g.lineTo(X(tx), Z(tz)); break; } acc += d; tx = P[i][0]; tz = P[i][1]; g.lineTo(X(tx), Z(tz)); }
    g.stroke();
    const end = P[P.length - 1]; g.fillStyle = '#e84a5f'; g.beginPath(); g.arc(X(end[0]), Z(end[1]), 8, 0, 7); g.fill();
    g.font = '26px Valde, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(this.job.kind === 'heli' ? '🚁' : '🚕', X(tx), Z(tz));
    this.ov.querySelector('.km').textContent = `${(k * this.job.L / 1000).toFixed(1).replace('.', ',')} km`;
    this.ov.querySelector('.fare').textContent = this.job.kind === 'heli' ? `🧾 ${this.job.fare} €` : `🧾 ${(k < 1 ? 3.5 + (this.job.fare - 3.5) * k : this.job.fare).toFixed(2).replace('.', ',')} €`;
  }
  // devuelve true mientras el jugador no controla nada (va en el taxi)
  update(dt) {
    if (this.t < 0) return false;
    const j = this.job, t = (this.t += dt), pl = this.player, ov = this.ov;
    if (j.kind === 'heli') { this.#heliStep(dt); if (this.lock) { pl.mesh.position.copy(pl.pos); pl.mesh.rotation.y = pl.heading; } return this.lock; }
    if (t < T.arrive) { const k = ease(t / T.arrive); this.#put(j.S[0] - j.u[0] * 40 * (1 - k), j.S[1] - j.u[1] * 40 * (1 - k), j.h); }
    else if (t < T.board) { // se acerca y se sube
      const k = (t - T.arrive) / (T.board - T.arrive);
      if (k < 0.7) { pl.pos.x += (j.S[0] - j.side[0] * 1.7 - pl.pos.x) * Math.min(1, dt * 4); pl.pos.z += (j.S[1] - j.side[1] * 1.7 - pl.pos.z) * Math.min(1, dt * 4); pl.pos.y = this.terrain.height(pl.pos.x, pl.pos.z); }
      else { this.hidden = true; pl.mesh.visible = false; }
    } else if (t < T.leave) { // arranca
      const k = (t - T.board) / (T.leave - T.board), d = 30 * k * k;
      this.#put(j.S[0] + j.u[0] * d, j.S[1] + j.u[1] * d, j.h); pl.pos.set(this.taxi.position.x, this.taxi.position.y, this.taxi.position.z);
      ov.style.opacity = ease((k - 0.4) / 0.6);
    } else if (t < T.ride) { this.#arrive(); ov.style.opacity = 1; this.#drawMap(ease((t - T.leave) / (T.ride - T.leave))); }
    else if (t < T.drop) { // llega: se baja al lado del taxi
      this.#arrive(); this.#drawMap(1); const k = (t - T.ride) / (T.drop - T.ride); ov.style.opacity = 1 - ease(k * 1.5);
      if (k > 0.5 && this.hidden) { this.hidden = false; pl.mesh.visible = true; pl.pos.set(j.P[0], this.terrain.height(j.P[0], j.P[1]), j.P[1]); this.placeEl.textContent = j.v.name; }
    } else { // el taxi se va
      if (this.lock) { this.lock = this.hidden = false; ov.remove(); pl.mesh.visible = true; act('taxi', j.v.name); this.toast(`🚕 ${j.v.name}`, `Has llegado. La carrera: ${String(j.fare).replace('.', ',')} €`); this.onArrive?.(j.v); }
      const k = (t - T.drop) / (T.end - T.drop), d = 60 * k * k;
      this.#put(j.D[0] + j.u2[0] * d, j.D[1] + j.u2[1] * d, j.h2);
      if (t >= T.end) { this.scene.remove(this.taxi); this.t = -1; }
    }
    if (this.lock) { pl.mesh.position.copy(pl.pos); pl.mesh.rotation.y = pl.heading; }
    return this.lock;
  }
}
