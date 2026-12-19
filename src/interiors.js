// Interiores: la iglesia y el bar. Están construidos lejos del mapa (más allá del borde) y se entra
// por una puerta marcada en la fachada; al cruzarla, el jugador aparece dentro.
import * as THREE from 'three';
import { beam } from './missions.js';
import { makeCharacter, animateCharacter, textTex } from './models.js';
import { storefront } from './fachada.js';

const BAR_ID = '1199301QG3419N'; // el bar de Val, donde lo situó Darío (21/11/2026)
const std = (c, r = 0.85, m = 0, e = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, emissive: c, emissiveIntensity: e });
function box(g, w, h, d, m, x, y, z, ry = 0) { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.y = ry; o.receiveShadow = true; g.add(o); return o; }
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }

// (3.2.50, Darío: «que los negocios parezcan lo que son, fuera y dentro») fotos de cada tipo de negocio (hechas con
// Magnific, public/locales/): el fondo de detrás del mostrador y los lados del local; se ponen al entrar según el negocio
export const PHOTO = { taller: 1, ropa: 1, tienda: 1, panaderia: 1, carniceria: 1, farmacia: 1, pescaderia: 1, ferreteria: 1, armeria: 1, foto: 1, bar: 1, restaurante: 1 };
const photoCache = new Map();
export function localPhoto(kind, tipo) {
  const t = PHOTO[tipo] ? tipo : (tipo === 'bar' || tipo === 'restaurante') ? tipo : 'tienda', key = kind + '_' + t;
  if (!photoCache.has(key)) { const tx = new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'locales/' + key + '.jpg'); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; photoCache.set(key, tx); }
  return photoCache.get(key);
}
// pared de cada negocio (color) y si lleva azulejo blanco
const WALL = { taller: 0x9aa0a4, ropa: 0xefe6da, carniceria: 0xf4f4f0, pescaderia: 0xeef4f8, farmacia: 0xf6f8f6, panaderia: 0xf0e2c4, armeria: 0xb08a62, ferreteria: 0xe6e0d0, foto: 0xf2f2f2, tienda: 0xf0ead8 };

// habitación: suelo, cuatro paredes, techo y colisiones
function room(g, colliders, ox, oz, W, D, H, wallM, floorM, ceilM) {
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorM); fl.rotation.x = -Math.PI / 2; fl.position.set(ox, 0.01, oz); fl.receiveShadow = true; g.add(fl);
  const ce = new THREE.Mesh(new THREE.PlaneGeometry(W, D), ceilM); ce.rotation.x = Math.PI / 2; ce.position.set(ox, H, oz); g.add(ce);
  for (const [x, z, w, ry] of [[ox, oz - D / 2, W, 0], [ox, oz + D / 2, W, Math.PI], [ox - W / 2, oz, D, Math.PI / 2], [ox + W / 2, oz, D, -Math.PI / 2]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, H), wallM); m.position.set(x, H / 2, z); m.rotation.y = ry; g.add(m);
  }
  colliders.addSegment(ox - W / 2, oz - D / 2, ox + W / 2, oz - D / 2, 'wall'); colliders.addSegment(ox - W / 2, oz + D / 2, ox + W / 2, oz + D / 2, 'wall');
  colliders.addSegment(ox - W / 2, oz - D / 2, ox - W / 2, oz + D / 2, 'wall'); colliders.addSegment(ox + W / 2, oz - D / 2, ox + W / 2, oz + D / 2, 'wall');
}
function npc(opts, scale, sitting = false) {
  const m = makeCharacter(opts); m.scale.setScalar(scale);
  // (1.82) sitting = altura del asiento en metros: la pelvis (0,1 por debajo de las caderas) se apoya encima, sin atravesarlo
  if (sitting) { const p = m.userData.parts; p.hips.position.y = (sitting === true ? 0.4 : sitting) / scale + 0.08; p.lHip.rotation.x = p.rHip.rotation.x = -1.45; p.lKnee.rotation.x = p.rKnee.rotation.x = 1.45; p.lElbow.rotation.x = p.rElbow.rotation.x = -1; }
  return m;
}

// (2.9.4) entradas pegadas a la fachada (antes 1,3 m fuera; Darío: «casi dentro», que no estorben en la calle)
const DOOR_OFF = 0.6;
// punto de la fachada por donde sale hacia la calle (de xy a f) el edificio que hay en xy (o el más cercano a menos de 12 m)
export function facadeDoor(blds, x, z, fx, fz) {
  const dx = fx - x, dz = fz - z, D = Math.hypot(dx, dz); if (D < 0.5) return null;
  const ux = dx / D, uz = dz / D; let best = null, bt = -Infinity;
  for (const b of blds) {
    const P = b.p; if (!P || Math.abs(P[0][0] - x) > 90 || Math.abs(P[0][1] - z) > 90) continue;
    for (let i = 0; i < P.length; i++) {
      const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length], ex = bx - ax, ez = bz - az, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue;
      const t = ((ax - x) * ez - (az - z) * ex) / den, u = ((ax - x) * dz - (az - z) * dx) / den; // t: a lo largo de xy→f; u: en la pared
      if (t < -12 / D || t > 1 || u < 0 || u > 1) continue;
      if (t > bt) { bt = t; let nx = ez, nz = -ex; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if (nx * ux + nz * uz < 0) { nx = -nx; nz = -nz; } best = [x + dx * t + nx * DOOR_OFF, z + dz * t + nz * DOOR_OFF, Math.atan2(nx, nz)]; best.wall = [ax, az, bx, bz]; /* (3.2.17) tramo de pared, para los carteles */ }
    }
  }
  return best;
}

export class Interiors {
  constructor({ scene, world, data, center, tex, bellTower, plano }) {
    Object.assign(this, { scene, world });
    const colliders = world.colliders, S = world.personScale, base = (data.half || 1000) + 600;
    this.rooms = []; this.inside = null; this.cool = 0;
    const g = new THREE.Group(); scene.add(g); this.group = g;
    const cen = (b) => { let x = 0, z = 0; for (const p of b.p) { x += p[0]; z += p[1]; } return [x / b.p.length, z / b.p.length]; };
    // puerta exterior: punto de la fachada más cercano a la calle
    const doorOf = (b) => {
      const [cx, cz] = cen(b); let best = null, bd = Infinity;
      for (const r of data.roads) if (r.k !== 'track' && r.k !== 'path') for (const p of r.p) { const d = Math.hypot(p[0] - cx, p[1] - cz); if (d < bd) { bd = d; best = p; } }
      if (!best) return null;
      // punto del contorno del propio edificio más cercano a la calle, y de ahí hacia fuera (antes se usaba la pared
      // más cercana de cualquier cosa y a veces caía en un patio interior)
      let q = null, qd = Infinity;
      for (let i = 0; i < b.p.length; i++) {
        const [ax, az] = b.p[i], [bx, bz] = b.p[(i + 1) % b.p.length], ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1;
        const t = Math.max(0.15, Math.min(0.85, ((best[0] - ax) * ex + (best[1] - az) * ez) / L2)), x = ax + ex * t, z = az + ez * t, d = Math.hypot(best[0] - x, best[1] - z);
        if (d < qd) { qd = d; let nx = ez, nz = -ex; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if ((x - cx) * nx + (z - cz) * nz < 0) { nx = -nx; nz = -nz; } q = [x, z, nx, nz]; q.wall = [ax, az, bx, bz]; }
      }
      if (!q) return null;
      const [x, z, nx, nz] = q, r = [x + nx * DOOR_OFF, z + nz * DOOR_OFF, Math.atan2(nx, nz)]; r.old = [x + nx * 1.3, z + nz * 1.3]; r.wall = q.wall; return r;
    };
    // (1.44) entrada marcada por Darío en el plano: el punto de la fachada más cercano al toque, mirando hacia fuera
    const ent = new Map((plano?.entradas || []).filter(e => Array.isArray(e.xy)).map(e => [e.ref, e.xy]));
    const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
    const nearB = ([x, z], R = 30) => { let best = null, bd = R; for (const b of data.buildings) { const c = cen(b); if (Math.abs(c[0] - x) > 80 || Math.abs(c[1] - z) > 80) continue; if (inPoly(x, z, b.p)) return b; const d = Math.min(...b.p.map(q => Math.hypot(q[0] - x, q[1] - z))); if (d < bd) { bd = d; best = b; } } return best; };
    const doorAt = (b, [x, z]) => {
      const [cx, cz] = cen(b); let q = null, qd = Infinity;
      for (let i = 0; i < b.p.length; i++) {
        const [ax, az] = b.p[i], [bx, bz] = b.p[(i + 1) % b.p.length], ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez || 1;
        const t = Math.max(0.05, Math.min(0.95, ((x - ax) * ex + (z - az) * ez) / L2)), px = ax + ex * t, pz = az + ez * t, d = Math.hypot(x - px, z - pz);
        if (d < qd) { qd = d; let nx = ez, nz = -ex; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if ((px - cx) * nx + (pz - cz) * nz < 0) { nx = -nx; nz = -nz; } q = [px + nx * DOOR_OFF, pz + nz * DOOR_OFF, Math.atan2(nx, nz)]; q.old = [px + nx * 1.3, pz + nz * 1.3]; q.wall = [ax, az, bx, bz]; }
      }
      return q;
    };

    // --- iglesia: nave de piedra con bancos, retablo dorado y velas
    const church = data.buildings.find(b => b.id === data.church);
    const cDoor = church && (ent.has('iglesia') ? doorAt(church, ent.get('iglesia')) : doorOf(church));
    if (cDoor) {
      const ox = base, oz = 0, W = 10, D = 24, H = 9;
      const stone = new THREE.MeshStandardMaterial({ map: tex.ashlar, color: 0xd8cfc0, roughness: 0.95, emissive: 0x2a2620, emissiveIntensity: 0.6 });
      tex.ashlar.wrapS = tex.ashlar.wrapT = THREE.RepeatWrapping;
      room(g, colliders, ox, oz, W, D, H, stone, std(0x6e6257, 0.9, 0, 0.25), std(0x4a3626, 0.9, 0, 0.3));
      const wood = std(0x5a3a22, 0.7, 0, 0.25);
      for (let r = 0; r < 7; r++) for (const sx of [-1, 1]) {
        const z = oz - 6 + r * 2.1, x = ox + sx * 2.4;
        box(g, 3.2, 0.1, 0.5, wood, x, 0.48, z); box(g, 3.2, 0.6, 0.08, wood, x, 0.8, z + 0.28); box(g, 0.08, 0.5, 0.5, wood, x - 1.55, 0.25, z); box(g, 0.08, 0.5, 0.5, wood, x + 1.55, 0.25, z);
        colliders.addSegment(x - 1.6, z, x + 1.6, z, 'wall');
      }
      // presbiterio, altar y retablo
      box(g, W, 0.4, 5, std(0x8a7a68, 0.8, 0, 0.3), ox, 0.2, oz - D / 2 + 2.5);
      box(g, 2.4, 1.0, 1, std(0xe8e0d0, 0.6, 0, 0.3), ox, 0.9, oz - D / 2 + 3.2);
      const ret = canvasTex(512, 640, (c, w, h) => {
        const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#b88a2a'); gr.addColorStop(0.5, '#f0cc60'); gr.addColorStop(1, '#a07020'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
        c.strokeStyle = '#5a3a10'; c.lineWidth = 8; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { c.strokeRect(20 + i * 160, 20 + j * 200, 150, 190); c.fillStyle = ['#3a5a8a', '#8a2a2a', '#2a5a3a'][(i + j) % 3]; c.fillRect(45 + i * 160, 50 + j * 200, 100, 130); }
      });
      const retM = new THREE.MeshStandardMaterial({ map: ret, metalness: 0.6, roughness: 0.35, emissive: 0x806020, emissiveIntensity: 0.35 });
      const retablo = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 8.4), retM);
      retablo.position.set(ox, 4.6, oz - D / 2 + 0.05); g.add(retablo);
      // (3.2.57, Darío: «que el interior de la iglesia también se vea como una iglesia») retablo barroco de verdad (foto, Magnific)
      new THREE.TextureLoader().load(import.meta.env.BASE_URL + 'locales/retablo.jpg', (t) => { t.colorSpace = THREE.SRGBColorSpace; retM.map = t; retM.emissiveMap = t; retM.emissive.setHex(0xffffff); retM.emissiveIntensity = 0.45; retM.metalness = 0.1; retM.roughness = 0.6; retM.needsUpdate = true; ret.dispose(); });
      const flame = new THREE.MeshBasicMaterial({ color: 0xffd070 });
      for (const sx of [-0.9, -0.5, 0.5, 0.9]) { box(g, 0.06, 0.4, 0.06, std(0xf4f0e0, 0.5, 0, 0.4), ox + sx, 1.6, oz - D / 2 + 3.2); const f = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), flame); f.position.set(ox + sx, 1.84, oz - D / 2 + 3.2); g.add(f); }
      // vidrieras que brillan
      const glass = canvasTex(64, 128, (c, w, h) => { for (let i = 0; i < 24; i++) { c.fillStyle = ['#c03030', '#3050c0', '#e0c040', '#30a050'][i % 4]; c.fillRect((i % 4) * 16, (i / 4 | 0) * 22, 16, 22); } });
      for (const sx of [-1, 1]) for (const z of [-4, 3]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.6), new THREE.MeshBasicMaterial({ map: glass })); w.position.set(ox + sx * (W / 2 - 0.02), 5.5, oz + z); w.rotation.y = -sx * Math.PI / 2; g.add(w); }
      // alguna vecina rezando
      for (const [x, z] of [[ox - 2, oz - 6], [ox + 2.6, oz - 1.8]]) { const m = npc({ shirt: 0x1a1a1a, pants: 0x1a1a1a, hair: 0xb0b0b0 }, S, 0.53); m.position.set(x, 0.02, z - 0.1); m.rotation.y = Math.PI; g.add(m); }
      // (3.2.57, Darío: «en este frontal una puerta de entrada grande a la iglesia») portada: arco de medio punto de granito
      // con dovelas y puerta de madera de dos hojas claveteada, pegada al muro donde está la entrada
      { const [dx, dz, dh] = cDoor, nx = Math.sin(dh), nz = Math.cos(dh), wx = dx - nx * 0.8, wz = dz - nz * 0.8, y = world.terrain.height(wx + nx * 0.5, wz + nz * 0.5);
        const pg = new THREE.Group(); pg.position.set(wx, y, wz); pg.rotation.y = dh;
        const DW = 2.3, DH = 3.0, R = DW / 2; // hueco: 2,3 m de ancho y 4,15 m hasta la clave
        const doorT = canvasTex(256, 512, (c, w, h) => { c.fillStyle = '#5a3418'; c.fillRect(0, 0, w, h);
          for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#62391b' : '#53301a'; c.fillRect(i * 32, 0, 30, h); c.fillStyle = '#2e1a0c'; c.fillRect(i * 32 + 30, 0, 2, h); }
          c.fillStyle = '#1e140c'; c.fillRect(w / 2 - 2, 0, 4, h); c.fillStyle = '#2a2522';
          for (let yy = 30; yy < h; yy += 56) for (let xx = 16; xx < w; xx += 32) { c.beginPath(); c.arc(xx, yy, 4, 0, 7); c.fill(); }
          for (const yy of [120, 380]) { c.fillStyle = '#26201c'; c.fillRect(8, yy, w - 16, 10); } });
        const dm = new THREE.MeshStandardMaterial({ map: doorT, roughness: 0.8 });
        // (3.2.59, Darío: «que la iglesia tenga puertas y parezca abierta») el hueco deja ver la nave en penumbra con el
        // retablo dorado al fondo, y las dos hojas están abiertas hacia fuera
        dm.side = THREE.DoubleSide;
        const navT = canvasTex(256, 384, (c, w, h) => { const sp = h * (DH / (DH + R)); // sp = altura del arranque del arco en la textura
          c.fillStyle = '#120d09'; c.fillRect(0, 0, w, h);
          const vx = w / 2, vy = h * 0.52, bw = 54, bh = 70; // fondo de la nave (punto de fuga)
          c.fillStyle = '#3a2c20'; c.beginPath(); c.moveTo(0, h); c.lineTo(vx - bw, vy + bh / 2); c.lineTo(vx + bw, vy + bh / 2); c.lineTo(w, h); c.fill(); // suelo
          for (let i = 1; i < 7; i++) { const t = i / 7; c.strokeStyle = '#00000055'; c.lineWidth = 2; c.beginPath(); c.moveTo(0 + (vx - bw) * t, h - (h - vy - bh / 2) * t); c.lineTo(w - (w - vx - bw) * t, h - (h - vy - bh / 2) * t); c.stroke(); }
          c.fillStyle = '#2a1f17'; c.beginPath(); c.moveTo(0, 0); c.lineTo(vx - bw, vy - bh / 2 - 40); c.lineTo(vx - bw, vy + bh / 2); c.lineTo(0, h); c.fill(); // muros
          c.beginPath(); c.moveTo(w, 0); c.lineTo(vx + bw, vy - bh / 2 - 40); c.lineTo(vx + bw, vy + bh / 2); c.lineTo(w, h); c.fill();
          for (const sd of [-1, 1]) for (let i = 0; i < 4; i++) { c.fillStyle = '#4a3520'; const t = i / 4, x = sd < 0 ? (vx - bw) * t + 6 : w - (w - vx - bw) * t - 14; c.fillRect(x, vy - 10 + (1 - t) * 30, 8 - t * 4, 40 + (1 - t) * 70); } // bancos
          const g = c.createRadialGradient(vx, vy - 6, 4, vx, vy - 6, 90); g.addColorStop(0, '#ffd77a'); g.addColorStop(0.35, '#c8902c'); g.addColorStop(1, '#c8902c00');
          c.fillStyle = g; c.fillRect(vx - 100, vy - 110, 200, 190); // resplandor del retablo
          c.fillStyle = '#d9a640'; c.fillRect(vx - 34, vy - bh / 2 - 26, 68, bh + 22); c.fillStyle = '#8a5a1a'; for (let i = 0; i < 3; i++) c.fillRect(vx - 26 + i * 20, vy - bh / 2 - 16, 12, 30); // retablo
          c.fillStyle = '#fff2c0'; for (const dx of [-44, 44]) { c.beginPath(); c.arc(vx + dx, vy + 6, 3, 0, 7); c.fill(); } // velas
          void sp; });
        const nav = new THREE.MeshBasicMaterial({ map: navT, color: 0xd8d0c8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
        const fixUV = (gm, y0) => { const uv = gm.attributes.uv, ps = gm.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (ps.getX(i) + R) / DW, (ps.getY(i) + y0) / (DH + R)); return gm; };
        const hole = new THREE.Mesh(fixUV(new THREE.PlaneGeometry(DW, DH), DH / 2), nav); hole.position.set(0, DH / 2, 0.22); pg.add(hole); // hueco de la puerta
        const arch = new THREE.Mesh(fixUV(new THREE.CircleGeometry(R, 20, 0, Math.PI), DH), nav); arch.position.set(0, DH, 0.22); pg.add(arch);
        for (const sx of [-1, 1]) { const piv = new THREE.Group(); piv.position.set(sx * R, 0, 0.24); piv.rotation.y = sx * 1.25; pg.add(piv);
          const leaf = new THREE.Mesh(new THREE.BoxGeometry(DW / 2, DH, 0.08), dm); leaf.position.set(-sx * DW / 4, DH / 2, 0); piv.add(leaf); }
        const gran = new THREE.MeshStandardMaterial({ map: tex.ashlar, color: 0xd6d0c4, roughness: 0.9 });
        for (const sx of [-1, 1]) { const j = new THREE.Mesh(new THREE.BoxGeometry(0.45, DH, 0.3), gran); j.position.set(sx * (R + 0.22), DH / 2, 0.12); pg.add(j); } // jambas
        const NV = 13; for (let i = 0; i < NV; i++) { const a0 = Math.PI * i / NV, a1 = Math.PI * (i + 1) / NV, am = (a0 + a1) / 2; // dovelas
          const v = new THREE.Mesh(new THREE.BoxGeometry(0.45, R * (a1 - a0) + 0.24 - 0.03, 0.32), gran); v.position.set(Math.cos(am) * (R + 0.22), DH + Math.sin(am) * (R + 0.22), 0.13); v.rotation.z = am; pg.add(v); }
        const step = new THREE.Mesh(new THREE.BoxGeometry(DW + 1.4, 0.18, 0.8), gran); step.position.set(0, 0.09, 0.4); pg.add(step);
        pg.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } }); scene.add(pg); }
      this.#addRoom('Iglesia', '⛪', cDoor, [ox, oz + D / 2 - 1.5, Math.PI], [ox - W / 2, oz - D / 2, ox + W / 2, oz + D / 2], null);
    }

    // --- bar del pueblo: barra, botellas, mesas y tele
    const barE = ent.has('bar') && nearB(ent.get('bar')); // si Darío marca la entrada en otra casa, el bar pasa a esa casa
    const bar = barE || data.buildings.find(b => b.id === BAR_ID) || data.buildings.filter(b => b.use === 'res' && b.id !== data.church).map(b => [b, Math.hypot(cen(b)[0] - center[0], cen(b)[1] - center[1])]).sort((a, b) => a[1] - b[1])[0]?.[0];
    const bDoor = bar && (barE ? doorAt(bar, ent.get('bar')) : doorOf(bar));
    if (bDoor) {
      const ox = base + 60, oz = 0, W = 9, D = 12, H = 3.4;
      const tiles = canvasTex(256, 256, (c, w, h) => { for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { c.fillStyle = (i + j) % 2 ? '#b8a890' : '#7a6650'; c.fillRect(i * 32, j * 32, 32, 32); } });
      tiles.wrapS = tiles.wrapT = THREE.RepeatWrapping; tiles.repeat.set(4, 5);
      const wall = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#e8dcc0'; c.fillRect(0, 0, w, h); c.fillStyle = '#2f6a4a'; c.fillRect(0, h * 0.62, w, h * 0.38); c.fillStyle = '#1e4a32'; c.fillRect(0, h * 0.6, w, 6); });
      room(g, colliders, ox, oz, W, D, H, new THREE.MeshStandardMaterial({ map: wall, roughness: 0.9, emissive: 0x302a20, emissiveIntensity: 0.6 }),
        new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.6, emissive: 0x201a14, emissiveIntensity: 0.6 }), std(0xd8d0c0, 0.9, 0, 0.5));
      const wood = std(0x6a4022, 0.6, 0, 0.3), steel = std(0xaab0b5, 0.3, 0.8, 0.2);
      // barra a lo largo del fondo
      box(g, 6, 1.05, 0.7, wood, ox, 0.52, oz - D / 2 + 2.2); box(g, 6.1, 0.06, 0.8, std(0x2a2a2a, 0.3, 0.2, 0.2), ox, 1.07, oz - D / 2 + 2.2);
      colliders.addSegment(ox - 3, oz - D / 2 + 2.2, ox + 3, oz - D / 2 + 2.2, 'wall');
      const bk0 = g.children.length;
      box(g, 6, 2.2, 0.35, wood, ox, 1.5, oz - D / 2 + 0.2);
      const cols = [0x2a6a2a, 0x8a5a1a, 0xd8d0b0, 0x5a1a1a, 0x1a3a6a, 0xc0a040];
      for (let i = 0; i < 30; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.28, 8), std(cols[i % 6], 0.15, 0.2, 0.3)); b.position.set(ox - 2.7 + (i % 15) * 0.38, 1.2 + (i / 15 | 0) * 0.55, oz - D / 2 + 0.3); g.add(b); }
      const barGeneric = g.children.slice(bk0);
      // (3.2.50) fondo de la barra con su foto (bar o restaurante) y manteles para el restaurante
      const barPhoto = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.2, (W - 0.2) / 2), new THREE.MeshStandardMaterial({ roughness: 0.85, emissive: 0xffffff, emissiveIntensity: 0.45 })); barPhoto.position.set(ox, 0.1 + (W - 0.2) / 4, oz - D / 2 + 0.03); barPhoto.visible = false; g.add(barPhoto);
      const cloths = new THREE.Group(); cloths.visible = false; g.add(cloths);
      for (let k = 0; k < 4; k++) { const x = ox - 2.2 + k * 1.45, z = oz - D / 2 + 2.9; box(g, 0.05, 0.75, 0.05, steel, x, 0.38, z); const s = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 12), std(0x8a1c1c, 0.6, 0, 0.3)); s.position.set(x, 0.78, z); g.add(s); }
      // mesas con sillas
      for (const [x, z] of [[ox - 2.5, oz + 1.5], [ox + 2.5, oz + 1.5], [ox - 2.5, oz + 4.2], [ox + 2.5, oz + 4.2]]) {
        box(g, 1.0, 0.05, 1.0, wood, x, 0.75, z); box(g, 0.08, 0.75, 0.08, steel, x, 0.37, z);
        box(cloths, 1.16, 0.012, 1.16, std(0xf6f4ee, 0.9, 0, 0.45), x, 0.782, z); for (const q of [-1, 1]) box(cloths, 1.16, 0.2, 0.01, std(0xf6f4ee, 0.9, 0, 0.45), x, 0.69, z + q * 0.58);
        for (const q of [-1, 1]) { const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.015, 16), std(0xffffff, 0.4, 0, 0.5)); pl.position.set(x + q * 0.3, 0.795, z); cloths.add(pl); const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.14, 8), new THREE.MeshStandardMaterial({ color: 0xddeeff, transparent: true, opacity: 0.5, roughness: 0.1 })); gl.position.set(x + q * 0.3, 0.86, z - 0.2); cloths.add(gl); }
        for (const s of [-1, 1]) { box(g, 0.42, 0.05, 0.42, wood, x + s * 0.75, 0.38, z); box(g, 0.05, 0.5, 0.42, wood, x + s * 0.95, 0.63, z); }
        colliders.addSegment(x - 0.55, z, x + 0.55, z, 'wall');
      }
      // tele con el partido
      const tv = canvasTex(256, 144, (c, w, h) => { c.fillStyle = '#2a8a3a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(10, 10, w - 20, h - 20); c.beginPath(); c.moveTo(w / 2, 10); c.lineTo(w / 2, h - 10); c.stroke(); c.beginPath(); c.arc(w / 2, h / 2, 20, 0, 7); c.stroke(); c.fillStyle = '#000'; c.fillRect(0, 0, 90, 22); c.fillStyle = '#fff'; c.font = 'bold 15px Valde, system-ui, sans-serif'; c.fillText('ZAM 1 - 0', 6, 16); });
      const tvm = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.8), new THREE.MeshBasicMaterial({ map: tv })); tvm.position.set(ox + W / 2 - 0.05, 2.4, oz); tvm.rotation.y = -Math.PI / 2; g.add(tvm);
      const name = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.5), new THREE.MeshBasicMaterial({ map: textTex('BAR LA PLAZA', '#1e4a32', '#f5c542') })); name.position.set(ox, 2.95, oz - D / 2 + 0.4); g.add(name);
      this.barIn = { spawn: [ox, oz + D / 2 - 1.2, Math.PI], box: [ox - W / 2, oz - D / 2, ox + W / 2, oz + D / 2], counter: [ox, oz - D / 2 + 3.1], name, bg: '#1e4a32', fg: '#f5c542', generic: barGeneric, photos: [barPhoto], cloths, tv: tvm };
      // camarero y parroquianos
      this.barman = npc({ shirt: 0xf0f0f0, pants: 0x1a1a1a, hair: 0x2a1e16 }, S); this.barman.position.set(ox + 0.5, 0.02, oz - D / 2 + 1.3); g.add(this.barman);
      for (const [x, z, r] of [[ox - 3.25, oz + 1.5, Math.PI / 2], [ox + 1.75, oz + 4.2, Math.PI / 2], [ox + 3.25, oz + 4.2, -Math.PI / 2]]) { const m = npc({ shirt: [0x6a2e2e, 0x2f4f6f, 0x4a6a3a][Math.random() * 3 | 0], hair: 0x8a8a8a }, S, 0.405); m.position.set(x, 0.02, z); m.rotation.y = r; g.add(m); }
      this.counter = [ox, oz - D / 2 + 3.1];
      // rótulo en la fachada de fuera
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.5), new THREE.MeshStandardMaterial({ map: textTex('BAR LA PLAZA', '#1e4a32', '#f5c542', 512, 98), emissive: 0xffffff, emissiveIntensity: 0.1, polygonOffset: true, polygonOffsetFactor: -2 }));
      // (3.2.17) la puerta está a DOOR_OFF de la pared: el rótulo, a 1,25 m hacia dentro, quedaba metido en el muro
      const [dx, dz, dr] = bDoor; sign.position.set(dx - Math.sin(dr) * (DOOR_OFF - 0.05), world.terrain.height(dx, dz) + 2.9, dz - Math.cos(dr) * (DOOR_OFF - 0.05)); sign.rotation.y = dr; scene.add(sign); scene.add(storefront('bar', bDoor, bDoor.wall, world.terrain, DOOR_OFF)); /* (3.2.20) frente de bar */
      this.#addRoom('Bar La Plaza', '🍷', bDoor, this.barIn.spawn, this.barIn.box, 'bar', this.barIn);
      this.rooms.at(-1).extSign = sign; // (3.2.60) locales.js lo esconde cuando el dueño le pone otro nombre
    }
    // --- tienda (para las tiendas, panaderías, carnicerías y farmacias de los otros pueblos): estanterías y mostrador
    const photoM = () => new THREE.MeshStandardMaterial({ roughness: 0.85, emissive: 0xffffff, emissiveIntensity: 0.45 });
    {
      const generic = [], photos = [];
      const ox = base + 120, oz = 0, W = 8, D = 10, H = 3.2;
      const floor = canvasTex(128, 128, (c, w, h) => { c.fillStyle = '#d8d2c4'; c.fillRect(0, 0, w, h); c.strokeStyle = '#a8a294'; c.lineWidth = 2; for (let i = 0; i <= 4; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32, h); c.moveTo(0, i * 32); c.lineTo(w, i * 32); c.stroke(); } });
      floor.wrapS = floor.wrapT = THREE.RepeatWrapping; floor.repeat.set(4, 5);
      room(g, colliders, ox, oz, W, D, H, std(0xf0ead8, 0.9, 0, 0.45), new THREE.MeshStandardMaterial({ map: floor, roughness: 0.5, emissive: 0x202020, emissiveIntensity: 0.5 }), std(0xf4f0e8, 0.9, 0, 0.6));
      const wood = std(0x8a6038, 0.6, 0, 0.3), white = std(0xe8e8e0, 0.5, 0, 0.3), n0 = g.children.length, wallMesh = g.children.slice(n0 - 4);
      box(g, 4.5, 1.0, 0.7, wood, ox, 0.5, oz - D / 2 + 2.4); box(g, 4.6, 0.05, 0.8, white, ox, 1.02, oz - D / 2 + 2.4); // mostrador
      colliders.addSegment(ox - 2.25, oz - D / 2 + 2.4, ox + 2.25, oz - D / 2 + 2.4, 'wall');
      const cols = [0xc0392b, 0x2e86c1, 0xf1c40f, 0x27ae60, 0xe67e22, 0x8e44ad, 0xecf0f1];
      for (const sx of [-1, 1]) { // estanterías a los lados con género
        const x = ox + sx * (W / 2 - 0.35); box(g, 0.6, 2.2, D - 4, wood, x, 1.1, oz + 1);
        colliders.addSegment(x - sx * 0.3, oz - D / 2 + 2, x - sx * 0.3, oz + D / 2 - 1, 'wall');
        const k0 = g.children.length;
        for (let y = 0; y < 4; y++) for (let k = 0; k < 12; k++) box(g, 0.25, 0.3, 0.42, std(cols[(k + y * 3 + (sx > 0 ? 2 : 0)) % 7], 0.5, 0, 0.35), x - sx * 0.32, 0.45 + y * 0.5, oz - D / 2 + 2.4 + k * 0.48);
        generic.push(...g.children.slice(k0));
        // (3.2.50) la foto del género, en la cara de dentro de la estantería
        const ph = new THREE.Mesh(new THREE.PlaneGeometry(D - 4.2, 2.1), photoM()); ph.position.set(x - sx * 0.31, 1.1, oz + 1); ph.rotation.y = -sx * Math.PI / 2; ph.visible = false; g.add(ph); photos.push(ph);
      }
      { const k0 = g.children.length;
        box(g, 4.5, 2.0, 0.4, wood, ox, 1.6, oz - D / 2 + 0.2); // estante del fondo
        for (let i = 0; i < 24; i++) box(g, 0.28, 0.32, 0.25, std(cols[i % 7], 0.5, 0, 0.35), ox - 2 + (i % 12) * 0.36, 1.0 + (i / 12 | 0) * 0.7, oz - D / 2 + 0.5);
        generic.push(...g.children.slice(k0)); }
      { const ph = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.2, (W - 0.2) / 2), photoM()); ph.position.set(ox, 0.15 + (W - 0.2) / 4, oz - D / 2 + 0.03); ph.visible = false; g.add(ph); photos.push(ph); }
      const keeper = npc({ shirt: 0xf4f4f4, pants: 0x2a3a5a, hair: 0x5a4030 }, S); keeper.position.set(ox, 0.02, oz - D / 2 + 1.4); g.add(keeper); this.keeper = keeper;
      const name = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.5), new THREE.MeshBasicMaterial({ map: textTex('TIENDA', '#1f5f8b', '#fff6dc') })); name.position.set(ox, 2.85, oz - D / 2 + 0.42); g.add(name);
      this.shopIn = { spawn: [ox, oz + D / 2 - 1.2, Math.PI], box: [ox - W / 2, oz - D / 2, ox + W / 2, oz + D / 2], counter: [ox, oz - D / 2 + 3.2], name, bg: '#1f5f8b', fg: '#fff6dc', generic, photos, walls: wallMesh };
    }
    // (3.2.51, Darío) tienda de ropa en Valde: la casa cercana a la plaza con fachada a la calle (o donde Darío marque 'ropa')
    {
      const area = P => { let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return Math.abs(a / 2); };
      const used = this.rooms.map(r => r.door);
      const cand = ent.has('ropa') ? nearB(ent.get('ropa')) : data.buildings.filter(b => b.use === 'res' && b.id !== data.church && b.id !== BAR_ID && area(b.p) > 70 && area(b.p) < 400)
        .map(b => [b, Math.hypot(cen(b)[0] - center[0], cen(b)[1] - center[1])]).filter(([, d]) => d > 35 && d < 160).sort((a, b) => a[1] - b[1])
        .map(([b]) => b).find(b => { const d = doorOf(b); return d && used.every(u => Math.hypot(u[0] - d[0], u[1] - d[1]) > 25); });
      const rDoor = cand && (ent.has('ropa') ? doorAt(cand, ent.get('ropa')) : doorOf(cand));
      if (rDoor) {
        const In = this.shopIn, [dx, dz, dr] = rDoor;
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.5), new THREE.MeshStandardMaterial({ map: textTex('👕 MODA VALDE', '#5b3d6e', '#fff4e0', 512, 98), emissive: 0xffffff, emissiveIntensity: 0.1, polygonOffset: true, polygonOffsetFactor: -2 }));
        sign.position.set(dx - Math.sin(dr) * (DOOR_OFF - 0.05), world.terrain.height(dx, dz) + 2.9, dz - Math.cos(dr) * (DOOR_OFF - 0.05)); sign.rotation.y = dr; scene.add(sign);
        scene.add(storefront('ropa', rDoor, rDoor.wall, world.terrain, DOOR_OFF));
        this.#addRoom('Moda Valde', '👕', rDoor, In.spawn, In.box, 'tienda', In); this.rooms.at(-1).tipo = 'ropa'; this.ropaDoor = rDoor;
      }
    }
    // el terreno de los interiores es plano a cota 0
    this.boxes = [...new Set(this.rooms.map(r => r.box)), this.shopIn.box];
    const T = world.terrain, h0 = T.height.bind(T);
    T.height = (x, z, yRef) => { for (const b of this.boxes) { if (x > b[0] - 2 && x < b[2] + 2 && z > b[1] - 2 && z < b[3] + 2) return 0; } return h0(x, z, yRef); }; // yRef: pasar por debajo de los puentes
  }
  // negocios del plano en los otros pueblos: bares y restaurantes usan el interior del bar, el resto el de la tienda.
  // La puerta queda delante del letrero, del lado de la calle, para poder entrar andando.
  // (2.9.4, reporte de Darío) la entrada va pegada a la fachada: donde la línea del negocio a la calle sale del edificio
  addNegocios(list, blds = []) {
    for (const n of list || []) {
      const bar = n.tipo === 'bar' || n.tipo === 'restaurante', In = bar ? this.barIn : this.shopIn;
      if (!In || n.tipo === 'taller' || n.tipo === 'granja') continue;
      const [x, z] = n.xy, [fx, fz] = n.at, dx = fx - x, dz = fz - z, d = Math.hypot(dx, dz);
      const k = d > 3.4 ? (d - 3.4) / d : 0, door0 = [x + dx * k, z + dz * k, d > 0.5 ? Math.atan2(dx, dz) : 0];
      const door = facadeDoor(blds, x, z, fx, fz) || door0;
      this.#addRoom(n.name, n.icon, door, In.spawn, In.box, bar ? 'bar' : 'tienda', In); const r = this.rooms.at(-1); r.tipo = n.tipo; r.door0 = door0;
    }
  }
  addRoom(...a) { this.#addRoom(...a); } // (1.80) los locales que compras
  // (3.3.7) negocios de OSM (comercios.js): se ponen y se quitan al acercarse y alejarse
  addDyn(name, icon, door, kind, tipo) {
    const In = kind === 'bar' ? this.barIn : this.shopIn; if (!In) return null;
    this.#addRoom(name, icon, door, In.spawn, In.box, kind, In); const r = this.rooms.at(-1); r.tipo = tipo; r.dyn = true; return r;
  }
  removeDyn(r) {
    const i = this.rooms.indexOf(r); if (i < 0) return; this.rooms.splice(i, 1);
    for (const o of [r.out, r.inn]) { this.scene.remove(o); o.traverse(m => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } }); }
    if (this.last === r && this.inside !== r) this.last = null; if (this.away === r) this.away = null;
  }
  #addRoom(name, icon, door, spawn, box, kind, In) {
    const out = beam(0xffffff); out.scale.set(0.55, 0.08, 0.55); out.position.set(door[0], this.world.terrain.height(door[0], door[1]), door[1]); out.visible = true; this.scene.add(out);
    const inn = beam(0xffffff); inn.scale.set(0.55, 0.08, 0.55); inn.position.set(spawn[0], 0, spawn[1] + 0.6); inn.visible = true; this.scene.add(inn);
    this.rooms.push({ name, icon, door, spawn, box, kind, out, inn, In, door0: door.old });
  }
  // devuelve { enter | exit } cuando el jugador cruza una puerta a pie
  // (1.96) ¿está el punto dentro de alguno de los cuartos (que están fuera del mapa)?
  inRoom(x, z, b = null) { for (const q of b ? [b] : this.boxes) if (x > q[0] - 3 && x < q[2] + 3 && z > q[1] - 3 && z < q[3] + 3) return q; return null; }
  // (1.96) sacar al jugador a la calle pase lo que pase: por la puerta del local en el que está, o el último por el que entró
  rescue() { const r = this.inside || this.last; this.inside = null; this.cool = 1.5; this.moving = 1.2; return r ? { exit: r } : { lost: true }; }
  update(dt, player, driving, input, flying = null) {
    if (this.cool > 0) this.cool -= dt;
    if (this.moving > 0) this.moving -= dt;
    this.hint = '';
    if (this.barman) animateCharacter(this.barman, 0, dt);
    if (this.keeper) animateCharacter(this.keeper, 0, dt);
    const p = player.pos;
    // (1.96) comprobar que el estado cuadra con dónde está de verdad el jugador (Darío, 29/11: al sobrevolar la panadería
    // en helicóptero el juego creyó que había entrado; luego no salían encargos y acabó metido en el cuarto sin poder salir)
    if (!this.moving) {
      if (this.inside && (driving || flying || !this.inRoom(p.x, p.z, this.inside.box))) { this.inside = null; this.cool = 1; } // dentro solo de nombre: se olvida
      else if (!this.inside && !driving && !flying && this.inRoom(p.x, p.z)) return this.rescue(); // en un cuarto sin haber entrado: a la calle
    }
    if (driving || flying || this.cool > 0) return null;
    // (3.2.57, Darío) al salir, el círculo de la puerta se apaga hasta que te alejas 3 m: así no vuelves a entrar sin querer
    if (this.away && !this.inside) { const r = this.away; if (Math.hypot(p.x - r.door[0], p.z - r.door[1]) > 3) { r.out.visible = true; this.away = null; } }
    for (const r of this.rooms) {
      if (r === this.away) continue;
      if (!this.inside && Math.abs(p.x - r.door[0]) < 2 && Math.abs(p.z - r.door[1]) < 2 && Math.hypot(p.x - r.door[0], p.z - r.door[1]) < 1.3
        && Math.abs(p.y - this.world.terrain.height(r.door[0], r.door[1])) < 1.5) { this.inside = this.last = r; this.cool = 1.5; this.moving = 1.2; if (r.In) { const t = r.In.name.material.map; r.In.name.material.map = textTex(r.name.toUpperCase(), r.In.bg, r.In.fg, 1024, 110); t.dispose(); } this.#dress(r); return { enter: r }; }
      if (this.inside === r && Math.hypot(p.x - r.spawn[0], p.z - (r.spawn[1] + 0.6)) < 1.0) { this.inside = null; this.cool = 1.5; this.moving = 1.2; this.away = r; r.out.visible = false; return { exit: r }; }
    }
    const In = this.inside?.In; if (In && Math.hypot(p.x - In.counter[0], p.z - In.counter[1]) < 1.6) this.hint = this.inside.kind === 'bar' ? (this.inside.tipo === 'restaurante' ? 'Pide algo o vende tu caza y pesca (E / 🚪)' : 'Pide algo en la barra (E / 🚪)') : this.inside.tipo === 'ropa' ? '👕 Ropa, calzado y complementos (E / 🚪)' : this.inside.tipo === 'foto' ? 'Equipo de foto y venta de fotos (E / 🚪)' : this.inside.tipo === 'armeria' ? 'Escopetas, cañas y licencias (E / 🚪)' : ['carniceria', 'tienda'].includes(this.inside.tipo) ? 'Vende tu caza o pesca, o compra algo (E / 🚪)' : 'Compra algo en el mostrador (E / 🚪)';
    if (this.inside?.own && In && Math.hypot(p.x - In.counter[0], p.z - In.counter[1]) < 1.6) this.hint = '💼 Tu negocio: comprar algo o editar el local (E / 🚪)';
    return null;
  }
  // (3.2.50) el local compartido se viste según el negocio: foto de su género al fondo y a los lados, color de pared, manteles
  #dress(r) {
    const In = r.In; if (!In?.photos) return;
    const tipo = r.tipo || (r.kind === 'bar' ? 'bar' : 'tienda'), bar = In === this.barIn;
    const t = bar ? (tipo === 'restaurante' ? 'restaurante' : 'bar') : PHOTO[tipo] && tipo !== 'bar' && tipo !== 'restaurante' ? tipo : 'tienda';
    const tex = localPhoto('fondo', t);
    for (const p of In.photos) { if (p.material.map !== tex) { p.material.map = tex; p.material.emissiveMap = tex; p.material.needsUpdate = true; } p.visible = true; }
    for (const o of In.generic || []) o.visible = false;
    if (In.cloths) In.cloths.visible = t === 'restaurante';
    if (In.tv) In.tv.visible = t !== 'restaurante';
    if (In.walls) for (const w of In.walls) if (w.material?.color) { w.material.color.setHex(WALL[t] || 0xf0ead8); w.material.emissive.setHex(WALL[t] || 0xf0ead8); }
  }
  get flags() { return this.rooms.filter(r => !r.own).map(r => [r.door[0], r.door[1], r.tipo === 'foto' ? 'foto' : r.tipo === 'armeria' ? 'armeria' : r.kind === 'tienda' ? 'shop' : r.kind || 'church', (r.icon ? r.icon + ' ' : '') + (r.name || '')]); }
}
