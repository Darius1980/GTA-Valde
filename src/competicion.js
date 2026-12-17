// (3.3.28, Darío) Centros de competición: una explanada de asfalto junto a una carretera de cada pueblo, donde se
// juntan los coches para competir. Sitio automático (libre de casas y de otras calles) o el que se ponga en el plano
// (plano.json 'sitios', ref 'comp:<nombre del pueblo>', [x, z, giro]).
import * as THREE from 'three';

export const PAD_D = 22, PAD_L = 36; // fondo (desde la carretera) y largo (a lo largo de la carretera)
const ROADK = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential']);

// marco de la explanada: u a lo largo de la carretera, n hacia fuera (hacia el fondo). h = atan2(u)
export function padFrame(x, z, h) { const ux = Math.sin(h), uz = Math.cos(h); return { x, z, h, ux, uz, nx: uz, nz: -ux }; }
export function inPad(f, x, z, m = 0) { const dx = x - f.x, dz = z - f.z, a = dx * f.nx + dz * f.nz, b = dx * f.ux + dz * f.uz; return Math.abs(a) < PAD_D / 2 + m && Math.abs(b) < PAD_L / 2 + m; }

// villages: [{ full, c:[x,z], kind }]; buildings: polígonos [[x,z]...] de casas; SIT: sitios del plano
export function findCompSites(villages, roads, buildings, terrain, SIT = {}, avoid = []) {
  const G = 24, hk = (i, j) => i * 100003 + j;
  const grid = (pts) => { const m = new Map(); for (const [x, z] of pts) { const k = hk(Math.floor(x / G), Math.floor(z / G)); let l = m.get(k); if (!l) m.set(k, l = []); l.push([x, z]); } return m; };
  const any = (m, f, r) => { const i0 = Math.floor((f.x - r) / G), i1 = Math.floor((f.x + r) / G), j0 = Math.floor((f.z - r) / G), j1 = Math.floor((f.z + r) / G);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const [x, z] of m.get(hk(i, j)) || []) if (inPad(f, x, z, 3)) return true; return false; };
  // casas: sus esquinas y su centro
  const hp = []; for (const p of buildings) { let cx = 0, cz = 0; for (const q of p) { hp.push(q); cx += q[0]; cz += q[1]; } hp.push([cx / p.length, cz / p.length]); }
  const houses = grid(hp);
  // calles: puntos cada 6 m (para que ninguna cruce la explanada)
  const rp = []; const R = roads.filter(r => r.k !== 'path' && r.k !== 'footway' && r.p.length > 1);
  for (const r of R) for (let i = 0; i + 1 < r.p.length; i++) { const a = r.p[i], b = r.p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 6)); for (let k = 0; k <= n; k++) rp.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }
  const rgrid = grid(rp);
  const main = R.filter(r => ROADK.has(r.k) && !r.bridge && !r.tunnel).map(r => { let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of r.p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } return { r, x0, x1, z0, z1 }; });
  const out = {};
  for (const v of villages) {
    const s = SIT['comp:' + v.full];
    if (Array.isArray(s) && s.length >= 2) { out[v.full] = padFrame(s[0], s[1], typeof s[2] === 'number' ? s[2] : 0); out[v.full].plano = true; continue; }
    const [cx, cz] = v.c, [dmin, dmax, dt] = v.kind === 'city' ? [2600, 4200, 3000] : v.kind === 'town' ? [1300, 2400, 1500] : [110, 750, 260];
    let best = null, bs = Infinity;
    for (const { r, x0, x1, z0, z1 } of main) {
      if (cx < x0 - dmax || cx > x1 + dmax || cz < z0 - dmax || cz > z1 + dmax) continue;
      const pen = { trunk: 60, primary: 30, secondary: 0, tertiary: 0, unclassified: 20, residential: 60 }[r.k] || 0, w = r.w || 6;
      for (let i = 0; i + 1 < r.p.length; i++) {
        const a = r.p[i], b = r.p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < PAD_L * 0.9) continue; // tramo recto y largo
        const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
        for (let t = PAD_L / 2; t <= L - PAD_L / 2; t += 15) {
          const px = a[0] + ux * t, pz = a[1] + uz * t, d = Math.hypot(px - cx, pz - cz); if (d < dmin || d > dmax) continue;
          const sc = Math.abs(d - dt) + pen; if (sc >= bs) continue;
          for (const side of [1, -1]) {
            const off = w / 2 + 1.5 + PAD_D / 2, nx = uz * side, nz = -ux * side, x = px + nx * off, z = pz + nz * off;
            const f = { x, z, ux, uz, nx, nz }; f.h = Math.atan2(ux, uz); if (side < 0) { f.ux = -ux; f.uz = -uz; f.h = Math.atan2(-ux, -uz); } // n siempre hacia fuera
            if (any(houses, f, 40) || any(rgrid, f, 40) || avoid.some(([ax, az]) => Math.hypot(ax - x, az - z) < 40)) continue;
            if (terrain) { let lo = Infinity, hi = -Infinity; for (const a2 of [-1, 0, 1]) for (const b2 of [-1, 0, 1]) { const hgt = terrain.height(x + f.nx * a2 * PAD_D / 2 + f.ux * b2 * PAD_L / 2, z + f.nz * a2 * PAD_D / 2 + f.uz * b2 * PAD_L / 2); lo = Math.min(lo, hgt); hi = Math.max(hi, hgt); } if (hi - lo > 3.5) continue; }
            best = f; bs = sc; break;
          }
        }
      }
    }
    if (best) { out[v.full] = best; avoid = [...avoid, [best.x, best.z]]; }
  }
  return out;
}

// textura de la explanada: asfalto con plazas pintadas, parrilla de cuadros y el rótulo
function padTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 832; const g = c.getContext('2d'), sx = 512 / PAD_D, sz = 832 / PAD_L;
  g.fillStyle = '#4a4c50'; g.fillRect(0, 0, 512, 832);
  for (let i = 0; i < 9000; i++) { const v = 60 + Math.random() * 40 | 0; g.fillStyle = `rgba(${v},${v},${v + 4},0.35)`; g.fillRect(Math.random() * 512, Math.random() * 832, 2, 2); }
  g.strokeStyle = '#eee'; g.lineWidth = 5; g.strokeRect(6, 6, 500, 820);
  // plazas a los dos lados, de 3 m, mirando al centro
  for (let k = 0; k < 10; k++) { const z = (3 + k * 3) * sz; g.beginPath(); g.moveTo(6, z); g.lineTo(5.5 * sx, z); g.moveTo(512 - 6, z); g.lineTo(512 - 5.5 * sx, z); g.stroke(); }
  // franja de cuadros en medio
  const q = 16; for (let i = 0; i < 512 / q; i++) for (let j = 0; j < 3; j++) { g.fillStyle = (i + j) % 2 ? '#f2f2f2' : '#111'; g.fillRect(i * q, 416 - 24 + j * q, q, q); }
  g.save(); g.translate(256, 250); g.rotate(-Math.PI / 2); g.fillStyle = '#f5c542'; g.font = '900 54px "Valde Titulo", Valde, sans-serif'; g.textAlign = 'center'; g.fillText('COMPETICIÓN', 0, 18); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
let PADTEX = null;
// malla de la explanada pegada al terreno (1 m de rejilla) y un poco por encima
export function buildPad(f, terrain) {
  const nx = 23, nz = 37, pos = [], uv = [], idx = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = (i / (nx - 1) - 0.5) * PAD_D, b = (j / (nz - 1) - 0.5) * PAD_L, x = f.x + f.nx * a + f.ux * b, z = f.z + f.nz * a + f.uz * b;
    pos.push(x - f.x, terrain.height(x, z) + 0.09, z - f.z); uv.push(i / (nx - 1), 1 - j / (nz - 1));
  }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const p = j * nx + i; idx.push(p, p + nx, p + 1, p + 1, p + nx, p + nx + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  PADTEX ||= padTexture();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: PADTEX, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.receiveShadow = true; m.position.set(f.x, 0, f.z); return m;
}
