// Mirador de fauna: torre de madera con escalera y caseta cubierta arriba. Desde lo alto los animales no te
// ven (no huyen) y salen más cerca, así que es el sitio para fotografiarlos.
import * as THREE from 'three';

const H = 7, S = 2.3, RAIL = 1.05, ROOF = 2.5, PITCH = 35 * Math.PI / 180;
export const MIRADORES = [{ x: 167, z: -1114, rot: 0.6, name: 'Mirador de fauna' }]; // puesto pedido por Darío (reporte del 21/11)

export function buildMirador(scene, terrain, colliders, m) {
  const g = new THREE.Group(), c = Math.cos(m.rot), s = Math.sin(m.rot);
  const W = (lx, lz) => [m.x + lx * c + lz * s, m.z - lx * s + lz * c]; // local → mundo
  const ground = (lx, lz) => { const [x, z] = W(lx, lz); return terrain.height(x, z); };
  const g0 = Math.min(ground(-S, -S), ground(S, -S), ground(-S, S), ground(S, S), ground(0, 0)), top = g0 + H;
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.9 }), dark = new THREE.MeshStandardMaterial({ color: 0x5e4630, roughness: 0.9 });
  const roofM = new THREE.MeshStandardMaterial({ color: 0x4a3a2c, roughness: 0.85, side: THREE.DoubleSide });
  const box = (w, h, d, mat, x, y, z, ry = 0, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); o.position.set(x, y, z); o.rotation.set(rx, ry, 0); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  // pies derechos (llegan hasta el tejado), riostras en cruz y suelo
  for (const [px, pz] of [[-S, -S], [S, -S], [-S, S], [S, S]]) {
    const yb = ground(px, pz) - 0.4, yt = top + ROOF; box(0.22, yt - yb, 0.22, dark, px, (yb + yt) / 2 - g0, pz);
    const [wx, wz] = W(px, pz), r = 0.15; // columna: no se atraviesa
    colliders.addSegment(wx - r, wz - r, wx + r, wz - r); colliders.addSegment(wx + r, wz - r, wx + r, wz + r); colliders.addSegment(wx + r, wz + r, wx - r, wz + r); colliders.addSegment(wx - r, wz + r, wx - r, wz - r);
  }
  for (const side of [-1, 1]) for (const [ax, az, bx, bz] of [[-S, side * S, S, side * S], [side * S, -S, side * S, S]]) {
    const L = Math.hypot(bx - ax, bz - az), ang = Math.atan2(bx - ax, bz - az) + Math.PI / 2, mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const h = H - 0.4, dg = Math.atan2(h, L);
    for (const sg of [-1, 1]) { const o = box(0.1, 0.12, Math.hypot(L, h), wood, mx, h / 2 + 0.1, mz, ang - Math.PI / 2, 0); o.rotation.set(sg * dg, ang - Math.PI / 2, 0, 'YXZ'); }
  }
  box(S * 2 + 0.3, 0.2, S * 2 + 0.3, wood, 0, H - 0.1, 0);
  // barandilla con hueco donde llega la escalera
  const rail = (ax, az, bx, bz) => {
    const L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az);
    for (const y of [RAIL, RAIL * 0.5]) box(0.08, 0.08, L, wood, (ax + bx) / 2, H + y, (az + bz) / 2, ry);
    const [x0, z0] = W(ax, az), [x1, z1] = W(bx, bz); colliders.addSegment(x0, z0, x1, z1, 'wall', top - 0.4); // solo se nota arriba
  };
  const gap = 0.75;
  rail(-S, S, S, S); rail(-S, -S, -S, S); rail(S, -S, S, S); rail(-S, -S, -gap, -S); rail(gap, -S, S, -S);
  // tejado a cuatro aguas y tablas a media altura (la caseta tapa: los animales no te ven)
  const roof = new THREE.Mesh(new THREE.ConeGeometry(S * 1.75, 1.4, 4, 1, true), roofM); roof.position.set(0, H + ROOF + 0.6, 0); roof.rotation.y = Math.PI / 4; roof.castShadow = true; g.add(roof);
  for (const [ax, az, bx, bz] of [[-S, S, S, S], [-S, -S, -S, S], [S, -S, S, S]]) { const L = Math.hypot(bx - ax, bz - az); box(0.05, 0.55, L, dark, (ax + bx) / 2, H + RAIL + 0.6, (az + bz) / 2, Math.atan2(bx - ax, bz - az)); }
  // escalera recta que sube hasta el hueco de la barandilla
  const L = H / Math.tan(PITCH), sz0 = -S - L, gs = ground(0, sz0), rise = top - gs, run = L, n = Math.ceil(rise / 0.22);
  for (const sx of [-0.6, 0.6]) { const o = box(0.08, 0.25, Math.hypot(run, rise), dark, sx, (gs + top) / 2 - g0, sz0 + run / 2); o.rotation.x = Math.atan2(rise, run); }
  for (let k = 1; k <= n; k++) box(1.15, 0.05, 0.26, wood, 0, gs - g0 + rise * k / n - 0.03, sz0 + run * k / n - 0.1);
  for (const sx of [-0.65, 0.65]) { const o = box(0.06, 0.06, Math.hypot(run, rise), wood, sx, (gs + top) / 2 - g0 + 0.95, sz0 + run / 2); o.rotation.x = Math.atan2(rise, run); }
  { const [ax, az] = W(0, sz0), [bx, bz] = W(0, -S + 0.1); terrain.addDeck?.(ax, az, bx, bz, gs, top, 0.55); } // se sube andando
  { const [ax, az] = W(0, -S), [bx, bz] = W(0, S); terrain.addDeck?.(ax, az, bx, bz, top, top, S + 0.1); }
  for (const sx of [-0.68, 0.68]) { const [x0, z0] = W(sx, sz0 + 0.6), [x1, z1] = W(sx, -S); colliders.addSegment(x0, z0, x1, z1, 'wall', gs + 0.9); } // laterales de la escalera
  g.position.set(m.x, g0, m.z); g.rotation.y = m.rot; scene.add(g);
  m.top = top; m.base = W(0, sz0 - 1.5);
  return g;
}
// ¿está el jugador arriba, en la caseta?
export function onMirador(p) { return MIRADORES.find(m => m.top && Math.hypot(p.x - m.x, p.z - m.z) < S + 0.6 && p.y > m.top - 1); }
