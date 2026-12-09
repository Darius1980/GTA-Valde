// Radio del coche: emisoras reales en directo (lista de TDTChannels, tools/build_radio.py).
// R en el ordenador, el botón 📻 de arriba o Y en el mando abren el dial; suena solo mientras vas en coche.
const GROUPS = [['gen', 'Generalistas'], ['mus', 'Musicales'], ['cyl', 'Castilla y León']];
// (2.0, Darío) emisoras de todo el mundo por género, de radio-browser.info (API libre), elegidas por sus etiquetas
export const GENRES = [['rock', 'Rock'], ['pop', 'Pop'], ['80s', 'Años 80'], ['90s', 'Años 90'], ['jazz', 'Jazz'], ['blues', 'Blues'], ['classical', 'Clásica'], ['electronic', 'Electrónica'], ['dance', 'Dance'], ['flamenco', 'Flamenco'], ['latin', 'Latina'], ['reggaeton', 'Reguetón'], ['hiphop', 'Hip hop'], ['metal', 'Metal'], ['country', 'Country'], ['folk', 'Folk'], ['chillout', 'Chill'], ['soul', 'Soul'], ['reggae', 'Reggae'], ['oldies', 'Clásicos']];
const RB_HOSTS = ['de1.api.radio-browser.info', 'nl1.api.radio-browser.info', 'at1.api.radio-browser.info', 'fi1.api.radio-browser.info'];

// (2.2) también la usa la música de los bares: { got (null = sin conexión), list: [{ name, url_resolved, countrycode }] }
export async function stationsByTag(tag) {
  let got = null;
  for (const host of RB_HOSTS) {
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 7000);
      const r = await fetch(`https://${host}/json/stations/search?tag=${encodeURIComponent(tag)}&tagExact=true&hidebroken=true&order=clickcount&reverse=true&limit=80`, { signal: ctl.signal }).finally(() => clearTimeout(to));
      if (r.ok) { got = await r.json(); break; }
    } catch (_) {}
  }
  const seen = new Set(), list = (got || []).filter(e => /^https:/.test(e.url_resolved || '') && /mp3|aac/i.test(e.codec || 'mp3') && !seen.has(e.name.trim().toLowerCase()) && seen.add(e.name.trim().toLowerCase())).slice(0, 30);
  return { got, list };
}

export class Radio {
  constructor(base, toast) {
    this.base = base; this.toast = toast; this.list = null; this.cur = -1; this.on = false; this.paused = false;
    this.audio = new Audio(); this.audio.preload = 'none'; this.audio.volume = 0.7;
    this.audio.addEventListener('error', () => this.next());
    this.audio.addEventListener('playing', () => { this.tries = 0; this.mark(); });
    try { this.cur = +(localStorage.getItem('valde.radio') ?? -1); } catch (_) {}
    const st = document.createElement('style');
    st.textContent = `#radio{position:fixed;z-index:6;right:16px;top:50%;transform:translateY(-50%);width:min(300px,calc(100vw - 32px));max-height:70vh;display:none;flex-direction:column;background:#0a0e14e6;border-radius:14px;box-shadow:0 6px 24px #0008;color:#fff;font:14px Valde, system-ui, sans-serif;overflow:hidden}
#radio.on{display:flex}#radio header{display:flex;align-items:center;gap:8px;padding:10px 12px;font-weight:700;border-bottom:1px solid #ffffff22}
#radio header span{flex:1}#radio header button{border:0;border-radius:8px;padding:6px 10px;font:600 13px Valde, system-ui, sans-serif;cursor:pointer;background:#ffffff22;color:#fff}
#radio .list{overflow-y:auto;touch-action:pan-y;-webkit-overflow-scrolling:touch;padding:4px 0 8px}
#radio h4{margin:8px 12px 2px;font:700 11px Valde, system-ui, sans-serif;letter-spacing:1px;text-transform:uppercase;color:#f5c542}
#radio .st{display:block;width:100%;text-align:left;border:0;background:none;color:#fff;font:14px Valde, system-ui, sans-serif;padding:7px 12px;cursor:pointer}
#radio .st:hover{background:#ffffff14}#radio .st.cur{background:#f5c54233;font-weight:700}#radio .st.cur::after{content:" ♪";color:#f5c542}
#radio .gen{display:flex;flex-wrap:wrap;gap:5px;padding:4px 12px}#radio .gen button{border:0;border-radius:12px;padding:4px 9px;font:600 12px Valde, system-ui, sans-serif;cursor:pointer;background:#ffffff1c;color:#fff}#radio .gen button.on{background:#f5c542;color:#111}#radio .web .st{font-size:13px}#radio .web p{margin:4px 12px;opacity:.7;font-size:12px}
#radio small{display:block;padding:6px 12px 10px;opacity:.6;font-size:11px}
body.touch #radio{top:max(10px,env(safe-area-inset-top));transform:none;max-height:60vh}
#radiob{display:none;font:700 15px/1.2 Valde, system-ui, sans-serif;pointer-events:auto;cursor:pointer;background:#00000059;padding:3px 8px;border-radius:12px;margin-bottom:4px}body.driving #radiob{display:inline-block}#radiob.playing{background:#f5c54266}`;
    document.head.appendChild(st);
    this.el = document.createElement('div'); this.el.id = 'radio';
    this.el.innerHTML = '<header><span>📻 Radio</span><button class="off">Apagar</button><button class="x">✕</button></header><div class="list">Cargando emisoras…</div><small>Emisoras en directo de tdtchannels.com y radio-browser.info · R para cerrar</small>';
    document.body.appendChild(this.el);
    // botón 📻 arriba, junto al reloj (solo en coche)
    const rb = document.getElementById('radiob');
    if (rb) { this.btn = rb; rb.addEventListener('click', () => this.toggle()); rb.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); this.toggle(); }, { passive: false }); }
    this.el.querySelector('.off').onclick = e => { e.target.blur(); this.stop(); this.close(); };
    this.el.querySelector('.x').onclick = e => { e.target.blur(); this.close(); };
    for (const ev of ['touchstart', 'mousedown']) this.el.addEventListener(ev, e => e.stopPropagation());
  }
  async load() {
    if (this.list) return this.list;
    try { this.list = await (await fetch(this.base + 'radio.json')).json(); } catch (_) { this.list = []; }
    const L = this.el.querySelector('.list'); L.innerHTML = '';
    for (const [g, name] of GROUPS) {
      const h = document.createElement('h4'); h.textContent = name; L.appendChild(h);
      this.list.forEach((s, i) => { if (s.g !== g) return; const b = document.createElement('button'); b.className = 'st'; b.textContent = s.n; b.dataset.i = i; b.onclick = () => { b.blur(); this.play(i); }; L.appendChild(b); });
    }
    const h = document.createElement('h4'); h.textContent = '🌍 Del mundo, por género'; L.appendChild(h);
    const gen = document.createElement('div'); gen.className = 'gen'; L.appendChild(gen);
    this.web = document.createElement('div'); this.web.className = 'web'; L.appendChild(this.web);
    for (const [tag, name] of GENRES) { const b = document.createElement('button'); b.textContent = name; b.onclick = () => { b.blur(); for (const o of gen.children) o.classList.toggle('on', o === b); this.genre(tag, name); }; gen.appendChild(b); }
    this.mark(); return this.list;
  }
  // emisoras de un género (las más escuchadas que emiten por https, para que el navegador las deje sonar)
  async genre(tag, name) {
    const W = this.web; W.innerHTML = '<p>Buscando emisoras de ' + name + '…</p>'; this.gq = tag;
    const { got, list } = await stationsByTag(tag);
    if (this.gq !== tag) return;
    W.innerHTML = list.length ? '' : `<p>${got ? 'No hay emisoras de ' + name + ' ahora mismo' : 'Sin conexión con radio-browser.info'}</p>`;
    for (const e of list) {
      const n = e.name.trim().replace(/\s+/g, ' ').slice(0, 40); let i = this.list.findIndex(s => s.n === n);
      if (i < 0) { i = this.list.length; this.list.push({ n, u: [e.url_resolved], g: 'web' }); }
      const b = document.createElement('button'); b.className = 'st'; b.textContent = `${n}${e.countrycode ? ' · ' + e.countrycode : ''}`; b.dataset.i = i; b.onclick = () => { b.blur(); this.play(i); }; W.appendChild(b);
    }
    this.mark();
  }
  mark() { this.btn?.classList.toggle('playing', this.on); for (const b of this.el.querySelectorAll('.st')) b.classList.toggle('cur', +b.dataset.i === this.cur && this.on); }
  get open() { return this.el.classList.contains('on'); }
  toggle() { if (this.open) this.close(); else { document.exitPointerLock?.(); this.el.classList.add('on'); this.load().then(() => this.el.querySelector('.st.cur')?.scrollIntoView({ block: 'center' })); } }
  close() { this.el.classList.remove('on'); }
  async play(i) {
    await this.load(); const s = this.list[i]; if (!s) return;
    this.cur = i; this.on = true; this.tries = 0; this.url = 0; this.wantN = null;
    try { localStorage.setItem('valde.radio', i); } catch (_) {}
    this.tune(); this.toast('📻 ' + s.n, 'Sintonizando…'); this.mark();
  }
  tune() {
    const s = this.list?.[this.cur]; if (!s || this.paused || !this.driving) return;
    this.audio.src = s.u[this.url % s.u.length];
    this.audio.play().catch(() => {});
  }
  // la emisora no responde: se prueba su otra dirección; si ninguna va, se avisa
  next() {
    if (!this.on || !this.audio.src) return;
    const s = this.list?.[this.cur]; if (!s) return;
    if (++this.tries < s.u.length) { this.url++; this.tune(); return; }
    this.on = false; this.mark(); this.audio.removeAttribute('src');
    const framed = window.top !== window.self || /claude\.ai$/.test(location.hostname);
    this.toast('📻 ' + s.n, framed ? 'Sin señal: dentro de claude.ai la página no deja oír emisoras de fuera' : 'Sin señal ahora mismo, prueba otra emisora');
  }
  // emisora siguiente o anterior (cruceta del mando)
  async step(d) { await this.load(); const n = this.list.length; if (!n) return; this.play(((this.on ? this.cur : d > 0 ? -1 : 0) + d + n) % n); }
  stop() { this.wantN = null; this.on = false; this.audio.pause(); this.audio.removeAttribute('src'); this.audio.load(); this.mark(); try { localStorage.setItem('valde.radio', -1); } catch (_) {} }
  // suena dentro del coche; al bajarse se sigue oyendo flojito desde fuera (como con la puerta cerrada) hasta
  // alejarse unos 30 m. Al volver a subir sigue la misma emisora (en directo, no donde se quedó)
  setDriving(on) {
    if (on === this.driving) return; this.driving = on;
    if (!on) {
      this.close();
      if (this.on && this.audio.src && !this.paused && this.#canVol()) { this.outCar = true; this.audio.volume = 0.2; return; }
      this.#mute();
    } else if (this.outCar && this.audio.src) { this.outCar = false; this.audio.volume = 0.7; this.mark(); }
    else if (this.cur >= 0 || this.wantN) { this.outCar = false; this.audio.volume = 0.7; this.load().then(() => {
      if (this.wantN) { const i = this.list.findIndex(s => s.n === this.wantN); this.wantN = null; if (i >= 0) { this.cur = i; this.toast('📻 ' + this.list[i].n, 'La emisora que tenía puesta este vehículo'); } }
      if (this.driving && this.list[this.cur]) { this.on = true; this.tries = 0; this.url = 0; this.tune(); this.mark(); } }); }
  }
  // (1.92, Darío) cada vehículo se queda con su emisora: lo que suena ahora ('' = apagada) y, al subirse a uno que ya
  // tenía una puesta (aunque la dejara otro jugador), se sintoniza esa. undefined = vehículo sin tocar: sigue la tuya
  get current() { return this.wantN ?? (this.on && this.list?.[this.cur] ? this.list[this.cur].n : ''); }
  useCar(r) {
    if (r == null || r === this.current) return;
    if (this.outCar) this.#mute();
    if (r === '') { this.wantN = null; this.on = false; this.cur = -1; this.audio.pause(); this.audio.removeAttribute('src'); this.mark(); return; }
    this.wantN = r;
  }
  // a pie: distancia hasta el coche donde se quedó puesta la radio
  outside(dist) {
    if (!this.outCar) return;
    if (!(dist < 30)) { this.#mute(); return; }
    const f = 1 - dist / 30; this.audio.volume = Math.max(0, Math.min(1, 0.2 * f * f));
  }
  #mute() { this.outCar = false; this.audio.pause(); this.audio.removeAttribute('src'); this.audio.volume = 0.7; }
  // en el iPhone la página no puede bajar el volumen: allí la radio se apaga al bajarse, como antes
  #canVol() { if (this.volOk == null) { const a = new Audio(); a.volume = 0.5; this.volOk = Math.abs(a.volume - 0.5) < 0.01; } return this.volOk; }
  // en pausa dentro del coche la radio sigue sonando, algo más baja (si el juego se va a segundo plano, se calla)
  setPaused(p, hidden = false) {
    this.paused = p;
    if (p) {
      if (!hidden && this.on && this.driving && !this.outCar && this.audio.src && !this.audio.paused && this.#canVol()) { this.soft = true; this.audio.volume = 0.35; return; }
      this.soft = false; this.audio.pause(); if (this.outCar) this.#mute();
    } else if (this.soft) { this.soft = false; this.audio.volume = 0.7; if (this.audio.paused && this.on && this.driving) this.tune(); }
    else if (this.on && this.driving) this.tune();
  }
}
