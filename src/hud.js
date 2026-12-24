// Minimapa circular a partir de la ortofoto y sonido de motor sintetizado.

// ortofoto de fuera del pueblo para los mapas: teselas de 2 m/px (2 km cada una) y la de detalle de cada pueblo,
// que se cargan según se miran (como mucho unas 30 en memoria)
export class MapTiles {
  constructor(base, data) { this.base = base; this.mid = data.mid; this.detail = data.detail || []; this.imgs = new Map(); this.onload = null; }
  #get(url) {
    let e = this.imgs.get(url);
    if (!e) {
      e = { im: null }; const im = new Image(); im.onload = () => { e.im = im; this.onload?.(); }; im.src = this.base + url; this.imgs.set(url, e);
      if (this.imgs.size > 30) this.imgs.delete(this.imgs.keys().next().value);
    } else { this.imgs.delete(url); this.imgs.set(url, e); } // la más usada, al final
    return e.im;
  }
  // [imagen, x0, z0 (norte), ancho, alto] de lo que cae en el rectángulo
  list(x0, z0, x1, z1, detail) {
    const out = [], d = this.mid;
    if (d) {
      const T = d.tile, i0 = Math.max(0, Math.floor((x0 - d.x0) / T)), i1 = Math.min((d.nx || d.n) - 1, Math.floor((x1 - d.x0) / T));
      const j0 = Math.max(0, Math.floor((z0 - d.z0) / T)), j1 = Math.min((d.nz || d.n) - 1, Math.floor((z1 - d.z0) / T));
      if ((i1 - i0 + 1) * (j1 - j0 + 1) <= 16) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const im = this.#get(d.file.replace('{i}', i).replace('{j}', j)); if (im) out.push([im, d.x0 + i * T, d.z0 + j * T, T, T]);
      }
    }
    if (detail) for (const v of this.detail) {
      const b = v.bounds; if (b[2] < x0 || b[0] > x1 || b[1] < z0 || b[3] > z1) continue;
      const im = this.#get(v.file); if (im) out.push([im, b[0], b[3], b[2] - b[0], b[1] - b[3]]);
    }
    return out;
  }
}
export class Minimap {
  constructor(el, image, bounds, streets) {
    this.el = el; this.g = el.getContext('2d'); this.img = image; this.b = bounds; this.streets = streets;
    this.radius = 140; // metros visibles desde el centro
    const dpr = Math.min(2, devicePixelRatio); this.size = el.clientWidth || 150;
    el.width = el.height = this.size * dpr; this.g.scale(dpr, dpr);
  }
  draw(px, pz, heading, camYaw, cars, driving, extra = {}) {
    // con una ruta larga (taxi a otro pueblo o carrera) el mapa se aleja al ir en coche
    const want = extra.route && driving ? 420 : 140; this.radius += (want - this.radius) * 0.08;
    const g = this.g, S = this.size, r = S / 2, k = r / this.radius;
    const [x0, , x1] = this.b, iw = this.img.width, mpp = (x1 - x0) / iw;
    g.save(); g.clearRect(0, 0, S, S);
    g.beginPath(); g.arc(r, r, r - 2, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#28301f'; g.fillRect(0, 0, S, S);
    g.translate(r, r); g.rotate(camYaw); // "arriba" del mapa = hacia donde mira la cámara
    g.globalAlpha = 0.9;
    // la imagen va de norte (fila 0, z=-HALF) a sur
    const R = this.radius * 1.5;
    const layer = (img, X0, X1, Z0 = X0, Z1 = X1) => { // recorte de la imagen alrededor del jugador (fuera de la imagen no se dibuja nada)
      const m = (X1 - X0) / img.width, mz = (Z1 - Z0) / img.height, sx = (px - X0) / m, sz = (pz - Z0) / mz, src = R / m, srz = R / mz;
      const a0 = Math.max(0, sx - src), b0 = Math.max(0, sz - srz), a1 = Math.min(img.width, sx + src), b1 = Math.min(img.height, sz + srz);
      if (a1 <= a0 || b1 <= b0) return;
      g.drawImage(img, a0, b0, a1 - a0, b1 - b0, (a0 * m + X0 - px) * k, (b0 * mz + Z0 - pz) * k, (a1 - a0) * m * k, (b1 - b0) * mz * k);
    };
    if (this.outer && (Math.abs(px) > x1 - R || Math.abs(pz) > x1 - R)) {
      const ob = this.outer.b; layer(this.outer.img, ob[0], ob[2], ob[3], ob[1]);
      for (const [im, X0, Z0, w, h] of this.tiles?.list(px - R, pz - R, px + R, pz + R, true) || []) g.drawImage(im, (X0 - px) * k, (Z0 - pz) * k, w * k, h * k);
    }
    layer(this.img, x0, x1); void mpp;
    g.globalAlpha = 1;
    // calles con nombre
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2.2; g.lineCap = 'round';
    for (const s of this.streets) { g.beginPath(); s.forEach(([x, z], i) => i ? g.lineTo((x - px) * k, (z - pz) * k) : g.moveTo((x - px) * k, (z - pz) * k)); g.stroke(); }
    // (3.3.70, Darío) mis parcelas: su área en verde
    for (const P of extra.areas || []) { if (Math.abs(P[0][0] - px) > R + 2000 || Math.abs(P[0][1] - pz) > R + 2000) continue;
      g.beginPath(); P.forEach(([x, z], i) => i ? g.lineTo((x - px) * k, (z - pz) * k) : g.moveTo((x - px) * k, (z - pz) * k)); g.closePath();
      g.fillStyle = 'rgba(120,220,80,0.35)'; g.fill(); g.strokeStyle = '#8fdc5a'; g.lineWidth = 2; g.stroke(); }
    for (const c of cars) if (c !== driving) {
      g.fillStyle = '#4fb3ff'; g.beginPath(); g.arc((c.pos.x - px) * k, (c.pos.z - pz) * k, 3.5, 0, 7); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (const w of extra.walkers || []) { const x = (w.pos.x - px) * k, y = (w.pos.z - pz) * k; if (x * x + y * y < r * r) g.fillRect(x - 1.5, y - 1.5, 3, 3); }
    // otros jugadores conectados: puntos verdes (en el borde si están lejos)
    for (const o of extra.others || []) {
      let x = (o[0] - px) * k, y = (o[1] - pz) * k; const d = Math.hypot(x, y), lim = r - 6;
      if (d > lim) { x *= lim / d; y *= lim / d; }
      g.fillStyle = '#2ee66b'; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); g.stroke();
    }
    // salidas de las carreras: banderitas rojas (en el borde si están lejos)
    // (3.1.5, Darío) solo los que están a 5 km o menos; lo tuyo (casa, negocio, coche eléctrico) siempre
    for (const f of extra.flags || []) {
      if (!MINE.has(f[2]) && (f[0] - px) ** 2 + (f[1] - pz) ** 2 > NEAR2) continue;
      let x = (f[0] - px) * k, y = (f[1] - pz) * k; const d = Math.hypot(x, y), lim = r - 7;
      if (d > lim) { x *= lim / d; y *= lim / d; }
      g.fillStyle = FLAG[f[2]] || '#e2403a'; g.strokeStyle = '#000'; g.lineWidth = 1;
      g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.stroke();
    }
    // ruta por carretera hasta el destino (como un GPS)
    if (extra.route && extra.route.length > 1) {
      g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 6; g.lineJoin = 'round';
      const path = () => { g.beginPath(); g.moveTo(0, 0); extra.route.forEach(([x, z]) => g.lineTo((x - px) * k, (z - pz) * k)); };
      path(); g.stroke(); g.strokeStyle = '#d64fd8'; g.lineWidth = 3.5; path(); g.stroke();
    }
    // objetivo de la misión (en el borde si está lejos)
    if (extra.target) {
      let x = (extra.target[0] - px) * k, y = (extra.target[1] - pz) * k; const d = Math.hypot(x, y), lim = r - 9;
      if (d > lim) { x *= lim / d; y *= lim / d; }
      g.fillStyle = extra.targetColor || '#f5c542'; g.strokeStyle = '#000'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.stroke();
    }
    // jugador
    g.rotate(Math.PI - heading); // el lienzo ya está girado con la cámara
    g.fillStyle = '#f5c542'; g.strokeStyle = '#000'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, -8); g.lineTo(6, 6); g.lineTo(0, 3); g.lineTo(-6, 6); g.closePath(); g.fill(); g.stroke();
    g.restore();
    // marco y norte
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3; g.beginPath(); g.arc(r, r, r - 2, 0, Math.PI * 2); g.stroke();
    const nx = r + Math.sin(camYaw) * (r - 11), ny = r - Math.cos(camYaw) * (r - 11);
    g.fillStyle = '#fff'; g.font = 'bold 12px Valde, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', nx, ny);
  }
}

// colores de los puntos del minimapa
const NEAR2 = 5000 * 5000, MINE = new Set(['micasa', 'minegocio', 'ev']);
// qué es cada punto (burbuja del mapa de pausa) si la marca no trae su propio nombre
const KIND = { deposito: ['🚛', 'Depósito municipal'], race: ['🏆', 'Centro de competición'], leche: ['🥛', 'Trabajo: la leche'], correo: ['✉️', 'Trabajo: el correo'], taxi: ['🚕', 'Trabajo: taxi'], gas: ['⛽', 'Gasolinera'], taller: ['🔧', 'Taller'], shop: ['🛒', 'Tienda'], bar: ['🍺', 'Bar'], church: ['⛪', 'Iglesia'], air: ['✈️', 'Aeródromo'], neg: ['📦', 'Reparto'], mirador: ['🔭', 'Mirador'], foto: ['📷', 'Tienda de fotos'], casa: ['🏷️', 'Se vende'], vendida: ['🔒', 'Vendida'], micasa: ['🏠', 'Tu casa'], radar: ['📸', 'Radar de velocidad'], lancha: ['🚤', 'Lancha'], armeria: ['🎯', 'Armería'], traspaso: ['🏪', 'Negocio en venta'], minegocio: ['💼', 'Tu negocio'], ev: ['⚡', 'Tu coche eléctrico'] };
const flagLabel = (f) => { const [ic, gen] = KIND[f[2]] || ['📍', 'Punto']; const n = f[3]; return !n ? `${ic} ${gen}` : /^\p{Extended_Pictographic}/u.test(n) ? n : `${ic} ${n}`; };
const FLAG = { deposito: '#b8321f', leche: '#f2f2f2', correo: '#f0a020', taxi: '#2ed1ff', gas: '#ff8c1a', taller: '#2ec4c4', shop: '#d84fd8', bar: '#8b5a2b', church: '#c9b48a', air: '#ffffff', neg: '#ffb300', mirador: '#7bc96f', foto: '#ff5fa2', casa: '#f2e2b8', vendida: '#5f8fbf', micasa: '#47d16c', radar: '#9aa3ad', lancha: '#2a8bd8', fincav: '#e0503a', finca: '#8fdc5a', agro: '#6fbf3a', coop: '#d9a640', armeria: '#6b8e23', traspaso: '#7fd3ff', minegocio: '#ffcc33' };

export class EngineSound {
  constructor() { this.ctx = null; }
  start() {
    if (this.ctx) return;
    try {
      const C = window.AudioContext || window.webkitAudioContext, ctx = this.ctx = new C();
      // motor de 4 cilindros de verdad: un bucle de explosiones (cada una un golpe seco con su resonancia y algo de
      // ruido), con las pequeñas diferencias entre cilindros y entre ciclos que le dan el petardeo. La velocidad de
      // reproducción sigue las revoluciones; el escape (filtros fijos) da el cuerpo grave del coche.
      const R0 = 40, N = 160, sr = ctx.sampleRate, len = Math.round(N / R0 * sr), buf = ctx.createBuffer(1, len, sr), d0 = buf.getChannelData(0);
      const cyl = [1, 0.8, 0.93, 0.76];
      for (let i = 0; i < N; i++) {
        const st = Math.round((i + (Math.random() - 0.5) * 0.06) / R0 * sr), A = cyl[i % 4] * (0.85 + Math.random() * 0.3), ring = 85 + Math.random() * 20;
        for (let k = 0; k < sr * 0.022; k++) {
          const t = k / sr, j = (st + k + len) % len;
          d0[j] += A * (Math.exp(-t / 0.004) * Math.sin(2 * Math.PI * ring * t) * 0.9 + (Math.random() * 2 - 1) * Math.exp(-t / 0.0018) * 0.45 + Math.exp(-t / 0.0009) * 0.6);
        }
      }
      let mx = 0; for (let i = 0; i < len; i++) mx = Math.max(mx, Math.abs(d0[i])); for (let i = 0; i < len; i++) d0[i] /= mx;
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.playbackRate.value = 0.7;
      const sh = ctx.createWaveShaper(), curve = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; curve[i] = Math.tanh(2.2 * x) / Math.tanh(2.2); }
      sh.curve = curve;
      const body = ctx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 110; body.Q.value = 1.1; body.gain.value = 7;
      const box = ctx.createBiquadFilter(); box.type = 'peaking'; box.frequency.value = 420; box.Q.value = 1.4; box.gain.value = 3;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; f.Q.value = 0.5;
      const shelf = ctx.createBiquadFilter(); shelf.type = 'highshelf'; shelf.frequency.value = 2500; shelf.gain.value = -12;
      const gn = ctx.createGain(); gn.gain.value = 0;
      src.connect(sh); sh.connect(body); body.connect(box); box.connect(f); f.connect(shelf); shelf.connect(gn); gn.connect(ctx.destination);
      // rodadura y aire: ruido grave que crece con la velocidad
      const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = nb.getChannelData(0); let last = 0;
      for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
      const ns = ctx.createBufferSource(); ns.buffer = nb; ns.loop = true;
      const nf = ctx.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 500;
      const roadG = ctx.createGain(); roadG.gain.value = 0; ns.connect(nf); nf.connect(roadG); roadG.connect(ctx.destination);
      src.start(); ns.start();
      Object.assign(this, { src, f, gn, roadG, nf, R0 });
    } catch (e) { this.ctx = null; }
  }
  // reverberación sencilla (eco de la plaza y del valle) para las campanas
  reverb() {
    if (this.rev) return this.rev;
    const ctx = this.ctx, L = ctx.sampleRate * 3.2 | 0, ir = ctx.createBuffer(2, L, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 3.2) * (i < 900 ? i / 900 : 1); }
    const cv = ctx.createConvolver(); cv.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.35;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
    cv.connect(wet); wet.connect(lp); lp.connect(ctx.destination);
    return (this.rev = cv);
  }
  // campanada de bronce: parciales de campana de iglesia (hum, fundamental, tercera menor, quinta, nominal...),
  // cada uno en dos osciladores casi iguales para el batido, golpe del badajo y eco
  bell(freq, vol = 0.25) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.01, out = ctx.createGain(); out.gain.value = vol;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200;
    out.connect(lp); lp.connect(ctx.destination); lp.connect(this.reverb());
    for (const [r, a, d] of [[0.5, 0.55, 9], [1, 0.75, 6], [1.2, 0.5, 4.5], [1.5, 0.22, 3], [2, 0.6, 3.5], [2.5, 0.12, 1.8], [3, 0.14, 1.6], [4.1, 0.05, 0.9]]) {
      for (const det of [-0.0012, 0.0012]) {
        const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = freq * r * (1 + det);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a * 0.09, t + 0.004); g.gain.setTargetAtTime(0, t + 0.004, d / 5);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.2);
      }
    }
    if (!this.clang) { // golpe metálico corto del badajo
      const b = ctx.createBuffer(1, ctx.sampleRate * 0.08 | 0, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.012));
      this.clang = b;
    }
    const s = ctx.createBufferSource(), bp = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = this.clang;
    bp.type = 'bandpass'; bp.frequency.value = freq * 5; bp.Q.value = 2; g.gain.value = 0.12;
    s.connect(bp); bp.connect(g); g.connect(out); s.start(t);
  }
  // explosión: estallido de ruido grave que se apaga despacio, golpe de presión y eco del valle (más flojo y apagado de lejos)
  boom(dist = 0) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.01 + dist / 340, vol = Math.min(1, 25 / Math.max(25, dist));
    const L = ctx.sampleRate * 2.5 | 0, b = ctx.createBuffer(1, L, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0; for (let i = 0; i < L; i++) { last = last * 0.96 + (Math.random() * 2 - 1) * 0.3; d[i] = last * Math.exp(-i / (ctx.sampleRate * 0.45)); }
    const s = ctx.createBufferSource(); s.buffer = b; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400 * vol + 250;
    const g = ctx.createGain(); g.gain.value = 1.6 * vol; s.connect(lp); lp.connect(g); g.connect(ctx.destination); g.connect(this.reverb()); s.start(t);
    const o = ctx.createOscillator(), og = ctx.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(28, t + 0.6);
    og.gain.setValueAtTime(0.9 * vol, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.9); o.connect(og); og.connect(ctx.destination); o.start(t); o.stop(t + 1);
  }
  // (3.3.64) golpe de chapa: un crujido corto de ruido grave, más fuerte cuanto más fuerte el choque (0..1)
  golpe(vol = 0.5) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, L = Math.floor(ctx.sampleRate * 0.35), b = ctx.createBuffer(1, L, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.07)) * (i % 900 < 450 ? 1 : 0.6);
    const s = ctx.createBufferSource(); s.buffer = b; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700 + 1800 * vol;
    const g = ctx.createGain(); g.gain.value = 0.25 + 0.6 * vol; s.connect(lp); lp.connect(g); g.connect(ctx.destination); s.start(t);
  }
  blip(kind) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, notes = kind === 'ok' ? [660, 880, 1320] : kind === 'chat' ? [880, 1175] : kind === 'tala' ? [150, 110, 70] : [440, 330, 220] /* (3.3.47) tala: crujido grave al caer el árbol */, vol = kind === 'chat' ? 0.06 : 0.12; // (1.94) chat: dos notas suaves
    notes.forEach((f, i) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + i * 0.1); g.gain.linearRampToValueAtTime(vol, t + i * 0.1 + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.1 + 0.25);
      o.connect(g); g.connect(this.ctx.destination); o.start(t + i * 0.1); o.stop(t + i * 0.1 + 0.3);
    });
  }
  // (1.93) motor eléctrico: el silbido del inversor y del motor, que sube con la velocidad (y algo más con el pie
  // en el acelerador), sin explosiones ni ralentí. Se crea la primera vez que se conduce uno
  #evNodes() {
    if (this.ev) return this.ev;
    const ctx = this.ctx, out = ctx.createGain(); out.gain.value = 0;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8; bp.frequency.value = 900;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3800;
    const osc = [['sine', 1, 0.6], ['triangle', 2.01, 0.25], ['sine', 3.02, 0.12], ['sine', 0.5, 0.35]].map(([type, k, g]) => {
      const o = ctx.createOscillator(), gn = ctx.createGain(); o.type = type; o.frequency.value = 120 * k; gn.gain.value = g; o.connect(gn); gn.connect(bp); o.start(); return [o, k];
    });
    bp.connect(lp); lp.connect(out); out.connect(ctx.destination);
    return (this.ev = { out, bp, osc });
  }
  // el pitido doble de cuando llega el coche que has llamado (o se cierra)
  chirp(vol = 0.12) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + 0.02;
    for (const k of [0, 0.18]) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = 880;
      g.gain.setValueAtTime(0, t + k); g.gain.linearRampToValueAtTime(vol, t + k + 0.01); g.gain.setValueAtTime(vol, t + k + 0.1); g.gain.linearRampToValueAtTime(0, t + k + 0.12);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200; o.connect(f); f.connect(g); g.connect(ctx.destination); o.start(t + k); o.stop(t + k + 0.15);
    }
  }
  update(on, speed, throttle, gear = 1, ev = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (ev || this.ev) {
      const n = this.#evNodes(), v = Math.abs(speed), on2 = on && ev;
      for (const [o, k] of n.osc) o.frequency.setTargetAtTime((90 + v * 21 + Math.abs(throttle) * 40) * k, t, 0.12);
      n.bp.frequency.setTargetAtTime(500 + v * 45, t, 0.15);
      n.out.gain.setTargetAtTime(on2 ? 0.012 + Math.min(0.05, v * 0.0016) + 0.03 * Math.abs(throttle) * Math.min(1, v / 4 + 0.3) : 0, t, 0.15);
      if (on2) { // sin motor de explosión: solo rodadura y aire
        this.gn.gain.setTargetAtTime(0, t, 0.1);
        this.roadG.gain.setTargetAtTime(Math.min(0.1, v * 0.0038), t, 0.3); this.nf.frequency.setTargetAtTime(300 + v * 25, t, 0.3);
        return;
      }
    }
    // rpm según la marcha: la corta llega arriba a ~13,5 m/s y la larga a ~29 m/s
    const v = Math.abs(speed), rpm = 0.2 + Math.min(1.05, v / ([13.5, 29, 58][gear - 1] || 13.5)) * 0.7 + Math.abs(throttle) * 0.06;
    const firing = (800 + Math.min(1, rpm - 0.2) * 5600) / 30; // explosiones por segundo: ralentí 800 rpm ≈ 27 Hz
    this.src.playbackRate.setTargetAtTime(firing / this.R0, t, 0.09);
    this.f.frequency.setTargetAtTime(380 + rpm * 900 + Math.abs(throttle) * 900, t, 0.08); // con gas, más bronco
    this.gn.gain.setTargetAtTime(on ? 0.11 + 0.07 * Math.abs(throttle) : 0, t, 0.2);
    this.roadG.gain.setTargetAtTime(on ? Math.min(0.09, v * 0.0035) : 0, t, 0.3);
    this.nf.frequency.setTargetAtTime(300 + v * 25, t, 0.3);
  }
}

// Mapa grande del menú de pausa: norte arriba, se arrastra con el dedo o el ratón y se acerca con la rueda, pellizco o los botones
export class BigMap {
  constructor(canvas, mini, names) {
    Object.assign(this, { cv: canvas, mini, names, zoom: 1.2, cx: 0, cz: 0 }); // zoom = píxeles por metro... en escala logarítmica abajo
    this.g = canvas.getContext('2d');
    // (2.9.8) se sigue cada dedo por separado: antes, al pellizcar, el segundo dedo contaba como arrastre y el mapa saltaba
    const dedos = new Map(); let down = null, moved = false;
    // ratón: al pasar por encima de un punto sale qué es
    const local = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    canvas.addEventListener('pointermove', e => { if (dedos.size || e.pointerType !== 'mouse') return; this.aim = false; this.hover = local(e); this.draw(); });
    canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && this.hover) { this.hover = null; this.draw(); } });
    canvas.addEventListener('pointerdown', e => { if (e.isPrimary) dedos.clear(); dedos.set(e.pointerId, local(e)); if (dedos.size === 1) { down = local(e); moved = false; } else moved = true; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => {
      const prev = dedos.get(e.pointerId); if (!prev) return;
      const p = local(e), otro = [...dedos].find(([id]) => id !== e.pointerId)?.[1]; dedos.set(e.pointerId, p);
      if (!otro) { // un dedo: arrastrar
        if (Math.hypot(p[0] - down[0], p[1] - down[1]) > 8) moved = true;
        this.cx -= (p[0] - prev[0]) / this.k; this.cz -= (p[1] - prev[1]) / this.k; this.draw(); return;
      }
      // dos dedos: lo que hay entre ellos se queda entre ellos al acercar o alejar
      const m0 = [(prev[0] + otro[0]) / 2, (prev[1] + otro[1]) / 2], m1 = [(p[0] + otro[0]) / 2, (p[1] + otro[1]) / 2];
      const d0 = Math.hypot(prev[0] - otro[0], prev[1] - otro[1]), d1 = Math.hypot(p[0] - otro[0], p[1] - otro[1]);
      this.cx -= (m1[0] - m0[0]) / this.k; this.cz -= (m1[1] - m0[1]) / this.k;
      this.zoomBy(d0 > 0 && d1 > 0 ? d1 / d0 : 1, m1[0], m1[1]);
    });
    // un toque sin arrastrar marca (o quita) el destino
    canvas.addEventListener('pointerup', e => {
      if (!dedos.delete(e.pointerId) || dedos.size) return;
      if (down && !moved && this.onPick) { const [sx, sy] = local(e), h = this.pickAt(sx, sy, e.pointerType === 'mouse' ? 14 : 26); this.hover = h ? [h.sx, h.sy] : null; this.aim = false; if (h) this.onPick(h.x, h.z); else this.onPick(this.cx + (sx - this.W / 2) / this.k, this.cz + (sy - this.H / 2) / this.k); }
      down = null;
    });
    canvas.addEventListener('pointercancel', e => { dedos.delete(e.pointerId); });
    canvas.addEventListener('wheel', e => { e.preventDefault(); this.zoomBy(e.deltaY < 0 ? 1.25 : 0.8, ...local(e)); }, { passive: false });
  }
  get k() { return this.zoom; }
  // el punto del mapa más cercano a (sx, sy) en pantalla, con lo que es
  pickAt(sx, sy, r = 16) {
    const s = this.s; if (!s) return null;
    const X = x => this.W / 2 + (x - this.cx) * this.k, Y = z => this.H / 2 + (z - this.cz) * this.k;
    let best = null, bd = r;
    const t = (x, z, label) => { const d = Math.hypot(X(x) - sx, Y(z) - sy); if (d < bd) { bd = d; best = { x, z, sx: X(x), sy: Y(z), label }; } };
    for (const f of s.flags || []) t(f[0], f[1], flagLabel(f));
    for (const o of s.others || []) t(o[0], o[1], `🟢 ${o[2]} (jugador${o[3] === 'coche' ? ', en coche' : o[3] === 'avion' ? ', en avioneta' : o[3] === 'heli' ? ', en helicóptero' : ''})`);
    if (s.target) t(s.target[0], s.target[1], s.targetColor === '#3aa0e2' ? '🏁 Meta de la carrera' : s.targetColor === '#d64fd8' ? '📍 Tu destino' : '⭐ Objetivo de la misión');
    if (this.way) t(this.way[0], this.way[1], '📍 Tu destino (tócalo para quitarlo)');
    t(s.px, s.pz, '🧍 Estás aquí');
    if (best && s.px !== undefined && !best.label.startsWith('🧍')) { const m = Math.hypot(best.x - s.px, best.z - s.pz); best.label += ` · a ${m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km'}`; }
    return best;
  }
  // mando en el mapa de pausa: stick izquierdo (o derecho) mueve el mapa, gatillo derecho acerca e izquierdo aleja;
  // mientras se usa sale una mirilla en el centro (A marca ahí el destino)
  padStep(p, dt) {
    if (!p || !this.s) return false;
    const mx = p.lx + p.rx, my = -p.ly + p.ry, z = (p.rt || 0) - (p.lt || 0);
    if (Math.abs(mx) < 0.01 && Math.abs(my) < 0.01 && Math.abs(z) < 0.05) return false;
    const sp = 700 * dt / this.k; // unos 700 píxeles de pantalla por segundo con el stick a tope
    this.cx += Math.max(-1, Math.min(1, mx)) * sp; this.cz += Math.max(-1, Math.min(1, my)) * sp;
    if (Math.abs(z) >= 0.05) this.zoom = Math.max(0.025, Math.min(4, this.zoom * Math.exp(z * 2.2 * dt)));
    this.aim = true; this.hover = null; this.draw(); return true;
  }
  // acerca o aleja dejando quieto el punto (sx, sy) de la pantalla; sin punto, el centro
  zoomBy(f, sx = this.W / 2, sy = this.H / 2) {
    const dx = sx - this.W / 2, dy = sy - this.H / 2, x = this.cx + dx / this.zoom, z = this.cz + dy / this.zoom;
    this.zoom = Math.max(0.025, Math.min(4, this.zoom * f)); this.cx = x - dx / this.zoom; this.cz = z - dy / this.zoom; this.draw();
  }
  open(state) { this.aim = false; this.hover = null; this.s = state; this.cx = state.px; this.cz = state.pz; this.resize(); this.draw(); }
  resize() {
    const dpr = Math.min(2, devicePixelRatio), r = this.cv.getBoundingClientRect();
    this.W = r.width; this.H = r.height; this.cv.width = this.W * dpr; this.cv.height = this.H * dpr; this.g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  draw() {
    const g = this.g, W = this.W, H = this.H, k = this.k, s = this.s, m = this.mini; if (!s) return;
    const X = x => W / 2 + (x - this.cx) * k, Y = z => H / 2 + (z - this.cz) * k;
    g.fillStyle = '#28301f'; g.fillRect(0, 0, W, H);
    // (2.9.8) de cada foto se dibuja solo el trozo que se ve: estirar la imagen entera a decenas de miles de píxeles
    // puede salir mal en el móvil
    const put = (im, x0, z0, w, h) => {
      const a = Math.max(x0, this.cx - W / 2 / k), b = Math.max(z0, this.cz - H / 2 / k), c = Math.min(x0 + w, this.cx + W / 2 / k), d = Math.min(z0 + h, this.cz + H / 2 / k);
      if (c <= a || d <= b) return;
      const u = im.width / w, v = im.height / h;
      g.drawImage(im, (a - x0) * u, (b - z0) * v, (c - a) * u, (d - b) * v, X(a), Y(b), (c - a) * k, (d - b) * k);
    };
    // (3.3.19, Darío) límites [x0, z1, x1, z0]: la foto se ponía como si fuera cuadrada y empezara en z = x0, y con el mundo
    // de 96×80 km quedaba 22 km más al norte y estirada; al alejar, los pueblos no caían donde la foto
    const img = (im, b) => { if (im) put(im, b[0], b[3], b[2] - b[0], b[1] - b[3]); };
    if (m.outer) img(m.outer.img, m.outer.b);
    // de cerca, la ortofoto buena de fuera del pueblo (y la de detalle de los pueblos)
    if (m.tiles && k > 0.12) { if (!m.tiles.onload) m.tiles.onload = () => { clearTimeout(this.rt); this.rt = setTimeout(() => { if (this.cv.offsetParent) this.draw(); }, 60); }; for (const [im, X0, Z0, w, h] of m.tiles.list(this.cx - W / 2 / k, this.cz - H / 2 / k, this.cx + W / 2 / k, this.cz + H / 2 / k, k > 0.6)) put(im, X0, Z0, w, h); }
    img(m.img, m.b);
    g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = Math.max(1, Math.min(3, k * 2));
    if (k > 0.3) for (const st of m.streets) { g.beginPath(); st.forEach(([x, z], i) => i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z))); g.stroke(); }
    for (const P of s.areas || []) { g.beginPath(); P.forEach(([x, z], i) => i ? g.lineTo(X(x), Y(z)) : g.moveTo(X(x), Y(z))); g.closePath(); g.fillStyle = 'rgba(120,220,80,0.4)'; g.fill(); g.strokeStyle = '#8fdc5a'; g.lineWidth = Math.max(1.5, Math.min(3, k * 3)); g.stroke(); } // (3.3.70) mis parcelas
    if (s.route?.length > 1) { g.strokeStyle = '#d64fd8'; g.lineWidth = 4; g.beginPath(); g.moveTo(X(s.px), Y(s.pz)); s.route.forEach(([x, z]) => g.lineTo(X(x), Y(z))); g.stroke(); }
    for (const o of s.others || []) { const x = X(o[0]), y = Y(o[1]); g.fillStyle = '#2ee66b'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.stroke(); g.font = '600 13px Valde, system-ui, sans-serif'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.7)'; const t = ({ coche: '🚗 ', avion: '✈️ ', heli: '🚁 ' }[o[3]] || '') + o[2]; g.strokeText(t, x + 10, y + 4); g.fillStyle = '#fff'; g.fillText(t, x + 10, y + 4); }
    for (const f of s.flags || []) { g.fillStyle = FLAG[f[2]] || '#e2403a'; g.strokeStyle = '#000'; g.lineWidth = 1; g.beginPath(); g.arc(X(f[0]), Y(f[1]), 5, 0, 7); g.fill(); g.stroke(); }
    if (this.way) { const x = X(this.way[0]), y = Y(this.way[1]); g.fillStyle = '#d64fd8'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.arc(x, y - 22, 11, Math.PI * 0.8, Math.PI * 2.2); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y - 22, 4, 0, 7); g.fill(); }
    if (s.target) { g.fillStyle = s.targetColor || '#f5c542'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.arc(X(s.target[0]), Y(s.target[1]), 8, 0, 7); g.fill(); g.stroke(); }
    // nombres de los pueblos
    g.font = '700 13px Valde, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const v of this.names || []) { const x = X(v.c[0]), y = Y(v.c[1]); if (x < -80 || x > W + 80 || y < -20 || y > H + 20) continue; if (!v.big && k < 0.08) continue;
      g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.75)'; g.strokeText(v.name, x, y); g.fillStyle = '#fff'; g.fillText(v.name, x, y); }
    // jugador
    g.save(); g.translate(X(s.px), Y(s.pz)); g.rotate(Math.PI - s.heading);
    g.fillStyle = '#f5c542'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -12); g.lineTo(9, 9); g.lineTo(0, 4); g.lineTo(-9, 9); g.closePath(); g.fill(); g.stroke(); g.restore();
    // escala
    const L = [50, 100, 250, 500, 1000, 2000, 5000].find(l => l * k > 70) || 5000;
    g.fillStyle = '#fff'; g.fillRect(16, H - 22, L * k, 4); g.font = '600 12px Valde, system-ui, sans-serif'; g.textAlign = 'left'; g.fillText(L >= 1000 ? `${L / 1000} km` : `${L} m`, 16, H - 34);
    g.fillText('N ↑', 16, 22);
    // burbuja: qué es el punto que tienes debajo (ratón, dedo o mirilla del mando)
    const hp = this.aim ? [W / 2, H / 2] : this.hover, h = hp && this.pickAt(hp[0], hp[1], this.aim ? 22 : 26);
    if (h) {
      g.font = '600 14px Valde, system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
      const tw = Math.min(g.measureText(h.label).width, W - 40), bw = tw + 22, bh = 32;
      let bx = Math.max(8, Math.min(W - bw - 8, h.sx - bw / 2)), by = h.sy - bh - 16; const below = by < 8; if (below) by = h.sy + 16;
      g.fillStyle = 'rgba(10,14,20,.9)'; g.strokeStyle = '#f5c542'; g.lineWidth = 1.5;
      g.beginPath(); g.roundRect ? g.roundRect(bx, by, bw, bh, 9) : g.rect(bx, by, bw, bh); g.fill(); g.stroke();
      const ax = Math.max(bx + 12, Math.min(bx + bw - 12, h.sx)); g.beginPath();
      if (below) { g.moveTo(ax - 7, by); g.lineTo(h.sx, h.sy + 6); g.lineTo(ax + 7, by); } else { g.moveTo(ax - 7, by + bh); g.lineTo(h.sx, h.sy - 6); g.lineTo(ax + 7, by + bh); }
      g.closePath(); g.fill(); g.stroke(); g.fillStyle = 'rgba(10,14,20,.9)'; g.fillRect(ax - 6, below ? by + 1 : by + bh - 3, 12, 3);
      g.fillStyle = '#fff'; g.fillText(h.label, bx + 11, by + bh / 2 + 1, tw);
    }
    if (this.aim) { g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 4; for (const c of ['rgba(0,0,0,.7)', '#fff']) { g.strokeStyle = c; g.lineWidth = c === '#fff' ? 2 : 4; g.beginPath(); g.arc(W / 2, H / 2, 10, 0, 7); g.moveTo(W / 2 - 18, H / 2); g.lineTo(W / 2 - 5, H / 2); g.moveTo(W / 2 + 5, H / 2); g.lineTo(W / 2 + 18, H / 2); g.moveTo(W / 2, H / 2 - 18); g.lineTo(W / 2, H / 2 - 5); g.moveTo(W / 2, H / 2 + 5); g.lineTo(W / 2, H / 2 + 18); g.stroke(); } }
  }
}
