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
    const [, b] = c; let j = Math.ceil((t - b - 2 * M) / H), next = b + j * H + 2 * M + 0.01; // espera a que acabe la vez que estorba (+0,01 s: justo en el borde, por redondeo, seguía «pisando» y saltaba un periodo entero)
    if (next <= t) next += H; t = next;
  }
  return t;
}

// Regional (vía única con vía de cruce en cada estación y, desde 3.3.96, también en apartaderos sin andén entre estaciones
// lejanas: así los tramos de vía única son cortos y caben más trenes). nodes: puntos de cruce a lo largo de la vía (el
// primero y el último, fuera del mapa); tipos[i]: 'st' estación, 'ap' apartadero (solo se para si tiene que esperar el
// cruce), 'fin' extremo. Los que van hacia Puebla (dir +1) no esperan nunca; los que van hacia Zamora (dir -1) salen con
// la fase φ que menos esperas da y, si en el tramo siguiente se encontrarían con uno de frente, esperan en el cruce.
// (3.3.96, Darío: «que los trenes aparezcan con más frecuencia») H = 15 min (antes 1 hora).
export const REGP = { V: 33, A: 0.65, DWELL: 40, M: 15, H: 900 };
// instante en que la cabeza sale de u: si para allí, al acabar la parada; si no, al pasar por él
function sale(svc, u) {
  let t = null; for (const p of svc.ph) if (p.k !== 'run' && Math.abs(p.u - u) < 0.01) t = p.t1;
  return t ?? cuando(svc, u);
}
export function horarioRegional(nodes, P = REGP, tipos = null, phi0 = null) {
  const m = nodes.length - 1, H = P.H, tp = tipos || nodes.map((_, i) => i === 0 || i === m ? 'fin' : 'st');
  const dw = (i) => tp[i] === 'st' ? P.DWELL : 0;
  const isStop = (i) => tp[i] !== 'ap';
  // hacia Puebla: para en las estaciones y pasa sin parar por los apartaderos
  const pIdx = nodes.map((_, i) => i).filter(isStop);
  const plus = servicio({ u0: 0, stops: pIdx.map(i => ({ u: nodes[i] - nodes[0], dwell: dw(i), wait: 0 })), u1: nodes[m] - nodes[0], V: P.V, a: P.A, b: P.A });
  plus.nodes = pIdx;
  const busy = []; for (let i = 0; i < m; i++) busy[i] = [[sale(plus, nodes[i] - nodes[0]), cuando(plus, nodes[i + 1] - nodes[0])]]; // tramo i: del cruce i al i+1
  const U = (j) => nodes[m] - nodes[j];
  const mkMinus = (st) => { const idx = []; for (let j = m; j >= 0; j--) if (st.has(j)) idx.push(j);
    const s = servicio({ u0: 0, stops: idx.map(j => ({ u: U(j), dwell: dw(j), wait: st.get(j) })), u1: U(0), V: P.V, a: P.A, b: P.A }); s.nodes = idx; return s; };
  const plan = (phi) => { // de m a 0, tramo a tramo: si se encontraría con uno de frente, espera en el cruce de antes
    const st = new Map(); for (let j = 0; j <= m; j++) if (isStop(j)) st.set(j, 0);
    let svc = mkMinus(st), ok = false;
    for (let pass = 0; pass < 6 && !ok; pass++) { ok = true; // (parar en un apartadero retrasa la llegada al tramo de antes: se repasa)
      for (let j = m; j > 0; j--) {
        for (let it = 0; it < 4; it++) {
          const s0 = sale(svc, U(j)), len = cuando(svc, U(j - 1)) - s0, go = hueco(phi + s0, len, busy[j - 1], H, P.M) - phi;
          if (go <= s0 + 0.5) break;
          ok = false;
          if (!st.has(j)) { st.set(j, 0); svc = mkMinus(st); continue; } // para en el apartadero y vuelve a mirar
          st.set(j, st.get(j) + (go - s0)); svc = mkMinus(st);
        }
      }
    }
    if (!ok) return { tot: Infinity, st, svc };
    let tot = 0; for (const [j, w] of st) tot += (j === m ? 0.2 : 1) * w + (tp[j] === 'ap' ? 60 : 0); // parar en un apartadero cuesta
    return { tot, st, svc };
  };
  let best = null; for (let phi = phi0 ?? 0; phi < (phi0 != null ? phi0 + 1 : H); phi += 30) { const r = plan(phi); if (!best || r.tot < best.tot - 1e-6) best = { phi, ...r }; }
  const waits = new Array(m + 1).fill(0); for (const [j, w] of best.st) waits[j] = w;
  return { H, phi: best.phi, plus, minus: best.svc, waits, tipos: tp };
}

// (3.3.96) apartaderos de cruce, puestos donde se cruzan los trenes. Para cada fase φ del que baja a Zamora se le hace
// recorrer la línea: cuando se va a encontrar con uno de frente, se busca el primer sitio para cruzarse antes del
// encuentro (una estación, o un apartadero nuevo en un sitio sin puente ni túnel y lejos de las estaciones) al que llegue
// con tiempo, y allí espera a que pase el otro. Se queda la fase que antes llega. Sale lo mismo en todos los ordenadores:
// solo depende de la vía. t: vía del regional (p, f, stations); devuelve t.cruces = { loops, nodes, tipos, h }
export function horarioConCruces(t, P = REGP, half = 170) {
  if (t.cruces) return t.cruces;
  const Q = t.p, acc = [0]; for (let k = 1; k < Q.length; k++) acc.push(acc[k - 1] + Math.hypot(Q[k][0] - Q[k - 1][0], Q[k][1] - Q[k - 1][1]));
  const len = acc[acc.length - 1], H = P.H, M = P.M, ST = t.stations.map(st => st.s), E0 = -600, E1 = len + 600;
  const bad = []; for (let k = 0; k < Q.length; k++) if (t.f[k] !== 'n') bad.push(acc[k]);
  const site = (s, loops) => s > half + 200 && s < len - half - 200 && !bad.some(x => x > s - half - 60 && x < s + half + 60)
    && !ST.some(x => Math.abs(x - s) < half + 300) && !loops.some(x => Math.abs(x - s) < 2 * half + 300);
  const V = { V: P.V, a: P.A, b: P.A };
  const plus = servicio({ u0: 0, stops: [E0, ...ST, E1].map((s, i, A) => ({ u: s - E0, dwell: i > 0 && i < A.length - 1 ? P.DWELL : 0 })), u1: E1 - E0, ...V });
  const Tp = (s) => cuando(plus, s - E0), o = {}, sP = (tau) => E0 + estado(plus, tau, o).u;
  const walk = (phi) => {
    const loops = []; let c = E1, tDep = phi, guard = 0;
    while (c > 0 && guard++ < 60) {
      // marcha libre desde el cruce c (parado), parando en las estaciones de más abajo
      const below = ST.filter(x => x < c - 1).reverse(), U = (s) => c - s;
      const sv = servicio({ u0: 0, stops: [{ u: 0, dwell: 0 }, ...below.map(x => ({ u: U(x), dwell: P.DWELL }))], u1: U(E0), ...V });
      const sM = (tau) => c - estado(sv, tau, o).u;
      // el primero de frente con el que se encuentra
      let meet = null;
      for (let k = Math.floor((tDep - plus.T) / H); k * H <= tDep + sv.T; k++) {
        const lo = Math.max(0, k * H - tDep), hi = Math.min(sv.T, k * H - tDep + plus.T); if (hi <= lo) continue;
        const d = (tau) => sP(tDep + tau - k * H) - sM(tau); if (d(lo) > 0 || d(hi) < 0) continue;
        let a = lo, b = hi; for (let it = 0; it < 40; it++) { const x = (a + b) / 2; if (d(x) < 0) a = x; else b = x; }
        if (!meet || b < meet.tau) meet = { tau: b, s: sM(b), k };
      }
      if (!meet || meet.s < 0) break;
      // (a un apartadero llega frenando, que tarda algo más que pasar)
      // el primer sitio de cruce, desde el encuentro hacia atrás, al que llega 2M antes de que el otro salga de allí
      const arr = (s) => ST.includes(s) ? tDep + cuando(sv, U(s)) : tDep + cuando(servicio({ u0: 0, stops: [{ u: 0, dwell: 0 }, ...below.filter(y => y > s).map(y => ({ u: U(y), dwell: P.DWELL })), { u: U(s), dwell: 0 }], u1: U(s), ...V }), U(s)), pOut = (s) => meet.k * H + (ST.includes(s) ? Tp(s) + P.DWELL : Tp(s));
      let x = null;
      for (let s = Math.ceil(meet.s / 20) * 20; s < c - 1 && x == null; s += 20) {
        const st = ST.find(y => y >= s && y < s + 20 && y < c - 1); if (st != null && arr(st) <= pOut(st) - 2 * M) { x = st; break; }
        if (site(s, loops) && arr(s) <= pOut(s) - 2 * M) x = s;
      }
      if (x == null) { tDep = Math.max(tDep, meet.k * H + Tp(c) + 2 * M); continue; }
      if (!ST.includes(x)) loops.push(x);
      const dwell = ST.includes(x) ? P.DWELL : 0, pIn = meet.k * H + Tp(x);
      tDep = Math.max(arr(x) + dwell, pIn + 2 * M); c = x;
    }
    return loops;
  };
  let best = null;
  for (let phi = 0; phi < H; phi += 30) {
    const loops = walk(phi).sort((a, b) => a - b), pts = [...ST.map(s => [s, 'st']), ...loops.map(s => [s, 'ap'])].sort((a, b) => a[0] - b[0]);
    const nodes = [E0, ...pts.map(x => x[0]), E1], tipos = ['fin', ...pts.map(x => x[1]), 'fin'], h = horarioRegional(nodes, P, tipos, phi);
    const tot = h.minus.T + 60 * loops.length;
    if (!best || tot < best.tot) best = { tot, loops, nodes, tipos, h };
  }
  return (t.cruces = best);
}
