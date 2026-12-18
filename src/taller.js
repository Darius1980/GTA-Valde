// Taller de Otero de Bodas (pedido de Darío, 1.39): entras con el coche y te lo reparan, le suben la potencia
// (tres etapas) o lo pintan del color que quieras. Las mejoras van con el coche (también guardado en el garaje).
// (1.48, Darío) Un coche tuneado (potencia, pintura o marcas) pasa a ser del que lo tunea; y se le pueden poner marcas.
import * as THREE from 'three';
import { textTex } from './models.js';
import { beam } from './missions.js';
import { DECOS, DECO_COLORS } from './deco.js';
import { act } from './actividad.js';

export const TUNE = [
  { name: 'De serie', k: 1, price: 0 },
  { name: 'Etapa 1', k: 1.12, price: 250, desc: '+12 % de fuerza y velocidad punta' },
  { name: 'Etapa 2', k: 1.25, price: 550, desc: '+25 %' },
  { name: 'Etapa 3', k: 1.4, price: 1000, desc: '+40 %: un cohete' },
];
const COLORS = [['Rojo', 0xb3141b], ['Azul', 0x1d4fa3], ['Negro', 0x16181b], ['Blanco', 0xf2f2f0], ['Plata', 0xb7beca], ['Verde', 0x2f6b3a], ['Amarillo', 0xf2c230], ['Naranja', 0xe0651a], ['Granate', 0x5e1420], ['Gris', 0x5a6068]];
const PAINT = 60, DECO = 40;
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const hex = (n) => '#' + n.toString(16).padStart(6, '0');

// sitio: junto a la carretera principal más cercana al centro de Otero, sin casas encima
export function findTaller(places, roads, groups, avoid = []) {
  const pl = (places || []).find(p => p.name === 'Otero de Bodas'); if (!pl) return null;
  const [cx, cz] = pl.c, MAIN = ['primary', 'secondary', 'tertiary', 'unclassified', 'residential'];
  const houses = []; for (const g of groups || []) for (const b of g.b || []) for (const c of b.p) if (Math.abs(c[0] - cx) < 900 && Math.abs(c[1] - cz) < 900) houses.push(c);
  const freeAt = (x, z) => !houses.some(c => Math.abs(c[0] - x) < 13 && Math.abs(c[1] - z) < 13) && !avoid.some(a => Math.hypot(a[0] - x, a[1] - z) < 40);
  let best = null, bd = Infinity;
  for (const r of roads) if (MAIN.includes(r.k) && !r.bridge) for (let i = 0; i < r.p.length - 1; i++) {
    const p = r.p[i], q = r.p[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 12) continue;
    const d = Math.hypot(p[0] - cx, p[1] - cz); if (d < 40 || d > 600 || d >= bd) continue;
    const dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L, off = (r.w || 6) / 2 + 7.5;
    for (const side of [1, -1]) {
      const x = p[0] + dx * 6 - dz * off * side, z = p[1] + dz * 6 + dx * off * side;
      if (freeAt(x, z)) { bd = d; best = { x, z, h: Math.atan2(dz * side, -dx * side) }; break; }
    }
  }
  return best;
}

export class Taller {
  constructor({ scene, world, site, toast, sound, wallet }) {
    Object.assign(this, { scene, world, site, toast, sound, wallet }); this.offer = null; this.hint = '';
    if (!site) return;
    const T = world.terrain, g = new THREE.Group(), y = T.height(site.x, site.z);
    g.position.set(site.x, y, site.z); g.rotation.y = site.h; // la puerta mira a la carretera (+z local)
    const wall = new THREE.MeshStandardMaterial({ color: 0xd9d2c3, roughness: 0.9 }), roof = new THREE.MeshStandardMaterial({ color: 0x8a9097, roughness: 0.6, metalness: 0.5 }), dark = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.8 });
    const box = (w, h, d, m, x, yy, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, yy, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
    box(0.3, 5, 10, wall, -6, 2.5, 0); box(0.3, 5, 10, wall, 6, 2.5, 0); box(12.3, 5, 0.3, wall, 0, 2.5, -5); // tres paredes, abierto por delante
    box(13, 0.25, 11, roof, 0, 5.1, 0.2);
    // suelo: losa de hormigón por encima del punto más alto del terreno (el sitio tiene algo de cuesta), con rampa delante
    const Wl = (lx, lz) => [site.x + Math.cos(site.h) * lx + Math.sin(site.h) * lz, site.z - Math.sin(site.h) * lx + Math.cos(site.h) * lz];
    let top = -Infinity, low = Infinity; for (let lx = -6; lx <= 6; lx += 2) for (let lz = -5; lz <= 5; lz += 2) { const h = T.height(...Wl(lx, lz)) - y; top = Math.max(top, h); low = Math.min(low, h); }
    const fy = Math.max(0.06, top + 0.08); this.floorY = y + fy;
    box(12, fy - low + 0.3, 10, dark, 0, (fy + low - 0.3) / 2, 0);
    { const front = T.height(...Wl(0, 10.5)) - y, rise = fy - front, len = 5.5;
      if (rise > 0.05) { const r = new THREE.Mesh(new THREE.BoxGeometry(6, 0.3, Math.hypot(len, rise)), dark); r.position.set(0, (fy + front) / 2 - 0.15, 5 + len / 2); r.rotation.x = Math.atan2(rise, len); r.receiveShadow = true; g.add(r);
        world.terrain.addDeck?.(...Wl(0, 5), ...Wl(0, 5 + len), y + fy, y + front, 3); } }
    const s = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.1), new THREE.MeshStandardMaterial({ map: textTex('🔧 TALLER OTERO', '#13324d', '#f5c542', 1024, 160), roughness: 0.6 }));
    s.position.set(0, 4.3, 5.05); g.add(s);
    box(1.8, 1, 0.6, new THREE.MeshStandardMaterial({ color: 0xb3141b, roughness: 0.5 }), -4.5, fy + 0.5, -4.3); // banco de herramientas
    scene.add(g);
    // paredes que chocan
    const C = world.colliders, W = (lx, lz) => [site.x + Math.cos(site.h) * lx + Math.sin(site.h) * lz, site.z - Math.sin(site.h) * lx + Math.cos(site.h) * lz];
    for (const [a, b] of [[[-6, -5], [-6, 5]], [[6, -5], [6, 5]], [[-6, -5], [6, -5]]]) C?.addSegment(...W(...a), ...W(...b), 'wall');
    this.spot = W(0, 1); const m = beam(0x2ec4c4); m.scale.set(1.6, 0.12, 1.6); m.position.set(this.spot[0], this.floorY, this.spot[1]); m.visible = true; scene.add(m); this.beam = m;
    // el suelo del taller, plano
    world.terrain.addDeck?.(...W(0, -5), ...W(0, 5), this.floorY, this.floorY, 6);
  }
  get flags() { return this.spot ? [[this.spot[0], this.spot[1], 'taller', '🔧 Taller de Otero: reparar, potencia, pintura y marcas']] : []; }
  update(dt, driving) {
    this.offer = null; this.hint = '';
    if (!this.spot || !driving) return '';
    if (this.beam) this.beam.userData.col.material.opacity = 0.2 + 0.08 * Math.sin(performance.now() / 330);
    const d = Math.hypot(driving.pos.x - this.spot[0], driving.pos.z - this.spot[1]); if (d > 6) return '';
    if (Math.abs(driving.speed) > 1.5) return (this.hint = '🔧 Para dentro del taller');
    this.offer = { id: 'taller', text: '🔧 Taller: reparar, potencia y pintura', go: () => this.show(driving) };
    return '';
  }
  // (2.1) también lo usan los talleres de los jugadores: o = { title, k (precio de reparar), allow {fix,tune,paint,deco}, pay(eur, qué) }
  show(car, o = {}) {
    document.getElementById('rankbox')?.remove();
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox';
    let dc = this.decoColor ?? DECO_COLORS[0][1];
    const tunable = !car.police && !car.racer && !car.otherOwner; // (1.82) el coche de otro jugador solo se repara
    // tunearlo lo hace tuyo (main.js lo saca del tráfico o de su aparcamiento y te dice dónde lo encontrarás)
    const mine = () => { if (!car.owned) { this.onOwn?.(car); } };
    const draw = () => {
      const m = this.wallet.money, dmg = Math.round(100 - car.health), fix = car.burnt ? 0 : Math.max(0, Math.round(dmg * 3.5 * (o.k || 1))), tune = car.tune || 0;
      box.innerHTML = `<div class="rk"><div class="rkh"><b>${esc(o.title || '🔧 Taller Otero')}</b><button data-r="x">✕</button></div>
        <p>Tienes <b>${m} €</b>.${car.otherOwner ? ` <small>Este coche es de ${esc(car.otherOwner)}: aquí solo se puede reparar.</small>` : ''}${car.owned || !tunable ? '' : ' <small>Si le pones potencia, pintura o marcas, el coche pasa a ser tuyo.</small>'}</p>
        ${o.allow && !o.allow.fix ? '' : `<h4>Reparar</h4>${dmg > 0 ? `<div class="it"><div class="ii"><i>🛠️</i><div><b>Chapa y motor</b><small>Daños ${dmg} %</small></div><button data-fix ${m < fix ? 'disabled' : ''}>Reparar · ${fix} €</button></div></div>` : '<p>No tiene ningún daño.</p>'}
        `}
        ${tunable ? `${!o.allow || o.allow.tune ? `<h4>Potencia</h4><div class="it">${TUNE.slice(1).map((t, i) => { const lv = i + 1, has = tune >= lv, next = tune === lv - 1;
          return `<div class="ii ${has ? 'got' : ''}"><i>⚙️</i><div><b>${t.name}</b><small>${t.desc}</small></div>${has ? '<span>✔ Puesta</span>' : `<button data-tune="${lv}" ${!next || m < t.price ? 'disabled' : ''}>${next ? `Poner · ${t.price} €` : 'Antes la anterior'}</button>`}</div>`; }).join('')}</div>` : ''}${!o.allow || o.allow.paint ? `
        <h4>Pintura · ${PAINT} €</h4><div class="rl">${COLORS.map(([n, c]) => `<button data-paint="${c}" title="${esc(n)}" ${m < PAINT || car.color === c ? 'disabled' : ''} style="width:34px;height:34px;border-radius:50%;background:${hex(c)};border:2px solid ${car.color === c ? '#f5c542' : '#0006'}"></button>`).join('')}</div>
        <h4>Marcas · ${DECO} €</h4><p><small>Elige el color de la marca y luego la marca.</small></p>
        <div class="rl">${DECO_COLORS.map(([n, c]) => `<button data-dc="${c}" title="${esc(n)}" style="width:28px;height:28px;border-radius:6px;background:${hex(c)};border:2px solid ${dc === c ? '#f5c542' : '#0006'}"></button>`).join('')}</div>
        <div class="rl" style="flex-wrap:wrap;gap:6px;margin-top:6px">${DECOS.map(d => { const has = car.deco?.t === d.t && car.deco.c === dc;
          return `<button data-deco="${d.t}" ${has || m < DECO ? 'disabled' : ''} style="padding:6px 9px;border-radius:8px;${car.deco?.t === d.t ? 'outline:2px solid #f5c542' : ''}">${d.icon} ${esc(d.name)}</button>`; }).join('')}
          ${car.deco ? '<button data-deco="" style="padding:6px 9px;border-radius:8px">✖ Quitar marca</button>' : ''}</div>` : ''}` : '<p><small>Este coche no se puede tunear.</small></p>'}
      </div>`;
      box.querySelector('[data-r=x]').addEventListener('click', () => box.remove());
      box.querySelector('[data-fix]')?.addEventListener('click', () => {
        if (this.wallet.money < fix) return; this.wallet.money -= fix; o.pay?.(fix, 'una reparación'); car.repair(); car.fuel = Math.max(car.fuel, 0.25);
        this.sound?.('ok'); this.toast('🛠️ Reparado', `Como nuevo: -${fix} €`); this.onChange?.(); draw();
      });
      for (const b of box.querySelectorAll('[data-tune]')) b.addEventListener('click', () => {
        const lv = +b.dataset.tune, t = TUNE[lv]; if (this.wallet.money < t.price || (car.tune || 0) !== lv - 1) return;
        mine(); this.wallet.money -= t.price; o.pay?.(t.price, t.name); act('compra', `⚙️ ${t.name.toLowerCase()} para su coche`); car.tune = lv; this.sound?.('ok'); this.toast(`⚙️ ${t.name}`, `${t.desc} · -${t.price} €`); this.onChange?.(); draw();
      });
      for (const b of box.querySelectorAll('[data-paint]')) b.addEventListener('click', () => {
        const c = +b.dataset.paint; if (this.wallet.money < PAINT) return; mine(); this.wallet.money -= PAINT; o.pay?.(PAINT, 'una pintura');
        const h = car.health; car.color = c; car.repair(); if (h < 100) { car.lastHit = 0; car.damage(100 - h, 0, 1.8); } // pintura nueva; los daños siguen
        this.sound?.('ok'); this.toast('🎨 Pintado', `-${PAINT} €`); this.onChange?.(); draw();
      });
      for (const b of box.querySelectorAll('[data-dc]')) b.addEventListener('click', () => { dc = this.decoColor = +b.dataset.dc; draw(); });
      for (const b of box.querySelectorAll('[data-deco]')) b.addEventListener('click', () => {
        const t = b.dataset.deco;
        if (!t) { car.setDeco(null); this.sound?.('ok'); this.toast('🧽 Marca quitada', 'El coche vuelve a ir liso'); this.onChange?.(); draw(); return; }
        if (this.wallet.money < DECO) return; mine(); this.wallet.money -= DECO; o.pay?.(DECO, 'unas marcas');
        const d = DECOS.find(o => o.t === t), n = t === 'numero' ? (car.deco?.t === 'numero' && car.deco.n) || 1 + (Math.random() * 99 | 0) : undefined;
        car.setDeco({ t, c: dc, n }); this.sound?.('ok'); this.toast(`${d.icon} ${d.name}`, `${n ? `Tu dorsal es el ${n} · ` : ''}-${DECO} €`); this.onChange?.(); draw();
      });
    };
    draw(); document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  }
}
