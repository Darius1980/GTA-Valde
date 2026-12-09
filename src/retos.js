// Retos (1.40, pedido de Darío «más retos»):
// - Radares: cámaras de velocidad en las carreteras de la comarca. Pasa por delante más rápido que el límite del reto
//   y cobras la primera vez; cada radar guarda tu récord.
// - Botijos escondidos: 40 botijos de barro repartidos por los pueblos y el monte. Cada uno paga algo y, si los
//   encuentras todos, hay premio gordo. No salen en el mapa: brillan un poco cuando estás cerca.
import * as THREE from 'three';
import { act } from './actividad.js';

const KEY = 'valde.retos';
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const BOTIJO_PAY = 25, BOTIJO_ALL = 1000, N_BOTIJOS = 40;

function botijoMesh() {
  const pts = [[0, 0], [0.09, 0.005], [0.15, 0.06], [0.17, 0.14], [0.15, 0.22], [0.09, 0.28], [0.05, 0.31], [0.045, 0.36], [0.055, 0.37]].map(([r, y]) => new THREE.Vector2(r, y));
  const clay = new THREE.MeshStandardMaterial({ color: 0xc8743c, roughness: 0.85, emissive: 0x3a1a08, emissiveIntensity: 0.4 });
  const g = new THREE.Group(); const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), clay); body.castShadow = true; g.add(body);
  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.03, 0.16, 8), clay); spout.position.set(0.13, 0.27, 0); spout.rotation.z = -0.7; g.add(spout);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.014, 6, 12, Math.PI), clay); handle.position.set(0, 0.32, 0); g.add(handle);
  g.scale.setScalar(1.6); return g;
}
function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,230,150,0.9)'); gr.addColorStop(0.3, 'rgba(255,200,90,0.35)'); gr.addColorStop(1, 'rgba(255,200,90,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Retos {
  constructor({ scene, world, data, outer, saved, ok, toast, sound, wallet }) {
    Object.assign(this, { scene, world, toast, sound, wallet });
    this.state = { radar: {}, bot: [] };
    try { const s = saved || JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) this.state = { radar: s.radar || {}, bot: s.bot || [] }; } catch (_) {}
    const T = world.terrain, roads = outer?.data?.roads || data.roads;
    // ---- radares: en tramos rectos de las carreteras buenas, a más de 1,5 km unos de otros
    this.radars = [];
    const good = { trunk: 140, primary: 120, secondary: 110, tertiary: 100 };
    const cands = [];
    for (const r of roads) if (good[r.k] && !r.bridge) for (let i = 1; i < r.p.length - 2; i++) {
      const a = r.p[i - 1], b = r.p[i], c = r.p[i + 1], L1 = Math.hypot(b[0] - a[0], b[1] - a[1]), L2 = Math.hypot(c[0] - b[0], c[1] - b[1]); if (L1 < 25 || L2 < 25) continue;
      const cos = ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])) / (L1 * L2); if (cos < 0.995) continue;
      if (Math.max(Math.abs(b[0]), Math.abs(b[1])) > 9000) continue;
      if ((outer?.places || []).some(p => p.kind !== 'locality' && Math.hypot(p.c[0] - b[0], p.c[1] - b[1]) < 500) || Math.hypot(b[0], b[1]) < 900) continue; // en campo abierto, no en las calles de un pueblo
      cands.push({ x: b[0], z: b[1], ux: (c[0] - b[0]) / L2, uz: (c[1] - b[1]) / L2, w: r.w || 7, lim: good[r.k], k: r.k, name: r.name });
    }
    cands.sort((p, q) => q.lim - p.lim || Math.hypot(p.x, p.z) - Math.hypot(q.x, q.z));
    for (const c of cands) { if (this.radars.length >= 10) break; if (this.radars.some(o => Math.hypot(o.x - c.x, o.z - c.z) < 1500) || this.radars.filter(o => o.k === c.k).length >= 4) continue; this.radars.push(c); }
    this.radars.forEach((r, i) => { r.id = 'r' + Math.round(r.x) + '_' + Math.round(r.z); r.n = i + 1; this.#radarMesh(r); });
    // ---- botijos: dos por pueblo junto a una casa y el resto por el monte, siempre en los mismos sitios
    this.bots = [];
    const rnd = rng(4242), places = (outer?.places || []).filter(p => ['village', 'town', 'hamlet'].includes(p.kind));
    const ctr = data.plaza?.start || data.spawn || [0, 0];
    const vill = [{ c: ctr, name: 'Val de Santa María' }, ...places];
    const blds = [...data.buildings.map(b => b.p), ...(outer?.data?.groups || []).flatMap(g => (g.b || []).map(b => b.p))];
    for (const v of vill) {
      const near = blds.filter(p => Math.hypot(p[0][0] - v.c[0], p[0][1] - v.c[1]) < 250);
      for (let k = 0, got = 0; k < 30 && got < 2 && near.length; k++) {
        const p = near[rnd() * near.length | 0], i = rnd() * p.length | 0, a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length];
        let cx = 0, cz = 0; for (const q of p) { cx += q[0]; cz += q[1]; } cx /= p.length; cz /= p.length;
        const dx = b[0] - cx, dz = b[1] - cz, d = Math.hypot(dx, dz) || 1, x = b[0] + dx / d * 0.9, z = b[1] + dz / d * 0.9; void a; void c;
        if (this.bots.some(o => Math.hypot(o.x - x, o.z - z) < 60) || this.world.colliders.inside?.(x, z)) continue;
        this.bots.push({ x, z, where: v.name }); got++;
      }
    }
    for (let k = 0; k < 400 && this.bots.length < N_BOTIJOS; k++) { // en el monte: cerca de árboles o caminos, lejos de todo lo demás
      const x = (rnd() * 2 - 1) * 7000, z = (rnd() * 2 - 1) * 7000;
      if (!ok(x, z) || this.bots.some(o => Math.hypot(o.x - x, o.z - z) < 600)) continue;
      this.bots.push({ x, z, where: 'el monte' });
    }
    this.bots.forEach((b, i) => { b.id = i; });
    this.botGeo = null; this.glow = new THREE.SpriteMaterial({ map: glowTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.t = 0; this.hint = '';
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch (_) {} this.onChange?.(); }
  #radarMesh(r) {
    const T = this.world.terrain, side = r.w / 2 + 2.2, x = r.x - r.uz * side, z = r.z + r.ux * side, y = T.height(x, z);
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = Math.atan2(-r.ux, -r.uz); // mira a los coches que llegan
    const grey = new THREE.MeshStandardMaterial({ color: 0x6a6f75, roughness: 0.5, metalness: 0.5 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.2, 8), grey); pole.position.y = 1.6; g.add(pole);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.45, 0.7), new THREE.MeshStandardMaterial({ color: 0xd8d8d0, roughness: 0.5 })); box.position.set(0, 3.3, 0); box.castShadow = true; g.add(box);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.12, 12), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.1 })); lens.position.set(0, 3.3, 0.36); g.add(lens);
    this.scene.add(g); this.world.colliders?.addSegment(x - 0.1, z, x + 0.1, z, 'wall'); r.mesh = g;
  }
  get flags() { return this.radars.map(r => [r.x, r.z, 'radar', '📸 Radar de velocidad']); }
  get found() { return this.state.bot.length; }
  update(dt, driving, player) {
    this.t += dt; this.hint = '';
    const P = driving ? driving.pos : player.pos;
    // radares
    if (driving) for (const r of this.radars) {
      const dx = P.x - r.x, dz = P.z - r.z; if (Math.abs(dx) > 30 || Math.abs(dz) > 30) continue;
      const along = dx * r.ux + dz * r.uz, across = Math.abs(dx * r.uz - dz * r.ux);
      if (across > r.w / 2 + 3) continue;
      const side = along > 0 ? 1 : -1; if (r.last === undefined) { r.last = side; continue; }
      if (side !== r.last && (r.cool || 0) < this.t) { r.cool = this.t + 4; this.#flash(r, Math.round(Math.abs(driving.speed) * 3.6)); }
      r.last = side;
    } else for (const r of this.radars) r.last = undefined;
    // botijos: se crean al acercarse (a menos de 120 m) y se recogen a menos de 2,5 m
    for (const b of this.bots) {
      if (this.state.bot.includes(b.id)) { if (b.mesh) { this.scene.remove(b.mesh); b.mesh = null; } continue; }
      const d = Math.hypot(P.x - b.x, P.z - b.z);
      if (d < 120 && !b.mesh) { const m = botijoMesh(), s = new THREE.Sprite(this.glow); s.scale.setScalar(1.6); s.position.y = 0.35; m.add(s); m.position.set(b.x, this.world.terrain.height(b.x, b.z), b.z); this.scene.add(m); b.mesh = m; }
      else if (d > 160 && b.mesh) { this.scene.remove(b.mesh); b.mesh = null; }
      if (b.mesh) { b.mesh.rotation.y = this.t * 1.2; b.mesh.children[b.mesh.children.length - 1].material.opacity = 0.55 + 0.45 * Math.sin(this.t * 3 + b.id); }
      if (d < (driving ? 3.2 : 2.2)) {
        this.state.bot.push(b.id); const n = this.found;
        this.wallet.money += BOTIJO_PAY; this.sound?.('ok');
        if (n >= this.bots.length) this.wallet.money += BOTIJO_ALL;
        this.save(); // (3.2.40) después de sumar el dinero: antes se guardaba el botijo cogido sin el dinero
        act(n >= this.bots.length ? 'botijos' : 'botijo', b.where || '');
        if (n >= this.bots.length) { this.toast('🏺 ¡Todos los botijos!', `Has encontrado los ${n}: premio de ${BOTIJO_ALL} €`); }
        else this.toast(`🏺 Botijo ${n} de ${this.bots.length}`, `+${BOTIJO_PAY} € · encontrado en ${b.where}`);
      }
    }
    return this.hint;
  }
  #flash(r, kmh) {
    const st = this.state.radar[r.id] || (this.state.radar[r.id] = { best: 0, ok: false }), rec = kmh > st.best;
    if (rec) st.best = kmh;
    let msg = `Límite del reto: ${r.lim} km/h · tu récord: ${st.best} km/h`;
    if (kmh >= r.lim && !st.ok) { st.ok = true; const pay = r.lim; this.wallet.money += pay; msg = `¡Reto superado! +${pay} € · récord ${st.best} km/h`; this.sound?.('ok'); act('radar', `${kmh}|${r.n}`); }
    else if (rec && st.ok) msg = `¡Nuevo récord en este radar! · límite del reto ${r.lim} km/h`;
    this.toast(`📸 Radar ${r.n}: ${kmh} km/h`, msg); this.save();
  }
  show() {
    document.getElementById('rankbox')?.remove();
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox';
    const R = this.radars, done = R.filter(r => this.state.radar[r.id]?.ok).length;
    box.innerHTML = `<div class="rk"><div class="rkh"><b>🎯 Retos</b><button data-r="x">✕</button></div>
      <h4>📸 Radares · ${done} de ${R.length} superados</h4><p><small>Pasa por delante de cada radar más rápido que su límite (salen en el mapa como puntos grises). Pagan una vez; luego cuenta tu récord.</small></p>
      <div class="it">${R.map(r => { const s = this.state.radar[r.id]; return `<div class="ii ${s?.ok ? 'got' : ''}"><i>📸</i><div><b>Radar ${r.n}${r.name ? ' · ' + esc(r.name) : ''}</b><small>Límite del reto ${r.lim} km/h · récord ${s?.best ? s.best + ' km/h' : '—'}</small></div>${s?.ok ? '<span>✔</span>' : ''}</div>`; }).join('')}</div>
      <h4>🏺 Botijos escondidos · ${this.found} de ${this.bots.length}</h4><p><small>Hay ${this.bots.length} botijos de barro escondidos: dos en cada pueblo, junto a alguna casa, y el resto por el monte. No salen en el mapa; de cerca brillan. ${BOTIJO_PAY} € cada uno y ${BOTIJO_ALL} € si los encuentras todos.</small></p>
    </div>`;
    box.querySelector('[data-r=x]').addEventListener('click', () => box.remove());
    document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  }
}
