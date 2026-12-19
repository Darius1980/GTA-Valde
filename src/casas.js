// Casas y garajes en venta (pedido de Darío, 1.39): en Valde varias casas y garajes, y una casa en cada pueblo de
// alrededor. Al comprarla tienes garaje: guardas ahí tus coches (los comprados o los cambiados en el taller; uno robado sin
// cambiar no, 1.60),
// los sacas cuando quieras y, si uno tuyo explota o lo dejas tirado lejos, la grúa te lo lleva al garaje.
import * as THREE from 'three';
import { textTex, fitText } from './models.js';
import { beam } from './missions.js';
import { SPEC } from './car.js';
import { act } from './actividad.js';
import { BoxGrid, bbox } from './spatial.js';

const KEY = 'valde.casas';
const TIPO = { casa: ['Casa', 'la casa', 'a'], local: ['Local', 'el local', 'o'], garaje: ['Garaje', 'el garaje', 'o'] };
const tipoOf = (t) => TIPO[t] || TIPO.casa;
const inPoly = (x, z, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const ROADS_OK = (r) => r.k !== 'track' && r.k !== 'path' && r.k !== 'footway' && !r.bridge;
const area = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % p.length]; a += x0 * z1 - x1 * z0; } return Math.abs(a) / 2; };
const CEN = new WeakMap(); // (3.3.10) el centro de cada casa se calcula una vez
const cen = (p) => { let c = CEN.get(p); if (c) return c; let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } c = [x / p.length, z / p.length]; CEN.set(p, c); return c; };
// (3.3.10) lo de una lista (casas por su centro, calles por su caja) que cae cerca de un punto, en el orden de la lista:
// antes, por cada pueblo se recorrían todas las casas y calles del mapa (segundos de carga)
let IDX = new WeakMap();
function nearIn(list, x, z, R, roads) {
  let g = IDX.get(list);
  if (!g) { g = new BoxGrid(250); IDX.set(list, g); list.forEach((o, i) => { if (roads) { if (o.p.length) g.add(i, bbox(o.p)); } else { const c = cen(o.p); g.add(i, [c[0], c[1], c[0], c[1]]); } }); }
  return [...g.inBox([x - R, z - R, x + R, z + R])].sort((a, b) => a - b).map(i => list[i]);
}
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

// puerta: punto de la fachada más cercano a la calle (y 0,8 m hacia fuera); la plaza del garaje, en la calle delante
function doorOf(p, roads, loose = false) { // (3.3.24) loose: también pistas y calles de servicio, y a 18 m (aldeas)
  const [cx, cz] = cen(p); let best = null, bd = 9 + Math.sqrt(area(p)) + (loose ? 6 : 0), seg = null;
  for (const r of roads) if (loose ? !r.bridge && r.k !== 'footway' && r.k !== 'path' : ROADS_OK(r)) for (let i = 0; i < r.p.length - 1; i++) {
    const a = r.p[i], b = r.p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((cx - a[0]) * dx + (cz - a[1]) * dz) / L2));
    const x = a[0] + dx * t, z = a[1] + dz * t, d = Math.hypot(x - cx, z - cz); if (d < bd) { bd = d; best = [x, z]; seg = [dx, dz, r.w || 5]; }
  }
  if (!best) return null;
  let q = null, qd = Infinity;
  for (let i = 0; i < p.length; i++) {
    const [ax, az] = p[i], [bx, bz] = p[(i + 1) % p.length], ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1;
    const t = Math.max(0.2, Math.min(0.8, ((best[0] - ax) * ex + (best[1] - az) * ez) / L2)), x = ax + ex * t, z = az + ez * t, d = Math.hypot(best[0] - x, best[1] - z);
    if (d < qd) { qd = d; let nx = ez, nz = -ex; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if ((x - cx) * nx + (z - cz) * nz < 0) { nx = -nx; nz = -nz; } q = [x, z, nx, nz]; q.wall = [ax, az, bx, bz]; }
  }
  if (!q || qd > (loose ? 18 : 12)) return null; // la casa tiene que dar a la calle
  const [x, z, nx, nz] = q, L = Math.hypot(seg[0], seg[1]) || 1, ux = seg[0] / L, uz = seg[1] / L;
  // la plaza: en la calle, en el carril del lado de la casa
  const side = (x - best[0]) * -uz + (z - best[1]) * ux > 0 ? 1 : -1, off = Math.max(0.8, seg[2] / 4);
  // (2.10, Darío: «más cerca de la fachada, no tan afuera») la plaza, pegada a la fachada (a 2 m, lo justo para el coche)
  // si el carril queda más lejos; la puerta, a 0,8 m
  const sx = best[0] - uz * off * side, sz = best[1] + ux * off * side, near = Math.hypot(sx - x, sz - z) > 2.2;
  // (2.10, Darío: «pegadas a la fachada, incluso dentro, para que no entorpezcan el paso») la marca verde va a 0,4 m de la
  // pared; el coche que sale del garaje se deja donde quepa (out): a 2 m de la fachada, o en el carril si está más cerca
  const out = near ? [x + nx * 2, z + nz * 2, Math.atan2(nz, -nx)] : [sx, sz, Math.atan2(ux, uz)];
  const door = [x + nx * 0.8, z + nz * 0.8, Math.atan2(nx, nz)]; door.wall = q.wall; /* (3.2.20) para el frente de negocio */
  return { door, spot: [x + nx * 0.4, z + nz * 0.4, out[2]], out };
}

export class Casas {
  constructor({ scene, world, data, outer, plano, saved, toast, sound, wallet }) {
    Object.assign(this, { scene, world, toast, sound, wallet });
    this.state = { own: [], cars: {} };
    try { const s = saved || JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && Array.isArray(s.own)) this.state = { own: s.own, cars: s.cars || {} }; } catch (_) {}
    const gone = (plano?.quitar || []).map(q => q.c).filter(Boolean), busy = [...(plano?.negocios || []).map(n => n.xy)];
    const free = (c) => !gone.some(g => Math.hypot(g[0] - c[0], g[1] - c[1]) < 8) && !busy.some(b => Math.hypot(b[0] - c[0], b[1] - c[1]) < 25);
    const list = [], far = (c, d) => !list.some(o => Math.hypot(o.c[0] - c[0], o.c[1] - c[1]) < d);
    // Valde: 6 casas y 3 garajes
    {
      const ctr = data.plaza?.start || data.spawn || [0, 0], rnd = rng(1234);
      const B = data.buildings.filter(b => b.id !== data.church && Math.hypot(cen(b.p)[0] - ctr[0], cen(b.p)[1] - ctr[1]) < 420).map(b => ({ b, c: cen(b.p), a: area(b.p), r: rnd() })).sort((x, y) => x.r - y.r);
      let nc = 0, ng = 0;
      for (const o of B) {
        if (!free(o.c)) continue;
        const casa = o.b.use === 'res' && o.a > 55 && o.a < 230, gar = (o.b.use === 'agr' || o.b.use === 'res') && o.a > 18 && o.a < 55;
        if (!(casa && nc < 6) && !(gar && ng < 3)) continue;
        if (!far(o.c, casa ? 60 : 45)) continue;
        const d = doorOf(o.b.p, data.roads); if (!d) continue;
        if (casa) { nc++; list.push({ id: 'v' + (o.b.id || hash(o.c.join())), tipo: 'casa', name: 'Casa en Valde', c: o.c, ...d, price: Math.round(Math.min(7500, Math.max(2500, o.a * 32)) / 100) * 100, cap: 2 }); }
        else { ng++; list.push({ id: 'g' + (o.b.id || hash(o.c.join())), tipo: 'garaje', name: 'Garaje en Valde', c: o.c, ...d, price: Math.round(Math.min(1200, Math.max(600, o.a * 25)) / 50) * 50, cap: 1 }); }
        if (nc >= 6 && ng >= 3) break;
      }
    }
    // en cada pueblo de alrededor: 3 casas y un garaje (1.40; en la 1.39 había una casa). Los pueblos que caen dentro
    // del mapa de Val (Villanueva de Valrojo...) usan sus edificios y calles
    if (outer?.data) {
      const groups = outer.data.groups || [], ctr = data.plaza?.start || data.spawn || [0, 0], E = data.half || 1796, OLD = outer.data.old || Infinity, gb = groups.flatMap(g => g.b || []);
      for (const pl of outer.places || []) {
        if (!['village', 'town', 'hamlet'].includes(pl.kind) || Math.max(Math.abs(pl.c[0]), Math.abs(pl.c[1])) > OLD - 300) continue; // (3.3) más allá, las casas van por teselas
        const [px, pz] = pl.c; if (Math.hypot(px - ctr[0], pz - ctr[1]) < 600) continue;
        const inner = Math.max(Math.abs(px), Math.abs(pz)) < E + 300, rnd = rng(hash(pl.name)), rg = rng(hash(pl.name) + 7); // cerca del borde del mapa de Val: edificios de los dos
        const blds = [...nearIn(gb, px, pz, 300), ...(inner ? nearIn(data.buildings, px, pz, 300) : [])];
        const roadsAll = inner ? [...nearIn(outer.data.roads, px, pz, 450, true), ...nearIn(data.roads, px, pz, 450, true)] : nearIn(outer.data.roads, px, pz, 450, true), near = roadsAll.filter(r => ROADS_OK(r) && r.p.some(q => Math.hypot(q[0] - px, q[1] - pz) < 450));
        const cand = [], cg = [];
        for (const b of blds) { const c = cen(b.p); if (Math.hypot(c[0] - px, c[1] - pz) > 300 || !free(c)) continue; const a = area(b.p);
          if (b.use === 'res' && a > 55 && a < 220) cand.push({ b, c, a, r: rnd() }); else if ((b.use === 'agr' || b.use === 'res') && a > 18 && a < 55) cg.push({ b, c, a, r: rg() }); }
        cand.sort((x, y) => x.r - y.r); cg.sort((x, y) => x.r - y.r);
        let n = 0;
        for (const o of cand.slice(0, 40)) {
          if (n >= 3) break; if (!far(o.c, 40)) continue;
          const d = doorOf(o.b.p, near); if (!d) continue;
          list.push({ id: 'o' + hash(pl.name + o.c.join()), tipo: 'casa', name: `Casa en ${pl.name}`, c: o.c, ...d, price: Math.round(Math.min(5000, Math.max(1800, o.a * 22)) / 100) * 100, cap: 2 }); n++;
        }
        for (const o of cg.slice(0, 30)) {
          if (!far(o.c, 35)) continue; const d = doorOf(o.b.p, near); if (!d) continue;
          list.push({ id: 'p' + hash(pl.name + o.c.join()), tipo: 'garaje', name: `Garaje en ${pl.name}`, c: o.c, ...d, price: Math.round(Math.min(900, Math.max(450, o.a * 18)) / 50) * 50, cap: 1 }); break;
        }
      }
    }
    // (1.80) locales vacíos para abrir tu negocio: 2 en Valde y 1 en cada pueblo de alrededor (los lleva Locales)
    {
      const ctr = data.plaza?.start || data.spawn || [0, 0], E = data.half || 1796;
      // (3.3.12, Darío: «en los pequeños 5 y en los grandes 10…») n0 = los de antes (se eligen primero, igual que antes,
      // para no cambiar los que ya ha comprado alguien); luego hasta n. Los de fuera del cuadrado viejo: locales.json
      const BIG = { 'Tábara': 10, 'Camarzana de Tera': 10, 'Santibáñez de Vidriales': 10 };
      const spots = [{ name: 'Valde', c: ctr, n0: 2, n: 5, R: 260, roads: data.roads, blds: data.buildings }];
      const OLD = outer?.data?.old || Infinity, gb = (outer?.data?.groups || []).flatMap(g => g.b || []);
      for (const pl of outer?.places || []) {
        if (!['village', 'town', 'hamlet'].includes(pl.kind) || Math.hypot(pl.c[0] - ctr[0], pl.c[1] - ctr[1]) < 600 || Math.max(Math.abs(pl.c[0]), Math.abs(pl.c[1])) > OLD - 300) continue;
        const inner = Math.max(Math.abs(pl.c[0]), Math.abs(pl.c[1])) < E + 300;
        const [px, pz] = pl.c, nb = BIG[pl.name] || 5, R = nb > 5 ? 320 : 220; spots.push({ name: pl.name, c: pl.c, n0: 1, n: nb, nb, inner, R, roads: inner ? [...nearIn(outer.data.roads, px, pz, R + 150, true), ...nearIn(data.roads, px, pz, R + 150, true)] : nearIn(outer.data.roads, px, pz, R + 150, true), blds: [...nearIn(gb, px, pz, R), ...(inner ? nearIn(data.buildings, px, pz, R) : [])] });
      }
      for (const pass of [0, 1]) for (const sp of spots) {
        if (!pass) { // la primera vez se buscan los candidatos: los de antes (radio y sorteo de antes, en el mismo orden) y los nuevos
          const rnd = rng(hash('local' + sp.name)), rnd2 = rng(hash('local2' + sp.name)), [px, pz] = sp.c, R0 = sp.name === 'Valde' ? 260 : 220;
          sp.near0 = sp.roads.filter(r => ROADS_OK(r) && r.p.some(q => Math.hypot(q[0] - px, q[1] - pz) < R0 + 150));
          sp.near = sp.R > R0 ? sp.roads.filter(r => ROADS_OK(r) && r.p.some(q => Math.hypot(q[0] - px, q[1] - pz) < sp.R + 150)) : sp.near0;
          sp.cand = []; sp.got = 0;
          for (const b of sp.blds) { if (b.id === data.church) continue; const c = cen(b.p), dd = Math.hypot(c[0] - px, c[1] - pz); if (dd > sp.R || !free(c)) continue; const a = area(b.p); if (b.use === 'res' && a > 60 && a < 260) { const old = dd <= R0; sp.cand.push({ b, c, a, r: old ? rnd() : rnd2(), old }); } }
          sp.cand.sort((x, y) => x.r - y.r); sp.n = Math.max(sp.n0, Math.min(sp.n, Math.floor(sp.cand.length / 3))); // en una aldea de 6 casas no van 5 locales
        }
        const want = pass ? sp.n : sp.n0;
        for (const o of pass ? sp.cand.slice(0, Math.max(40, sp.n * 12)) : sp.cand.filter(o => o.old).slice(0, 40)) {
          if (sp.got >= want) break; if (o.used || !far(o.c, 30)) continue; const d = doorOf(o.b.p, pass ? sp.near : sp.near0); if (!d) continue;
          list.push({ id: 'l' + hash(sp.name + o.c.join()), tipo: 'local', name: `Local en ${sp.name}`, c: o.c, ...d, price: Math.round(Math.min(5000, Math.max(2500, o.a * 25)) / 100) * 100, cap: 2 }); sp.got++; o.used = true;
        }
      }
      // (3.3.24, Darío: «hay pueblos sin locales») los que se quedaron cortos: más lejos del centro, cualquier edificio
      // de buen tamaño (también naves) y con la puerta a una pista o calle de servicio. Va después: no cambia los de antes
      for (const sp of spots) {
        const goal = sp.name === 'Valde' ? 5 : sp.nb; if (sp.got >= goal) continue;
        const [px, pz] = sp.c, R2 = sp.R * 1.8, rnd = rng(hash('local3' + sp.name));
        const blds = sp.name === 'Valde' ? sp.blds : [...nearIn(gb, px, pz, R2), ...(sp.inner ? nearIn(data.buildings, px, pz, R2) : [])];
        const roads = sp.name === 'Valde' ? sp.roads : sp.inner ? [...nearIn(outer.data.roads, px, pz, R2 + 150, true), ...nearIn(data.roads, px, pz, R2 + 150, true)] : nearIn(outer.data.roads, px, pz, R2 + 150, true);
        const cand = blds.filter(b => b.id !== data.church).map(b => ({ b, c: cen(b.p), a: area(b.p) })).filter(o => o.a > 35 && o.a < 2000 && Math.hypot(o.c[0] - px, o.c[1] - pz) <= R2 && free(o.c) && !list.some(p => p.c === o.c))
          .map(o => ({ ...o, k: Math.floor(Math.hypot(o.c[0] - px, o.c[1] - pz) / 120) * 2 + (o.b.use === 'res' ? 0 : 1) + rnd() })).sort((x, y) => x.k - y.k);
        for (const o of cand.slice(0, 300)) {
          if (sp.got >= goal) break; if (!far(o.c, 22)) continue; const d = doorOf(o.b.p, roads, true); if (!d) continue;
          list.push({ id: 'l' + hash(sp.name + o.c.join()), tipo: 'local', name: `Local en ${sp.name}`, c: o.c, ...d, price: Math.round(Math.min(5000, Math.max(2500, o.a * 25)) / 100) * 100, cap: 2 }); sp.got++;
        }
      }
    }
    this.auto = list.map(p => ({ id: p.id, t: p.tipo, n: p.name, x: +p.door[0].toFixed(1), z: +p.door[1].toFixed(1), p: p.price })); // para el plano
    // (1.43) lo que Darío marca en el plano como en venta (casa, local o garaje, con su precio). (1.44) Una marca con ref
    // cambia una de las elegidas por el juego (tipo y precio) o la quita (tipo 'no'), salvo si ya la tienes comprada
    const own = new Set(this.state.own), lost = []; // lost: las del juego que ya no salen (el plano cambió): van donde las marcó
    for (const m of plano?.venta || []) {
      if (!m.ref) continue; const i = list.findIndex(p => p.id === m.ref); if (i < 0) { if (m.tipo !== 'no') lost.push(m); continue; } const p = list[i];
      if (m.tipo !== 'no' && Array.isArray(m.xy) && Math.hypot(m.xy[0] - p.door[0], m.xy[1] - p.door[1]) > 6) { if (!own.has(p.id)) list.splice(i, 1); lost.push(m); continue; } // la arrastró a otra casa
      if (m.tipo === 'no') { if (!own.has(p.id)) list.splice(i, 1); continue; }
      if (TIPO[m.tipo]) { p.tipo = m.tipo; p.cap = m.tipo === 'garaje' ? 1 : 2; p.name = p.name.replace(/^\S+/, tipoOf(m.tipo)[0]); }
      if (+m.precio >= 50) p.price = Math.round(+m.precio);
    }
    const marks = [...(plano?.venta || []).filter(m => !m.ref), ...lost].filter(m => Array.isArray(m.xy) && m.xy.length >= 2);
    if (marks.length) {
      const B0 = data.buildings, B1 = (outer?.data?.groups || []).flatMap(g => g.b || []), R1 = outer?.data?.roads || [];
      const places = outer?.places || [];
      for (const m of marks) {
        const [x, z] = m.xy; let b = null, bd = 40;
        const blds = [...nearIn(B0, x, z, 81), ...nearIn(B1, x, z, 81)], roads = [...nearIn(data.roads, x, z, 251, true), ...nearIn(R1, x, z, 251, true)];
        for (const o of blds) { const c = cen(o.p); if (Math.abs(c[0] - x) > 80 || Math.abs(c[1] - z) > 80) continue; if (inPoly(x, z, o.p)) { b = o; break; } const d = Math.min(...o.p.map(q => Math.hypot(q[0] - x, q[1] - z))); if (d < bd) { bd = d; b = o; } }
        const near = roads.filter(r => ROADS_OK(r) && r.p.some(q => Math.abs(q[0] - x) < 250 && Math.abs(q[1] - z) < 250));
        const d = b && doorOf(b.p, near); if (!d) continue;
        let pn = 'Valde', pd = Math.hypot(x, z) < 900 ? 0 : Infinity; for (const pl of places) { const dd = Math.hypot(pl.c[0] - x, pl.c[1] - z); if (dd < pd && dd < 1500) { pd = dd; pn = pl.name; } }
        const tipo = TIPO[m.tipo] ? m.tipo : 'casa', c = cen(b.p);
        // si cae en una de las del juego, manda la marca
        for (let i = list.length - 1; i >= 0; i--) if (!own.has(list[i].id) && Math.hypot(list[i].c[0] - c[0], list[i].c[1] - c[1]) < 3) list.splice(i, 1);
        list.push({ id: 'm' + hash(Math.round(x) + ',' + Math.round(z)), tipo, name: `${tipoOf(tipo)[0]} en ${pn}`, c, ...d, price: Math.max(50, Math.round(+m.precio || 2500)), cap: tipo === 'garaje' ? 1 : 2 });
      }
    }
    this.list = list; IDX = new WeakMap(); // (las rejillas solo hacían falta para buscar)
    for (const p of list) this.#marks(p);
    this.hint = ''; this.offer = null; this.offers = [];
  }
  own(p) { return this.state.own.includes(p.id); }
  // (1.82) mundo compartido: de quién es cada una según el servidor (mundo.php). Cada una se vende una sola vez
  ownerOf(p) { const r = this.remote?.[p.id]; return r && r.o !== this.me ? (r.n || 'otro jugador') : null; }
  setOwners(map, me) {
    this.remote = map || {}; this.me = me;
    for (const p of this.list) {
      const r = this.remote[p.id], mine = this.own(p);
      if (mine && !r) this.onClaim?.(p); // la compré antes de que hubiera mundo compartido: la reclamo
      else if (mine && r.o !== me) this.#lose(p, r.n);
      else if (!mine && r && r.o === me) { if (p.buyAsked) this.#bought(p); else { this.state.own.push(p.id); this.save(); } } // la compra llegó tarde (se cobra ahora) o es de otro dispositivo
      const look = this.own(p) ? 'mia' : this.ownerOf(p) || '';
      if (p.look !== look) { p.look = look; this.#marks(p); }
    }
  }
  // otro jugador la tenía comprada antes (de cuando cada uno tenía su mundo): se devuelve el dinero y los coches de dentro
  // van a otro garaje tuyo o se quedan en la calle, delante
  #lose(p, who) {
    this.state.own = this.state.own.filter(i => i !== p.id); this.wallet.money += p.price;
    const inside = this.state.cars[p.id] || []; delete this.state.cars[p.id];
    const out = [];
    for (const v of inside) { const g = this.room(p.spot[0], p.spot[1]); if (g) this.carsIn(g).push(v); else out.push(v); }
    if (out.length) this.onEvict?.(out, p);
    this.save(); this.toast(`🏠 ${p.name}`, `Ya era de ${who || 'otro jugador'}: te devolvemos ${p.price} €${inside.length ? (out.length ? '. Tus coches están delante, en la calle' : '. Tus coches están en otro garaje tuyo') : ''}`);
  }
  carsIn(p) { return this.state.cars[p.id] || (this.state.cars[p.id] = []); }
  // (3.3.43, Darío: «que el eléctrico se recargue cuando esté en nuestro garaje») batería de un coche guardado: el eléctrico
  // se enchufa al entrar y se carga entero en 20 min de juego real (un día del juego); los de gasolina, como los dejaste
  fuelOf(v) { const f = v.fuel ?? 1; return v.kind === 'ev' && v.at ? Math.min(1, f + (Date.now() - v.at) / 1.2e6) : f; }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch (_) {} this.onChange?.(); }
  // cartel de «SE VENDE» en la fachada junto a la puerta, o la plaza del garaje (verde) si ya es tuya
  #marks(p) {
    const T = this.world.terrain;
    if (p.sign) { this.scene.remove(p.sign); p.sign = null; } if (p.beam) { this.scene.remove(p.beam); p.beam = null; }
    if (!this.own(p)) {
      const who = this.ownerOf(p), g = new THREE.Group(), [x, z, h] = p.door, y = T.height(x, z);
      // (1.41, Darío) pegado a la fachada, al lado de la puerta, y no en un palo
      // (3.2.12, Darío: «carteles de Se Vende en las fachadas, que se vean») desde 2.10 la puerta está a 0,8 m de la pared y el
      // cartel, a 1,24 m hacia dentro, quedaba metido en el muro: ahora va a 6 cm de la pared, con marco y un poco de brillo
      const tex = who ? this.#soldTex(p, who) : this.#saleTex(p), board = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.57), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.18 })); board.position.set(0, 2.1, 0.035); g.add(board);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.65, 0.03), new THREE.MeshStandardMaterial({ color: who ? 0x2f5d8a : 0xc8261e, roughness: 0.6 })); frame.position.y = 2.1; g.add(frame);
      const wx = x - Math.sin(h) * 0.77, wz = z - Math.cos(h) * 0.77, wy = Math.max(T.height(wx, wz), y);
      g.position.set(wx + Math.cos(h) * 1.1, wy, wz - Math.sin(h) * 1.1); g.rotation.y = h; this.scene.add(g); p.sign = g;
    } else {
      const m = beam(0x47d16c); m.scale.set(1.1, 0.12, 1.1); m.position.set(p.spot[0], T.height(p.spot[0], p.spot[1]), p.spot[1]); m.visible = true; this.scene.add(m); p.beam = m;
    }
  }
  #soldTex(p, who) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 122; const g = c.getContext('2d');
    g.fillStyle = '#2f5d8a'; g.fillRect(0, 0, 256, 122); g.fillStyle = '#fff'; g.fillRect(6, 6, 244, 110);
    g.fillStyle = '#2f5d8a'; g.textAlign = 'center'; fitText(g, 'VENDID' + tipoOf(p.tipo)[2].toUpperCase(), 128, 40, 230, 50);
    g.fillStyle = '#222'; fitText(g, `de ${who}`, 128, 88, 230, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  #saleTex(p) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 122; const g = c.getContext('2d');
    g.fillStyle = '#c8261e'; g.fillRect(0, 0, 256, 122); g.fillStyle = '#fff'; g.fillRect(6, 6, 244, 110);
    g.fillStyle = '#c8261e'; g.textAlign = 'center'; fitText(g, 'SE VENDE', 128, 40, 230, 50);
    g.fillStyle = '#222'; fitText(g, `${tipoOf(p.tipo)[0]} · ${p.price} €`, 128, 88, 230, 36);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  get flags() { return this.list.map(p => { const who = !this.own(p) && this.ownerOf(p);
    return this.own(p) ? [p.spot[0], p.spot[1], 'micasa', `🏠 Es tuyo: ${p.name}`] : who ? [p.door[0], p.door[1], 'vendida', `🔒 ${p.name} · de ${who}`] : [p.door[0], p.door[1], 'casa', `🏷️ Se vende: ${p.name} · ${p.price} €`]; }); }
  // garaje con sitio libre (el más cercano a x, z)
  room(x = 0, z = 0) { let best = null, bd = Infinity; for (const p of this.list) if (this.own(p) && this.carsIn(p).length < p.cap) { const d = Math.hypot(p.spot[0] - x, p.spot[1] - z); if (d < bd) { bd = d; best = p; } } return best; }
  // guarda un coche (datos) en un garaje; why: 'guardar' (lo has dejado tú), 'grua' (abandonado) o 'boom' (ha explotado)
  store(c, p = this.room(c.pos.x, c.pos.z)) {
    if (!p) return false;
    this.carsIn(p).push({ kind: c.kind, color: c.color, fuel: +c.fuel.toFixed(3), at: Date.now(), health: Math.round(c.health), tune: c.tune || 0, deco: c.deco || null, pp: c.papeles ? 1 : 0, radio: c.radio ?? null });
    this.save(); return p;
  }
  // a pie: E junto a la puerta de una en venta (comprar) o junto a tu garaje (sacar un coche)
  tryUse(player, spawnVehicle, cars) {
    const P = player.pos;
    for (const p of this.list) {
      if (!this.own(p) && Math.hypot(P.x - p.door[0], P.z - p.door[1]) < 2.6) {
        const who = this.ownerOf(p);
        if (who) { this.toast(`🔒 ${p.name}`, `Ya está vendid${tipoOf(p.tipo)[2]}: es de ${who}`); this.sound?.('fail'); return true; }
        if (this.wallet.money < p.price) { this.toast(`🏠 ${p.name}`, `Cuesta ${p.price} € y tienes ${this.wallet.money} €`); this.sound?.('fail'); return true; }
        if (p.buying) return true;
        // (1.82) con mundo compartido, primero pregunta al servidor: si otro la ha comprado antes, ya no se vende
        if (this.buyRemote) {
          p.buying = p.buyAsked = true; this.toast(`🏠 ${p.name}`, 'Comprando…');
          this.buyRemote(p).then(r => {
            p.buying = false;
            if (this.own(p)) return; // ya ha llegado por el estado del mundo
            if (r.taken) { p.buyAsked = false; this.remote = { ...this.remote, [p.id]: { o: '', n: r.taken } }; p.look = r.taken; this.#marks(p); this.toast(`🔒 ${p.name}`, `Se te ha adelantado ${r.taken}: ya es suy${tipoOf(p.tipo)[2]}`); this.sound?.('fail'); }
            else if (!r.ok) { this.toast(`🏠 ${p.name}`, 'No hay conexión con el servidor: prueba otra vez en un momento'); this.sound?.('fail'); }
            else if (this.wallet.money < p.price) this.toast(`🏠 ${p.name}`, `Cuesta ${p.price} € y tienes ${this.wallet.money} €`);
            else this.#bought(p);
          });
          return true;
        }
        this.#bought(p); return true;
      }
      if (this.own(p) && this.carsIn(p).length && (Math.hypot(P.x - p.door[0], P.z - p.door[1]) < 2.6 || Math.hypot(P.x - p.spot[0], P.z - p.spot[1]) < 3)) {
        if (this.carsIn(p).length > 1) { this.#pick(p, spawnVehicle, cars); return true; } // (2.1, Darío) con varios, eliges cuál
        this.#takeOut(p, 0, spawnVehicle, cars); return true;
      }
    }
    return false;
  }
  #takeOut(p, i, spawnVehicle, cars) {
    const v = this.carsIn(p).splice(i, 1)[0]; if (!v) return null; const [sx, sz, sh] = p.out || p.spot;
    const busy = cars.some(o => Math.hypot(o.pos.x - sx, o.pos.z - sz) < 3.5), k = busy ? 6.5 : 0;
    const c = spawnVehicle(v.kind, v.color, sx + Math.sin(sh) * k, sz + Math.cos(sh) * k, sh);
    c.owned = true; c.papeles = v.pp !== 0; c.radio = v.radio ?? undefined; c.fuel = this.fuelOf(v); c.tune = v.tune || 0; if (v.deco) c.setDeco(v.deco); if (v.health < 100) { c.lastHit = 0; c.damage(100 - v.health, 0, 1.8); }
    this.save(); this.sound?.('ok'); this.toast('🚗 Fuera del garaje', `${this.carsIn(p).length ? `Te quedan ${this.carsIn(p).length} dentro` : 'El garaje queda vacío'}`);
    this.onOut?.(c); return c;
  }
  // lista de los coches que hay dentro (modelo, color, gasolina y daños) para sacar el que quieras
  #pick(p, spawnVehicle, cars) {
    document.getElementById('rankbox')?.remove();
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox';
    const hex = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0').slice(-6);
    box.innerHTML = `<div class="rk"><div class="rkh"><b>🏠 ${p.name}: ¿cuál sacas?</b><button data-r="x">✕</button></div><div class="it">${this.carsIn(p).map((v, i) => `<div class="ii"><i style="display:inline-block;width:28px;height:28px;border-radius:50%;background:${hex(v.color)};border:2px solid #0006"></i><div><b>${SPEC[v.kind]?.name || v.kind}</b><small>${v.kind === 'ev' ? `🔌 ${Math.round(this.fuelOf(v) * 100)} %${this.fuelOf(v) < 1 ? ' (cargando)' : ''}` : `⛽ ${Math.round((v.fuel ?? 1) * 100)} %`} · ${v.health < 100 ? `daños ${100 - Math.round(v.health)} %` : 'sin daños'}${v.tune ? ` · potencia ${v.tune}` : ''}</small></div><button data-i="${i}">Sacar</button></div>`).join('')}</div></div>`;
    box.querySelector('[data-r=x]').addEventListener('click', () => box.remove());
    for (const b of box.querySelectorAll('[data-i]')) b.addEventListener('click', () => { box.remove(); this.#takeOut(p, +b.dataset.i, spawnVehicle, cars); });
    document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  }
  #bought(p) {
    p.buyAsked = false; if (this.own(p)) return;
    this.wallet.money -= p.price; this.state.own.push(p.id); p.look = 'mia'; this.save(); this.#marks(p); this.sound?.('ok'); act(p.tipo === 'garaje' ? 'garaje' : 'casa', p.name.replace(/^\S+ en /, ''));
    this.toast(`🔑 ¡${tipoOf(p.tipo)[0]} comprad${tipoOf(p.tipo)[2]}!`, `-${p.price} € · Trae un coche a la plaza verde de delante para guardarlo (cabe${p.cap > 1 ? 'n ' + p.cap : ' 1'}). Si uno tuyo explota, la grúa lo trae aquí`);
  }
  // (1.73, Darío) reparar en tu propio garaje, al mismo precio que en el taller de Otero
  fixCost(health) { return Math.max(0, Math.round(Math.round(100 - health) * 3.5)); }
  update(dt, driving, player) {
    this.hint = ''; this.offer = null; this.offers = [];
    const P = driving ? driving.pos : player.pos, t = performance.now() / 1000;
    for (const p of this.list) {
      if (p.beam) p.beam.userData.col.material.opacity = 0.2 + 0.08 * Math.sin(t * 3);
      if (Math.abs(P.x - p.spot[0]) > 30 || Math.abs(P.z - p.spot[1]) > 30) continue;
      if (!driving) {
        if (!this.own(p) && Math.hypot(P.x - p.door[0], P.z - p.door[1]) < 2.6) { const who = this.ownerOf(p); this.hint = who ? `🔒 ${tipoOf(p.tipo)[0]} de ${who}` : `🏠 Comprar ${tipoOf(p.tipo)[1]} por ${p.price} € (E / 🚪)`; }
        else if (this.own(p) && (Math.hypot(P.x - p.door[0], P.z - p.door[1]) < 2.6 || Math.hypot(P.x - p.spot[0], P.z - p.spot[1]) < 3)) {
          const n = this.carsIn(p).length; this.hint = n ? `🏠 Sacar un coche del garaje (${n} dentro) (E / 🚪)` : '🏠 Tu garaje está vacío: trae un coche a la plaza verde';
          // un coche dañado dentro (lo ha traído la grúa o lo guardaste sin reparar): se puede arreglar aquí mismo
          const i = this.carsIn(p).findIndex(v => v.health < 100), v = this.carsIn(p)[i];
          if (v) {
            const fix = this.fixCost(v.health), m = this.wallet.money, dmg = Math.round(100 - v.health);
            this.offers.push({ id: `casafix:${p.id}:${i}`, text: m >= fix ? `🔧 Tienes un coche dañado en el garaje (daños ${dmg} %). Repararlo te cuesta ${fix} €. ¿Deseas repararlo?` : `🔧 Coche dañado en el garaje: repararlo cuesta ${fix} € y tienes ${m} €`,
              go: () => { if (this.wallet.money < fix) { this.sound?.('fail'); return; } this.wallet.money -= fix; v.health = 100; this.save(); this.sound?.('ok'); this.toast('🛠️ Coche reparado', `Como nuevo, en tu garaje: -${fix} €`); } });
          }
        }
      } else if (this.own(p) && Math.hypot(P.x - p.spot[0], P.z - p.spot[1]) < 4.5 && !driving.police && !driving.racer) {
        if (Math.abs(driving.speed) > 1.5) { this.hint = '🏠 Para en la plaza para guardar el coche'; continue; }
        if (this.carsIn(p).length >= p.cap) { this.hint = '🏠 El garaje está lleno'; continue; }
        // (1.60, Darío) un coche robado solo se puede guardar (y quedártelo) si antes lo has cambiado en el taller de Otero
        if (!driving.owned) { this.hint = '🚫 Este coche es robado: píntalo o tunéalo en el taller de Otero y entonces podrás guardarlo, ya como tuyo'; continue; }
        const dmg = Math.round(100 - driving.health), fix = this.fixCost(driving.health), m = this.wallet.money, car = driving;
        if (dmg > 0 && !car.burnt) {
          // primero pregunta si lo reparas; si dices que no, se ofrece guardarlo tal cual
          if (m >= fix) this.offers.push({ id: 'casafix:' + p.id, text: `🔧 Coche dañado (daños ${dmg} %). Repararlo te cuesta ${fix} €. ¿Deseas repararlo?`,
            go: () => { if (this.wallet.money < fix) return; this.wallet.money -= fix; car.repair(); this.sound?.('ok'); this.toast('🛠️ Reparado en tu garaje', `Como nuevo: -${fix} €`); this.onPark?.(car, p); } });
          this.offers.push({ id: 'casa:' + p.id, text: m >= fix ? '🏠 Guardar el coche sin reparar' : `🏠 Guardar el coche (repararlo cuesta ${fix} € y tienes ${m} €)`, go: () => this.onPark?.(car, p) });
        } else this.offers.push({ id: 'casa:' + p.id, text: '🏠 Guardar el coche en el garaje', go: () => this.onPark?.(car, p) });
      }
    }
    return this.hint;
  }
}
