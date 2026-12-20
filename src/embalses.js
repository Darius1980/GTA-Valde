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
const inWater = (x, z, w) => inPoly(x, z, w.p) && !(w.h || []).some(hl => hl.length > 2 && inPoly(x, z, hl));

// nivel de cada lámina: el de su orilla (10 % más bajo + 0,35 m), como hacía outer.js, pero con el relieve sin tocar
export function pondLevels(terrain, polys) {
  for (const w of polys) {
    const hs = [];
    for (let i = 0; i < w.p.length; i++) { const a = w.p[i], b = w.p[(i + 1) % w.p.length], k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10)); for (let t = 0; t < k; t++) hs.push(terrain.meshGround(a[0] + (b[0] - a[0]) * t / k, a[1] + (b[1] - a[1]) * t / k)); }
    hs.sort((a, b) => a - b); w.lv = hs[Math.floor(hs.length * 0.1)] + 0.35;
  }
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
