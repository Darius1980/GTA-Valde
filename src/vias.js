import { PackedMap } from './spatial.js';
// (3.2.41) Por qué calle o carretera vas y a qué velocidad se puede ir por ella: cajita en pantalla con la señal de
// velocidad máxima (redonda, borde rojo), la matrícula de la carretera (N-631, ZA-912…) y el nombre de la calle.
// Los datos salen de OSM (tools/road_tags.py: ref, ms = velocidad máxima si OSM la tiene). Si no la tiene, la de la
// norma española: autovía 120, carretera 90, travesía 50, calle de un carril por sentido 30.
const NAMEK = { motorway: 'Autovía', motorway_link: 'Enlace', trunk: 'Carretera nacional', trunk_link: 'Enlace', primary: 'Carretera', primary_link: 'Enlace',
  secondary: 'Carretera', secondary_link: 'Enlace', tertiary: 'Carretera', tertiary_link: 'Enlace', unclassified: 'Carretera local', residential: 'Calle',
  living_street: 'Calle', service: 'Camino de servicio', track: 'Camino' };
// color de la placa de la carretera (como las de verdad): autovía azul, nacional roja, autonómica naranja, provincial amarilla
function refClass(ref) {
  if (/^(A|AP)-/.test(ref)) return 'ra';
  if (/^N-/.test(ref)) return 'rn';
  if (/^[A-Z]{2}-\d/.test(ref) || /^CL-/.test(ref)) return 'rc';
  return 'rp';
}
export class Vias {
  constructor({ region }) {
    this.region = region; this.cur = null; this.t = 0; this.shown = '';
    const roads = this.roads = region.all, G = this.G = 40; let grid = new Map();
    const key = (i, j) => i * 100003 + j;
    roads.forEach((r, ri) => {
      const P = r.p;
      for (let s = 0; s < P.length - 1; s++) {
        const [ax, az] = P[s], [bx, bz] = P[s + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / G));
        const seen = new Set();
        for (let k = 0; k <= n; k++) {
          const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, kk = key(Math.floor(x / G), Math.floor(z / G));
          if (seen.has(kk)) continue; seen.add(kk);
          let a = grid.get(kk); if (!a) grid.set(kk, a = []); a.push(ri, s);
        }
      }
    });
    this.key = key; this.grid = new PackedMap(grid); grid = null; // (3.3.10) en arrays con tipo (memoria; el Map lo retenía el cierre de key)
    const el = this.el = document.createElement('div'); el.id = 'roadbox'; el.hidden = true;
    el.innerHTML = '<i class="lim"></i><span class="ref"></span><b class="nm"></b>';
    document.body.appendChild(el);
    this.limEl = el.querySelector('.lim'); this.refEl = el.querySelector('.ref'); this.nmEl = el.querySelector('.nm');
  }
  // distancia de (x, z) a la vía r
  #dist(r, x, z) {
    const P = r.p; let bd = Infinity;
    for (let s = 0; s < P.length - 1; s++) bd = Math.min(bd, segD(x, z, P[s], P[s + 1]));
    return bd;
  }
  // la vía por la que se va (null si no hay ninguna debajo). Se mantiene la de antes mientras se siga encima (cruces)
  at(x, z, heading = null) {
    if (this.cur && this.#dist(this.cur, x, z) < this.cur.w / 2 + 2.5) return this.cur;
    const a = this.grid.get(this.key(Math.floor(x / this.G), Math.floor(z / this.G))); let best = null, bs = Infinity;
    if (a) for (let i = 0; i < a.length; i += 2) {
      const r = this.roads[a[i]], P = r.p, s = a[i + 1], d = segD(x, z, P[s], P[s + 1]);
      if (d > r.w / 2 + 2) continue;
      // en un cruce gana la vía que lleva la dirección del coche
      let sc = d;
      if (heading != null) { const dx = P[s + 1][0] - P[s][0], dz = P[s + 1][1] - P[s][1], L = Math.hypot(dx, dz) || 1; sc -= 3 * Math.abs((dx * Math.sin(heading) + dz * Math.cos(heading)) / L); }
      if (sc < bs) { bs = sc; best = r; }
    }
    return best;
  }
  // velocidad máxima de la vía en ese punto (km/h); null en caminos de tierra
  limit(r, x, z) {
    if (r.ms) return r.ms;
    const k = r.k;
    if (k === 'track' || r.s === 'dirt') return null;
    if (k === 'motorway') return 120;
    if (/_link$/.test(k)) return k === 'motorway_link' ? 60 : 50;
    if (k === 'living_street') return 20;
    if (k === 'service') return 20;
    if (k === 'residential') return 30;
    const v = this.region.villageAt(x, z, 600), inTown = v && Math.hypot(v.c[0] - x, v.c[1] - z) < (v.main ? 420 : v.big ? 330 : 220);
    if (inTown) return 50;
    return k === 'unclassified' ? 70 : 90;
  }
  // cada pocos fotogramas: qué se enseña. o = {x, z, heading, kmh} o null (sin cajita: avión, dentro de un edificio…)
  update(o, dt) {
    if ((this.t -= dt) > 0 && o) { this.#over(o); return; }
    this.t = 0.25;
    const r = o ? this.at(o.x, o.z, o.car ? o.heading : null) : null; this.cur = r;
    if (!r) { if (!this.el.hidden) this.el.hidden = true; this.shown = ''; return; }
    const lim = o.car ? this.limit(r, o.x, o.z) : null, ref = r.ref || '';
    let name = r.name || '';
    if (!name && !ref) name = NAMEK[r.k] || 'Camino';
    const sig = `${lim}|${ref}|${name}`;
    if (sig !== this.shown) {
      this.shown = sig; this.lim = lim;
      this.limEl.textContent = lim || ''; this.limEl.hidden = !lim;
      this.refEl.textContent = ref; this.refEl.className = 'ref ' + (ref ? refClass(ref) : ''); this.refEl.hidden = !ref;
      this.nmEl.textContent = name; this.nmEl.hidden = !name || name === ref;
    }
    if (this.el.hidden) this.el.hidden = false;
    this.#over(o);
  }
  // por encima del límite (con un margen) la señal parpadea
  #over(o) { const over = !!(this.lim && o.car && o.kmh > this.lim + 5); if (over !== this.overOn) { this.overOn = over; this.el.classList.toggle('over', over); } }
}
function segD(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1e-9;
  const u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L));
  return Math.hypot(x - a[0] - u * dx, z - a[1] - u * dz);
}
