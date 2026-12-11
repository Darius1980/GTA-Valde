// Gasolinera y concesionario (el taller lo quitó Darío): en qué gastar lo que ganas.
import * as THREE from 'three';
import { beam } from './missions.js';
import { textTex } from './models.js';
import { SPEC } from './car.js';
import { act } from './actividad.js';

export const FOR_SALE = [
  { kind: 'tractor', color: 0x2f7d32, price: 300 },
  { kind: 'moto', color: 0xc0392b, price: 450 },
  { kind: '4x4', color: 0x55606a, price: 650 },
  // (1.50, Darío: más variedad)
  { kind: 'van', color: 0xf2f2f0, price: 800 },
  { kind: 'pickup', color: 0x1d4fa3, price: 900 },
  { kind: 'sport', color: 0xe0651a, price: 1500 },
  // (1.93, Darío) el eléctrico, en su sitio bajo el cartel: viene solo a buscarte donde estés
  { kind: 'ev', color: 0xe9edf0, price: 2500 },
];

// (1.86, Darío) lo que paga el concesionario por un coche que le vendes: según el modelo y los daños; uno robado
// (sin papeles) vale mucho menos y solo te compran uno cada pocos minutos. Uno tuyo pero sin factura (un robado que
// cambiaste en el taller de Otero) va a medias: paga algo más que robado, pero también uno cada pocos minutos
export const VALUE = { tractor: 300, moto: 450, sedan: 600, '4x4': 650, suv: 750, van: 800, pickup: 900, sport: 1500, ev: 2500 };
const TUNE_SPENT = [0, 250, 800, 1800]; // lo pagado en potencia en el taller de Otero
export const CAN_PRICE = 20; // (1.99) garrafa de gasolina: medio depósito
export const STOLEN_WAIT = 240; // segundos entre dos coches robados vendidos
export function sellPrice(car) {
  const base = VALUE[car.kind]; if (!base || car.police || car.racer || car.boat || car.burnt || car.wrecked) return 0;
  const hp = Math.max(0, Math.min(100, car.health)) / 100, k = 0.3 + 0.7 * hp; // muy abollado vale menos de la mitad
  if (!car.owned) return Math.max(10, Math.round(base * 0.25 * k / 5) * 5);
  return Math.max(20, Math.round((base * (car.papeles ? 0.6 : 0.35) + TUNE_SPENT[car.tune || 0] * 0.4) * k / 5) * 5);
}

const mat = (c, r = 0.8, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
// (3.3.10, memoria) las cajas de las mismas medidas comparten geometría (hay una gasolinera en cada pueblo grande)
const BOXES = new Map(), boxGeo = (w, h, d) => { const k = w + ',' + h + ',' + d; let b = BOXES.get(k); if (!b) BOXES.set(k, b = new THREE.BoxGeometry(w, h, d)); return b; };
function boxAt(g, w, h, d, m, x, y, z) { const o = new THREE.Mesh(boxGeo(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; }
function sign(text, bg, fg, w, h) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: textTex(text, bg, fg, 512, Math.round(512 * h / w)), roughness: 0.6, side: THREE.DoubleSide }));
  m.castShadow = true; return m;
}

// sitios de la gasolinera, el taller y el concesionario (antes de plantar los árboles, para dejarlos libres)
export function findShopSites(data, center, colliders) {
  const lim = (data.half || 1000) - 120;
  const roads = data.roads, inMap = (p) => Math.abs(p[0]) < lim && Math.abs(p[1]) < lim;
  const along = (kinds, minC, maxC, avoid = []) => {
    let best = null, bd = Infinity;
    for (const r of roads) if (kinds.includes(r.k)) for (let i = 0; i < r.p.length - 1; i++) {
      const p = r.p[i], q = r.p[i + 1], dc = Math.hypot(p[0] - center[0], p[1] - center[1]);
      if (dc < minC || dc > maxC || !inMap(p) || Math.hypot(q[0] - p[0], q[1] - p[1]) < 8) continue;
      if (avoid.some(a => Math.hypot(a[0] - p[0], a[1] - p[1]) < 150)) continue;
      if (dc < bd) { bd = dc; best = { p, q, w: r.w }; }
    }
    return best;
  };
  const beside = (s, off) => {
    const dx = s.q[0] - s.p[0], dz = s.q[1] - s.p[1], L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L, h = Math.atan2(dx, dz);
    for (const side of [1, -1]) {
      const x = s.p[0] + dx / L * 4 + nx * off * side, z = s.p[1] + dz / L * 4 + nz * off * side;
      if (!colliders.nearest(x, z, off * 0.8)) return { x, z, h, nx: nx * side, nz: nz * side, ux: dx / L, uz: dz / L };
    }
    return { x: s.p[0] + nx * off, z: s.p[1] + nz * off, h, nx, nz, ux: dx / L, uz: dz / L };
  };
  const out = {};
  const gs = along(['trunk'], 0, lim * 1.4) || along(['tertiary'], 100, lim * 1.4);
  if (gs) out.gas = beside(gs, gs.w / 2 + 8);
  const cs = along(['trunk', 'tertiary'], 220, lim * 1.4, out.gas ? [[out.gas.x, out.gas.z]] : []);
  if (cs) out.shop = beside(cs, cs.w / 2 + 11);
  // (1.99) depósito municipal de coches, en otra carretera de las afueras
  const ds = along(['tertiary', 'unclassified', 'trunk'], 260, lim * 1.4, [out.gas, out.shop].filter(Boolean).map(s => [s.x, s.z]));
  if (ds) out.dep = beside(ds, ds.w / 2 + 10.5);
  return out;
}

export class Shops {
  constructor({ scene, world, data, center, colliders, spawnVehicle, wallet, toast, sound, owned, sites, cans }) {
    this.spawnVehicle = spawnVehicle; this.cans = cans | 0;
    Object.assign(this, { scene, world, wallet, toast, sound, spawnVehicle });
    const T = world.terrain;
    this.places = [];
    // --- gasolinera junto a la nacional (o la carretera de entrada)
    sites = sites || findShopSites(data, center, colliders);
    if (sites.gas) this.addGas(sites.gas);
    // --- concesionario a las afueras, con los vehículos a la venta
    this.forSale = [];
    if (sites.shop) {
      const b = sites.shop, g = new THREE.Group(); g.position.set(b.x, T.height(b.x, b.z), b.z); g.rotation.y = b.h;
      const gray = mat(0x8a8f95, 0.5, 0.4);
      boxAt(g, 0.3, 5, 0.3, gray, -6, 2.5, -8); boxAt(g, 0.3, 5, 0.3, gray, 6, 2.5, -8);
      const s = sign('CONCESIONARIO VALDE', '#13324d', '#f5c542', 12, 1.4); s.position.set(0, 4.3, -8); g.add(s);
      const pg = new THREE.PlaneGeometry(16, 20, 8, 10); pg.rotateX(-Math.PI / 2);
      const pa = pg.attributes.position;
      for (let i = 0; i < pa.count; i++) { const lx = pa.getX(i), lz = pa.getZ(i); pa.setY(i, T.height(b.x + Math.cos(b.h) * lx + Math.sin(b.h) * lz, b.z - Math.sin(b.h) * lx + Math.cos(b.h) * lz) - g.position.y + 0.07); }
      pg.computeVertexNormals();
      const ground = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: 0x5c5f63, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 })); ground.receiveShadow = true; g.add(ground);
      scene.add(g);
      // (1.98, Darío) siempre los mismos coches expuestos: aunque ya tengas uno, el concesionario tiene otro igual a la venta
      this.yard = { x: b.x, z: b.z, h: b.h }; this.slots = [];
      FOR_SALE.forEach((v, i) => {
        const lx = i < 6 ? -5 + (i % 3) * 5 : 0, lz = i < 3 ? 2.5 : i < 6 ? -3.5 : -7.6; // dos filas de tres y el eléctrico delante del cartel
        const x = b.x + Math.cos(b.h) * lx + Math.sin(b.h) * lz, z = b.z - Math.sin(b.h) * lx + Math.cos(b.h) * lz;
        this.slots.push({ v, x, z, h: b.h + Math.PI / 2 }); this.#show(this.slots[this.slots.length - 1]);
      });
      this.places.push({ kind: 'shop', name: 'Concesionario', x: b.x, z: b.z, marker: null });
      // plaza de compra-venta: se para el coche aquí y el concesionario te hace una oferta
      const lx = 0, lz = 7.5, sx = b.x + Math.cos(b.h) * lx + Math.sin(b.h) * lz, sz = b.z - Math.sin(b.h) * lx + Math.cos(b.h) * lz;
      this.sellSpot = [sx, sz]; this.sellBeam = this.#marker(0xf5c542, sx, sz); this.sellBeam.scale.set(1.5, 0.12, 1.5);
      const sb = sign('💰 COMPRAMOS TU COCHE', '#f5c542', '#13324d', 3.4, 0.7);
      sb.position.set(sx + Math.cos(b.h) * 4.5, T.height(sx, sz) + 1.6, sz - Math.sin(b.h) * 4.5); sb.rotation.y = b.h + Math.PI / 2; scene.add(sb);
      this.stolenT = -1e9; // cuándo se vendió el último robado (segundos de juego)
    }
    this.cool = 0;
  }
  // una gasolinera junto a la carretera (b: sitio con x, z, h)
  addGas(b, name = 'Gasolinera') {
    const T = this.world.terrain, scene = this.scene, colliders = this.world.colliders;
    const g = new THREE.Group(); g.position.set(b.x, T.height(b.x, b.z), b.z); g.rotation.y = b.h;
    const M = this.gasMats ||= { white: mat(0xf2f2f0, 0.6), red: mat(0xc8261e, 0.5), gray: mat(0x7d8288, 0.5, 0.4), screen: mat(0x103020, 0.2) }, { white, red, gray } = M; // (3.3.10) los mismos materiales y letrero para todas
    boxAt(g, 7, 0.35, 11, white, 0, 4.6, 0); boxAt(g, 7.1, 0.25, 11.1, red, 0, 4.35, 0);
    for (const [x, z] of [[-3, -4.5], [3, -4.5], [-3, 4.5], [3, 4.5]]) { boxAt(g, 0.3, 4.4, 0.3, white, x, 2.2, z); }
    for (const z of [-2, 2]) { boxAt(g, 0.7, 1.6, 0.5, gray, 0, 0.8, z); boxAt(g, 0.5, 0.3, 0.52, M.screen, 0, 1.3, z); }
    const pole = boxAt(g, 0.25, 6, 0.25, gray, -4.5, 3, 6); const s = (this.gasSign ||= sign('⛽ GASOLINERA', '#c8261e', '#ffffff', 3, 0.8)).clone(); s.position.set(-4.5, 5.6, 6); s.rotation.y = Math.PI / 2; g.add(s);
    scene.add(g);
    for (const [x, z] of [[-3, -4.5], [3, -4.5], [-3, 4.5], [3, 4.5], [0, -2], [0, 2]]) {
      const wx = b.x + Math.cos(b.h) * x + Math.sin(b.h) * z, wz = b.z - Math.sin(b.h) * x + Math.cos(b.h) * z;
      colliders.addSegment(wx - 0.25, wz, wx + 0.25, wz, 'wall');
    }
    const mx = b.x + Math.cos(b.h) * 2, mz = b.z - Math.sin(b.h) * 2;
    this.places.push({ kind: 'gas', name, x: mx, z: mz, marker: this.#marker(0xff8c1a, mx, mz) });
    this.gasAt = this.gasAt || [mx, mz];
  }
  // pone a la venta el coche de un hueco de la exposición, con su cartel de precio
  #show(sl) {
    const { v, x, z, h } = sl, T = this.world.terrain, car = this.spawnVehicle(v.kind, v.color, x, z, h); car.forSale = v; car.slot = sl;
    const board = sign(`${SPEC[v.kind].name} · ${v.price} €`, '#ffffff', '#13324d', 2.4, 0.5);
    board.position.set(x - Math.sin(h) * 2.6, T.height(x, z) + 1.1, z - Math.cos(h) * 2.6); board.rotation.y = h;
    this.scene.add(board); car.board = board; sl.car = car; this.forSale.push(car);
  }
  // (1.98) dentro del recinto del concesionario (exposición y plaza de venta)
  inYard(x, z) {
    const y = this.yard; if (!y) return false; const dx = x - y.x, dz = z - y.z, lx = Math.cos(y.h) * dx - Math.sin(y.h) * dz, lz = Math.sin(y.h) * dx + Math.cos(y.h) * dz;
    return Math.abs(lx) < 10 && lz > -11 && lz < 12;
  }
  #marker(color, x, z) {
    const m = beam(color); m.scale.set(0.9, 0.35, 0.9); m.position.set(x, this.world.terrain.height(x, z), z); m.visible = true; this.scene.add(m); return m;
  }
  get flags() { return this.places.map(p => [p.x, p.z, p.kind, p.kind === 'shop' ? '🚗 Concesionario: compra y venta de coches' : p.name]); }
  // al pulsar E/🚪 a pie junto a un vehículo en venta: comprarlo
  tryBuy(player) {
    const near = this.forSale.filter(c => c.forSale && c.pos.distanceTo(player.pos) <= 3.2 * c.s + 1.5).sort((a, b) => a.pos.distanceTo(player.pos) - b.pos.distanceTo(player.pos)); // el más cercano
    for (const c of near) {
      const v = c.forSale;
      if (this.wallet.money < v.price) { this.toast('No te llega', `${SPEC[v.kind].name}: ${v.price} € · tienes ${this.wallet.money} €`); this.sound?.('fail'); return true; }
      this.wallet.money -= v.price; c.forSale = null; c.slot.sold = c; c.slot = null; c.owned = true; c.papeles = true; this.scene.remove(c.board);
      act('coche', (SPEC[v.kind].name === 'Moto' ? 'una ' : 'un ') + SPEC[v.kind].name.toLowerCase()); this.toast(`🎉 ¡${SPEC[v.kind].name} comprado!`, `-${v.price} € · es tuyo para siempre: si tienes garaje, acaba allí cuando lo dejes; si no, en la calle donde lo aparques`); this.sound?.('ok');
      this.onBuy?.(c);
      return true;
    }
    return false;
  }
  update(dt, driving, player) {
    const t = performance.now() / 1000; let hint = ''; this.offer = null;
    for (const p of this.places) if (p.marker) { p.marker.userData.col.material.opacity = 0.22 + 0.1 * Math.sin(t * 3); }
    const pos = driving ? driving.pos : player.pos;
    let hb = Infinity; for (const c of this.forSale) { const d = c.pos.distanceTo(player.pos); if (c.forSale && !driving && d < 3.2 * c.s + 1.5 && d < hb) { hb = d; hint = `Comprar ${SPEC[c.forSale.kind].name.toLowerCase()} por ${c.forSale.price} € (E / 🚪)`; } }
    if (this.cool > 0) this.cool -= dt;
    // (1.98) cuando te llevas el coche comprado, traen otro igual a su hueco
    for (const sl of this.slots || []) if (sl.sold && Math.hypot(sl.sold.pos.x - sl.x, sl.sold.pos.z - sl.z) > 12 && Math.hypot(player.pos.x - sl.x, player.pos.z - sl.z) > 6) { sl.sold = null; this.#show(sl); }
    if (this.sellBeam) this.sellBeam.userData.col.material.opacity = 0.22 + 0.1 * Math.sin(t * 3);
    if (this.sellSpot) {
      const d = Math.hypot(pos.x - this.sellSpot[0], pos.z - this.sellSpot[1]);
      if (d < 5 && !driving) hint = '💰 Trae aquí un coche y te lo compran';
      else if (d < 5 && driving) {
        const car = driving, price = sellPrice(car), name = SPEC[car.kind]?.name.toLowerCase() || 'coche', wait = Math.ceil(STOLEN_WAIT - (t - this.stolenT));
        if (!price) hint = car.burnt || car.wrecked ? '💰 Así de quemado no lo quieren' : `💰 Aquí no te compran ${car.police ? 'un coche de la Guardia Civil' : 'este vehículo'}`;
        else if (car.otherOwner) hint = `🚫 Este coche es de ${car.otherOwner}: aquí no te lo compran`;
        else if (Math.abs(car.speed) > 1.5) hint = '💰 Para en la plaza amarilla para vender el coche';
        else if (!car.owned && this.police?.wanted > 0) hint = '🚔 Con la Guardia Civil detrás nadie te compra un coche robado';
        else if (!car.papeles && wait > 0) hint = `🤨 «${car.owned ? 'Coches sin factura' : 'Robados'}, de momento no quiero más». Vuelve en ${wait > 60 ? Math.ceil(wait / 60) + ' min' : wait + ' s'}`;
        else {
          const dmg = Math.round(100 - car.health);
          this.offer = { id: 'shop:sell', text: car.owned ? `💰 Vender tu ${name} por ${price} €${car.papeles ? '' : ' (sin factura)'}${dmg > 0 ? ` (daños ${dmg} %)` : ''}` : `💰 Vender ${name} robado por ${price} € (sin papeles${dmg > 0 ? `, daños ${dmg} %` : ''})`,
            go: () => {
              if (car !== this.driving?.() || Math.abs(car.speed) > 1.5) return;
              const stolen = !car.owned; if (!car.papeles) this.stolenT = performance.now() / 1000;
              this.wallet.money += price; this.sound?.('ok');
              this.toast(stolen ? '🤫 Coche robado vendido' : `💰 ${SPEC[car.kind].name} vendido`, stolen ? `+${price} € en mano y sin preguntas. Otro robado, dentro de ${STOLEN_WAIT / 60} min` : car.papeles ? `+${price} €. Ya no es tuyo` : `+${price} €. Sin factura pagan menos; otro así, dentro de ${STOLEN_WAIT / 60} min`);
              this.onSell?.(car, price, stolen);
            } };
        }
      }
    }
    for (const p of this.places) {
      if (!p.marker) continue;
      const d = Math.hypot(pos.x - p.x, pos.z - p.z);
      if (d > 5) continue;
      if (!driving) { // (1.99, Darío) garrafas: para echar gasolina a un coche que se ha quedado seco (o al del garaje)
        hint = 'Ven en coche para repostar, o compra una garrafa';
        if (p.kind === 'gas' && (this.cans || 0) < 3) this.offer = { id: 'shop:buycan', text: `⛽ Comprar una garrafa de gasolina por ${CAN_PRICE} € (llevas ${this.cans || 0})`, go: () => {
          if (this.wallet.money < CAN_PRICE) { this.toast('⛽ No te llega', `La garrafa cuesta ${CAN_PRICE} €`); this.sound?.('fail'); return; }
          this.wallet.money -= CAN_PRICE; this.cans = (this.cans || 0) + 1; this.toast('⛽ Garrafa comprada', `Llevas ${this.cans}. Con el coche por debajo de la mitad te preguntará si quieres echarla (o acércate a pie a un coche sin gasolina)`); this.sound?.('ok'); this.onChange?.(); } };
        continue;
      }
      if (Math.abs(driving.speed) > 1.5) { hint = 'Para aquí'; continue; }
      if (p.kind === 'gas') {
        const ev = driving.spec?.ev; // (1.93) el eléctrico se carga en el poste de la gasolinera, más barato
        if (driving.fuel > 0.97) { hint = ev ? '🔌 La batería ya está cargada' : '⛽ El depósito ya está lleno'; continue; }
        const cost = Math.max(1, Math.ceil((1 - driving.fuel) * (ev ? 18 : 35)));
        this.offer = { id: 'shop:gas', text: ev ? `🔌 Cargar la batería por ${cost} €` : `⛽ Llenar el depósito por ${cost} €`, go: () => {
          if (this.wallet.money < cost) { this.toast(ev ? '🔌 No te llega' : '⛽ No te llega', `${ev ? 'Cargar' : 'Llenar'} cuesta ${cost} €`); this.sound?.('fail'); return; }
          this.wallet.money -= cost; driving.fuel = 1; this.toast(ev ? '🔌 Batería cargada' : '⛽ Depósito lleno', `-${cost} €`); this.sound?.('ok'); } };
      }
    }
    // (1.99) usar una garrafa: dentro de un coche con menos de medio depósito, o a pie junto a uno sin gasolina
    if (!this.offer && this.cans > 0) {
      const car = driving && !driving.boat && !driving.spec?.ev && driving.fuel < 0.5 && Math.abs(driving.speed) < 1.5 ? driving
        : !driving ? (this.cars || []).find(c => !c.boat && !c.spec?.ev && !c.forSale && !c.burnt && c.fuel < 0.5 && c.pos.distanceTo(player.pos) < 3.5) : null;
      if (car) this.offer = { id: 'shop:usecan', text: driving ? `⛽ Gasolina por debajo de la mitad: ¿echar una garrafa? (llevas ${this.cans})` : `⛽ Echar una garrafa a este ${SPEC[car.kind]?.name.toLowerCase() || 'coche'} (llevas ${this.cans})`, go: () => {
        if (!(this.cans > 0)) return; this.cans--; car.fuel = Math.min(1, car.fuel + 0.5); this.toast('⛽ Garrafa echada', `Medio depósito más. Te quedan ${this.cans} garrafas`); this.sound?.('ok'); this.onChange?.(); } };
    }
    return hint;
  }
}

// gasolineras en los pueblos grandes de la comarca: junto a la carretera principal más cercana al centro, sin pisar casas
// (3.1.18, Darío) sitio movido en el plano (plano.json 'sitios'): el edificio va donde se tocó, apartado de la carretera
// más cercana lo que haga falta para no pisarla, y alineado con ella (face: con la puerta mirándola, como el taller)
export function siteAt([x, z, h0], roads, offOf, face = false) {
  if (typeof h0 === 'number') return { x, z, h: h0, nx: Math.sin(h0), nz: Math.cos(h0), ux: Math.cos(h0), uz: -Math.sin(h0) }; // (3.1.19) girado a mano en el plano: tal cual
  let best = null, bd = Infinity;
  for (const r of roads) { if (r.k === 'path' || r.bridge) continue; const p0 = r.p[0]; if (Math.abs(p0[0] - x) > 4000 || Math.abs(p0[1] - z) > 4000) continue;
    for (let i = 0; i < r.p.length - 1; i++) { const a = r.p[i], b = r.p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz; if (L2 < 1) continue;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)), px = a[0] + dx * t, pz = a[1] + dz * t, d = Math.hypot(x - px, z - pz);
      if (d < bd) { bd = d; best = { px, pz, dx, dz, w: r.w || 6 }; } } }
  if (!best) return { x, z, h: 0, nx: 1, nz: 0, ux: 0, uz: 1 };
  const L = Math.hypot(best.dx, best.dz), ux = best.dx / L, uz = best.dz / L;
  let nx = -uz, nz = ux; if ((x - best.px) * nx + (z - best.pz) * nz < 0) { nx = -nx; nz = -nz; }
  const off = offOf(best.w); if (bd < off && bd < 60) { x = best.px + nx * off; z = best.pz + nz * off; }
  return { x, z, h: face ? Math.atan2(-nx, -nz) : Math.atan2(ux, uz), nx, nz, ux, uz };
}

export function findVillageGas(places, roads, groups, avoid = []) {
  const MAIN = ['trunk', 'primary', 'secondary', 'tertiary', 'unclassified'], out = [];
  const hg = new Map(), hk = (i, j) => i * 100003 + j; for (const g of groups || []) for (const b of g.b || []) { const c = b.p[0], k = hk(Math.floor(c[0] / 32), Math.floor(c[1] / 32)); let l = hg.get(k); if (!l) hg.set(k, l = []); l.push(c); }
  const freeAt = (x, z) => { const i = Math.floor(x / 32), j = Math.floor(z / 32); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const c of hg.get(hk(i + a, j + b)) || []) if (Math.abs(c[0] - x) < 16 && Math.abs(c[1] - z) < 16) return false; return true; };
  // (3.3) con el mapa grande: las vías principales una vez, con su caja, y solo las que pasan a menos de 900 m
  const main = roads.filter(r => MAIN.includes(r.k) && !r.bridge).map(r => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of r.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { r, x0, x1, z0, z1 }; });
  for (const pl of places) {
    const [cx, cz] = pl.c; let best = null, bd = Infinity;
    if (avoid.some(a => Math.hypot(a[0] - cx, a[1] - cz) < 2000)) continue;
    for (const { r, x0, x1, z0, z1 } of main) if (cx > x0 - 3800 && cx < x1 + 3800 && cz > z0 - 3800 && cz < z1 + 3800) for (let i = 0; i < r.p.length - 1; i++) {
      const p = r.p[i], q = r.p[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 10) continue;
      const d = Math.hypot(p[0] - cx, p[1] - cz); if (d < (pl.kind === 'city' ? 2600 : pl.kind === 'town' ? 1300 : 60) || d > (pl.kind === 'city' ? 3800 : pl.kind === 'town' ? 2200 : 900) || d >= bd) continue; // (3.3) en villas y ciudades, a las afueras (sus casas van por teselas y aquí no se ven)
      const dx = (q[0] - p[0]) / L, dz = (q[1] - p[1]) / L, off = (r.w || 6) / 2 + 8;
      for (const side of [1, -1]) {
        const x = p[0] + dx * 4 - dz * off * side, z = p[1] + dz * 4 + dx * off * side;
        if (freeAt(x, z)) { bd = d; best = { x, z, h: Math.atan2(dx, dz), name: `Gasolinera de ${pl.name}` }; break; }
      }
    }
    if (best) { out.push(best); avoid = [...avoid, [best.x, best.z]]; }
  }
  return out;
}
