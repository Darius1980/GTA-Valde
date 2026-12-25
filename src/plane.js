// Aeródromo con una avioneta para sobrevolar el pueblo. La pista la busca tools/find_airfield.py
// (el sitio más llano cerca del pueblo, sin casas, calles ni agua) y va en plano.json como 'aerodromo'.
import { reflejar } from './reflejos.js';
import * as THREE from 'three';
import { textTex } from './models.js';
import { beam } from './missions.js';
import { marcar, reparar, vuelo } from './aerodanos.js';

const mat = (c, r = 0.7, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
function box(g, w, h, d, m, x, y, z) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; }

// geometría de la pista: eje a→b, ancho w
export function airfieldFrame(af) {
  const [ax, az] = af.a, [bx, bz] = af.b, L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
  return { ax, az, bx, bz, L, ux, uz, nx: -uz, nz: ux, w: af.w || 24 };
}
// allana el terreno bajo la pista (rampa recta de punta a punta) y lo funde con el de alrededor
export function flattenAirfield(terrain, af) {
  const f = airfieldFrame(af), n = terrain.n, h = terrain.h, side = f.w / 2 + 40;
  const ha = terrain.innerHeight(f.ax, f.az), hb = terrain.innerHeight(f.bx, f.bz);
  f.ha = ha; f.hb = hb;
  const apron = f.w / 2 + 34; // la explanada del hangar, junto al primer tercio
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = terrain.ox + i * terrain.cell, z = terrain.oz + j * terrain.cell, dx = x - f.ax, dz = z - f.az;
    const u = dx * f.ux + dz * f.uz, v = dx * f.nx + dz * f.nz;
    if (u < -60 || u > f.L + 60 || Math.abs(v) > side + 30) continue;
    const t = Math.max(0, Math.min(1, u / f.L)), target = ha + (hb - ha) * t;
    const inV = v > 0 && u > 30 && u < 140 ? apron : f.w / 2 + 6; // a un lado, sitio para el hangar
    const dv = Math.max(0, Math.abs(v) - inV), du = Math.max(0, -u - 15, u - f.L - 15);
    const k = Math.max(0, 1 - Math.hypot(dv, du) / 30), s = k * k * (3 - 2 * k);
    h[j * n + i] += (target - h[j * n + i]) * s;
  }
  return f;
}
// pistas junto a los otros pueblos (tools/find_airfields_outer.py): allana la rejilla lejana de 40 m
export function flattenAirfieldOuter(terrain, af) {
  const f = airfieldFrame(af), o = terrain.o; if (!o) return null;
  const ha = terrain.outerHeight(f.ax, f.az), hb = terrain.outerHeight(f.bx, f.bz); f.ha = ha; f.hb = hb; f.name = af.name;
  const n = o.n, h = o.h, R = f.L / 2 + 160, mx = (f.ax + f.bx) / 2, mz = (f.az + f.bz) / 2;
  const i0 = Math.max(0, Math.floor((mx - R - o.ox) / o.cell)), i1 = Math.min(n - 1, Math.ceil((mx + R - o.ox) / o.cell));
  const j0 = Math.max(0, Math.floor((mz - R - o.oz) / o.cell)), j1 = Math.min(o.nz - 1, Math.ceil((mz + R - o.oz) / o.cell));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = o.ox + i * o.cell, z = o.oz + j * o.cell, dx = x - f.ax, dz = z - f.az;
    const u = dx * f.ux + dz * f.uz, v = dx * f.nx + dz * f.nz;
    const t = Math.max(0, Math.min(1, u / f.L)), target = ha + (hb - ha) * t;
    // la explanada del hangar va a un lado; con celdas de 40 m hace falta más margen
    const dv = Math.max(0, Math.abs(v) - (v > 0 ? f.w / 2 + 50 : f.w / 2 + 30)), du = Math.max(0, -u - 40, u - f.L - 40);
    const k = Math.max(0, 1 - Math.hypot(dv, du) / 70), sm = k * k * (3 - 2 * k);
    h[j * n + i] += (target - h[j * n + i]) * sm;
  }
  return f;
}
export function onAirfield(f, x, z, pad = 8) {
  const dx = x - f.ax, dz = z - f.az, u = dx * f.ux + dz * f.uz, v = dx * f.nx + dz * f.nz;
  return (u > -pad && u < f.L + pad && Math.abs(v) < f.w / 2 + pad) || (u > 25 && u < 145 && v > 0 && v < f.w / 2 + 36);
}

// (1.77, Darío) zona del aeródromo donde no puede haber siembra: pista con sus márgenes, explanada, H del helicóptero,
// hangar y manga de viento
export function aeroZone(f, x, z, pad = 4) {
  const dx = x - f.ax, dz = z - f.az, u = dx * f.ux + dz * f.uz, v = dx * f.nx + dz * f.nz, h = f.w / 2;
  return (u > -12 - pad && u < f.L + 12 + pad && Math.abs(v) < h + 12 + pad) || (u > 20 - pad && u < 150 + pad && v > -h - 18 - pad && v < h + 60 + pad);
}

// pista, hangar, manga de viento y cartel
export function buildAirfield(f, terrain, colliders) {
  const g = new THREE.Group();
  const P = (u, v, lift = 0.09) => { const x = f.ax + f.ux * u + f.nx * v, z = f.az + f.uz * u + f.nz * v; return [x, terrain.height(x, z) + lift, z]; };
  const strip = (u0, u1, v0, v1, m, lift) => {
    const pos = [], idx = [], N = Math.max(1, Math.ceil((u1 - u0) / 10));
    for (let k = 0; k <= N; k++) { const u = u0 + (u1 - u0) * k / N; pos.push(...P(u, v0, lift), ...P(u, v1, lift)); if (k) { const a = (k - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    // el orden de los vértices depende del lado: dibujar las dos caras
    const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; g.add(mesh); return mesh;
  };
  const asphalt = new THREE.MeshStandardMaterial({ color: 0x3d4044, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  const white = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4 });
  const apronM = new THREE.MeshStandardMaterial({ color: 0x6b6d6e, roughness: 0.95, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 });
  strip(0, f.L, -f.w / 2, f.w / 2, asphalt, 0.09);
  strip(40, 130, f.w / 2, f.w / 2 + 30, apronM, 0.07); // explanada del hangar
  for (let u = 30; u < f.L - 30; u += 30) strip(u, u + 15, -0.4, 0.4, white, 0.11); // eje
  for (const v of [-f.w / 2 + 0.6, f.w / 2 - 0.6]) strip(0, f.L, v - 0.25, v + 0.25, white, 0.11); // bordes
  for (const [u0, u1] of [[4, 22], [f.L - 22, f.L - 4]]) for (let k = -4; k <= 4; k++) if (k) strip(u0, u1, k * 1.25 - 0.4, k * 1.25 + 0.4, white, 0.11); // cebra de cabecera
  // hangar de chapa abierto hacia la pista
  const hx = f.ax + f.ux * 85 + f.nx * (f.w / 2 + 44), hz = f.az + f.uz * 85 + f.nz * (f.w / 2 + 44);
  const hg = new THREE.Group(); hg.position.set(hx, terrain.height(hx, hz), hz); hg.rotation.y = Math.atan2(f.ux, f.uz);
  const tin = mat(0x9aa3a8, 0.5, 0.5), dark = mat(0x2a2d30, 0.9), red = mat(0xb02a22, 0.6);
  // local: +x mira a la pista (ahí está la puerta abierta), z = a lo largo de la pista
  box(hg, 0.3, 6, 22, tin, -9, 3, 0); box(hg, 18, 6, 0.3, tin, 0, 3, -11); box(hg, 18, 6, 0.3, tin, 0, 3, 11);
  box(hg, 19, 0.3, 23, red, 0, 6.2, 0); box(hg, 0.2, 1.2, 22, tin, 9, 5.4, 0); box(hg, 17.6, 0.05, 21.6, dark, 0, 0.03, 0);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.4), new THREE.MeshStandardMaterial({ map: textTex('✈ AERÓDROMO ' + (f.name || 'Valde').toUpperCase(), '#13324d', '#f5c542', 1024, 144), roughness: 0.6, side: THREE.DoubleSide }));
  sign.position.set(9.15, 5.4, 0); sign.rotation.y = Math.PI / 2; hg.add(sign);
  g.add(hg);
  const loc = (lx, lz) => { const c = Math.cos(hg.rotation.y), s = Math.sin(hg.rotation.y); return [hx + lx * c + lz * s, hz - lx * s + lz * c]; };
  for (const [a, b] of [[[-9, -11], [-9, 11]], [[-9, -11], [9, -11]], [[-9, 11], [9, 11]]]) colliders.addSegment(...loc(...a), ...loc(...b), 'building');
  // manga de viento en la otra orilla
  const wx = f.ax + f.ux * 60 - f.nx * (f.w / 2 + 14), wz = f.az + f.uz * 60 - f.nz * (f.w / 2 + 14), wy = terrain.height(wx, wz);
  const pole = box(g, 0.15, 6, 0.15, mat(0xdddddd), wx, wy + 3, wz); void pole;
  const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.5, 3, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0xff6a00, roughness: 0.8, side: THREE.DoubleSide }));
  sock.rotation.z = Math.PI / 2; sock.position.set(wx + 1.5, wy + 5.6, wz); g.add(sock); g.userData.sock = sock;
  colliders.addSegment(wx - 0.2, wz, wx + 0.2, wz, 'wall');
  // dónde aparca la avioneta: en la explanada, mirando a la pista
  const px = f.ax + f.ux * 85 + f.nx * (f.w / 2 + 22), pz = f.az + f.uz * 85 + f.nz * (f.w / 2 + 22);
  f.park = { x: px, z: pz, h: Math.atan2(-f.nx, -f.nz) };
  f.exit = { x: f.ax + f.ux * 70 + f.nx * (f.w / 2 + 22), z: f.az + f.uz * 70 + f.nz * (f.w / 2 + 22) };
  // (1.48, Darío) punto de encargos: la prueba de aros y las fumigaciones solo se ofrecen con la avioneta parada aquí
  const jx = f.ax + f.ux * 118 + f.nx * (f.w / 2 + 15), jz = f.az + f.uz * 118 + f.nz * (f.w / 2 + 15), jy = terrain.height(jx, jz);
  f.job = { x: jx, z: jz };
  const jb = beam(0xf5c542); jb.scale.set(4.5, 0.25, 4.5); jb.position.set(jx, jy, jz); jb.visible = true; g.add(jb);
  const sg = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshStandardMaterial({ map: textTex('✈️ ENCARGOS', '#13324d', '#f5c542', 512, 128), roughness: 0.6, side: THREE.DoubleSide }));
  const sx = jx + f.nx * 6, sz = jz + f.nz * 6; sg.position.set(sx, terrain.height(sx, sz) + 2.2, sz); sg.rotation.y = Math.atan2(f.nx, f.nz); g.add(sg);
  for (const d of [-1.4, 1.4]) box(g, 0.1, 1.8, 0.1, mat(0x555555), sx + f.ux * d, terrain.height(sx, sz) + 0.9, sz + f.uz * d);
  return g;
}

// avioneta de ala alta (tipo escuela, como una Cessna), unos 8,5 m de largo y 11 de envergadura; +z es el morro
// fuselaje torneado con la pintura dibujada en una textura (franjas, ventanillas, matrícula)
function fuselageTex(hidro = false) {
  const W = 512, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  // u (horizontal) = vuelta alrededor del fuselaje: 0 abajo, 0,25 lado derecho (-x), 0,5 arriba, 0,75 lado izquierdo; v (vertical) = de la cola (abajo) al morro (arriba)
  const Z0 = -5.1, Z1 = 3.45, vy = z => H * (1 - (z - Z0) / (Z1 - Z0));
  // (3.3.26) el hidroavión de bomberos: amarillo con franjas rojas
  const BASE = hidro ? '#f2b705' : '#f3f3ee', BELLY = hidro ? '#c9cdd0' : '#d9dcdf', ACC = hidro ? '#c8201a' : '#b8241c', LINE = hidro ? '#1b1b1b' : '#1f3a66';
  x.fillStyle = BASE; x.fillRect(0, 0, W, H);
  x.fillStyle = BELLY; x.fillRect(0, 0, W * 0.12, H); x.fillRect(W * 0.88, 0, W * 0.12, H); // panza gris claro
  x.fillStyle = ACC; x.fillRect(0, vy(Z1), W, vy(2.55) - vy(Z1)); // capó rojo
  for (const u of [0.2, 0.8]) { x.fillStyle = ACC; x.fillRect(W * (u - 0.035), 0, W * 0.07, H); x.fillStyle = LINE; x.fillRect(W * (u - 0.035) + (u < 0.5 ? W * 0.07 : -W * 0.018), 0, W * 0.018, H); } // franjas a los lados
  // parabrisas y ventanillas
  x.fillStyle = '#1b2735';
  x.fillRect(W * 0.36, vy(2.05), W * 0.28, vy(1.35) - vy(2.05));
  for (const [u0, u1] of [[0.28, 0.4], [0.6, 0.72]]) { x.fillRect(W * u0, vy(1.35), W * (u1 - u0), vy(0.45) - vy(1.35)); x.fillRect(W * u0, vy(0.3), W * (u1 - u0), vy(-0.55) - vy(0.3)); }
  x.fillStyle = '#ffffff55'; x.fillRect(W * 0.42, vy(2.0), W * 0.03, vy(1.4) - vy(2.0));
  // puerta
  x.strokeStyle = '#9aa0a6'; x.lineWidth = 3; for (const u of [0.26, 0.74]) { x.beginPath(); x.moveTo(W * u, vy(1.4)); x.lineTo(W * u, vy(0.35)); x.stroke(); }
  // matrícula a los dos lados de la cola
  x.fillStyle = '#1f3a66'; x.font = 'bold 54px Valde, system-ui, sans-serif';
  for (const [u, r] of [[0.25, Math.PI / 2], [0.75, -Math.PI / 2]]) { x.save(); x.translate(W * u, vy(-2.9)); x.rotate(r); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(hidro ? 'EC-AGUA' : 'EC-VAL', 0, 0); x.restore(); }
  if (hidro) { x.fillStyle = '#1b1b1b'; x.font = 'bold 44px Valde, system-ui, sans-serif'; for (const [u, r] of [[0.22, Math.PI / 2], [0.78, -Math.PI / 2]]) { x.save(); x.translate(W * u, vy(0.6)); x.rotate(r); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('BOMBEROS', 0, 0); x.restore(); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function fuselageGeo() {
  // perfil (radio, z) de la cola al morro, remuestreado a pasos iguales para que la textura no se estire
  const K = [[-5.1, 0.07], [-4.6, 0.2], [-3.4, 0.34], [-2.0, 0.5], [-0.8, 0.68], [0, 0.74], [1.1, 0.74], [1.9, 0.67], [2.6, 0.58], [3.2, 0.5], [3.45, 0.36]];
  const pts = [], N = 44;
  for (let i = 0; i <= N; i++) {
    const z = K[0][0] + (K[K.length - 1][0] - K[0][0]) * i / N; let k = 0; while (k < K.length - 2 && K[k + 1][0] < z) k++;
    const t = (z - K[k][0]) / (K[k + 1][0] - K[k][0]), e = t * t * (3 - 2 * t);
    pts.push(new THREE.Vector2(K[k][1] + (K[k + 1][1] - K[k][1]) * e, z));
  }
  const g = new THREE.LatheGeometry(pts, 32); g.rotateX(Math.PI / 2);
  // sección algo más alta que ancha, techo plano bajo el ala y la cola que sube
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { let X = p.getX(i) * 0.86, Y = p.getY(i) * 1.12; const z = p.getZ(i); if (Y > 0.6) Y = 0.6 + (Y - 0.6) * 0.4; if (z < -0.8) Y += (-0.8 - z) * 0.085; p.setXYZ(i, X, Y, z); }
  g.computeVertexNormals(); return g;
}
// ala de perfil aerodinámico (cuerda c, grueso 14 %) estirada a lo ancho; las puntas algo más estrechas
function wingGeo(span, c, th = 0.14, taper = 0.7, straight = 0.45) {
  const sh = new THREE.Shape(), M = 16, top = [], bot = [];
  for (let i = 0; i <= M; i++) { const x = (1 - Math.cos(Math.PI * i / M)) / 2, y = 5 * th * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4); top.push([x * c, y * c]); bot.push([x * c, -y * c * 0.55]); }
  sh.moveTo(0, 0); for (const [x, y] of top) sh.lineTo(x, y); for (let i = bot.length - 1; i >= 0; i--) sh.lineTo(bot[i][0], bot[i][1]);
  const g = new THREE.ExtrudeGeometry(sh, { depth: span, steps: 12, bevelEnabled: false });
  g.rotateY(Math.PI / 2); g.translate(-span / 2, 0, 0); // envergadura a lo largo de x; borde de ataque en z = 0, la cuerda hacia -z
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(p.getX(i)) / (span / 2); if (ax > straight) { const k = 1 - (1 - taper) * (ax - straight) / (1 - straight); const z = p.getZ(i), q = -c * 0.25; p.setZ(i, q + (z - q) * k); p.setY(i, p.getY(i) * k); } }
  g.computeVertexNormals(); return g;
}
function planform(pts, thick) { // superficie plana (estabilizador, deriva) con un poco de bisel
  const sh = new THREE.Shape(); sh.moveTo(...pts[0]); for (const q of pts.slice(1)) sh.lineTo(...q);
  const g = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.4, bevelSize: 0.04, bevelSegments: 2 }); g.translate(0, 0, -thick / 2); return g;
}
function rod(g, a, b, r, m) { // tubo de a a b
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 8), m); o.position.copy(A).add(B).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); o.castShadow = true; g.add(o); return o;
}
export function makePlane({ hidro = false } = {}) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const white = hidro ? mat(0xf2b705, 0.35, 0.05) : mat(0xf4f4f0, 0.35, 0.05), red = mat(hidro ? 0xc8201a : 0xb8241c, 0.4, 0.05), black = mat(0x151515, 0.85), gray = mat(0x8a8e92, 0.35, 0.7), dark = mat(0x2a2d30, 0.6, 0.3);
  const add = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; body.add(o); return o; };
  const fus = add(fuselageGeo(), new THREE.MeshStandardMaterial({ map: fuselageTex(hidro), roughness: 0.35, metalness: 0.05 }), 0, 1.55, 0);
  // ala alta sobre la cabina, con puntas rojas y luces de navegación (roja a la izquierda, verde a la derecha)
  const SPAN = 11, CH = 1.55, WY = 2.22, WZ = 1.45;
  const wing = add(wingGeo(SPAN, CH), white, 0, WY, WZ), tips = [], nav = [];
  for (const sd of [-1, 1]) {
    const tip = add(new THREE.SphereGeometry(1, 12, 8), red, sd * SPAN / 2, WY + 0.04, WZ - CH * 0.42); tip.scale.set(0.16, 0.08, CH * 0.38); tips.push(tip);
    const nl = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: sd > 0 ? 0xff3020 : 0x30ff60 })); nl.position.set(sd * (SPAN / 2 + 0.12), WY + 0.04, WZ - 0.25); body.add(nl); nav.push(nl);
    rod(body, [sd * 0.55, 1.0, 0.75], [sd * 2.7, WY - 0.02, WZ - 0.5], 0.05, gray); // montante
  }
  // cola: estabilizador horizontal y deriva (roja con franja blanca), barridas hacia atrás
  const hs = add(planform([[-1.9, 0], [1.9, 0], [1.6, -0.95], [-1.6, -0.95]], 0.06), white, 0, 1.97, -4.1); hs.rotation.x = Math.PI / 2;
  const fin = add(planform([[0.2, 0], [-1.1, 0], [-1.5, 1.45], [-0.85, 1.45]], 0.07), red, 0, 1.9, -3.7); fin.rotation.y = -Math.PI / 2;
  const finS = add(planform([[-1.15, 0.2], [-0.02, 0.2], [-0.2, 0.52], [-1.25, 0.52]], 0.08), white, 0, 1.9, -3.7); finS.rotation.y = -Math.PI / 2;
  // tren fijo: patas de ballesta y ruedas con carenado
  const pant = (x, y, z, sc = 1) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.3 * sc, 0.3 * sc, 0.16, 16), black); w.rotation.z = Math.PI / 2; w.position.set(x, y, z); body.add(w);
    const f = add(new THREE.SphereGeometry(1, 14, 10), white, x, y + 0.06, z + 0.05); f.scale.set(0.17, 0.3 * sc, 0.62 * sc);
    const fr = add(new THREE.SphereGeometry(1, 14, 10), red, x, y + 0.06, z + 0.32 * sc); fr.scale.set(0.175, 0.2 * sc, 0.3 * sc);
  };
  if (hidro) { // (3.3.26) dos flotadores largos sobre montantes (anfibio: con ruedecitas dentro), el fuselaje más alto
    body.position.y = 0.55;
    const fl = (() => { const K = [[-2.9, 0.06], [-2.2, 0.26], [-0.6, 0.36], [1.4, 0.36], [2.6, 0.28], [3.3, 0.1]], pts = [];
      for (let i = 0; i <= 30; i++) { const z = -2.9 + 6.2 * i / 30; let k = 0; while (k < K.length - 2 && K[k + 1][0] < z) k++; const t = (z - K[k][0]) / (K[k + 1][0] - K[k][0]); pts.push(new THREE.Vector2(K[k][1] + (K[k + 1][1] - K[k][1]) * t * t * (3 - 2 * t), z)); }
      const g = new THREE.LatheGeometry(pts, 18); g.rotateX(Math.PI / 2); const q = g.attributes.position;
      for (let i = 0; i < q.count; i++) { const y = q.getY(i); q.setY(i, y < 0 ? y * 0.7 : y * 1.05); } g.computeVertexNormals(); return g; })();
    for (const sd of [-1, 1]) {
      const f = add(fl, red, sd * 1.35, -0.2, 0.4); f.userData.float = true;
      const st = add(new THREE.BoxGeometry(0.06, 0.04, 5.2), white, sd * 1.35, 0.13, 0.3); void st; // franja del flotador
      for (const z of [-0.6, 1.5]) { rod(body, [sd * 1.35, 0.1, z], [sd * 0.42, 1.0, z * 0.7 + 0.15], 0.05, gray); rod(body, [sd * 1.35, 0.1, z], [sd * 1.35, 0.1, z], 0.01, gray); }
      rod(body, [sd * 1.35, 0.1, 0.4], [-sd * 0.4, 0.95, 0.4], 0.035, gray); // tirante en cruz
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 12), black); w.rotation.z = Math.PI / 2; w.position.set(sd * 1.35, -0.38, -0.1); body.add(w);
    }
    // depósito de agua bajo la panza, con las compuertas
    const tk = add(new THREE.BoxGeometry(0.8, 0.28, 1.6), mat(0x9a1c16, 0.5), 0, 0.82, 0.2); void tk;
  } else {
  for (const sd of [-1, 1]) { rod(body, [sd * 0.35, 0.95, 0.35], [sd * 1.22, 0.32, 0.35], 0.055, gray); pant(sd * 1.25, 0.3, 0.35); }
  rod(body, [0, 0.95, 2.55], [0, 0.3, 2.95], 0.05, gray); pant(0, 0.27, 2.95, 0.9);
  }
  // morro: cono de la hélice, hélice de dos palas y disco cuando gira rápido; tubo de escape
  const sp = add(new THREE.ConeGeometry(0.3, 0.55, 16), red, 0, 1.5, 3.7); sp.rotation.x = Math.PI / 2;
  const prop = new THREE.Group(); prop.position.set(0, 1.5, 3.62);
  for (const sd of [-1, 1]) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.035), dark); bl.position.y = sd * 0.5; bl.rotation.y = sd * 0.25; bl.castShadow = true; prop.add(bl); const tp = new THREE.Mesh(new THREE.BoxGeometry(0.141, 0.12, 0.037), mat(0xf5c542, 0.5)); tp.position.y = sd * 0.92; tp.rotation.y = sd * 0.25; prop.add(tp); }
  body.add(prop);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0, depthWrite: false })); disc.position.set(0, 1.5, 3.66); body.add(disc);
  rod(body, [0.25, 1.0, 2.6], [0.28, 0.98, 1.9], 0.04, gray);
  // cabina por dentro (para la vista del piloto): panel de instrumentos, visera, marcos del parabrisas y asientos
  { const pm = mat(0x4a4e54, 0.8), dial = new THREE.MeshBasicMaterial({ color: 0xe8ecef }), seatM = mat(0x5a4632, 0.9);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 0.1), pm); panel.position.set(0, 1.5, 1.5); panel.scale.set(0.85, 0.6, 1); body.add(panel);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.32), pm); visor.position.set(0, 1.64, 1.42); visor.scale.set(0.85, 0.6, 0.6); body.add(visor);
    for (let i = 0; i < 6; i++) { const r = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.062, 20), dial); r.position.set(0.4 - (i % 3) * 0.11, 1.56 - Math.floor(i / 3) * 0.11, 1.445); r.scale.setScalar(0.7); r.rotation.y = Math.PI; body.add(r); }
    const yoke = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.02, 6, 16, Math.PI), pm); yoke.position.set(0.3, 1.38, 1.2); yoke.rotation.z = Math.PI; body.add(yoke);
    for (const sd of [-1, 1]) { rod(body, [sd * 0.66, 1.66, 1.5], [sd * 0.6, 2.2, 0.85], 0.02, white); const se = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 0.1), seatM); se.position.set(sd * 0.3, 1.45, 0.05); se.rotation.x = -0.15; body.add(se); }
    rod(body, [0, 2.17, 1.3], [0, 2.17, -0.6], 0.05, white); }
  g.userData = { body, prop, disc, parts: { wing, tips, nav, fin: [fin, finS], hs }, span: SPAN, wingY: WY + (hidro ? 0.55 : 0), seat: [0.3, 2.08 + (hidro ? 0.55 : 0), 0.42], hidro };
  return g;
}

const GEAR = 0.0;
const c3 = (v) => Math.max(-1, Math.min(1, v)); // el modelo ya tiene las ruedas debajo de y = 0
export class Plane {
  constructor({ world, f, scale = 0.85, hidro = false }) {
    this.world = world; this.f = f; this.s = scale; this.hidro = hidro;
    this.mesh = reflejar(makePlane({ hidro })); this.mesh.scale.setScalar(scale);
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.reset();
  }
  reset() {
    const p = this.hidro && this.f.parkH || this.f.park; this.pos.set(p.x, this.world.terrain.height(p.x, p.z) + GEAR, p.z);
    this.heading = p.h; this.pitch = 0; this.roll = 0; this.speed = 0; this.vy = 0; this.throttle = 0; this.onGround = true; this.engine = false;
    this.health = 100; this.hitCool = 0; this.pendingCrash = null; reparar(this); // (1.48) daños: los golpes pequeños abollan, uno fuerte la estrella
    this.#pose(0);
  }
  // (1.99, Darío) cualquier avioneta coge los encargos (bomberos, fumigar) del aeródromo donde haya aterrizado, aunque no sea el suyo
  get atJob() { if (!this.onGround || Math.abs(this.speed) >= 3) return false; return (this.fields || [this.f]).some(f => f.job && Math.hypot(this.pos.x - f.job.x, this.pos.z - f.job.z) < 10); }
  get canExit() { return this.onGround && Math.abs(this.speed) < 3; }
  get altitude() { const g = this.world.terrain.height(this.pos.x, this.pos.z, this.pos.y), w = this.world.waterY?.(this.pos.x, this.pos.z); return this.pos.y - (w != null ? Math.max(g, w) : g); }
  // mandos de vuelo: el acelerador es una palanca (gatillo derecho, ▲ o Shift la suben; gatillo izquierdo, ▼ o Espacio la bajan
  // y en tierra frenan). El joystick va como en un avión: tirar hacia atrás sube el morro y empujar lo baja; a los lados gira.
  #controls(input) {
    if (!input) return { x: 0, pitch: 0, up: 0, down: 0 };
    const k = input.keys, b = input.buttons, p = input.pad;
    let x = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + input.move.x + (p?.lx || 0) + (b.right ? 1 : 0) - (b.left ? 1 : 0) + input.tilt.x; // (3.3.21) giroscopio
    let y = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + input.move.y + (p?.ly || 0) + input.tilt.y;
    const up = Math.min(1, (b.gas ? 1 : 0) + (p?.rt || 0) + (k.has('ShiftLeft') || k.has('ShiftRight') ? 1 : 0));
    const down = Math.min(1, (b.rev ? 1 : 0) + (p?.lt || 0) + (k.has('Space') ? 1 : 0) + (p?.brake ? 1 : 0));
    const c = v => Math.max(-1, Math.min(1, v));
    return { x: c(x), pitch: -c(y), up, down, rudder: c(p?.rx || 0) }; // (3.1.8) stick derecho: timón (gira el morro sin tumbarse)
  }
  // puntas de las alas, morro y cola en el mundo (para los choques)
  #points() {
    const s = this.s, h = this.heading, fx = Math.sin(h), fz = Math.cos(h), rx = -fz, rz = fx, cr = Math.cos(this.roll), sr = Math.sin(this.roll), sp = Math.sin(this.pitch);
    const half = 5.5 * s, wy = 2.25 * s, P = this.pos;
    return [
      { x: P.x - rx * half * cr, z: P.z - rz * half * cr, y: P.y + wy + sr * half, wing: 'izquierda' },
      { x: P.x + rx * half * cr, z: P.z + rz * half * cr, y: P.y + wy - sr * half, wing: 'derecha' },
      { x: P.x + fx * 3.7 * s, z: P.z + fz * 3.7 * s, y: P.y + 1.5 * s + sp * 3.7 * s },
      { x: P.x - fx * 4.6 * s, z: P.z - fz * 4.6 * s, y: P.y + 2 * s - sp * 4.6 * s },
      { x: P.x + (fx * 1.2 - rx * 2.7) * s, z: P.z + (fz * 1.2 - rz * 2.7) * s, y: P.y + wy + sr * 2.7 * s, wing: 'izquierda' },
      { x: P.x + (fx * 1.2 + rx * 2.7) * s, z: P.z + (fz * 1.2 + rz * 2.7) * s, y: P.y + wy - sr * 2.7 * s, wing: 'derecha' }];
  }
  // ¿choca alguna parte con casas, árboles, muros o el suelo? (las casas cuentan hasta 11 m, los árboles hasta 9 y los muros hasta 2,5)
  #hit(rolling) {
    const C = this.world.colliders, T = this.world.terrain;
    for (const q of this.#points()) {
      const agl = q.y - T.height(q.x, q.z, q.y), part = q.wing ? `el ala ${q.wing}` : 'la avioneta';
      if (!rolling && agl < 0.05 && q.wing) return { why: `Has tocado el suelo con ${part}`, k: 0.45, q };
      // casas: dentro de la planta y por debajo de su tejado (no una caja de 11 m de alto con 1,2 m de margen)
      const a = C.inside?.(q.x, q.z);
      if (a && (a.roofY ? q.y < a.roofY(q.x, q.z) - 0.3 : agl < 11)) return { why: `Has chocado ${part} contra una casa`, k: 1.4, q };
      if (!a && agl < 3 && C.nearest(q.x, q.z, 0.3, 'building')) return { why: `Has chocado ${part} contra una casa`, k: 1.4, q };
      if (agl < 7 && C.nearest(q.x, q.z, rolling ? 0.5 : 0.9, 'tree')) return { why: `Has chocado ${part} contra un árbol`, k: q.wing ? 0.7 : 1, q };
      if (C.wallAt ? C.wallAt(q.x, q.z, q.y, 1.1, agl) : agl < 2.5 && C.nearest(q.x, q.z, 0.5, 'wall')) return { why: `Has chocado ${part} contra un muro`, k: 0.9, q };
    }
    return null;
  }
  update(dt, input, toast) {
    const T = this.world.terrain, c = this.#controls(input);
    if (this.pendingCrash) { const why = this.pendingCrash; this.pendingCrash = null; return this.#crash(toast, why); } // (3.3.64) golpe fatal contra un coche u otro aparato
    const dv = vuelo(this, dt); // (3.3.64) cómo vuela con las alas o la cola tocadas
    this.hitCool = Math.max(0, (this.hitCool || 0) - dt); const pw = (0.55 + 0.45 * Math.max(0, this.health) / 100) * (1 - 0.18 * (this.cargo || 0)); // muy dañada (o cargada de agua, 1.73) tira menos
    if (this.onGround && this.health < 100 && Math.abs(this.speed) < 1 && (this.fields || [this.f]).some(f => f.park && Math.hypot(this.pos.x - f.park.x, this.pos.z - f.park.z) < 40)) { this.health = Math.min(100, this.health + dt * 12); if (this.health >= 100) reparar(this); if (this.health >= 100) toast?.(this.hidro ? '🔧 Hidroavión reparado' : '🔧 Avioneta reparada', 'Los mecánicos del aeródromo la han dejado como nueva'); }
    const VR = 24, STALL = 17, MAXV = 84; // hasta unos 300 km/h
    // palanca de gas: sube y baja mientras se mantiene; si se suelta se queda donde está
    this.throttle = THREE.MathUtils.clamp(this.throttle + (c.up * 0.55 - c.down * 0.8) * dt, 0, 1);
    if (this.onGround) {
      const brake = c.down > 0.1 && this.throttle < 0.02;
      this.speed += (this.throttle * 7.5 * pw - 0.004 * this.speed * this.speed - (brake ? (this.speed > 0 ? 9 : 0) : 0.6) * Math.sign(this.speed)) * dt;
      if (Math.abs(this.speed) < 0.15 && this.throttle < 0.05 && !brake) this.speed = 0;
      // (2.0.1, Darío) marcha atrás: parada y con el freno pisado, va despacio hacia atrás
      if (brake && this.speed <= 0.3) this.speed = Math.max(-2.5, this.speed - 1.6 * dt);
      else if (!brake && this.speed < 0) this.speed = Math.min(0, this.speed + 3 * dt);
      this.speed = Math.max(-2.5, this.speed);
      const turn = c3(c.x + (c.rudder || 0)) * (this.speed < 12 ? 0.7 : 0.25) * Math.min(1, Math.abs(this.speed) / 2 + 0.3);
      this.heading -= turn * dt;
      this.pitch += ((this.speed > VR * 0.85 && c.pitch > 0.2 ? 0.16 * c.pitch : 0) - this.pitch) * Math.min(1, dt * 3);
      this.roll *= 0.8;
      // fuera del asfalto el campo frena y traquetea
      if (!(this.fields || [this.f]).some(f => onAirfield(f, this.pos.x, this.pos.z, 2)) && this.speed > 6) this.speed -= 4 * dt; /* (2.0.1) cualquier aeródromo, no solo el suyo: desde otro no despegaba */
      if (this.speed > VR && c.pitch > 0.2) { this.onGround = false; this.vy = 3; this.airT = 0; toast?.('✈ ¡Despegando!', this.#help(input)); }
      else if (this.speed > VR && !this.rotWarn) { this.rotWarn = true; toast?.('✈ Ya tienes velocidad', input?.touch ? 'Tira del joystick hacia atrás para despegar' : 'Tira hacia atrás (S o el stick hacia ti) para despegar'); }
      if (this.speed < VR - 4) this.rotWarn = false;
      this.pos.x += Math.sin(this.heading) * this.speed * dt; this.pos.z += Math.cos(this.heading) * this.speed * dt;
      this.pos.y = T.height(this.pos.x, this.pos.z) + GEAR; this.vy = this.onGround ? 0 : this.vy;
      if (Math.abs(this.speed) > 2 && this.hitCool <= 0) { const h = this.#hit(true); if (h && this.#knock(h, toast)) return this.#crash(toast, h.why); }
    } else {
      const stall = this.speed < STALL;
      const tp = stall ? -0.35 : THREE.MathUtils.clamp(c.pitch * 0.38 * dv.pitchK, -0.45, 0.4);
      this.pitch += (tp - this.pitch) * Math.min(1, dt * 1.6);
      this.roll += (c.x * 0.65 + dv.roll - this.roll) * Math.min(1, dt * 2); // un ala tocada sustenta menos: tira hacia su lado
      this.heading -= dv.yaw * dt; // la cola tocada hace bailar el morro
      this.heading -= Math.tan(this.roll) * 9.8 / Math.max(15, this.speed) * dt * 1.4;
      this.heading -= (c.rudder || 0) * 0.32 * dt; // timón
      this.speed += (this.throttle * 9 * pw - 0.0012 * this.speed * this.speed - 9.8 * Math.sin(this.pitch)) * dt;
      this.speed = THREE.MathUtils.clamp(this.speed, 5, MAXV);
      const lift = Math.min(1, this.speed / 30);
      const vyT = Math.sin(this.pitch) * this.speed - (1 - lift) * 6;
      this.vy += (vyT - this.vy) * Math.min(1, dt * 2.5);
      // cerca del suelo la avioneta se posa sola (efecto suelo): baja como mucho a 2,5 m/s si no va lanzada
      const agl = this.pos.y - T.height(this.pos.x, this.pos.z, this.pos.y);
      if (agl < 10 && this.vy < -2.5) this.vy += (-2.5 - this.vy) * Math.min(1, dt * 4);
      // más resistencia con poco gas (flaps): así frena de verdad para aterrizar
      if (this.throttle < 0.5) this.speed -= (0.5 - this.throttle) * 0.004 * this.speed * this.speed * dt;
      const fh = Math.cos(this.pitch) * this.speed;
      this.pos.x += Math.sin(this.heading) * fh * dt; this.pos.z += Math.cos(this.heading) * fh * dt; this.pos.y += this.vy * dt;
      const gy = T.height(this.pos.x, this.pos.z, this.pos.y); // (1.88) bajo un puente el tablero de encima no es el suelo
      // (1.73) sobre un embalse el agua hace de suelo: rozándola rápido se carga agua (bomberos); posarse despacio la hunde
      { const wy = this.world.waterY?.(this.pos.x, this.pos.z); this.onWater = false;
        if (wy != null && this.pos.y < wy + 3.5 && this.airT > 0.5) this.onWater = true; // a menos de 3,5 m la toma de agua ya llega
        // (3.3.26) el hidroavión se posa en el agua con sus flotadores: despacio no se hunde, y puede volver a despegar
        const fy = this.hidro ? wy - 0.1 : wy + 1.2;
        if (wy != null && this.hidro && this.pos.y < fy + 0.05 && this.airT > 0.5) {
          if (this.vy < -9 || Math.abs(this.roll) > 0.6) return this.#crash(toast, 'Has chocado contra el agua: baja más suave y con las alas rectas');
          this.pos.y = fy; this.vy = Math.max(this.vy, 0); this.pitch = Math.max(this.pitch, this.speed < 20 ? 0 : -0.05); this.roll *= 0.9; this.onWater = true;
          this.speed = Math.max(0, this.speed + (this.throttle * 9 - 0.008 * this.speed * this.speed - 0.6) * dt); // a todo gas llega a unos 115 km/h: tira hacia atrás para despegar
          if (this.speed < 18) { const turn = c3(c.x + (c.rudder || 0)) * 0.5; this.heading -= turn * dt; } // en el agua el timón gira el aparato
        } else if (wy != null && this.pos.y < wy + 1.2 && this.airT > 0.5) {
          if (this.speed < 25 || this.vy < -8 || Math.abs(this.roll) > 0.5) return this.#crash(toast, this.speed < 25 ? 'Has amerizado demasiado despacio y la avioneta se ha hundido: para cargar agua roza el embalse a más de 90 km/h' : 'Has chocado contra el agua: baja más suave y con las alas rectas');
          this.pos.y = wy + 1.2; this.vy = Math.max(this.vy, 0); this.pitch = Math.max(this.pitch, -0.05); this.speed -= 3 * dt; this.onWater = true;
        } }
      // techo: 700 m sobre el suelo
      if (this.pos.y - gy > 700) { this.pos.y = gy + 700; this.vy = Math.min(0, this.vy); }
      // borde del mundo: da la vuelta
      const lim = (this.world.edge || 9000);
      if (this.world.outside ? this.world.outside(this.pos.x, this.pos.z) : Math.max(Math.abs(this.pos.x), Math.abs(this.pos.z)) > lim) {
        const want = Math.atan2(-this.pos.x, -this.pos.z); let d = want - this.heading; d = Math.atan2(Math.sin(d), Math.cos(d));
        this.heading += Math.sign(d) * Math.min(Math.abs(d), dt * 0.8); this.roll = -Math.sign(d) * 0.5; // d > 0 gira a la izquierda: ala derecha arriba
        if (!this.edgeWarn) { this.edgeWarn = true; toast?.('Fin del mapa', 'La avioneta da la vuelta hacia Val de Santa María'); }
      } else this.edgeWarn = false;
      this.airT = (this.airT || 0) + dt;
      if (this.pos.y - gy < 14 && this.airT > 0.5 && this.hitCool <= 0) { const h = this.#hit(false); if (h && this.#knock(h, toast)) return this.#crash(toast, h.why); }
      { const why = this.world.molinos?.hit(this.pos); if (why) return this.#crash(toast, why); }
      if (this.pos.y <= gy + GEAR && this.airT < 3) { this.pos.y = gy + GEAR; this.vy = Math.max(this.vy, 1); } // recién despegada: no rebota
      else if (this.pos.y <= gy + GEAR) {
        const soft = this.vy > -6 && Math.abs(this.roll) < 0.4 && this.pitch > -0.3;
        if (!soft) { // (1.48) un aterrizaje duro rompe algo; muy duro, o de morro, es fatal
          const dmg = Math.max(8, (-this.vy - 4) * 9 + Math.max(0, Math.abs(this.roll) - 0.4) * 60 + Math.max(0, -0.3 - this.pitch) * 90);
          if (this.vy < -13 || this.pitch < -0.6 || (this.health -= dmg) <= 0) return this.#crash(toast, 'Has bajado muy de golpe: quita gas y baja el morro poco a poco');
          marcar(this, new THREE.Vector3(this.pos.x, this.pos.y + 0.2 * this.s, this.pos.z), dmg, new THREE.Vector3(0, 1, 0), null);
          toast?.('💥 Aterrizaje duro', `${this.hidro ? 'Flotadores' : 'Tren'} y chapa tocados: daños ${Math.round(100 - this.health)} %. Repárala parándola junto al hangar`); this.onHit?.(dmg);
        }
        this.onGround = true; this.pos.y = gy + GEAR; this.vy = 0; this.roll = 0; this.pitch = 0;
        toast?.('🛬 Aterrizaje', ((this.fields || [this.f]).some(f => onAirfield(f, this.pos.x, this.pos.z)) ? '¡Bien hecho! ' : 'En pleno campo… ') + (input?.touch ? 'Quita gas con ▼ y mantenlo para frenar' : 'Quita gas y mantén para frenar (Espacio o gatillo izquierdo)'));
      }
    }
    this.#pose(dt);
  }
  // golpe: si la avioneta aguanta, se abolla, frena y rebota; devuelve true si es un accidente fatal
  #knock(h, toast) {
    const v = Math.abs(this.speed) + Math.abs(this.vy) * 0.5, dmg = v * h.k * (this.onGround ? 0.9 : 1.2);
    if (dmg < 4 && this.onGround) { this.speed *= 0.5; this.hitCool = 0.6; return false; } // un roce
    if (v > 45 || (this.health -= dmg) <= 0) return true;
    this.hitCool = 0.8; const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const z = marcar(this, new THREE.Vector3(h.q.x, h.q.y, h.q.z), dmg, /suelo/.test(h.why) ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(-fx, 0, -fz)); // (3.3.64) se abolla donde ha sido
    this.pos.x -= fx * 1.2; this.pos.z -= fz * 1.2; // fuera del obstáculo
    if (this.onGround) this.speed = -this.speed * 0.15; else { this.speed *= 0.75; this.vy = Math.max(this.vy, 2.5); this.roll += h.q.wing === 'izquierda' ? 0.5 : h.q.wing ? -0.5 : 0; this.heading += (Math.random() - 0.5) * 0.3; }
    toast?.('💥 ¡Golpe!', `${h.why.replace(/^Has /, 'Has ')}${z && !h.q.wing ? ` (${z.name})` : ''}: daños ${Math.round(100 - this.health)} %. ${this.health < 35 ? 'Está muy tocada: aterriza en cuanto puedas' : 'Puedes seguir volando'}`);
    this.onHit?.(dmg); return false;
  }
  #help(input) {
    return input?.pad ? 'Gatillo derecho da gas, el izquierdo lo quita · stick izquierdo: hacia ti sube el morro, a los lados se tumba · stick derecho: timón' : input?.touch ? '▲ da gas, ▼ lo quita · joystick hacia atrás sube el morro, hacia delante lo baja' : 'Shift da gas, Espacio lo quita · S sube el morro, W lo baja · A/D giran';
  }
  #crash(toast, why) {
    toast?.('💥 Te has estrellado', why + '. Accidente grave: la avioneta vuelve al aeródromo, reparada.');
    this.crashed = true; this.reset(); return 'crash';
  }
  #pose(dt) {
    const m = this.mesh, T = this.world.terrain;
    m.position.copy(this.pos);
    let gp = 0;
    if (this.onGround) { // en tierra sigue la pendiente
      const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
      gp = -Math.atan2(T.height(this.pos.x + fx * 2, this.pos.z + fz * 2) - T.height(this.pos.x - fx * 2, this.pos.z - fz * 2), 4);
    }
    m.rotation.set(0, 0, 0); m.rotation.order = 'YXZ';
    m.rotation.y = this.heading; m.rotation.x = -this.pitch + gp; m.rotation.z = this.roll;
    const u = m.userData; const spin = this.engine ? 8 + this.throttle * 60 : 0;
    u.prop.rotation.z += spin * dt; u.disc.visible = true; u.disc.material.opacity = this.engine ? 0.12 + this.throttle * 0.2 : 0; u.prop.visible = spin < 30;
  }
  forward(v = new THREE.Vector3()) { return v.set(Math.sin(this.heading) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.heading) * Math.cos(this.pitch)); }
}
