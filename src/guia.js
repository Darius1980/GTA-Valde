// (3.3, «a lo Garmin») Abajo en el centro, al ir en coche:
// - siguiendo una ruta: el próximo cruce donde hay que girar (o seguir), con la distancia, la flecha y los carriles
//   si OSM los tiene (turn:lanes);
// - siempre: el próximo cartel de dirección o de salida que tienes delante (senales.json), en grande, para leerlo
//   con calma; con ruta, la fila por la que hay que ir resaltada. Se queda unos segundos después de pasarlo.
import { lineas } from './senales.js';
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ARROW = { l: '⬅', s: '⬆', r: '➡', sl: '⬉', sr: '⬈', u: '⮌' };
const LANE = { left: 'l', slight_left: 'sl', sharp_left: 'l', through: 's', right: 'r', slight_right: 'sr', sharp_right: 'r', reverse: 'u', merge_to_left: 's', merge_to_right: 's', none: 's', '': 's' };
const refCls = (r) => /^(A|AP)-/.test(r) ? 'ra' : /^N-/.test(r) ? 'rn' : /^[A-Z]{2}-\d/.test(r) || /^CL-/.test(r) ? 'rc' : 'rp';
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// flecha del cartel (como la pintada en la señal): l / s / r
const SVG = { l: -90, s: 0, r: 90 };
const svgArrow = (k) => `<svg viewBox="-50 -50 100 100" class="sa"><path transform="rotate(${SVG[k] ?? 0})" d="M0 -46 L38 -4 L13 -4 L13 46 L-13 46 L-13 -4 L-38 -4 Z" fill="currentColor"/></svg>`;

export class Guia {
  constructor({ region, senales, vias }) {
    Object.assign(this, { region, senales, vias }); this.t = 0; this.sig = ''; this.sign = null; this.keep = 0;
    const el = this.el = document.createElement('div'); el.id = 'guia'; el.hidden = true; document.body.appendChild(el);
  }
  // giro en el vértice k de la ruta: 'l' / 'sl' / 's' / 'sr' / 'r' / 'u', y el ángulo
  #turn(R, k) {
    const a = R[k - 1], b = R[k]; let c = null;
    for (let q = k + 1; q < R.length; q++) if (Math.hypot(R[q][0] - b[0], R[q][1] - b[1]) > 12) { c = R[q]; break; }
    if (!c) return null;
    const h1 = Math.atan2(b[0] - a[0], -(b[1] - a[1])), h2 = Math.atan2(c[0] - b[0], -(c[1] - b[1]));
    const d = wrap(h2 - h1), A = Math.abs(d);
    return { d, kind: A < 0.35 ? 's' : A > 2.6 ? 'u' : A < 0.9 ? (d > 0 ? 'sr' : 'sl') : d > 0 ? 'r' : 'l' };
  }
  #degree(x, z) { const R = this.region, n = R.nearest(x, z, 4); return n < 0 ? 0 : R.off[n + 1] - R.off[n]; }
  // el próximo cruce de la ruta (o null)
  #maneuver(o, route) {
    if (!route || route.length < 3) return null;
    let k0 = 0, bd = Infinity; for (let k = 0; k < Math.min(route.length, 80); k++) { const d = Math.hypot(route[k][0] - o.x, route[k][1] - o.z); if (d < bd) { bd = d; k0 = k; } }
    let acc = Math.hypot(route[Math.min(k0 + 1, route.length - 1)][0] - o.x, route[Math.min(k0 + 1, route.length - 1)][1] - o.z), hit = null;
    for (let k = k0 + 1; k < route.length - 1 && acc < 900; k++) {
      const [x, z] = route[k];
      if (this.#degree(x, z) >= 3) { const t = this.#turn(route, k); if (t && (t.kind !== 's' || acc > 120)) { hit = { k, x, z, ...t, dist: acc }; if (t.kind !== 's') break; } }
      if (hit && hit.kind === 's' && acc > 400) break;
      acc += Math.hypot(route[k + 1][0] - x, route[k + 1][1] - z);
    }
    if (!hit || hit.kind === 's' && hit.dist > 400) return null;
    hit.hd = Math.atan2(route[hit.k][0] - route[hit.k - 1][0], route[hit.k][1] - route[hit.k - 1][1]);
    return hit;
  }
  // el cartel (de dirección o de salida) que tienes delante a menos de 170 m, mirando hacia ti
  #ahead(o) {
    const fx = Math.sin(o.heading), fz = Math.cos(o.heading); let best = null, bd = 170;
    for (const s of this.senales?.near?.(o.x + fx * 80, o.z + fz * 80, 100) || []) {
      if (!'DSEFA'.includes(s[0])) continue; // (3.3.22) también las de entrada y salida de poblado
      const vx = s[1] - o.x, vz = s[2] - o.z, al = vx * fx + vz * fz, lat = Math.abs(vx * fz - vz * fx);
      if (al < -4 || al > bd || lat > 16) continue;
      if (Math.abs(wrap(s[3] - o.heading - Math.PI)) > 0.75) continue; // de cara a quien viene
      best = s; bd = al;
    }
    return best;
  }
  update(o, route, dt) {
    if ((this.t -= dt) > 0) return; const step = 0.25; this.t = step;
    if (!o) { this.sign = null; this.keep = 0; if (!this.el.hidden) this.el.hidden = true; this.sig = ''; return; }
    // el cartel: el que viene; el que acabas de pasar se queda 5 s
    const s = this.#ahead(o);
    if (s) { this.sign = s; this.keep = 5; } else if (this.sign && (this.keep -= step) <= 0) this.sign = null;
    const hit = this.#maneuver(o, route);
    // con ruta, si no hay cartel a la vista, el del cruce al que vas (si lo hay)
    let sign = this.sign;
    if (!sign && hit && hit.dist < 400) for (const q of this.senales?.near?.(hit.x, hit.z, 140) || []) {
      if (q[0] !== 'D') continue; if (Math.abs(wrap(q[3] - hit.hd - Math.PI)) > 0.8) continue; sign = q; break;
    }
    if (!hit && !sign) { if (!this.el.hidden) this.el.hidden = true; this.sig = ''; return; }
    let html = '', sig = '';
    if (hit) {
      const r = this.vias?.cur, tl = r?.tl ? r.tl.split('|').map(t => t.split(';').map(x => LANE[x] || 's')) : null;
      const ok = (L) => L.some(a => a === hit.kind || (hit.kind.length > 1 && a === hit.kind[1]) || (hit.kind.length === 1 && a === 's' + hit.kind));
      const dist = hit.dist < 50 ? 'Ahora' : hit.dist < 1000 ? `${Math.round(hit.dist / 10) * 10} m` : `${(hit.dist / 1000).toFixed(1).replace('.', ',')} km`;
      const verb = { l: 'Gira a la izquierda', r: 'Gira a la derecha', sl: 'Mantente a la izquierda', sr: 'Mantente a la derecha', s: 'Sigue recto', u: 'Cambia de sentido' }[hit.kind];
      html += `<div class="man"><div class="ar">${ARROW[hit.kind]}</div><div class="tx"><b>${dist}</b><span>${verb}</span></div>` +
        (tl && tl.length > 1 ? `<div class="lanes">${tl.map(L => `<span class="${ok(L) ? 'on' : ''}">${L.map(a => ARROW[a]).join('')}</span>`).join('')}</div>` : '') + '</div>';
      sig += `${hit.kind}|${dist}|${tl ? r.tl : ''}`;
    }
    if (sign) {
      const want = hit && hit.dist < 400 ? (hit.kind === 'sl' || hit.kind === 'sr' || hit.kind === 'u' ? null : hit.kind) : null;
      if (sign[0] === 'D') {
        const rows = sign[5];
        html += `<div class="card ${sign[4] === 'b' ? 'blue' : ''}">` + rows.map(rw => `<div class="row ${want ? (rw[0] === want ? 'on' : 'off') : ''}">${svgArrow(rw[0])}<b>${esc(rw[1])}</b>` +
          (rw[3] ? `<i class="ref ${refCls(rw[3])}">${esc(rw[3])}</i>` : '') + `<span class="km">${rw[2]}</span></div>`).join('') + '</div>';
      } else if (sign[0] === 'A') { // entrada a la autovía
        html += `<div class="card ${/^(A|AP)-/.test(sign[4]) ? 'blue' : ''} acc"><div class="row">${sign[4] ? `<i class="ref ${refCls(sign[4])}">${esc(sign[4])}</i>` : '<small>AUTOVÍA</small>'}</div>` +
          sign[5].map(([n, km]) => `<div class="row">${svgArrow('s')}<b>${esc(n)}</b>${km ? `<span class="km">${km}</span>` : ''}</div>`).join('') + '</div>';
      } else if (sign[0] === 'E' || sign[0] === 'F') { // (3.3.22) entrada / fin de poblado, como la placa de la carretera
        html += `<div class="card pob ${sign[0] === 'F' ? 'fin' : ''}">` + lineas(sign[4]).map((l, i) => `<b class="l${i}">${esc(l)}</b>`).join('') + '</div>';
      } else { // salida de autovía
        html += `<div class="card blue exit"><div class="row">${sign[4] ? `<i class="jn">${esc(sign[4])}</i>` : ''}<small>SALIDA</small>${sign[6] ? `<i class="ref ${refCls(sign[6].split(';')[0])}">${esc(sign[6].split(';')[0])}</i>` : ''}</div>` +
          `<div class="row">${svgArrow('r')}<b>${esc(sign[5])}</b></div></div>`;
      }
      sig += `|${sign[1]},${sign[2]}|${want}`;
    }
    if (sig === this.sig && !this.el.hidden) return; this.sig = sig;
    this.el.innerHTML = html; this.el.hidden = false;
  }
}
