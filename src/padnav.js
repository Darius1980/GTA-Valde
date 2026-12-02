// (3.0, Darío) todos los menús del juego se usan con el mando, sin ratón: la cruceta (o el stick izquierdo) mueve el
// recuadro amarillo por los botones, A pulsa, B cierra y el stick derecho desplaza las listas largas.
// Las ventanas que tapan el juego (tiendas, álbum, ranking, novedades…) se quedan con todo el mando mientras están
// abiertas; el menú de pausa, la radio, el taxi y el aviso de versión nueva solo usan la cruceta y A (el stick sigue
// moviendo el mapa o el coche).
const ROOTS = [ // [selector, modo, direcciones de la cruceta que usa, B cierra]
  ['#namebox', 'all'], ['#rankbox', 'all'], ['#newsbox', 'all'],
  ['#paused.on .pmenu', 'soft', 'udlr', true], ['#tripov', 'soft', 'ud'], ['#updbar', 'soft', 'ud'], ['#radio.on', 'soft', 'ud'],
];
const SEL = 'button, input:not([type=hidden]), select, textarea, a[href], [data-map]';
const CLOSE = '[data-r=x], button.x, [data-p=go], [data-n=ok]';
const vis = (e) => !!e && e.isConnected && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
const DIRS = { u: 12, d: 13, l: 14, r: 15 };

export class PadNav {
  constructor(input) {
    this.input = input; input.nav = this;
    this.prev = []; this.cur = null; this.idx = 0; this.root = null; this.shown = false; this.rep = {}; this.lastPoll = 0;
    const st = document.createElement('style');
    st.textContent = `body.pad .padfocus{outline:3px solid #f5c542!important;outline-offset:2px;box-shadow:0 0 0 6px #f5c54240!important;position:relative;z-index:1}

.padtip{display:none}body.pad .padtip{display:block;margin:6px 2px 0;font-size:11px;opacity:.6}`;
    document.head.appendChild(st);
    // mientras el juego no lee el mando (pantalla de carga) se lee aquí
    const loop = () => { if (input.padOn && performance.now() - this.lastPoll > 250) { const g = this.#pad(); if (g) this.step(g, true); } requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  #pad() { const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : []; return pads.find(p => p.mapping === 'standard') || pads[0]; }
  #find() { // la ventana de encima: las que tapan todo, luego la portada (eligiendo pueblo) y luego las del juego
    const L = document.getElementById('loading'), loading = L && !L.classList.contains('done');
    for (const R of ROOTS) {
      if (R[1] === 'soft' && loading) break;
      const e = document.querySelector(R[0]); if (vis(e)) return [e, R];
      if (R[0] === '#newsbox' && loading) { const m = document.querySelector('#maps:not([hidden])'); if (vis(m)) return [m, ['#maps', 'all']]; }
    }
    return null;
  }
  #list() { return [...this.root.querySelectorAll(SEL)].filter(e => !e.disabled && vis(e) && !e.closest('[hidden]')); }
  #set(e) {
    if (this.cur && this.cur !== e) { this.cur.classList.remove('padfocus'); if (document.activeElement === this.cur) this.cur.blur(); }
    this.cur = e; if (!e) return;
    const L = this.#list(); this.idx = Math.max(0, L.indexOf(e));
    e.classList.toggle('padfocus', this.shown); if (this.shown) e.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
  // el más cercano en esa dirección (si no hay ninguno, el siguiente o el anterior de la lista, dando la vuelta)
  #move(d) {
    const L = this.#list(); if (!L.length) return;
    if (!this.cur || !L.includes(this.cur)) { this.#set(this.#first(L)); return; }
    const a = this.cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bs = Infinity;
    for (const e of L) {
      if (e === this.cur) continue; const b = e.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2;
      const dx = bx - ax, dy = by - ay;
      const main = d === 'u' ? -(b.bottom - a.top) <= 2 && dy < -2 ? -dy : -1 : d === 'd' ? b.top - a.bottom >= -2 && dy > 2 ? dy : -1 : d === 'l' ? b.right - a.left <= 2 && dx < -2 ? -dx : -1 : b.left - a.right >= -2 && dx > 2 ? dx : -1;
      if (main < 0) continue; const s = main + 2.5 * Math.abs(d === 'u' || d === 'd' ? dx : dy);
      if (s < bs) { bs = s; best = e; }
    }
    if (!best) { const i = L.indexOf(this.cur), k = d === 'u' || d === 'l' ? -1 : 1; best = L[(i + k + L.length) % L.length]; }
    this.#set(best);
  }
  #first(L) { return this.root.querySelector('.padfocus:not([disabled])') || L.find(e => e.matches('.pri')) || L.find(e => !e.matches(CLOSE) && e.textContent.trim() !== '✕') || L[0]; }
  #press() {
    const e = this.cur; if (!e || !e.isConnected) return;
    if (e.matches('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select')) { e.focus(); return; }
    e.click();
  }
  #close() {
    const b = [...this.root.querySelectorAll(CLOSE + ', button')].find(e => vis(e) && (e.matches(CLOSE) || /^(✕|Cerrar|Cancelar|Más tarde|Ahora no)/.test(e.textContent.trim())));
    if (b) b.click(); else if (this.root.id === 'rankbox') this.root.remove();
  }
  // una vez por fotograma; devuelve qué botones del mando no debe usar el juego: 'all', un Set o null
  step(g, own) {
    if (!own) this.lastPoll = performance.now();
    const B = (i) => g.buttons[i]?.pressed || false, inp = this.input, k = inp.binds;
    const now = performance.now(), edge = (i) => B(i) && !this.prev[i];
    const f = this.#find();
    if (!f || inp.capture) { if (this.cur) this.#set(null); this.root = null; this.shown = false; for (let i = 0; i < g.buttons.length; i++) this.prev[i] = B(i); return null; }
    const [root, [, mode, dirs = 'udlr', bClose = mode === 'all']] = f;
    if (root !== this.root) { this.cur?.classList.remove('padfocus'); this.root = root; this.shown = mode === 'all'; this.cur = null; this.idx = 0; }
    // la ventana se ha redibujado: al botón que estaba en el mismo sitio de la lista
    if (this.shown && (!this.cur || !this.cur.isConnected || !vis(this.cur))) { const L = this.#list(); this.cur = null; if (L.length) this.#set(this.root.querySelector('.padfocus:not([disabled])') || (this.idx ? L[Math.min(this.idx, L.length - 1)] : this.#first(L))); }
    const ax = g.axes[0] || 0, ay = g.axes[1] || 0, stick = Math.hypot(ax, ay) > 0.5 || Math.hypot(g.axes[2] || 0, g.axes[3] || 0) > 0.5;
    if (mode === 'soft' && root.closest('#paused') && stick && this.shown) { this.shown = false; this.cur?.classList.remove('padfocus'); } // moviendo el mapa
    const want = [];
    for (const d of dirs) {
      const held = B(DIRS[d]) || (mode === 'all' && (d === 'u' ? ay < -0.6 : d === 'd' ? ay > 0.6 : d === 'l' ? ax < -0.6 : ax > 0.6));
      const r = this.rep[d] ||= { t: 0, on: false };
      if (held && !r.on) { r.on = true; r.t = now + 380; want.push(d); } else if (held && now > r.t) { r.t = now + 110; want.push(d); } else if (!held) r.on = false;
    }
    for (const d of want) { if (!this.shown) { this.shown = true; const L = this.#list(); if (L.length) this.#set(this.cur && L.includes(this.cur) ? this.cur : this.#first(L)); } else this.#move(d); }
    if (this.shown && edge(k.action)) this.#press();
    else if (bClose && edge(k.jump)) this.#close();
    if (mode === 'all') { // stick derecho: desplazar la lista
      const ry = g.axes[3] || 0; if (Math.abs(ry) > 0.25) { let s = this.cur?.parentElement; while (s && s !== document.body && !(s.scrollHeight > s.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement; if (s && s !== document.body) s.scrollTop += ry * 14; }
    }
    for (let i = 0; i < g.buttons.length; i++) this.prev[i] = B(i);
    if (mode === 'all') return 'all';
    const sw = new Set([...dirs].map(d => DIRS[d])); if (this.shown) sw.add(k.action); if (bClose) sw.add(k.jump);
    return sw;
  }
}
