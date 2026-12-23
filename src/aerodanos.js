// (3.3.64, Darío) zonas de choque y daños visibles en la avioneta, el hidroavión y el helicóptero.
// Cada aparato tiene sus zonas (alas, morro, aleta y estabilizador de cola, tren o flotadores; en el helicóptero
// rotor, cabina, botalón, cola y patines). Un golpe —contra una casa, un árbol, el suelo, un coche, una lancha u
// otro aparato— abolla la chapa justo donde ha sido y, si se repite, dobla la punta del ala, tuerce la aleta,
// la hélice o una pala del rotor. Las zonas tocadas cambian cómo vuela (un ala rota tira hacia su lado, sin
// cola el helicóptero se va girando) y echa humo cuando está muy tocado. En el hangar o en su H se arregla todo.
import * as THREE from 'three';

// zonas en coordenadas del modelo (sin escalar; +z es el morro y +x el lado izquierdo): segmento a→b con radio r
const AVIONETA = [
  { id: 'ai', name: 'el ala izquierda', a: [0.9, 2.22, 0.75], b: [5.5, 2.22, 0.75], r: 0.75, k: 1.3 },
  { id: 'ad', name: 'el ala derecha', a: [-0.9, 2.22, 0.75], b: [-5.5, 2.22, 0.75], r: 0.75, k: 1.3 },
  { id: 'mo', name: 'el morro y la hélice', a: [0, 1.5, 2.7], b: [0, 1.5, 3.95], r: 0.75, k: 1.1 },
  { id: 'fu', name: 'el fuselaje', a: [0, 1.45, 2.3], b: [0, 1.6, -2.4], r: 0.75, k: 1 },
  { id: 'es', name: 'el estabilizador de cola', a: [1.9, 1.97, -4.5], b: [-1.9, 1.97, -4.5], r: 0.5, k: 1.3 },
  { id: 'al', name: 'la aleta de cola', a: [0, 2.0, -3.9], b: [0, 3.25, -4.9], r: 0.5, k: 1.4 },
  { id: 'tr', name: 'el tren de aterrizaje', a: [1.25, 0.35, 0.35], b: [-1.25, 0.35, 0.35], r: 0.45, k: 0.7 },
];
const HIDRO = [
  ...AVIONETA.filter(z => z.id !== 'tr').map(z => ({ ...z, a: [z.a[0], z.a[1] + 0.55, z.a[2]], b: [z.b[0], z.b[1] + 0.55, z.b[2]] })),
  { id: 'fi', name: 'el flotador izquierdo', a: [1.35, 0.35, -2.6], b: [1.35, 0.35, 3.1], r: 0.42, k: 0.8 },
  { id: 'fd', name: 'el flotador derecho', a: [-1.35, 0.35, -2.6], b: [-1.35, 0.35, 3.1], r: 0.42, k: 0.8 },
];
const HELI = [
  { id: 'ro', name: 'el rotor', disc: true, a: [0, 3.28, -0.25], b: [0, 3.28, -0.25], R: 5, r: 0.35, k: 1.8 },
  { id: 'ca', name: 'la cabina', a: [0, 1.4, 1.3], b: [0, 1.5, -0.8], r: 1.0, k: 1 },
  { id: 'bo', name: 'el botalón de cola', a: [0, 2.0, -1.6], b: [0, 2.05, -5.4], r: 0.4, k: 1.2 },
  { id: 'al', name: 'la cola y su rotor', a: [0, 1.7, -5.6], b: [0, 2.9, -6.4], r: 0.65, k: 1.4 },
  { id: 'pi', name: 'el patín izquierdo', a: [1.05, 0.12, -1.35], b: [1.05, 0.2, 1.9], r: 0.3, k: 0.7 },
  { id: 'pd', name: 'el patín derecho', a: [-1.05, 0.12, -1.35], b: [-1.05, 0.2, 1.9], r: 0.3, k: 0.7 },
];
export const zonasDe = (o) => o.heli ? HELI : o.hidro ? HIDRO : AVIONETA;
export const nombreDe = (o) => o.heli ? 'el helicóptero' : o.hidro ? 'el hidroavión' : 'la avioneta';
const aNombre = (o) => o.heli ? 'al helicóptero' : o.hidro ? 'al hidroavión' : 'a la avioneta';
const MASA = (o) => o.heli ? 1.1 : 0.9; // en «coches»: un turismo pesa 1

// puntos de muestra de cada zona (cada medio metro más o menos); el rotor, un anillo y dos ejes en cruz
function muestras(o) {
  if (o._mz) return o._mz;
  const out = [];
  for (const z of zonasDe(o)) {
    if (z.disc) {
      for (let i = 0; i < 16; i++) { const t = i / 16 * Math.PI * 2; for (const f of [0.55, 0.95]) out.push({ z, p: new THREE.Vector3(z.a[0] + Math.sin(t) * z.R * f, z.a[1], z.a[2] + Math.cos(t) * z.R * f), r: z.r }); }
      continue;
    }
    const A = new THREE.Vector3(...z.a), B = new THREE.Vector3(...z.b), n = Math.max(1, Math.ceil(A.distanceTo(B) / 0.6));
    for (let i = 0; i <= n; i++) out.push({ z, p: A.clone().lerp(B, i / n), r: z.r });
  }
  return (o._mz = out);
}
function matriz(o) { o.mesh.updateMatrix(); return o.mesh.matrix; }
// puntos en el mundo (con la escala del aparato)
const _w = [];
function enMundo(o) {
  const M = matriz(o), ms = muestras(o), s = o.s || 1;
  for (let i = 0; i < ms.length; i++) { const w = _w[i] ||= { p: new THREE.Vector3() }; w.p.copy(ms[i].p).applyMatrix4(M); w.r = ms[i].r * s; w.z = ms[i].z; }
  return _w.slice(0, ms.length).map(w => ({ p: w.p.clone(), r: w.r, z: w.z }));
}
const hasta = (o, wp) => wp.clone().applyMatrix4(new THREE.Matrix4().copy(matriz(o)).invert()); // del mundo al modelo
function cerca(seg, p) { // punto más cercano del segmento de la zona
  const A = new THREE.Vector3(...seg.a), B = new THREE.Vector3(...seg.b), d = B.clone().sub(A), L = d.lengthSq();
  const t = L ? Math.max(0, Math.min(1, p.clone().sub(A).dot(d) / L)) : 0; return A.addScaledVector(d, t);
}
// zona del aparato más cercana a un punto del mundo
export function zonaEn(o, wp) {
  const lp = hasta(o, wp); let best = null, bd = 1e9;
  for (const z of zonasDe(o)) {
    let d;
    if (z.disc) d = Math.abs(Math.hypot(lp.x - z.a[0], lp.z - z.a[2]) - z.R * 0.7) * 0.5 + Math.abs(lp.y - z.a[1]);
    else d = cerca(z, lp).distanceTo(lp) - z.r;
    if (d < bd) { bd = d; best = z; }
  }
  return best;
}

// ---- daños visibles --------------------------------------------------------------------------------------
const rel = (m, root) => { const M = new THREE.Matrix4(); for (let o = m; o && o !== root; o = o.parent) { o.updateMatrix(); M.premultiply(o.matrix); } return M; };
function prep(o) {
  if (o._dp) return o._dp;
  const root = o.mesh, u = root.userData, spin = [u.prop, u.rotor, u.tail].filter(Boolean), seen = new Set(), list = [];
  u.body.traverse(m => {
    if (!m.isMesh || m.material?.isMeshBasicMaterial || m.material?.transparent) return;
    for (let q = m.parent; q && q !== root; q = q.parent) if (spin.includes(q)) return; // hélice y rotores: aparte
    if (seen.has(m.geometry)) m.geometry = m.geometry.clone(); // geometría compartida (los dos flotadores): cada uno la suya
    seen.add(m.geometry);
    const p = m.geometry.attributes.position; if (!p) return;
    list.push({ m, orig: p.array.slice() });
  });
  // piezas que se tuercen: guarda su postura
  const parts = [...(u.parts ? Object.values(u.parts).flat() : []), ...spin, ...spin.flatMap(g => g.children)].filter(Boolean);
  const pose = parts.map(m => ({ m, q: m.quaternion.clone(), p: m.position.clone(), orig: m.isMesh && m.geometry.attributes.position ? (m.geometry = m.geometry.clone(), m.geometry.attributes.position.array.slice()) : null }));
  return (o._dp = { list, pose, bend: {} });
}
const _v = new THREE.Vector3(), _c = new THREE.Vector3();
// abolla la chapa alrededor del punto lp (modelo), empujándola en la dirección del golpe dir (modelo, unitaria)
function abolla(o, lp, dir, amount) {
  const D = prep(o), R = Math.min(1.5, 0.55 + amount * 0.025), dent = Math.min(0.32, 0.04 + amount * 0.012);
  for (const { m } of D.list) {
    const p = m.geometry.attributes.position, M = rel(m, o.mesh), Mi = M.clone().invert(); let touched = false;
    // descarta la pieza entera si su caja queda lejos
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    _c.copy(m.geometry.boundingSphere.center).applyMatrix4(M); if (_c.distanceTo(lp) > R + m.geometry.boundingSphere.radius * 1.2) continue;
    for (let i = 0; i < p.count; i++) {
      _v.fromBufferAttribute(p, i).applyMatrix4(M); const d = _v.distanceTo(lp); if (d > R) continue;
      const k = dent * (1 - d / R) ** 1.5 * (0.85 + 0.15 * Math.sin(i * 12.9898) ** 2); // un poco irregular: chapa arrugada
      _v.addScaledVector(dir, k); _v.y -= k * 0.15; _v.applyMatrix4(Mi); p.setXYZ(i, _v.x, _v.y, _v.z); touched = true;
    }
    if (touched) { p.needsUpdate = true; m.geometry.computeVertexNormals(); }
  }
}
// curva un trozo de pieza: los vértices más allá de x0 (a lo largo del eje) bajan como una rama que se dobla
function curva(m, frame, axis, sign, x0, x1, drop) {
  const p = m.geometry.attributes.position, M = rel(m, frame), Mi = M.clone().invert();
  for (let i = 0; i < p.count; i++) {
    _v.fromBufferAttribute(p, i).applyMatrix4(M); const x = _v[axis] * sign; if (x <= x0) continue;
    const t = Math.min(1, (x - x0) / (x1 - x0)); _v.y -= t * t * drop; _v.applyMatrix4(Mi); p.setXYZ(i, _v.x, _v.y, _v.z);
  }
  p.needsUpdate = true; m.geometry.computeVertexNormals();
}
const _q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0);
// lo que se tuerce cuando una zona va acumulando daño
function tuerce(o, id) {
  const D = prep(o), u = o.mesh.userData, P = u.parts || {}, v = (o.dz?.[id] || 0) / 100, done = D.bend[id] || 0;
  const want = Math.max(0, v - 0.25) / 0.75; if (want <= done + 0.02) return; const inc = want - done; D.bend[id] = want;
  const sgn = (id.charCodeAt(0) * 7 + id.charCodeAt(1)) % 2 ? 1 : -1; // cada aparato se tuerce siempre hacia el mismo lado
  if (o.heli) {
    if (id === 'ro' && u.rotor) { const b = u.rotor.children.filter(c => c.isMesh && c.position.z !== 0); for (const c of b) if (c.position.z * sgn > 0) curva(c, u.rotor, 'z', sgn, 0.4, 5, inc * 0.9); }
    if (id === 'al') { if (P.fin) P.fin.quaternion.premultiply(_q.setFromAxisAngle(Z, inc * 0.5 * sgn)); if (u.tail) u.tail.position.y -= inc * 0.25; }
    if (id === 'bo' && P.boom) P.boom.quaternion.premultiply(_q.setFromAxisAngle(X, -inc * 0.08));
    return;
  }
  if ((id === 'ai' || id === 'ad') && P.wing) {
    const sd = id === 'ai' ? 1 : -1, drop = inc * 0.85;
    curva(P.wing, o.mesh, 'x', sd, 2.4, 5.5, drop);
    for (const t of P.tips || []) if (Math.sign(t.position.x) === sd) t.position.y -= drop;
  }
  if (id === 'al') for (const f of P.fin || []) f.quaternion.premultiply(_q.setFromAxisAngle(Z, inc * 0.45 * sgn));
  if (id === 'es' && P.hs) P.hs.quaternion.premultiply(_q.setFromAxisAngle(Z, inc * 0.22 * sgn));
  if (id === 'mo' && u.prop) { const b = u.prop.children.find(c => c.isMesh && c.position.y > 0); if (b) b.rotation.x += inc * 0.7; }
}
// marca un golpe en el punto wp del mundo (dirección del golpe wdir, hacia el aparato) con daño dmg (%);
// no toca la vida (eso lo hace quien llama). Devuelve la zona.
export function marcar(o, wp, dmg, wdir, zona) {
  const z = zona || zonaEn(o, wp); if (!z || dmg <= 0) return z;
  o.dz ||= {}; o.dz[z.id] = Math.min(100, (o.dz[z.id] || 0) + dmg * z.k);
  const lp = wp ? hasta(o, wp) : cerca(z, new THREE.Vector3(...z.a)), M = matriz(o);
  if (z.disc) { lp.y = z.a[1]; } else { const c = cerca(z, lp); if (c.distanceTo(lp) > z.r) lp.sub(c).setLength(z.r * 0.8).add(c); } // pegado a la chapa
  let dir = new THREE.Vector3(0, -1, 0);
  if (wdir && wdir.lengthSq() > 1e-6) dir = wdir.clone().transformDirection(new THREE.Matrix4().copy(M).invert());
  else if (!z.disc) dir = cerca(z, lp).sub(lp).normalize();
  if (!z.disc) abolla(o, lp, dir, dmg);
  if ((z.id === 'ai' || z.id === 'ad') && o.dz[z.id] > 15) for (const l of o.mesh.userData.parts?.nav || []) if (Math.sign(l.position.x) === (z.id === 'ai' ? 1 : -1)) l.visible = false; // la luz de la punta, rota
  tuerce(o, z.id);
  return z;
}
// la zona más tocada (para el marcador)
export function peor(o) { let b = null, bv = 9; for (const z of zonasDe(o)) { const v = o.dz?.[z.id] || 0; if (v > bv) { bv = v; b = z; } } return b; }
// arreglado en el hangar: la chapa y las piezas vuelven a como estaban
export function reparar(o) {
  o.dz = null; o.smokeK = 0; const D = o._dp; if (!D) return;
  for (const { m, orig } of D.list) { const p = m.geometry.attributes.position; p.array.set(orig); p.needsUpdate = true; m.geometry.computeVertexNormals(); }
  for (const s of D.pose) { s.m.quaternion.copy(s.q); s.m.position.copy(s.p); s.m.visible = true; if (s.orig) { const p = s.m.geometry.attributes.position; p.array.set(s.orig); p.needsUpdate = true; s.m.geometry.computeVertexNormals(); } }
  D.bend = {};
}
// (para compartir con los demás jugadores) «ai40,al12»
export const dzTexto = (o) => o.dz ? Object.entries(o.dz).filter(([, v]) => v >= 1).map(([k, v]) => k + Math.round(v)).join(',') : '';
export function dzAplica(o, txt) {
  if ((txt || '') === dzTexto(o)) return; reparar(o); if (!txt) return;
  for (const it of String(txt).split(',')) { const m = /^([a-z]{2})(\d{1,3})$/.exec(it); if (!m) continue; const z = zonasDe(o).find(q => q.id === m[1]); if (!z) continue;
    const c = new THREE.Vector3(...z.a).lerp(new THREE.Vector3(...z.b), 0.7).applyMatrix4(matriz(o)); marcar(o, c, +m[2] / z.k, null, z); }
}

// ---- cómo vuela con daños ----------------------------------------------------------------------------------
// (avioneta) un ala tocada sustenta menos y tira hacia su lado; la cola tocada baila y gobierna peor el morro
export function vuelo(o, dt) {
  const d = o.dz; if (!d) return { roll: 0, pitchK: 1, yaw: 0, lift: 1 };
  const t = (o._vt = (o._vt || 0) + dt);
  if (o.heli) return { roll: 0, pitchK: 1, yaw: ((d.al || 0) / 100) ** 1.3 * 0.55 + ((d.bo || 0) / 100) * 0.15 + Math.sin(t * 2.3) * (d.ro || 0) / 100 * 0.08, lift: 1 - (d.ro || 0) / 100 * 0.35 };
  return { roll: ((d.ad || 0) - (d.ai || 0)) / 100 * 0.32, pitchK: 1 - (d.es || 0) / 100 * 0.45, yaw: Math.sin(t * 1.7) * ((d.al || 0) + (d.es || 0) * 0.5) / 100 * 0.2, lift: 1 };
}

// ---- humo cuando está muy tocado --------------------------------------------------------------------------
let _smoke;
function smokeTex() {
  if (_smoke) return _smoke;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return (_smoke = new THREE.CanvasTexture(c));
}
function humo(o, scene, dt) {
  const h = o.health ?? 100, on = h < 45;
  if (!on && !o._sm) return;
  if (!o._sm) { o._sm = []; for (let i = 0; i < 10; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex(), transparent: true, depthWrite: false, opacity: 0 })); sp.userData.t = i / 10; scene.add(sp); o._sm.push(sp); } }
  const src = new THREE.Vector3(...(o.heli ? [0, 2.4, -0.9] : [0, 1.5 + (o.hidro ? 0.55 : 0), 2.9])).applyMatrix4(matriz(o)), dark = h < 25;
  const fly = o.onGround ? 0 : Math.abs(o.speed || 0), back = o.forward ? o.forward(new THREE.Vector3()).multiplyScalar(-fly * 0.6) : new THREE.Vector3();
  for (const sp of o._sm) {
    sp.userData.t += dt * (fly > 5 ? 1.4 : 0.6);
    if (sp.userData.t >= 1 || !sp.userData.v) { sp.userData.t %= 1; sp.position.copy(src); sp.userData.v = new THREE.Vector3((Math.random() - .5) * .5, 1 + Math.random() * .6, (Math.random() - .5) * .5).add(back); }
    const t = sp.userData.t; sp.position.addScaledVector(sp.userData.v, dt);
    sp.scale.setScalar((0.5 + t * 2.6) * (o.s || 1)); sp.material.opacity = on ? (1 - t) * (dark ? 0.75 : 0.42) : 0; sp.material.color.setHex(dark ? 0x222222 : 0x9a9a9a);
  }
  if (!on && o._sm.every(sp => sp.userData.t > 0.95)) { for (const sp of o._sm) { scene.remove(sp); sp.material.dispose(); } o._sm = null; }
}

// ---- choques entre vehículos y aparatos ---------------------------------------------------------------------
const velDe = (v) => {
  if (v.heli) { const fx = Math.sin(v.heading), fz = Math.cos(v.heading); return new THREE.Vector3(fx * v.speed - fz * (v.side || 0), v.vy || 0, fz * v.speed + fx * (v.side || 0)); }
  if ('altitude' in v) { const h = v.onGround ? v.speed : Math.cos(v.pitch || 0) * v.speed; return new THREE.Vector3(Math.sin(v.heading) * h, v.onGround ? 0 : v.vy, Math.cos(v.heading) * h); }
  return new THREE.Vector3(Math.sin(v.heading) * (v.speed || 0), 0, Math.cos(v.heading) * (v.speed || 0));
};
// círculos de un coche o una lancha (con su altura)
function cuerpo(c) {
  if (c.hgt == null) { const b = new THREE.Box3().setFromObject(c.mesh); c.hgt = Math.max(1.2, Math.min(4, b.max.y - b.min.y)); }
  const R = c.R || 1.2 * (c.s || 1), circ = c.circles ? c.circles() : [-1.6, 0, 1.6].map(o => [c.pos.x + Math.sin(c.heading) * o * (c.s || 1), c.pos.z + Math.cos(c.heading) * o * (c.s || 1)]);
  return { R, circ, y0: c.pos.y - 0.2, y1: c.pos.y + c.hgt + 0.35 }; // con retrovisores y antena: el ala de la avioneta queda a la altura del techo
}
function localCoche(c, x, z) { const dx = (x - c.pos.x) / c.s, dz = (z - c.pos.z) / c.s, fx = Math.sin(c.heading), fz = Math.cos(c.heading); return [dx * fz - dz * fx, dx * fx + dz * fz]; }

export class AeroDanos {
  constructor({ scene }) { this.scene = scene; this.t = 0; }
  #ok(a, b) { const m = (a._hc ||= new WeakMap()), last = m.get(b) ?? -9; if (this.t - last < 0.7) return false; m.set(b, this.t); return true; } // un mismo golpe toca varios fotogramas
  // el golpe a un aparato: resta vida, marca la zona y empuja; devuelve true si es fatal para el que va volando
  #pega(o, z, wp, dir, dmg, flyingNow) {
    if (dmg <= 0.5) return false;
    marcar(o, wp, dmg, dir, z);
    o.health = (o.health ?? 100) - dmg; o.hitCool = Math.max(o.hitCool || 0, 0.7); o.onHit?.(dmg);
    if (o.health <= 0) { if (o === flyingNow) return true; o.health = 1; }
    return false;
  }
  // a: aparato, wp punto de contacto; quién empuja a quién depende de las masas
  update(dt, { crafts, cars, boats, driving, flying, player, toast, golpe }) {
    this.t += dt; const P = player.pos, me = flying || driving;
    for (const o of crafts) if (o.mesh.visible && o.pos.distanceToSquared(P) < 6e4) humo(o, this.scene, dt);
    if (!me) return null;
    // aparatos cerca de lo que llevas tú (no los que mueve otro jugador: esos los pone su juego)
    const near = crafts.filter(o => !o.busyBy && o.mesh.visible && o.pos.distanceToSquared(me.pos) < 900);
    if (!near.length) return null;
    let fatal = null;
    const pts = new Map(); const ptsDe = (o) => { let p = pts.get(o); if (!p) pts.set(o, p = enMundo(o)); return p; };
    // coches y lanchas contra aparatos: el que conduces tú contra cualquier aparato, y si vuelas, tu aparato contra los coches
    const veh = [...cars, ...(boats || [])].filter(c => c.mesh?.visible !== false && !c.puppet && (c === driving || (flying && c.pos.distanceToSquared(flying.pos) < 900)));
    for (const c of veh) for (const o of near) {
      if (c === driving ? o.pos.distanceToSquared(c.pos) > 400 : o !== flying) continue;
      const B = cuerpo(c); let best = null;
      for (const q of ptsDe(o)) {
        if (q.p.y + q.r < B.y0 || q.p.y - q.r > B.y1) continue;
        for (const [cx, cz] of B.circ) { const dx = q.p.x - cx, dz = q.p.z - cz, d = Math.hypot(dx, dz), pen = B.R + q.r - d; if (pen > 0 && (!best || pen > best.pen)) best = { q, pen, nx: d > 1e-6 ? dx / d : 1, nz: d > 1e-6 ? dz / d : 0, cx, cz }; }
      }
      if (!best) continue;
      const va = velDe(o), vc = velDe(c), vrel = (vc.x - va.x) * best.nx + (vc.z - va.z) * best.nz; // >0: se acercan (n va del coche al aparato)
      const mo = MASA(o), mc = c.spec?.mass || 1, wO = mc / (mo + mc), wC = 1 - wO;
      // separa: el aparato aparcado se mueve poco (está frenado y calzado); en marcha, como cualquiera
      const kO = o === flying ? 1 : 0.35;
      o.pos.x += best.nx * best.pen * wO * kO; o.pos.z += best.nz * best.pen * wO * kO; c.pos.x -= best.nx * best.pen * (1 - wO * kO); c.pos.z -= best.nz * best.pen * (1 - wO * kO);
      if (vrel < 1.2 || !this.#ok(o, c)) continue;
      const base = (vrel - 1) * 1.7, dO = base * 2 * mc / (mo + mc), dC = base * 2 * mo / (mo + mc) * (best.q.z.disc && o.rpm > 0.3 ? 2.5 : 1);
      const dir = new THREE.Vector3(best.nx, 0, best.nz);
      // un golpe en una punta hace girar al aparato aparcado
      if (o !== flying && o.onGround) { const rx = best.q.p.x - o.pos.x, rz = best.q.p.z - o.pos.z; o.heading -= (rx * best.nz - rz * best.nx) * vrel * mc * 0.004; o.pos.y = o.world.terrain.height(o.pos.x, o.pos.z); o.update?.(0, null); }
      if (this.#pega(o, best.q.z, best.q.p, dir, dO, flying)) fatal = { o, why: `Has chocado ${best.q.z.name} contra ${c.boat ? 'una lancha' : 'un coche'}` };
      if (c.damage) c.damage(dC, ...localCoche(c, best.cx + best.nx * (B.R - 0.1), best.cz + best.nz * (B.R - 0.1)));
      if (c === driving || !c.boat) { const fwd = Math.sin(c.heading) * best.nx + Math.cos(c.heading) * best.nz; if (fwd * Math.sign(c.speed || 0) > 0.2) c.speed = -(c.speed || 0) * 0.25; else c.speed = (c.speed || 0) * 0.6; }
      if (c.ai?.bump) c.ai.bump(vrel);
      if (o === flying) { o.speed *= o.onGround ? 0.3 : 0.6; if (!o.onGround) o.vy = Math.max(o.vy || 0, 2); }
      golpe?.(Math.min(1, vrel / 15));
      if (!fatal) toast?.('💥 ¡Golpe!', c === driving ? `Le has dado ${aNombre(o)} en ${best.q.z.name}: daños ${Math.round(100 - o.health)} %` : `Has chocado ${best.q.z.name} contra ${c.boat ? 'una lancha' : 'un coche'}: daños ${Math.round(100 - o.health)} %${o.health < 35 ? '. Está muy tocada: para en cuanto puedas' : ''}`);
    }
    // aparato contra aparato (el tuyo contra los demás)
    if (flying) for (const o of near) {
      if (o === flying || o.pos.distanceToSquared(flying.pos) > 400) continue;
      let best = null; const A = ptsDe(flying), Bp = ptsDe(o);
      for (const a of A) for (const b of Bp) { const d = a.p.distanceTo(b.p), pen = a.r + b.r - d; if (pen > 0 && (!best || pen > best.pen)) best = { a, b, pen, d }; }
      if (!best) continue;
      const n = best.d > 1e-6 ? best.a.p.clone().sub(best.b.p).divideScalar(best.d) : new THREE.Vector3(1, 0, 0); // de o hacia el tuyo
      const va = velDe(flying), vb = velDe(o), vrel = -va.clone().sub(vb).dot(n), ma = MASA(flying), mb = MASA(o);
      const ka = 1, kb = o.onGround && !o.engine ? 0.35 : 1, wa = mb / (ma + mb);
      flying.pos.addScaledVector(n, best.pen * wa * ka); o.pos.addScaledVector(n, -best.pen * (1 - wa) * kb);
      if (o.onGround) o.pos.y = o.world.terrain.height(o.pos.x, o.pos.z);
      if (vrel < 1.2 || !this.#ok(flying, o)) continue;
      const base = (vrel - 1) * 1.7, rotorA = best.a.z.disc && flying.rpm > 0.3, rotorB = best.b.z.disc && o.rpm > 0.3;
      const dA = base * 2 * mb / (ma + mb) * (rotorB ? 2 : 1), dB = base * 2 * ma / (ma + mb) * (rotorA ? 2.2 : 1);
      if (o.onGround) { const rx = best.b.p.x - o.pos.x, rz = best.b.p.z - o.pos.z; o.heading += (rx * n.z - rz * n.x) * vrel * 0.004; o.update?.(0, null); }
      const fA = this.#pega(flying, best.a.z, best.a.p, n, dA, flying); this.#pega(o, best.b.z, best.b.p, n.clone().negate(), dB, flying);
      flying.speed *= flying.onGround ? 0.3 : 0.6; if (!flying.onGround) flying.vy = Math.max(flying.vy || 0, 2);
      golpe?.(Math.min(1, vrel / 15));
      if (fA) fatal = { o: flying, why: `Has chocado ${best.a.z.name} contra ${nombreDe(o)}` };
      else toast?.('💥 ¡Choque!', `Le has dado con ${best.a.z.name} ${aNombre(o)} en ${best.b.z.name}. Daños: tuyo ${Math.round(100 - flying.health)} %, ${nombreDe(o).replace(/^(el|la) /, '')} ${Math.round(100 - o.health)} %`);
    }
    return fatal;
  }
}
