// Calles y carreteras de OpenStreetMap: una cinta pegada al relieve con el ancho de cada vía, asfalto o tierra,
// con los bordes difuminados para que se funda con la ortofoto.
import * as THREE from 'three';

const PASO = 2;       // m entre puntos a lo largo de la vía
const ALTO = 0.07;    // separación sobre el suelo
const BORDE = 0.35;   // m de borde difuminado
const COLOR = { asphalt: [0.27, 0.27, 0.28, 1], dirt: [0.52, 0.44, 0.34, 0.55] };

export function crearCalles(calles, relieve) {
  const pos = [], col = [], idx = [];
  // las de tierra primero y las de asfalto encima en los cruces
  const orden = calles.slice().sort((a, b) => (a.s === 'asphalt') - (b.s === 'asphalt'));
  for (const c of orden) {
    if (c.bridge) continue; // los puentes vendrán más adelante con su tablero
    const pts = [];
    for (let i = 0; i < c.p.length - 1; i++) {
      const [x1, z1] = c.p[i], [x2, z2] = c.p[i + 1], L = Math.hypot(x2 - x1, z2 - z1), n = Math.max(1, Math.ceil(L / PASO));
      for (let k = 0; k < n; k++) pts.push([x1 + (x2 - x1) * k / n, z1 + (z2 - z1) * k / n]);
    }
    pts.push(c.p[c.p.length - 1]); if (pts.length < 2) continue;
    const [r, g, b, a] = COLOR[c.s] || COLOR.dirt, hw = c.w / 2;
    // cuatro vértices por punto: borde, dentro, dentro, borde
    const off = [-hw - BORDE, -hw + BORDE, hw - BORDE, hw + BORDE], alf = [0, a, a, 0];
    const base = pos.length / 3;
    for (let i = 0; i < pts.length; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[Math.min(pts.length - 1, i + 1)];
      let dx = p1[0] - p0[0], dz = p1[1] - p0[1]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      for (let k = 0; k < 4; k++) {
        const x = pts[i][0] - dz * off[k], z = pts[i][1] + dx * off[k];
        pos.push(x, relieve.altura(x, z) + ALTO, z); col.push(r, g, b, alf[k]);
      }
    }
    for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 3; k++) {
      const a0 = base + i * 4 + k, a1 = a0 + 1, b0 = a0 + 4, b1 = a1 + 4;
      idx.push(a0, b0, a1, a1, b0, b1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  geo.setIndex(idx); geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.92, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.renderOrder = 1;
  return m;
}
