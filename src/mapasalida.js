// (3.3.1, Darío) Mapa para elegir dónde empezar: con más de 350 pueblos la lista era enorme. Mapa político sencillo
// (comarcas coloreadas, Portugal en gris, ríos, embalses y las carreteras generales con su matrícula) con los nombres
// de los pueblos; se toca uno y «Empezar en …». Por comarca (botones que acercan el mapa) o buscando por nombre.
// Datos: tools/build_mapa.py → world/<mapa>/mapa.json; la comarca de cada pueblo es la de la cabecera de municipio más cercana.

const COL = ['#e9c46a', '#a8d08d', '#f4a7a1', '#9cc3e6', '#d7b4e8', '#f7c59f', '#b5e0d0', '#e6d38c', '#c7d59f', '#f2b5d4', '#b8c4f0', '#d9c7a7', '#a9dcc0', '#e8b07a', '#c4e3f3'];
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const MAXZ = 14; // lo más que se acerca (veces el mapa entero)
const FONT = 'Valde, system-ui, sans-serif', TFONT = '"Valde Titulo", Valde, system-ui, sans-serif';

export class MapaSalida {
  constructor({ parent, mapa, villages, home, last, inside, onPick }) {
    this.m = mapa; this.home = home; this.onPick = onPick; this.inside = inside;
    const [x0, x1, z0, z1] = mapa.box; this.box = { x0, x1, z0, z1 };
    // comarca de cada pueblo: la de la cabecera de municipio más cercana
    const S = mapa.seats, near = (x, z) => { let b = -1, d = 1e18; for (const s of S) { const q = (s[0] - x) ** 2 + (s[1] - z) ** 2; if (q < d) { d = q; b = s[2]; } } return b; };
    this.vs = villages.map(v => ({ v, x: v.c[0], z: v.c[1], name: v.name, com: near(v.c[0], v.c[1]),
      rank: v.main ? 0 : v.town ? (/^zamora$|^benavente$/i.test(v.name) ? 1 : 2) : v.big ? 3 : 4 }));
    this.vs.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, 'es'));
    const cnt = new Map(); for (const p of this.vs) cnt.set(p.com, (cnt.get(p.com) || 0) + 1);
    this.coms = mapa.comarcas.map((name, i) => ({ i, name, n: cnt.get(i) || 0, col: COL[i % COL.length] })).filter(c => c.n);
    for (const c of this.coms) { const ps = this.vs.filter(p => p.com === c.i); c.x = ps.reduce((s, p) => s + p.x, 0) / ps.length; c.z = ps.reduce((s, p) => s + p.z, 0) / ps.length;
      c.bb = [Math.min(...ps.map(p => p.x)), Math.max(...ps.map(p => p.x)), Math.min(...ps.map(p => p.z)), Math.max(...ps.map(p => p.z))]; }
    this.coms.sort((a, b) => b.n - a.n);
    // matrícula de cada carretera general: en el tramo más largo
    const refs = new Map();
    for (const r of mapa.roads) { if (r[0] > 1 || !r[1]) continue; let L = 0; for (let i = 4; i < r.length; i += 2) L += Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1]);
      const ref = r[1].split(';')[0]; if (!refs.has(ref) || refs.get(ref).L < L) refs.set(ref, { L, r, ref }); }
    this.refs = [...refs.values()].filter(o => o.L > 3000);

    const el = this.el = document.createElement('div'); el.id = 'msal';
    el.innerHTML = `<div class="mhead"><div><div class="mt">¿Dónde empiezas?</div><div class="ms">${this.vs.length} pueblos · toca uno en el mapa</div></div>
      <div class="mfind"><input type="search" placeholder="🔍 Buscar pueblo…" autocomplete="off"><div class="sug" hidden></div></div></div>
      <div class="chips"></div>
      <div class="mwrap"><canvas></canvas><div class="mzoom"><button data-z="1.6" title="Acercar">+</button><button data-z="0.625" title="Alejar">−</button></div><div class="mtip">Arrastra para moverte · rueda o dos dedos para acercar</div></div>
      <div class="mfoot"><div class="sel"></div><button class="go" disabled>Elige un pueblo</button></div>`;
    parent.appendChild(el);
    this.cv = el.querySelector('canvas'); this.ctx = this.cv.getContext('2d');
    this.selEl = el.querySelector('.sel'); this.goB = el.querySelector('.go');
    this.goB.addEventListener('click', () => this.sel && this.pick(this.sel));
    el.querySelectorAll('.mzoom button').forEach(b => b.addEventListener('click', () => { const r = this.cv.getBoundingClientRect(); this.zoomAt(+b.dataset.z, r.width / 2, r.height / 2); }));
    // comarcas
    const chips = el.querySelector('.chips'), chip = (txt, fn, col) => { const b = document.createElement('button'); b.textContent = txt; if (col) b.style.setProperty('--c', col); b.addEventListener('click', () => { chips.querySelectorAll('button').forEach(o => o.classList.remove('on')); b.classList.add('on'); fn(); }); chips.appendChild(b); return b; };
    chip('🗺️ Todo el mapa', () => { this.focus = null; this.fit(); }).classList.add('on');
    chip('⭐ Valde', () => { this.focus = null; const p = this.vs.find(q => q.v === home); this.select(p); this.zoomTo(p.x, p.z, 7); });
    for (const c of this.coms) chip(`${c.name} · ${c.n}`, () => { this.focus = c.i; this.fitBox(c.bb, 3000); }, c.col);
    // buscador
    const inp = el.querySelector('input'), sug = el.querySelector('.sug');
    inp.addEventListener('input', () => {
      const q = norm(inp.value.trim()); sug.innerHTML = '';
      if (q.length < 2) { sug.hidden = true; return; }
      const hits = this.vs.filter(p => norm(p.name).includes(q)).sort((a, b) => (norm(b.name).startsWith(q) - norm(a.name).startsWith(q)) || a.rank - b.rank).slice(0, 8);
      for (const p of hits) { const b = document.createElement('button'); b.innerHTML = '<b></b><span></span>'; b.querySelector('b').textContent = p.name; b.querySelector('span').textContent = mapa.comarcas[p.com] || '';
        b.addEventListener('click', () => { sug.hidden = true; inp.value = ''; inp.blur(); this.focus = null; this.select(p); this.zoomTo(p.x, p.z, 5); }); sug.appendChild(b); }
      sug.hidden = !hits.length;
    });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') sug.querySelector('button')?.click(); e.stopPropagation(); });
    this.#base(); this.#input();
    this.resize(); this.fit();
    const lp = last && this.vs.find(p => p.name === last); if (lp) this.select(lp);
    // (3.3.13, Darío) al cambiar el tamaño del recuadro (girar el móvil, barra del navegador, teclado del buscador, ventana)
    // el mapa se quedaba con la escala y el sitio de antes: ahora se vuelve a encajar manteniendo lo que se estaba viendo
    this.onResize = () => this.refit(); addEventListener('resize', this.onResize);
    if (window.ResizeObserver) { this.ro = new ResizeObserver(() => this.refit()); this.ro.observe(this.cv.parentElement); }
  }
  // mapa político de fondo: cada píxel con el color de su comarca (o gris si es Portugal), con las rayas entre comarcas
  #base() {
    // (3.3.13) a 360 px de ancho, al acercar las rayas entre comarcas eran escalones borrosos que no casaban con los pueblos:
    // ahora se calcula a 1440 px, mirando la cabecera más cercana solo en los bordes (en el resto vale la del grueso)
    const { x0, x1, z0, z1 } = this.box, S = this.m.seats, CW = 360, CH = Math.round(CW * (z1 - z0) / (x1 - x0)), F = 4, W = CW * F, H = CH * F;
    const near = (x, z, cand) => { let b = -1, d = 1e18; for (const k of cand) { const s = S[k], q = (s[0] - x) ** 2 + (s[1] - z) ** 2; if (q < d) { d = q; b = k; } } return b; };
    const all = S.map((_, k) => k), cs = new Int16Array(CW * CH);
    for (let j = 0; j < CH; j++) for (let i = 0; i < CW; i++) { const x = x0 + (i + 0.5) * (x1 - x0) / CW, z = z0 + (j + 0.5) * (z1 - z0) / CH; cs[j * CW + i] = this.inside(x, z) ? near(x, z, all) : -1; }
    const id = new Int16Array(W * H), cand = new Set();
    for (let cj = 0; cj < CH; cj++) for (let ci = 0; ci < CW; ci++) {
      const c0 = cs[cj * CW + ci]; let same = true; cand.clear();
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = ci + di, b = cj + dj; if (a < 0 || b < 0 || a >= CW || b >= CH) continue; const v = cs[b * CW + a]; if (v !== c0) same = false; if (v >= 0) cand.add(v); }
      for (let fj = 0; fj < F; fj++) for (let fi = 0; fi < F; fi++) {
        const i = ci * F + fi, j = cj * F + fj; let v = c0;
        if (!same) { const x = x0 + (i + 0.5) * (x1 - x0) / W, z = z0 + (j + 0.5) * (z1 - z0) / H; v = this.inside(x, z) ? near(x, z, cand.size ? cand : all) : -1; }
        id[j * W + i] = v < 0 ? -1 : S[v][2];
      }
    }
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), img = g.createImageData(W, H);
    const rgb = this.m.comarcas.map((_, i) => { const h = COL[i % COL.length]; return [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16)); });
    for (let k = 0; k < W * H; k++) {
      const b = id[k], i = k % W, edge = b >= 0 && ((i + 1 < W && id[k + 1] !== b && id[k + 1] >= 0) || (k + W < W * H && id[k + W] !== b && id[k + W] >= 0) || (i > 0 && id[k - 1] !== b && id[k - 1] >= 0) || (k >= W && id[k - W] !== b && id[k - W] >= 0));
      const [r, gg, bb] = b < 0 ? [196, 196, 190] : rgb[b], f = edge ? 0.7 : 1, o = k * 4, d = img.data;
      d[o] = r * f; d[o + 1] = gg * f; d[o + 2] = bb * f; d[o + 3] = 255;
    }
    g.putImageData(img, 0, 0); this.baseC = c;
  }
  refit() {
    const r = this.cv.getBoundingClientRect(); if (!r.width || !r.height || (r.width === this.W && r.height === this.H)) return;
    const W0 = this.W, H0 = this.H, k = this.s / this.minS, cx = (W0 / 2 - this.ox) / this.s, cz = (H0 / 2 - this.oz) / this.s, whole = this.whole;
    this.resize(); const { x0, x1, z0, z1 } = this.box; this.minS = Math.min(this.W / (x1 - x0), this.H / (z1 - z0));
    if (whole || !W0) return this.fit();
    this.s = this.minS * k; this.ox = this.W / 2 - cx * this.s; this.oz = this.H / 2 - cz * this.s; this.clamp(); this.draw();
  }
  resize() { const r = this.cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); this.dpr = d; this.W = r.width; this.H = r.height; this.cv.width = Math.max(1, r.width * d | 0); this.cv.height = Math.max(1, r.height * d | 0); }
  fitBox([a, b, c, d], pad = 0) {
    const w = b - a + 2 * pad, h = d - c + 2 * pad; this.s = Math.min(this.W / w, this.H / h); this.minS = Math.min(this.minS || 1e9, this.s);
    this.ox = this.W / 2 - (a + b) / 2 * this.s; this.oz = this.H / 2 - (c + d) / 2 * this.s; this.whole = false; this.clamp(); this.draw();
  }
  fit() { const { x0, x1, z0, z1 } = this.box; this.minS = 1e9; this.fitBox([x0, x1, z0, z1]); this.minS = this.s; this.whole = true; }
  zoomTo(x, z, k) { this.s = this.minS * Math.min(MAXZ, k); this.ox = this.W / 2 - x * this.s; this.oz = this.H / 2 - z * this.s; this.whole = false; this.clamp(); this.draw(); }
  zoomAt(f, sx, sy) { const s2 = Math.max(this.minS, Math.min(this.minS * MAXZ, this.s * f)), k = s2 / this.s; this.ox = sx - (sx - this.ox) * k; this.oz = sy - (sy - this.oz) * k; this.s = s2; this.whole = false; this.clamp(); this.draw(); }
  // que el mapa no se pueda arrastrar fuera: si cabe entero en un sentido, centrado; si no, sin dejar hueco a los lados
  clamp() {
    const { x0, x1, z0, z1 } = this.box, s = this.s, w = (x1 - x0) * s, h = (z1 - z0) * s;
    this.ox = w <= this.W ? (this.W - w) / 2 - x0 * s : Math.min(-x0 * s, Math.max(this.W - x1 * s, this.ox));
    this.oz = h <= this.H ? (this.H - h) / 2 - z0 * s : Math.min(-z0 * s, Math.max(this.H - z1 * s, this.oz));
  }
  #input() {
    const cv = this.cv, pts = new Map(); let tap = null, pinch = 0;
    const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, pos(e)); tap = pts.size === 1 ? { p: pos(e), t: performance.now() } : null; this.el.querySelector('.mtip').style.opacity = 0; });
    cv.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return; const p = pos(e), o = pts.get(e.pointerId);
      if (pts.size === 1) { this.ox += p[0] - o[0]; this.oz += p[1] - o[1]; this.whole = false; this.clamp(); if (tap && Math.hypot(p[0] - tap.p[0], p[1] - tap.p[1]) > 8) tap = null; }
      pts.set(e.pointerId, p);
      if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) this.zoomAt(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; return; }
      this.draw();
    });
    const up = e => { if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); if (pts.size < 2) pinch = 0;
      if (tap && performance.now() - tap.t < 500) { const p = this.hit(...tap.p); if (p) { if (p === this.sel && performance.now() - (this.selT || 0) < 900) this.pick(p); else this.select(p); } } tap = null; };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => { pts.delete(e.pointerId); pinch = 0; tap = null; });
    cv.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = pos(e); const dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1) * (e.ctrlKey ? 4 : 1);
      this.zoomAt(Math.exp(-Math.max(-250, Math.min(250, dy)) * 0.0018), x, y); }, { passive: false });
    cv.addEventListener('dblclick', e => e.preventDefault());
  }
  hit(sx, sy) { let best = null, bd = 26 ** 2; for (const p of this.shown || []) { const d = (p.sx - sx) ** 2 + (p.sy - sy) ** 2 * 1.2; if (d < bd) { bd = d; best = p.p; } } return best; }
  select(p) {
    this.sel = p; this.selT = performance.now(); if (!p) return;
    const km = Math.hypot(p.x - this.home.c[0], p.z - this.home.c[1]) / 1000;
    this.selEl.innerHTML = '<b></b><span></span>'; this.selEl.querySelector('b').textContent = p.name;
    this.selEl.querySelector('span').textContent = [this.m.comarcas[p.com], p.v.main ? 'el pueblo principal' : `a ${km.toFixed(1).replace('.', ',')} km de Valde`].filter(Boolean).join(' · ');
    this.goB.disabled = false; this.goB.textContent = `Empezar en ${p.v.short || p.name} ▶`;
    this.draw();
  }
  pick(p) { this.close(); this.onPick(p.v); }
  close() { removeEventListener('resize', this.onResize); this.ro?.disconnect(); this.el.remove(); }
  draw() {
    if (this._raf) return; this._raf = requestAnimationFrame(() => { this._raf = 0; this.#draw(); });
  }
  #draw() {
    const g = this.ctx, { x0, x1, z0, z1 } = this.box, s = this.s, X = x => this.ox + x * s, Z = z => this.oz + z * s, k = s / this.minS;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.fillStyle = '#5d6b73'; g.fillRect(0, 0, this.W, this.H);
    g.imageSmoothingEnabled = true; g.drawImage(this.baseC, X(x0), Z(z0), (x1 - x0) * s, (z1 - z0) * s);
    if (this.focus != null) { // comarca elegida: el resto más apagado
      g.fillStyle = 'rgba(40,40,40,.28)'; g.fillRect(0, 0, this.W, this.H);
      const c = this.coms.find(o => o.i === this.focus); g.save(); g.beginPath(); g.rect(X(c.bb[0] - 2500), Z(c.bb[2] - 2500), (c.bb[1] - c.bb[0] + 5000) * s, (c.bb[3] - c.bb[2] + 5000) * s); g.clip();
      g.drawImage(this.baseC, X(x0), Z(z0), (x1 - x0) * s, (z1 - z0) * s); g.restore();
    }
    const line = (a, w, col) => { g.beginPath(); for (let i = 0; i < a.length; i += 2) (i ? g.lineTo : g.moveTo).call(g, X(a[i]), Z(a[i + 1])); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
    g.lineCap = g.lineJoin = 'round';
    g.fillStyle = '#7fb3dc'; for (const a of this.m.lakes) { g.beginPath(); for (let i = 0; i < a.length; i += 2) (i ? g.lineTo : g.moveTo).call(g, X(a[i]), Z(a[i + 1])); g.fill(); }
    for (const a of this.m.rivers) line(a, Math.min(3, 0.8 + k * 0.15), '#6fa6d6');
    const RW = [Math.min(6, 2.2 + k * 0.35), Math.min(4.5, 1.6 + k * 0.25), Math.min(3, 0.8 + k * 0.18)], RC = ['#c8362f', '#ef8b2c', '#f2cc4a'];
    for (let c = 2; c >= 0; c--) { if (c === 2 && k < 1.6) continue; for (const r of this.m.roads) if (r[0] === c) line(r.slice(2), RW[c] + 1.4, 'rgba(60,40,30,.55)'); for (const r of this.m.roads) if (r[0] === c) line(r.slice(2), RW[c], RC[c]); }
    // matrículas de las carreteras generales
    g.font = `700 ${k > 3 ? 11 : 10}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const boxes = [], free = (a, b, w, h) => { for (const o of boxes) if (a < o[0] + o[2] && a + w > o[0] && b < o[1] + o[3] && b + h > o[1]) return false; boxes.push([a, b, w, h]); return true; };
    for (const o of this.refs) { const r = o.r, n = (r.length - 2) / 2, i = 2 + (n >> 1) * 2, sx = X(r[i]), sy = Z(r[i + 1]); if (sx < 0 || sy < 0 || sx > this.W || sy > this.H) continue;
      const w = g.measureText(o.ref).width + 8; if (!free(sx - w / 2, sy - 8, w, 16)) continue;
      g.fillStyle = /^A|^AP/.test(o.ref) ? '#1d5fbf' : r[0] === 0 ? '#c8362f' : '#e8e8e8'; g.fillRect(sx - w / 2, sy - 8, w, 16); g.fillStyle = /^A|^AP/.test(o.ref) || r[0] === 0 ? '#fff' : '#222'; g.fillText(o.ref, sx, sy + 1); }
    // nombres de comarca, de lejos
    if (k < 2.6 && this.focus == null) { g.font = `800 ${Math.round(13 + k * 3)}px ${TFONT}`; g.fillStyle = 'rgba(70,50,35,.42)';
      for (const c of this.coms) { if (c.n < 3) continue; const t = c.name.toUpperCase(), w = g.measureText(t).width; free(X(c.x) - w / 2, Z(c.z) + 12, w, 4); g.fillText(t, X(c.x), Z(c.z) + 14); } }
    // pueblos: primero los grandes; cada nombre solo si cabe
    const SZ = [16, 16, 14, 12, 11], show = []; this.shown = show;
    const minRank = k < 1.5 ? 2 : k < 3.2 ? 3 : 4;
    for (const p of this.vs) {
      const sx = X(p.x), sy = Z(p.z); if (sx < -40 || sy < -20 || sx > this.W + 40 || sy > this.H + 20) continue;
      const dim = this.focus != null && p.com !== this.focus, sel = p === this.sel;
      if (p.rank > minRank + 1 && !sel) continue;
      show.push({ p, sx, sy });
      const r = p.rank <= 1 ? 5.5 : p.rank === 2 ? 4.5 : p.rank === 3 ? 3.4 : 2.4;
      g.beginPath(); g.arc(sx, sy, sel ? r + 2 : r, 0, 7); g.fillStyle = sel ? '#e0322b' : p.rank === 0 ? '#f5c542' : dim ? 'rgba(60,60,60,.5)' : '#3b2a20'; g.fill();
      g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke();
    }
    // nombres después de todos los puntos (si no, los puntos tapan letras); el elegido primero
    for (const { p, sx, sy } of [...show].sort((a, b) => (b.p === this.sel) - (a.p === this.sel))) {
      const dim = this.focus != null && p.com !== this.focus, sel = p === this.sel, r = p.rank <= 1 ? 5.5 : p.rank === 2 ? 4.5 : p.rank === 3 ? 3.4 : 2.4;
      if (p.rank > minRank && !sel) continue;
      const fs = SZ[p.rank] + (k > 6 ? 1 : 0); g.font = `${p.rank <= 2 ? 800 : p.rank === 3 ? 700 : 600} ${fs}px ${p.rank <= 2 ? TFONT : FONT}`;
      const t = p.rank === 0 ? '★ ' + (p.v.short || p.name) : p.name, w = g.measureText(t).width, lx = sx + r + 3, ly = sy;
      if (!sel && !free(lx - 1, ly - fs / 2 - 1, w + 2, fs + 2)) continue;
      g.textAlign = 'left'; g.lineWidth = 3.5; g.strokeStyle = sel ? '#fff' : 'rgba(255,255,255,.85)'; g.strokeText(t, lx, ly);
      g.fillStyle = sel ? '#c0201a' : dim ? 'rgba(40,40,40,.55)' : p.rank === 0 ? '#8a5a00' : '#24170f'; g.fillText(t, lx, ly);
    }
    // Portugal
    if (k < 4) { g.font = `800 16px ${TFONT}`; g.fillStyle = 'rgba(90,90,90,.55)'; g.textAlign = 'center'; g.fillText('PORTUGAL', X(x0 + 9000), Z(z0 + (z1 - z0) * 0.62)); }
  }
}
