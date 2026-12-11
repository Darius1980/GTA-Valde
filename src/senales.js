// (3.3) Señales de tráfico (tools/build_signs.py → senales.json): entrada y fin de poblado, carteles de dirección en
// los cruces (blancos en las carreteras convencionales, azules en las autovías), salidas de autovía y placas con la
// matrícula de la vía. Se construyen por zonas de 1 km al acercarse y se liberan al alejarse (cada cartel es una textura).
import * as THREE from 'three';

const ZONE = 1000, NEAR = 650, FAR = 1100, FONT = 'Valde, system-ui, sans-serif', TIT = '"Valde Titulo", Valde, system-ui, sans-serif';
// mismos colores que la placa del HUD (vias.js): autovía azul, nacional roja, autonómica naranja, provincial amarilla
const REF_COL = (ref) => /^(A|AP)-/.test(ref) ? ['#1f56b8', '#fff'] : /^N-/.test(ref) ? ['#d22b22', '#fff'] : /^[A-Z]{2}-\d/.test(ref) || /^CL-/.test(ref) ? ['#f08a12', '#111']
  : ['#f3d01b', '#111'];

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function fit(g, txt, max, size, font = FONT, weight = 700) { let s = size; do { g.font = `${weight} ${s}px ${font}`; s -= 2; } while (g.measureText(txt).width > max && s > 10); return g.font; }
function arrow(g, kind, x, y, s, col) { // flecha de dirección: l izquierda, s recto, r derecha
  g.save(); g.translate(x, y); g.rotate(kind === 'l' ? -Math.PI / 2 : kind === 'r' ? Math.PI / 2 : 0); g.fillStyle = col;
  g.beginPath(); g.moveTo(0, -s * 0.5); g.lineTo(s * 0.42, -s * 0.05); g.lineTo(s * 0.14, -s * 0.05); g.lineTo(s * 0.14, s * 0.5); g.lineTo(-s * 0.14, s * 0.5); g.lineTo(-s * 0.14, -s * 0.05); g.lineTo(-s * 0.42, -s * 0.05); g.closePath(); g.fill(); g.restore();
}
function refBox(g, ref, x, y, h) { // matrícula en su recuadro de color, centrada en (x, y)
  const [bg, fg] = REF_COL(ref); g.font = `700 ${h * 0.7}px ${TIT}`; const w = g.measureText(ref).width + h * 0.5;
  g.fillStyle = bg; g.fillRect(x - w / 2, y - h / 2, w, h); g.strokeStyle = fg === '#fff' ? '#fff' : '#111'; g.lineWidth = h * 0.06; g.strokeRect(x - w / 2 + h * 0.06, y - h / 2 + h * 0.06, w - h * 0.12, h - h * 0.12);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ref, x, y + h * 0.04); return w;
}

// cara de cada señal: [canvas, ancho (m), alto (m), altura del borde de abajo (m)]
function face(s) {
  const t = s[0];
  if (t === 'E' || t === 'F') { // S-500 / S-510: blanco con orla negra; el fin, con la barra roja
    const [c, g] = canvas(512, 160); g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 160); g.strokeStyle = '#111'; g.lineWidth = 10; g.strokeRect(9, 9, 494, 142);
    g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, s[4], 460, 70, TIT); g.fillText(s[4], 256, 84);
    if (t === 'F') { g.strokeStyle = '#d0202a'; g.lineWidth = 16; g.beginPath(); g.moveTo(30, 140); g.lineTo(482, 20); g.stroke(); }
    return [c, 1.5, 0.47, 1.7];
  }
  if (t === 'R') { const [c, g] = canvas(256, 96); g.clearRect(0, 0, 256, 96); const [bg] = REF_COL(s[4]); g.fillStyle = bg; g.fillRect(0, 0, 256, 96); refBox(g, s[4], 128, 48, 84); return [c, 0.75, 0.28, 1.4]; }
  if (t === 'D') { // filas: flecha, pueblo, km y la matrícula de la vía
    const blue = s[4] === 'b', rows = s[5], H = 92, c0 = blue ? '#1f5fbf' : '#ffffff', fg = blue ? '#ffffff' : '#111111';
    const [c, g] = canvas(768, 24 + rows.length * H); g.fillStyle = c0; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, c.width - 16, c.height - 16);
    rows.forEach(([ar, name, km, ref], i) => {
      const y = 12 + i * H + H / 2; arrow(g, ar, 62, y, 66, fg);
      let x1 = 740; g.textBaseline = 'middle'; g.textAlign = 'right'; g.fillStyle = fg; g.font = `700 56px ${TIT}`; g.fillText(String(km), x1, y + 3); x1 -= g.measureText(String(km)).width + 18;
      if (ref) { const w = refBox(g, ref, 0, -999, 50); refBox(g, ref, x1 - w / 2, y, 50); x1 -= w + 16; }
      g.textAlign = 'left'; g.fillStyle = fg; fit(g, name, x1 - 112, 56, TIT); g.fillText(name, 112, y + 3);
      if (i) { g.fillStyle = fg; g.fillRect(20, 12 + i * H, c.width - 40, 3); }
    });
    return [c, 3.0, 3.0 * c.height / 768, 1.6];
  }
  if (t === 'S') { // salida de autovía: número, destinos y matrícula
    const [c, g] = canvas(768, 256); g.fillStyle = '#1f5fbf'; g.fillRect(0, 0, 768, 256); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(8, 8, 752, 240);
    g.fillStyle = '#fff'; g.textBaseline = 'middle';
    if (s[4]) { g.fillRect(24, 22, 150, 64); g.fillStyle = '#1f5fbf'; g.textAlign = 'center'; g.font = `700 44px ${TIT}`; g.fillText(s[4], 99, 56); g.fillStyle = '#fff'; }
    g.textAlign = 'left'; g.font = `600 34px ${FONT}`; g.fillText('SALIDA', s[4] ? 190 : 28, 56);
    if (s[6]) refBox(g, s[6].split(';')[0], 640, 56, 56);
    g.fillStyle = '#fff'; fit(g, s[5], 700, 60, TIT); g.textAlign = 'left'; g.fillText(s[5], 30, 170); arrow(g, 'r', 720, 170, 50, '#fff');
    return [c, 3.6, 1.2, 2.4];
  }
  return null;
}

export class Senales {
  constructor({ scene, terrain, colliders, base, outer, v = '' }) {
    Object.assign(this, { scene, terrain, colliders, outer });
    this.group = new THREE.Group(); scene.add(this.group); this.zones = new Map(); this.list = null;
    this.postGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 6); this.postGeo.translate(0, 0.5, 0);
    this.postMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 0.6, roughness: 0.45 });
    this.backMat = new THREE.MeshStandardMaterial({ color: 0x8c9196, metalness: 0.4, roughness: 0.6 });
    fetch(base + 'senales.json?v=' + v).then(r => r.ok ? r.json() : null).then(d => { if (!d) return; this.list = d.s;
      for (const s of d.s) { const k = Math.floor(s[1] / ZONE) * 100003 + Math.floor(s[2] / ZONE); let z = this.zones.get(k); if (!z) this.zones.set(k, z = { k, cx: (Math.floor(s[1] / ZONE) + 0.5) * ZONE, cz: (Math.floor(s[2] / ZONE) + 0.5) * ZONE, s: [], obj: null }); z.s.push(s); }
    }).catch(() => {});
  }
  #build(z) {
    const g = new THREE.Group(); this.colliders.record(true);
    for (const s of z.s) {
      const F = face(s); if (!F) continue; const [cv, w, h, y0] = F, hd = s[3], [x, zz] = this.#clear(s[1], s[2], hd, w), y = this.terrain.height(x, zz);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const front = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.12 }); // un poco reflectante
      const panel = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.04), [this.backMat, this.backMat, this.backMat, this.backMat, front, this.backMat]);
      const sign = new THREE.Group(); sign.position.set(x, y, zz); sign.rotation.y = hd;
      panel.position.y = y0 + h / 2; sign.add(panel);
      const posts = w > 2 ? [-w / 2 + 0.25, w / 2 - 0.25] : [0];
      for (const px of posts) { const p = new THREE.Mesh(this.postGeo, this.postMat); p.scale.y = y0 + h - 0.05; p.position.set(px, -0.3, -0.04); sign.add(p);
        const wx = x + Math.cos(hd) * px, wz = zz - Math.sin(hd) * px; this.colliders.addSegment(wx - 0.08, wz, wx + 0.08, wz, 'wall'); }
      g.add(sign);
    }
    z.cols = this.colliders.record(false); z.obj = g; this.group.add(g);
  }
  // (3.3.3, Darío: «hay muchas señales en medio de la carretera») el cartel entero (los dos extremos y el centro) tiene
  // que quedar fuera de la calzada tal como se dibuja, a 0,8 m del borde: si no, se aparta hacia el arcén
  #clear(x, z, hd, w) {
    const T = this.terrain, S = T.SG, RL = T.rl; if (!S || !RL) return [x, z];
    const c = Math.cos(hd), sn = Math.sin(hd), offs = [-w / 2, 0, w / 2];
    for (let it = 0; it < 10; it++) {
      let best = 0, bx = 0, bz = 0;
      for (const px of offs) {
        const X = x + c * px, Z = z - sn * px, ci = Math.floor(X / 20), cj = Math.floor(Z / 20);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of RL.get((ci + a) * 100003 + cj + b) || []) {
          const ax = S[q], az = S[q + 1], dx = S[q + 2] - ax, dz = S[q + 3] - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((X - ax) * dx + (Z - az) * dz) / L));
          const ex = X - ax - dx * t, ez = Z - az - dz * t, d = Math.hypot(ex, ez), pen = S[q + 6] + 0.8 - d; if (pen <= best) continue;
          best = pen; if (d > 0.05) { bx = ex / d; bz = ez / d; } else { const l = Math.sqrt(L); bx = -dz / l; bz = dx / l; }
        }
      }
      if (best <= 0) break;
      x += bx * (best + 0.05); z += bz * (best + 0.05);
    }
    return [x, z];
  }
  #free(z) {
    this.group.remove(z.obj); z.obj.traverse(o => { if (o.isMesh && o.geometry !== this.postGeo) { o.geometry.dispose(); const m = o.material; if (Array.isArray(m)) { m[4].map.dispose(); m[4].dispose(); } } });
    this.colliders.removeRecorded(z.cols || []); z.obj = null; z.cols = null;
  }
  // señales a menos de R m de (x, z) (para la guía de los cruces)
  near(x, z, R) {
    const out = []; if (!this.list) return out;
    for (let i = Math.floor((x - R) / ZONE); i <= Math.floor((x + R) / ZONE); i++) for (let j = Math.floor((z - R) / ZONE); j <= Math.floor((z + R) / ZONE); j++)
      for (const s of this.zones.get(i * 100003 + j)?.s || []) if (Math.hypot(s[1] - x, s[2] - z) < R) out.push(s);
    return out.sort((a, b) => Math.hypot(a[1] - x, a[2] - z) - Math.hypot(b[1] - x, b[2] - z));
  }
  update(pos) {
    if (!this.list || ((this._t = (this._t || 0) + 1) % 15)) return;
    let built = 0;
    for (const z of this.zones.values()) {
      const d = Math.hypot(Math.max(Math.abs(pos.x - z.cx) - ZONE / 2, 0), Math.max(Math.abs(pos.z - z.cz) - ZONE / 2, 0));
      if (!z.obj && d < NEAR && built < 1) { this.#build(z); built++; }
      else if (z.obj && d > FAR) this.#free(z);
    }
  }
}
