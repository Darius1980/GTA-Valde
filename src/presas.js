// (2.0, Darío) presas de verdad con la carretera por la coronación. Agavanzal (Ribadelago 2, en el Tera): presa de
// gravedad blanca, con los aliviaderos de compuertas verdes en el centro bajando por el paramento y la central al pie.
// La carretera de encima es un puente más (world.applyPuentes) para que se pueda pasar con el coche.
import * as THREE from 'three';

// (2.10, reporte de Darío) la coronación es la carretera que bordea el embalse por el este, no el camino de abajo
export const PRESAS = [{ name: 'Presa de Agavanzal', a: [5976, -918], b: [5817, -1375], gates: 3 },
  // (2.9.3/2.9.4, reportes de Darío) la del embalse cerca de Valparaíso: la coronación es el camino entero de 550 m
  // (OSM, de servicio) que bajaba con el relieve y se metía bajo el agua; ahora va a nivel, por encima del cuerpo de la presa
  { name: 'Presa de la central', a: [-4868, -3462], b: [-4759, -2946], gates: 2, ph: 0.5,
    xy: [-4757, -2938, -4869, -3471, -4868, -3502] },
  // (2.10) la de Valparaíso, ya dentro del mundo de 22 km: la carretera de la coronación ya era puente en OSM
  { name: 'Presa de Valparaíso', a: [-20132, -6878], b: [-20334, -6576], gates: 4, ph: 0.55,
    xy: [-20137.8, -6869.1, -20241.1, -6718.7, -20338.8, -6569.3] }];
export const presaPuentes = () => PRESAS.map(p => ({ xy: p.xy || [...p.a, ...p.b], ab: [...p.a, ...p.b], alto: 'auto', presa: true }));

export function buildPresas(scene, terrain, outer) {
  const out = new THREE.Group();
  for (const P of PRESAS) {
    const [ax, az] = P.a, [bx, bz] = P.b, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    const nx = -uz, nz = ux, mx = (ax + bx) / 2, mz = (az + bz) / 2;
    // aguas arriba: el lado donde está el embalse
    const wet = (s) => [20, 50, 90].filter(d => outer?.waterAt(mx + nx * d * s, mz + nz * d * s) != null).length;
    const up = wet(1) >= wet(-1) ? 1 : -1, dn = -up;
    const G = (x, z) => terrain.ground ? terrain.ground(x, z) : terrain.height(x, z), M = (x, z) => terrain.meshGround ? terrain.meshGround(x, z) : G(x, z); /* M: monte sin la carretera nivelada */
    const crest = Math.max(G(ax, az), G(bx, bz)) - 0.6; // bajo el tablero de la carretera
    const concrete = new THREE.MeshStandardMaterial({ color: 0xe2e0d8, roughness: 0.92 }), dark = new THREE.MeshStandardMaterial({ color: 0xb9b7ae, roughness: 0.95 });
    const green = new THREE.MeshStandardMaterial({ color: 0x3f9a62, roughness: 0.55, metalness: 0.3 });
    // cuerpo: sección trapecial (cara de aguas arriba vertical, la de aguas abajo en talud 0,78) que se mete en las laderas
    const ext = 14, step = 4, n = Math.ceil((L + ext * 2) / step), pos = [], idx = [], W0 = 8;
    for (let i = 0; i <= n; i++) {
      const t = -ext + i * (L + ext * 2) / n, x = ax + ux * t, z = az + uz * t, bot = Math.min(M(x, z), M(x + nx * dn * 20, z + nz * dn * 20), M(x + nx * dn * 40, z + nz * dn * 40)) - 4;
      const h = Math.max(0, crest - bot), toe = W0 + h * 0.78;
      // 4 puntos de la sección: arriba aguas arriba, arriba aguas abajo, pie aguas abajo, pie aguas arriba
      pos.push(x + nx * up * W0 / 2, crest, z + nz * up * W0 / 2, x + nx * dn * W0 / 2, crest, z + nz * dn * W0 / 2,
        x + nx * dn * (toe - W0 / 2), bot, z + nz * dn * (toe - W0 / 2), x + nx * up * W0 / 2, bot, z + nz * up * W0 / 2);
      if (i) { const a = (i - 1) * 4, b = i * 4; for (let k = 0; k < 4; k++) { const k1 = (k + 1) % 4; idx.push(a + k, b + k, b + k1, a + k, b + k1, a + k1); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const body = new THREE.Mesh(g, concrete); body.material.side = THREE.DoubleSide; body.castShadow = body.receiveShadow = true; out.add(body);
    // juntas verticales entre bloques (rayas en el paramento de aguas abajo)
    for (let t = 12; t < L; t += 15) { const x = ax + ux * t, z = az + uz * t, bot = M(x + nx * dn * 20, z + nz * dn * 20) - 2, h = crest - bot; if (h < 4) continue;
      const j = new THREE.Mesh(new THREE.BoxGeometry(0.25, Math.hypot(h, h * 0.78), 0.15), dark); j.position.set(x + nx * dn * (W0 / 2 + h * 0.39 + 0.05), (crest + bot) / 2, z + nz * dn * (W0 / 2 + h * 0.39 + 0.05));
      j.lookAt(x + nx * dn * 100, j.position.y, z + nz * dn * 100); j.rotateX(Math.atan2(0.78, 1)); out.add(j); }
    // aliviaderos: compuertas verdes en lo alto y canales escalonados bajando por el paramento hasta el río
    const gw = 7, g0 = L / 2 - (P.gates * gw + (P.gates - 1) * 3) / 2;
    for (let k = 0; k < P.gates; k++) {
      const t = g0 + k * (gw + 3) + gw / 2, x = ax + ux * t, z = az + uz * t, bot = M(x + nx * dn * 30, z + nz * dn * 30), h = Math.max(6, crest - bot);
      const gate = new THREE.Mesh(new THREE.BoxGeometry(gw, 4.5, 1.2), green); gate.position.set(x + nx * dn * (W0 / 2 + 1), crest + 1.4, z + nz * dn * (W0 / 2 + 1)); gate.rotation.y = Math.atan2(ux, uz); out.add(gate);
      for (const s of [-1, 1]) { const pier = new THREE.Mesh(new THREE.BoxGeometry(1.6, 7, 4), concrete); pier.position.set(x + ux * s * (gw / 2 + 0.8) + nx * dn * (W0 / 2 + 1.5), crest + 2.2, z + uz * s * (gw / 2 + 0.8) + nz * dn * (W0 / 2 + 1.5)); pier.rotation.y = Math.atan2(ux, uz); out.add(pier); }
      const ch = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.6, Math.hypot(h, h * 0.78)), dark), d0 = W0 / 2 + h * 0.39 + 0.4;
      ch.position.set(x + nx * dn * d0, crest - h / 2, z + nz * dn * d0); ch.lookAt(x + nx * dn * 100, ch.position.y, z + nz * dn * 100); ch.rotateX(Math.atan2(1, 0.78)); out.add(ch);
      for (const s of [-1, 1]) { const wall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 2, Math.hypot(h, h * 0.78)), concrete); wall.position.copy(ch.position).add(new THREE.Vector3(ux * s * gw / 2, 1, uz * s * gw / 2)); wall.quaternion.copy(ch.quaternion); out.add(wall); }
    }
    // central hidroeléctrica al pie, a un lado del río, con el tejado azul y torres de tomas sobre la coronación
    { const t = L * (P.ph ?? 0.3), x = ax + ux * t + nx * dn * (crest - G(ax + ux * t, az + uz * t) + 14), z = az + uz * t + nz * dn * (crest - G(ax + ux * t, az + uz * t) + 14), y = G(x, z);
      const ph = new THREE.Mesh(new THREE.BoxGeometry(24, 10, 13), new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.8 })); ph.position.set(x, y + 5, z); ph.rotation.y = Math.atan2(ux, uz); ph.castShadow = ph.receiveShadow = true; out.add(ph);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(24.4, 0.5, 13.4), new THREE.MeshStandardMaterial({ color: 0x2f86c8, roughness: 0.5 })); roof.position.set(x, y + 10.2, z); roof.rotation.y = ph.rotation.y; out.add(roof);
      for (const s of [-1, 1]) { const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 5, 10), concrete); const tt = L * 0.6 + s * 4; tw.position.set(ax + ux * tt + nx * up * 2, crest + 3.5, az + uz * tt + nz * up * 2); out.add(tw); } }
  }
  scene.add(out); return out;
}
