// (3.3.55, Darío en Agavanzal con el hidroavión: «de repente el agua se ha convertido en suelo y he aterrizado ahí»)
// El relieve (MDT del IGN) dentro de los embalses es la lámina de agua del día del vuelo, casi plana, y queda a ±1 m del
// nivel que pone el juego (el de la orilla). Antes solo se hundían los puntos a ±0,6 m del nivel y solo lejos del pueblo:
// el resto asomaba como un llano a ras de agua (se veía el agua y luego era suelo). Ahora, antes de dibujar el relieve,
// todo el fondo de cada lámina que no sea una isla de verdad (más de 2,5 m sobre el agua) baja a un vaso que se hace
// más hondo según se aleja de la orilla: 0,8 m junto a ella, unos 3 m a 40 m y hasta 10 m en el centro.
const ISLA = 2.5, D0 = 0.8, K = 0.055, MAXD = 10;

const inPoly = (x, z, p) => {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
  return c;
};
// (3.3.89, Darío junto a Valde: «dos niveles de agua y una franja en medio que corta recto») los embalses grandes
// vienen partidos en cajas de 1 km (build_outer): un punto de la rejilla justo en la línea del corte (x o z múltiplo de
// 1000) no estaba dentro de ningún trozo, no se hundía y dejaba una franja de tierra recta. Se mira un pelín desplazado
const inWater0 = (x, z, w) => inPoly(x, z, w.p) && !(w.h || []).some(hl => hl.length > 2 && inPoly(x, z, hl));
const inWater = (x, z, w) => inWater0(x + 0.013, z + 0.017, w);

// nivel de cada lámina: el de su orilla (10 % más bajo + 0,35 m), como hacía outer.js, pero con el relieve sin tocar
export function pondLevels(terrain, polys) {
  for (const w of polys) {
    w.x0 = Infinity; w.x1 = -Infinity; w.z0 = Infinity; w.z1 = -Infinity; for (const [x, z] of w.p) { w.x0 = Math.min(w.x0, x); w.x1 = Math.max(w.x1, x); w.z0 = Math.min(w.z0, z); w.z1 = Math.max(w.z1, z); }
    const hs = [];
    for (let i = 0; i < w.p.length; i++) { const a = w.p[i], b = w.p[(i + 1) % w.p.length], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10)); for (let t = 0; t < k; t++) hs.push(terrain.meshGround(a[0] + (b[0] - a[0]) * t / k, a[1] + (b[1] - a[1]) * t / k)); }
    hs.sort((a, b) => a - b); w.lv = hs[Math.floor(hs.length * 0.1)] + 0.35;
    // (3.3.55b) y no por debajo del agua que trae el relieve dentro (el 30 % más bajo): en el trozo de Valparaíso pegado
    // a la presa la orilla contaba el pie de la presa y el agua quedaba 2,6 m por debajo de un llano
    const st = Math.max(25, Math.sqrt((w.x1 - w.x0) * (w.z1 - w.z0) / 400)), ins = [];
    for (let x = w.x0 + st / 2; x < w.x1; x += st) for (let z = w.z0 + st / 2; z < w.z1; z += st) if (inWater(x, z, w)) ins.push(terrain.meshGround(x, z));
    if (ins.length >= 8) { ins.sort((a, b) => a - b); w.lv = Math.max(w.lv, ins[Math.floor(ins.length * 0.3)] + 0.35); }
  }
  // (3.3.89) y los trozos de un mismo embalse (se tocan por un lado del corte) llevan todos el mismo nivel, el más bajo:
  // cada caja sacaba el suyo de su orilla (el corte contaba como orilla) y quedaban escalones de hasta 1,7 m. Solo si
  // los niveles se parecen (menos de 2,5 m entre el más alto y el más bajo del grupo): un río que baja sigue en escalones
  const cuts = new Map(); // línea del corte -> [trozo, desde, hasta]
  polys.forEach((w, wi) => { const P = w.p; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length];
    for (const c of [0, 1]) { const v = a[c]; if (Math.abs(b[c] - v) > 0.05 || Math.abs(v / 1000 - Math.round(v / 1000)) > 0.0001) continue;
      const k = c + ':' + Math.round(v), o = 1 - c; if (!cuts.has(k)) cuts.set(k, []); cuts.get(k).push([wi, Math.min(a[o], b[o]), Math.max(a[o], b[o])]); } } });
  const par = polys.map((_, i) => i), lo = polys.map(w => w.lv), hi = polys.map(w => w.lv), find = (i) => par[i] === i ? i : (par[i] = find(par[i]));
  for (const segs of cuts.values()) for (let a = 0; a < segs.length; a++) for (let b = a + 1; b < segs.length; b++) {
    const [i, a0, a1] = segs[a], [j, b0, b1] = segs[b]; if (i === j || Math.min(a1, b1) - Math.max(a0, b0) < 5) continue;
    const ri = find(i), rj = find(j); if (ri === rj || Math.max(hi[ri], hi[rj]) - Math.min(lo[ri], lo[rj]) > 2.5) continue;
    par[rj] = ri; lo[ri] = Math.min(lo[ri], lo[rj]); hi[ri] = Math.max(hi[ri], hi[rj]);
  }
  polys.forEach((w, i) => { w.lv = lo[find(i)]; });
}

// hunde una rejilla { h, n (ancho), nz, cell, ox, oz } dentro de las láminas; skip(x, z) deja puntos sin tocar
function carveGrid(G, polys, skip) {
  const { h, n, nz, cell, ox, oz } = G, lv = new Map(); // índice -> nivel del agua (el más bajo si dos trozos se tocan)
  let i0 = n, i1 = -1, j0 = nz, j1 = -1;
  for (const w of polys) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of w.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const a0 = Math.max(0, Math.ceil((x0 - ox) / cell)), a1 = Math.min(n - 1, Math.floor((x1 - ox) / cell)), b0 = Math.max(0, Math.ceil((z0 - oz) / cell)), b1 = Math.min(nz - 1, Math.floor((z1 - oz) / cell));
    for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) {
      const k = j * n + i, x = ox + i * cell, z = oz + j * cell;
      if (h[k] > w.lv + ISLA || (skip && skip(x, z)) || !inWater(x, z, w)) continue;
      const o = lv.get(k); if (o === undefined || w.lv < o) lv.set(k, w.lv);
      i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j);
    }
  }
  if (!lv.size) return 0;
  // distancia a la orilla (en celdas) con un barrido de chaflán 3-4 en la caja de lo mojado
  i0 = Math.max(0, i0 - 1); j0 = Math.max(0, j0 - 1); i1 = Math.min(n - 1, i1 + 1); j1 = Math.min(nz - 1, j1 + 1);
  const W = i1 - i0 + 1, D = j1 - j0 + 1, d = new Float32Array(W * D);
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) d[j * W + i] = lv.has((j + j0) * n + i + i0) ? 1e9 : 0;
  const at = (i, j) => (i < 0 || j < 0 || i >= W || j >= D) ? 0 : d[j * W + i];
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const k = j * W + i; if (d[k]) d[k] = Math.min(d[k], at(i - 1, j) + 3, at(i, j - 1) + 3, at(i - 1, j - 1) + 4, at(i + 1, j - 1) + 4); }
  for (let j = D - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const k = j * W + i; if (d[k]) d[k] = Math.min(d[k], at(i + 1, j) + 3, at(i, j + 1) + 3, at(i + 1, j + 1) + 4, at(i - 1, j + 1) + 4); }
  for (const [k, y] of lv) {
    const i = k % n - i0, j = Math.floor(k / n) - j0, m = (d[j * W + i] / 3 - 1) * cell; // metros desde el punto mojado de la orilla
    h[k] = Math.min(h[k], y - Math.min(MAXD, D0 + K * m));
  }
  // (3.3.55b, Darío: «sigue viendo ese terreno en el agua») con celdas de 40 m, entre el último punto mojado y el primero
  // seco la ladera cortaba el agua hasta 30-40 m antes del borde del embalse: franjas y cuñas de tierra dentro de la
  // lámina. El punto seco de al lado se baja lo justo para que la ladera llegue al nivel del agua en el borde de verdad
  const idx = new Map(); for (const w of polys) for (let a = Math.floor(w.x0 / 1000); a <= Math.floor(w.x1 / 1000); a++) for (let b = Math.floor(w.z0 / 1000); b <= Math.floor(w.z1 / 1000); b++) { const c = a * 4099 + b; if (!idx.has(c)) idx.set(c, []); idx.get(c).push(w); }
  const wet = (x, z) => (idx.get(Math.floor(x / 1000) * 4099 + Math.floor(z / 1000)) || []).some(w => x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1 && inWater(x, z, w));
  const fit = new Map();
  for (const [k, y] of lv) {
    const i = k % n, j = Math.floor(k / n), x = ox + i * cell, z = oz + j * cell;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const a = i + di, b = j + dj; if ((!di && !dj) || a < 0 || b < 0 || a >= n || b >= nz) continue;
      const q = b * n + a; if (lv.has(q) || h[q] <= y) continue;
      const qx = ox + a * cell, qz = oz + b * cell; if (skip && skip(qx, qz)) continue;
      let t0 = 0, t1 = 1; for (let s = 0; s < 7; s++) { const t = (t0 + t1) / 2; if (wet(x + (qx - x) * t, z + (qz - z) * t)) t0 = t; else t1 = t; } // borde del agua en el tramo
      const want = Math.max(y + 0.05, h[k] + (y - h[k]) / Math.max(0.04, (t0 + t1) / 2));
      const o = fit.get(q); if (o === undefined || want < o) fit.set(q, want);
    }
  }
  for (const [q, v] of fit) h[q] = Math.min(h[q], v);
  return lv.size;
}

// se llama justo después de terrain.setOuter, antes de vías, puentes y calzadas
export function carvePonds(terrain, water) {
  const polys = water?.polys || []; if (!polys.length || !terrain.o) return;
  pondLevels(terrain, polys);
  const o = terrain.o, E = terrain.E;
  // la rejilla de fuera solo manda más allá del pueblo (dentro dibuja la fina); su borde se funde en 150 m
  const a = carveGrid({ h: o.h, n: o.n, nz: o.nz, cell: o.cell, ox: o.ox, oz: o.oz }, polys, (x, z) => Math.max(Math.abs(x), Math.abs(z)) < E - 200);
  const b = carveGrid({ h: terrain.h, n: terrain.n, nz: terrain.n, cell: terrain.cell, ox: terrain.ox, oz: terrain.oz }, polys, null);
  return a + b;
}
