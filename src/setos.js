// (3.2.21, Darío) setos recortados en forma de muro, vallas de malla de alambre trenzado y zonas de arbustos dibujadas en
// el plano. Por zonas de 200 m con su esfera de recorte, y más allá de ~700 m (o de la niebla) no se dibujan.
import * as THREE from 'three';
import { translucir } from './translucido.js';

const pairs = xy => { const P = []; for (let i = 0; i + 1 < xy.length; i += 2) P.push([xy[i], xy[i + 1]]); return P; };
const ptInPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const segDist = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
const CELL = 200, ck = (x, z) => Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
const canvasTex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; };

// hojas apretadas del seto (boj, aligustre): verde oscuro con brillos
const leafTex = () => canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#2f5a24'; g.fillRect(0, 0, w, h); let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900; i++) { const k = r(); g.fillStyle = k < 0.35 ? '#24481c' : k < 0.75 ? '#3c6e2c' : '#5a8f3c'; const x = r() * w, y = r() * h, a = 1.5 + r() * 2.5; g.beginPath(); g.ellipse(x, y, a, a * 0.6, r() * 3, 0, 7); g.fill(); }
});
// malla de simple torsión: rombos de alambre galvanizado sobre transparente
const meshTex = () => canvasTex(64, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h); g.strokeStyle = '#c9d0d4'; g.lineWidth = 3; g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.moveTo(-w / 2, h / 2); g.lineTo(w / 2, -h / 2); g.moveTo(w / 2, h * 1.5); g.lineTo(w * 1.5, h / 2); g.moveTo(w / 2, -h / 2); g.lineTo(w * 1.5, h / 2); g.moveTo(-w / 2, h / 2); g.lineTo(w / 2, h * 1.5); g.stroke();
});

export function buildSetos(plano, terrain, colliders, data) {
  const group = new THREE.Group(), setos = plano.setos || [], vallas = plano.vallas || [], zonas = plano.arbustos || [];
  if (!setos.length && !vallas.length && !zonas.length) return null;
  let seed = 41; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const byCell = new Map(), put = (x, z, kind, v) => { const k = ck(x, z); let c = byCell.get(k); if (!c) byCell.set(k, c = { hedge: [], post: [], bush: [], fence: [] }); c[kind].push(v); };
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  // --- setos: tramos de hasta 1,6 m, cajas con hojas, un pelín irregulares
  for (const st of setos) {
    const P = pairs(st.xy); if (P.length < 2) continue;
    const [H, W] = { baja: [0.9, 0.7], media: [1.5, 0.8], alta: [2.3, 1.0] }[st.alto] || [1.5, 0.8];
    for (let i = 1; i < P.length; i++) {
      const [ax, az] = P[i - 1], [bx, bz] = P[i], L = Math.hypot(bx - ax, bz - az); if (L < 0.2) continue;
      const n = Math.max(1, Math.ceil(L / 1.6)), ang = Math.atan2(-(bz - az), bx - ax);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, h = H * (0.99 + rnd() * 0.02), y = terrain.height(x, z);
        q.setFromAxisAngle(Y, ang); p.set(x, y + h / 2 - 0.05, z); sc.set(L / n + 0.12, h + 0.1, W * (0.95 + rnd() * 0.1)); m.compose(p, q, sc);
        const g0 = 0.85 + rnd() * 0.2; col.setRGB(g0, g0, g0); put(x, z, 'hedge', [m.clone(), col.clone()]);
      }
      const y0 = Math.min(terrain.height(ax, az), terrain.height(bx, bz));
      colliders.addSegment(ax, az, bx, bz, 'wall', undefined, H < 1.2 ? y0 + H : undefined);
    }
  }
  // --- vallas: postes verdes cada 2,5 m y la malla entre ellos, con un alambre tenso arriba
  for (const v of vallas) {
    const P = pairs(v.xy); if (P.length < 2) continue;
    const H = { baja: 1.0, media: 1.5, alta: 2.0 }[v.alto] || 1.5;
    for (let i = 1; i < P.length; i++) {
      const [ax, az] = P[i - 1], [bx, bz] = P[i], L = Math.hypot(bx - ax, bz - az); if (L < 0.2) continue;
      const n = Math.max(1, Math.ceil(L / 2.5));
      for (let k = 0; k <= n; k++) {
        const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = terrain.height(x, z);
        if (k < n || i === P.length - 1) { m.compose(p.set(x, y + (H + 0.1) / 2, z), q.identity(), sc.set(1, H + 0.1, 1)); put(x, z, 'post', [m.clone()]); }
        if (k < n) { const t2 = (k + 1) / n, x2 = ax + (bx - ax) * t2, z2 = az + (bz - az) * t2; put(x, z, 'fence', [x, z, y, x2, z2, terrain.height(x2, z2), H]); }
      }
      const y0 = Math.min(terrain.height(ax, az), terrain.height(bx, bz));
      colliders.addSegment(ax, az, bx, bz, 'wall', undefined, H < 1.2 ? y0 + H : undefined);
    }
  }
  // --- arbustos: la zona se llena de matas redondeadas, sin pisar casas ni calles
  const blds = data?.buildings || [], roads = data?.roads || [];
  for (const zn of zonas) {
    const P = pairs(zn.xy); if (P.length < 3) continue;
    const [r0, r1, SP] = { baja: [0.3, 0.55, 1.5], media: [0.5, 0.9, 2.1], alta: [0.8, 1.4, 2.9] }[zn.alto] || [0.5, 0.9, 2.1];
    const xs = P.map(p => p[0]), zs = P.map(p => p[1]), near = (x, z, R) => Math.abs(x - xs[0]) < R && Math.abs(z - zs[0]) < R;
    const bl = blds.filter(b => b.p?.length && near(b.p[0][0], b.p[0][1], 2000)), rd = roads.filter(r => r.p?.some(q => near(q[0], q[1], 2000)));
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += SP) for (let z = Math.min(...zs); z <= Math.max(...zs); z += SP) {
      const tx = x + (rnd() - 0.5) * SP * 0.9, tz = z + (rnd() - 0.5) * SP * 0.9;
      if (!ptInPoly(tx, tz, P) || rnd() < 0.12) continue;
      if (bl.some(b => ptInPoly(tx, tz, b.p)) || rd.some(r => r.p.some((a, i) => i && segDist(tx, tz, r.p[i - 1], a) < (r.w || 5) / 2 + 0.8))) continue;
      const r = r0 + (r1 - r0) * rnd(), y = terrain.height(tx, tz);
      q.setFromAxisAngle(Y, rnd() * 6.28); m.compose(p.set(tx, y + r * 0.45, tz), q, sc.set(r * (0.9 + rnd() * 0.3), r * (0.75 + rnd() * 0.3), r * (0.9 + rnd() * 0.3)));
      const k = rnd(); col.setRGB(0.75 + k * 0.35, 0.85 + k * 0.25, 0.7 + k * 0.2); put(tx, tz, 'bush', [m.clone(), col.clone()]);
      if (r > 0.6) { const cr = r * 0.7; colliders.addSegment(tx - cr, tz, tx + cr, tz, 'wall', undefined, y + r * 1.1); colliders.addSegment(tx, tz - cr, tx, tz + cr, 'wall', undefined, y + r * 1.1); }
    }
  }
  // --- piezas
  const leaf = leafTex(), hedgeGeo = new THREE.BoxGeometry(1, 1, 1);
  { const uv = hedgeGeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.2, uv.getY(i) * 1.2); }
  const hedgeMat = translucir(new THREE.MeshStandardMaterial({ map: leaf, roughness: 0.95 }), 'copa');
  const bushGeo = (() => { const g = new THREE.IcosahedronGeometry(1, 1), pa = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i); v.multiplyScalar(0.85 + 0.15 * Math.sin(v.x * 5.1 + v.z * 3.7) * Math.cos(v.y * 4.3)); pa.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; })();
  const bushMat = translucir(new THREE.MeshStandardMaterial({ map: leaf, color: 0xb8d89a, roughness: 0.95, flatShading: true }), 'copa');
  const postGeo = new THREE.CylinderGeometry(0.03, 0.03, 1, 6), postMat = new THREE.MeshStandardMaterial({ color: 0x3d6b45, roughness: 0.5, metalness: 0.4 });
  const fenceMat = new THREE.MeshStandardMaterial({ map: meshTex(), transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.4, metalness: 0.6 });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x8a9499 });
  const cells = [];
  for (const [key, c] of byCell) {
    const [ci, cj] = key.split(',').map(Number), sub = new THREE.Group(), parts = [];
    const inst = (geo, mat, list, shadow) => { if (!list.length) return; const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([mm, cc], i) => { im.setMatrixAt(i, mm); if (cc) im.setColorAt(i, cc); }); im.computeBoundingSphere(); im.boundingSphere.radius += 3; im.receiveShadow = true; im.castShadow = shadow; sub.add(im); parts.push(im); };
    inst(hedgeGeo, hedgeMat, c.hedge, true); inst(bushGeo, bushMat, c.bush, true); inst(postGeo, postMat, c.post, false);
    if (c.fence.length) { // malla: un cuadrilátero por tramo, la textura repetida cada 12 cm de rombo (en uv, 1 = 0,25 m)
      const pos = [], uv = [], idx = [], wire = [];
      for (const [x, z, y, x2, z2, y2, H] of c.fence) {
        const L = Math.hypot(x2 - x, z2 - z), b = pos.length / 3, lo = 0.05;
        pos.push(x, y + lo, z, x2, y2 + lo, z2, x2, y2 + H, z2, x, y + H, z); uv.push(0, 0, L / 0.25, 0, L / 0.25, (H - lo) / 0.25, 0, (H - lo) / 0.25);
        idx.push(b, b + 1, b + 2, b, b + 2, b + 3); wire.push(x, y + H, z, x2, y2 + H, z2, x, y + lo + 0.02, z, x2, y2 + lo + 0.02, z2);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
      const fm = new THREE.Mesh(g, fenceMat); sub.add(fm); parts.push(fm);
      const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); wg.computeBoundingSphere(); const wl = new THREE.LineSegments(wg, wireMat); sub.add(wl); parts.push(wl);
    }
    group.add(sub); cells.push({ x: (ci + 0.5) * CELL, z: (cj + 0.5) * CELL, sub, parts });
  }
  let last = null;
  group.userData.update = (pos, far = 2800) => {
    if (last && Math.hypot(pos.x - last.x, pos.z - last.z) < 10 && Math.abs(far - last.far) < 60) return;
    last = { x: pos.x, z: pos.z, far }; const R = Math.min(700, far * 0.4) + 140;
    for (const c of cells) { const d = Math.hypot(c.x - pos.x, c.z - pos.z); c.sub.visible = d < R; for (const o of c.parts) if (o.isInstancedMesh && o.material !== postMat) o.castShadow = d < 240; }
  };
  return group;
}
