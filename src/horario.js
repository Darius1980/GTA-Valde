// (3.3.38, Darío: «si yo veo llegar un tren, ese tren también tiene que verlo la otra persona; que no vayan todos por la
// misma vía, más espaciados, y que esperen en ciertos tramos para que no choquen») Horario fijo de los trenes, igual para
// todos los jugadores: la posición de cada tren sale solo del reloj común (segundos del servidor, Online.srvNow) y de los
// datos de la vía, que son los mismos en todos los ordenadores. Nada se simula paso a paso, así que no se desfasa.
//
// Cada línea es una «marcha tipo» (fases: correr de una parada a la siguiente o estar parado) que se repite cada H
// segundos, desplazada fase φ. En un tramo de vía única los dos sentidos se reparten el tiempo de cada periodo: el
// tren que encontraría al otro dentro del tramo espera en la estación anterior (en el apeadero de cruce) lo que haga falta.

// marcha entre dos puntos separados d m: sale a v0 y llega a v1 (0 parado o V), acelera a, frena b, punta V
export function marcha(d, v0, v1, V, a, b) {
  let vp = Math.sqrt(Math.max(0, (2 * a * b * d + b * v0 * v0 + a * v1 * v1) / (a + b)));
  vp = Math.max(Math.min(V, vp), v0, v1, 0.5);
  const t1 = (vp - v0) / a, d1 = (vp * vp - v0 * v0) / (2 * a), t3 = (vp - v1) / b, d3 = (vp * vp - v1 * v1) / (2 * b);
  const d2 = Math.max(0, d - d1 - d3), t2 = d2 / vp;
  return {
    d, T: t1 + t2 + t3,
    at(t, o) {
      if (t <= 0) { o.x = 0; o.v = v0; return o; }
      if (t < t1) { o.x = v0 * t + a * t * t / 2; o.v = v0 + a * t; }
      else if (t < t1 + t2) { o.x = d1 + vp * (t - t1); o.v = vp; }
      else { const u = Math.min(t3, t - t1 - t2); o.x = Math.min(d, d1 + d2 + vp * u - b * u * u / 2); o.v = Math.max(v1, vp - b * u); }
      return o;
    },
  };
}

// marcha tipo: paradas [{ u, dwell, wait }] a lo largo del camino (u crece); empieza en u0 a v0 y acaba en u1 a v1.
// Si la primera parada está en u0, el tren empieza parado en ella.
export function servicio({ u0, v0 = 0, stops, u1, v1 = 0, V, a, b }) {
  const ph = []; let t = 0, u = u0, v = v0;
  const run = (to, vEnd, from, toI) => { const m = marcha(to - u, v, vEnd, V, a, b); ph.push({ k: 'run', t0: t, t1: t + m.T, u0: u, m, from, to: toI }); t += m.T; u = to; v = vEnd; };
  stops.forEach((st, i) => {
    if (st.u > u + 0.01 || i > 0) run(st.u, 0, i - 1, i);
    if (st.dwell > 0) { ph.push({ k: 'dwell', t0: t, t1: t + st.dwell, u, i }); t += st.dwell; }
    if (st.wait > 0) { ph.push({ k: 'ready', t0: t, t1: t + st.wait, u, i }); t += st.wait; }
  });
  if (u1 > u + 0.01) run(u1, v1, stops.length - 1, stops.length);
  return { ph, T: t };
}

// estado del tren τ s después de empezar su marcha (o = { u, v, mode, timer, stop, from, to })
const _m = { x: 0, v: 0 };
export function estado(svc, tau, o = {}) {
  const P = svc.ph; let p = P[P.length - 1];
  for (const q of P) if (tau < q.t1) { p = q; break; }
  if (p.k === 'run') {
    p.m.at(Math.max(0, tau - p.t0), _m); o.u = p.u0 + _m.x; o.v = _m.v; o.mode = 'run'; o.timer = 0; o.stop = -1; o.from = p.from; o.to = p.to;
  } else {
    o.u = p.u; o.v = 0; o.mode = p.k; o.stop = p.i; o.from = p.i; o.to = p.i + 1;
    // parado: lo que falta para salir (la espera de cruce va después de la parada normal)
    let end = p.t1; if (p.k === 'dwell') { const nx = P[P.indexOf(p) + 1]; if (nx?.k === 'ready') end = nx.t1; }
    o.timer = Math.max(0, end - tau); o.ready = p.k === 'ready' ? Math.max(0, p.t1 - tau) : 0;
  }
  return o;
}

// instante (τ) en que la cabeza pasa por u (la primera vez); con la marcha tipo es monótono
export function cuando(svc, u) {
  for (const p of svc.ph) {
    if (p.k !== 'run') { if (Math.abs(p.u - u) < 0.01) return p.t0; continue; }
    const uEnd = p.u0 + p.m.d; if (u > uEnd + 0.01) continue;
    if (u <= p.u0) return p.t0;
    let lo = p.t0, hi = p.t1; for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; p.m.at(mid - p.t0, _m); if (p.u0 + _m.x < u) lo = mid; else hi = mid; }
    return hi;
  }
  return svc.T;
}

// ¿se pisan los intervalos [a0,a1] y [b0,b1] repetidos cada H (con margen M)?
export function pisan(a0, a1, b0, b1, H, M) {
  const L1 = a1 - a0 + 2 * M, L2 = b1 - b0 + 2 * M; if (L1 + L2 >= 2 * H) return true;
  const d = (((b0 - M) - (a0 - M)) % H + H) % H; // inicio del segundo respecto del primero, en [0,H)
  return d < L1 || d + L2 > H;
}
// primer t ≥ t0 tal que [t, t+len] no pisa ninguno de los intervalos (repetidos cada H)
export function hueco(t0, len, busy, H, M) {
  let t = t0;
  for (let it = 0; it < 64; it++) {
    const c = busy.find(([a, b]) => pisan(t, t + len, a, b, H, M)); if (!c) return t;
    const [, b] = c; let j = Math.ceil((t - b - 2 * M) / H), next = b + j * H + 2 * M; // espera a que acabe la vez que estorba
    if (next <= t) next += H; t = next;
  }
  return t;
}

// Regional (vía única con apeadero de cruce en cada estación). nodes: puntos de parada a lo largo de la vía (el primero
// y el último, fuera del mapa). Los que van hacia Puebla (dir +1) no esperan nunca; los que van hacia Zamora (dir -1)
// salen con la fase φ que menos esperas da y, si en el tramo siguiente se encontrarían con uno de frente, esperan en la
// estación. H = 1 hora: salen cada hora a la misma hora (con 35–45 min habría esperas de cruce de 9–17 min).
export const REGP = { V: 33, A: 0.65, DWELL: 40, M: 30, H: 3600 };
export function horarioRegional(nodes, P = REGP) {
  const m = nodes.length - 1, R = [];
  for (let i = 0; i < m; i++) R.push(marcha(nodes[i + 1] - nodes[i], 0, 0, P.V, P.A, P.A).T);
  const H = P.H || Math.max(1800, Math.ceil((2 * Math.max(...R) + 4 * P.M + 60) / 300) * 300);
  const dw = (i) => i > 0 && i < m ? P.DWELL : 0;
  // las esperas de los que bajan a Zamora salen solas, buscando hueco tramo a tramo
  const mkPlus = (wp) => servicio({ u0: 0, stops: nodes.map((n, i) => ({ u: n - nodes[0], dwell: dw(i), wait: wp[i] })), u1: nodes[m] - nodes[0], V: P.V, a: P.A, b: P.A });
  const evalP = (wp) => {
    const plus = mkPlus(wp), busy = []; for (const p of plus.ph) if (p.k === 'run') busy[p.from] = [[p.t0, p.t1]]; // tramo i (de la parada i a la i+1)
    const plan = (phi) => { // sentido contrario: de la parada m a la 0
      let t = 0, tot = 0; const waits = new Array(m + 1).fill(0);
      for (let j = m; j > 0; j--) {
        t += dw(j); const go = hueco(phi + t, R[j - 1], busy[j - 1], H, P.M) - phi;
        waits[j] = go - t; tot += (j === m ? 0.2 : 1) * waits[j]; t = go + R[j - 1];
      }
      return { tot, waits };
    };
    let best = null; for (let phi = 0; phi < H; phi += 30) { const r = plan(phi); if (!best || r.tot < best.tot - 1e-6) best = { phi, ...r }; }
    best.tot += wp.reduce((x, w, i) => x + (i === 0 ? 0.2 : 1) * w, 0); best.plus = plus; return best;
  };
  const wp = new Array(m + 1).fill(0), best = evalP(wp); // (probado: dejar esperar también a los que suben no mejora)
  const plus = best.plus;
  const minus = servicio({ u0: 0, stops: nodes.map((_, k) => { const j = m - k; return { u: nodes[m] - nodes[j], dwell: dw(j), wait: best.waits[j] }; }), u1: nodes[m] - nodes[0], V: P.V, a: P.A, b: P.A });
  return { H, phi: best.phi, plus, minus, waits: best.waits, waitsPlus: [...wp] };
}
