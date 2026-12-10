// (3.3, «a lo Garmin») Siguiendo una ruta en coche: el próximo cruce donde hay que girar (o seguir), con la distancia,
// la flecha, lo que pone el cartel de ese cruce (senales.json) y los carriles si OSM los tiene (turn:lanes).
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ARROW = { l: '⬅', s: '⬆', r: '➡', sl: '⬉', sr: '⬈', u: '⮌' };
const LANE = { left: 'l', slight_left: 'sl', sharp_left: 'l', through: 's', right: 'r', slight_right: 'sr', sharp_right: 'r', reverse: 'u', merge_to_left: 's', merge_to_right: 's', none: 's', '': 's' };

export class Guia {
  constructor({ region, senales, vias }) {
    Object.assign(this, { region, senales, vias }); this.t = 0; this.sig = '';
    const el = this.el = document.createElement('div'); el.id = 'guia'; el.hidden = true; document.body.appendChild(el);
  }
  // giro en el vértice k de la ruta: 'l' / 'sl' / 's' / 'sr' / 'r' / 'u', y el ángulo
  #turn(R, k) {
    const a = R[k - 1], b = R[k]; let c = null;
    for (let q = k + 1; q < R.length; q++) if (Math.hypot(R[q][0] - b[0], R[q][1] - b[1]) > 12) { c = R[q]; break; }
    if (!c) return null;
    const h1 = Math.atan2(b[0] - a[0], -(b[1] - a[1])), h2 = Math.atan2(c[0] - b[0], -(c[1] - b[1]));
    const d = Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1)), A = Math.abs(d);
    return { d, kind: A < 0.35 ? 's' : A > 2.6 ? 'u' : A < 0.9 ? (d > 0 ? 'sr' : 'sl') : d > 0 ? 'r' : 'l' };
  }
  #degree(x, z) { const R = this.region, n = R.nearest(x, z, 4); return n < 0 ? 0 : R.off[n + 1] - R.off[n]; }
  update(o, route, dt) {
    if ((this.t -= dt) > 0) return; this.t = 0.4;
    if (!o || !route || route.length < 3) { if (!this.el.hidden) this.el.hidden = true; this.sig = ''; return; }
    // el punto de la ruta más cercano, y de ahí hacia delante, el primer cruce (3+ vías) a menos de 900 m
    let k0 = 0, bd = Infinity; for (let k = 0; k < Math.min(route.length, 80); k++) { const d = Math.hypot(route[k][0] - o.x, route[k][1] - o.z); if (d < bd) { bd = d; k0 = k; } }
    let acc = Math.hypot(route[Math.min(k0 + 1, route.length - 1)][0] - o.x, route[Math.min(k0 + 1, route.length - 1)][1] - o.z), hit = null;
    for (let k = k0 + 1; k < route.length - 1 && acc < 900; k++) {
      const [x, z] = route[k];
      if (this.#degree(x, z) >= 3) { const t = this.#turn(route, k); if (t && (t.kind !== 's' || acc > 120)) { hit = { k, x, z, ...t, dist: acc }; if (t.kind !== 's') break; } }
      if (hit && hit.kind === 's' && acc > 400) break;
      acc += Math.hypot(route[k + 1][0] - x, route[k + 1][1] - z);
    }
    if (!hit || hit.kind === 's' && hit.dist > 400) { if (!this.el.hidden) this.el.hidden = true; this.sig = ''; return; }
    // el cartel de ese cruce: el más cercano a menos de 140 m que mira hacia quien llega
    let rows = null, blue = false;
    const hd = Math.atan2(route[hit.k][0] - route[hit.k - 1][0], route[hit.k][1] - route[hit.k - 1][1]);
    for (const s of this.senales?.near?.(hit.x, hit.z, 140) || []) {
      if (s[0] !== 'D') continue; const df = Math.abs(Math.atan2(Math.sin(s[3] - hd - Math.PI), Math.cos(s[3] - hd - Math.PI))); if (df > 0.8) continue;
      const want = hit.kind[hit.kind.length - 1]; rows = s[5].filter(r => r[0] === want); if (!rows.length) rows = null; blue = s[4] === 'b'; break;
    }
    // carriles de la vía por la que se llega (OSM turn:lanes): resaltados los que sirven
    const r = this.vias?.cur, tl = r?.tl ? r.tl.split('|').map(t => t.split(';').map(x => LANE[x] || 's')) : null;
    const ok = (L) => L.some(a => a === hit.kind || (hit.kind.length > 1 && a === hit.kind[1]) || (hit.kind.length === 1 && a === 's' + hit.kind));
    const dist = hit.dist < 50 ? 'Ahora' : hit.dist < 1000 ? `${Math.round(hit.dist / 10) * 10} m` : `${(hit.dist / 1000).toFixed(1).replace('.', ',')} km`;
    const verb = { l: 'Gira a la izquierda', r: 'Gira a la derecha', sl: 'Mantente a la izquierda', sr: 'Mantente a la derecha', s: 'Sigue recto', u: 'Cambia de sentido' }[hit.kind];
    const sig = `${hit.kind}|${dist}|${rows ? rows.map(r => r[1]).join() : ''}|${tl ? r.tl : ''}`;
    if (sig === this.sig && !this.el.hidden) return; this.sig = sig;
    this.el.className = blue ? 'blue' : '';
    this.el.innerHTML = `<div class="ar">${ARROW[hit.kind]}</div><div class="tx"><b>${dist}</b><span>${verb}</span>` +
      (rows ? rows.slice(0, 2).map(r => `<em>${r[3] ? `<i class="ref ${/^(A|AP)-/.test(r[3]) ? 'ra' : /^N-/.test(r[3]) ? 'rn' : /^[A-Z]{2}-\d/.test(r[3]) || /^CL-/.test(r[3]) ? 'rc' : 'rp'}">${esc(r[3])}</i>` : ''}${esc(r[1])} <small>${r[2]} km</small></em>`).join('') : '') + '</div>' +
      (tl && tl.length > 1 ? `<div class="lanes">${tl.map(L => `<span class="${ok(L) ? 'on' : ''}">${L.map(a => ARROW[a]).join('')}</span>`).join('')}</div>` : '');
    this.el.hidden = false;
  }
}
