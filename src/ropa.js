// (3.2.51, Darío: «personajes realistas con editor: piel, ropa, aspecto» y «tiendas de ropa para comprar ropa»)
// Tu personaje: el cuerpo (sexo, piel, ojos, pelo, barba) se cambia gratis cuando quieras desde la pausa; la ropa,
// el calzado, los gorros y las gafas se compran en Moda Valde y, una vez tuyos, te los pones del color que quieras.
// El aspecto va en la partida guardada y a los demás jugadores en un código corto (code()/decode()).
export const SKIN = [0xf3d6c0, 0xe6b898, 0xc89a7a, 0xa8754f, 0x7d5236, 0x4f3222];
export const EYES = [0x161210, 0x4a2e1a, 0x6a7a3a, 0x3a6a9a, 0x6a7a80];
export const HAIRC = [0x161210, 0x2a1e16, 0x5a3a22, 0x8a5a30, 0xc8a060, 0xe6d0a0, 0x9a3a1a, 0x8a8a88, 0xe8e6e0];
export const COLS = [0xf2f2f0, 0x1c1c1e, 0x6a6a6e, 0x2f4f6f, 0x1e3a8a, 0x5aa0d8, 0x2e7d4f, 0x5a6a3a, 0x9a1f2a, 0xd84a3a, 0xe89a2a, 0xf2d24a, 0x7a4aa0, 0xd87aa0, 0x6a4a2e, 0xc8b090, 0x2b3140];
const HS = ['corto', 'largo', 'calvo', 'coleta', 'rizado', 'media'];
const HSN = { corto: 'Corto', largo: 'Largo', calvo: 'Rapado', coleta: 'Coleta', rizado: 'Rizado', media: 'Media melena' };
const FB = ['Nada', 'Barba', 'Bigote', 'Perilla'];
// catálogo: [id, nombre, precio]; precio 0 = lo llevas de serie
import { act } from './actividad.js';
export const CAT = {
  top: { n: '👕 Arriba', it: [['camiseta', 'Camiseta', 0], ['valde', 'Camiseta GTA Valde', 15], ['polo', 'Polo', 20], ['camisa', 'Camisa de cuadros', 25], ['sudadera', 'Sudadera con capucha', 35], ['jersey', 'Jersey de punto', 40], ['chaleco', 'Chaleco de campo', 45], ['cazadora', 'Cazadora vaquera', 60], ['chaqueta', 'Chaqueta de cuero', 120], ['traje', 'Traje con corbata', 150]] },
  bot: { n: '👖 Abajo', it: [['vaqueros', 'Vaqueros', 0], ['chinos', 'Chinos', 30], ['cortos', 'Pantalón corto', 20], ['falda', 'Falda', 25], ['chandal', 'Chándal', 25], ['pana', 'Pantalón de pana', 35]] },
  sh: { n: '👟 Calzado', it: [['deportivas', 'Deportivas', 0], ['botas', 'Botas de campo', 45], ['zapatos', 'Zapatos', 50], ['agua', 'Botas de agua', 20]] },
  hat: { n: '🧢 Gorro', it: [['', 'Sin gorro', 0], ['gorra', 'Gorra', 12], ['boina', 'Boina', 15], ['sombrero', 'Sombrero', 30], ['lana', 'Gorro de lana', 10]] },
  gl: { n: '🕶️ Gafas', it: [['', 'Sin gafas', 0], ['sol', 'Gafas de sol', 25], ['ver', 'Gafas graduadas', 30]] },
};
const DEF = { b: 'm', sk: SKIN[2], ey: EYES[0], hc: HAIRC[1], hs: 'corto', fb: 0, top: ['camiseta', 0x2f4f6f], bot: ['vaqueros', 0x2b3140], sh: ['deportivas', 0xf2f2f0], hat: null, gl: null };
const clone = (o) => JSON.parse(JSON.stringify(o));
const hex = (c) => '#' + (c >>> 0).toString(16).padStart(6, '0');
const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ix = (a, v) => Math.max(0, a.indexOf(v));
const b36 = (n) => Math.max(0, Math.min(35, n | 0)).toString(36);

// código de 15 letras/números para mandarlo por la presencia (solo [a-z0-9])
export function code(L) {
  const id = (k, v) => ix(CAT[k].it.map(i => i[0]), v || '');
  return 'l' + [L.b === 'f' ? 1 : 0, ix(SKIN, L.sk), ix(EYES, L.ey), ix(HAIRC, L.hc), ix(HS, L.hs), L.fb | 0, id('top', L.top?.[0]), ix(COLS, L.top?.[1]), id('bot', L.bot?.[0]), ix(COLS, L.bot?.[1]), id('sh', L.sh?.[0]), ix(COLS, L.sh?.[1]), id('hat', L.hat?.[0]), ix(COLS, L.hat?.[1]), id('gl', L.gl)].map(b36).join('');
}
export function decode(s) {
  if (typeof s !== 'string' || s[0] !== 'l' || s.length < 16) return null;
  const n = [...s.slice(1, 16)].map(c => parseInt(c, 36) || 0), it = (k, i) => CAT[k].it[i]?.[0] || '', c = (i) => COLS[i] ?? COLS[0];
  return { b: n[0] ? 'f' : 'm', sk: SKIN[n[1]] ?? SKIN[2], ey: EYES[n[2]] ?? EYES[0], hc: HAIRC[n[3]] ?? HAIRC[1], hs: HS[n[4]] || 'corto', fb: n[5] & 3,
    top: [it('top', n[6]) || 'camiseta', c(n[7])], bot: [it('bot', n[8]) || 'vaqueros', c(n[9])], sh: [it('sh', n[10]) || 'deportivas', c(n[11])], hat: it('hat', n[12]) ? [it('hat', n[12]), c(n[13])] : null, gl: it('gl', n[14]) || null };
}

export class Ropa {
  constructor({ wallet, toast, sound, saved, onLook }) {
    this.wallet = wallet; this.toast = toast; this.sound = sound; this.onLook = onLook;
    const s = saved && typeof saved === 'object' ? saved : {};
    this.state = { look: { ...clone(DEF), ...(s.look || {}) }, owned: Array.isArray(s.owned) ? s.owned.slice(0, 80) : [] };
    this.open = false; this.shop = false; this.onChange = null;
  }
  owns(k, id) { const p = CAT[k].it.find(i => i[0] === id); return !p || p[2] === 0 || this.state.owned.includes(k + ':' + id); }
  code() { return code(this.state.look); }
  #cur(k) { const L = this.draft; return k === 'gl' ? L.gl || '' : L[k]?.[0] || ''; }
  #due() { // lo que hay que pagar por lo que llevas puesto y aún no es tuyo
    const out = []; for (const k of Object.keys(CAT)) { const id = this.#cur(k); if (!this.owns(k, id)) out.push([k, id, CAT[k].it.find(i => i[0] === id)]); } return out;
  }
  show(shop = false) {
    document.getElementById('rankbox')?.remove();
    this.shop = shop; this.open = true; this.draft = clone(this.state.look); this.tab = this.tab || (shop ? 'ropa' : 'cuerpo'); if (shop) this.tab = 'ropa';
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox ropabox'; this.box = box;
    document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    box.addEventListener('click', (e) => this.#click(e));
    this.#draw();
  }
  close(keep = false) {
    if (!this.open) return; this.open = false; this.box?.remove(); this.box = null;
    if (!keep) this.onLook?.(this.state.look); // sin pagar: vuelves a lo de antes
  }
  #sw(list, cur, attr) { return `<div class="sw">${list.map((c, i) => `<button ${attr.startsWith('c-') ? `data-ck="${attr.slice(2)}" data-ci` : 'data-' + attr}="${i}" class="${c === cur ? 'on' : ''}" style="background:${hex(c)}"></button>`).join('')}</div>`; }
  #draw() {
    const L = this.draft, due = this.#due(), total = due.reduce((a, d) => a + d[2][2], 0), t = this.tab;
    const body = `
      <h4>Cuerpo</h4><div class="opts">${[['m', '🙎‍♂️ Hombre'], ['f', '🙎‍♀️ Mujer']].map(([v, n]) => `<button data-b="${v}" class="${L.b === v ? 'on' : ''}">${n}</button>`).join('')}</div>
      <h4>Piel</h4>${this.#sw(SKIN, L.sk, 'sk')}
      <h4>Ojos</h4>${this.#sw(EYES, L.ey, 'ey')}
      <h4>Peinado</h4><div class="opts">${HS.map(h => `<button data-hs="${h}" class="${L.hs === h ? 'on' : ''}">${HSN[h]}</button>`).join('')}</div>
      <h4>Color del pelo</h4>${this.#sw(HAIRC, L.hc, 'hc')}
      <h4>Barba</h4><div class="opts">${FB.map((n, i) => `<button data-fb="${i}" class="${(L.fb | 0) === i ? 'on' : ''}">${n}</button>`).join('')}</div>`;
    const ropa = Object.entries(CAT).map(([k, c]) => {
      const cur = this.#cur(k), col = k === 'gl' ? null : L[k]?.[1];
      return `<h4>${c.n}</h4><div class="opts">${c.it.map(([id, n, p]) => { const own = this.owns(k, id), can = own || this.shop;
        return `<button data-k="${k}" data-id="${id}" class="${cur === id ? 'on' : ''}" ${can ? '' : 'disabled'}>${esc(n)}${own ? '' : ` <small>${p} €</small>`}</button>`; }).join('')}</div>${col !== null && col !== undefined && cur ? this.#sw(COLS, col, 'c-' + k) : ''}`;
    }).join('');
    this.box.innerHTML = `<div class="rk"><div class="rkh"><b>${this.shop ? '👕 Moda Valde' : '🧍 Tu personaje'}</b><button data-r="x">✕</button></div>
      <div class="tabs"><button data-tab="cuerpo" class="${t === 'cuerpo' ? 'on' : ''}">🧍 Aspecto</button><button data-tab="ropa" class="${t === 'ropa' ? 'on' : ''}">👕 Ropa</button></div>
      ${t === 'cuerpo' ? body : ropa}
      <p><small>${this.shop ? 'Pruébate lo que quieras: solo pagas lo nuevo que te lleves puesto. Lo que compras es tuyo para siempre y de cualquier color.' : 'El aspecto se cambia gratis. La ropa nueva se compra en Moda Valde (en Valde, cerca de la plaza).'}</small></p>
      <div class="pay">${due.length ? `<span>${due.map(d => esc(d[2][1])).join(', ')}: <b>${total} €</b> <small>(tienes ${this.wallet.money} €)</small></span>` : ''}
        <button data-r="ok" class="buy">${due.length ? (this.shop ? `💳 Pagar ${total} € y ponérmelo` : 'No es tuyo') : '✔ Listo'}</button></div></div>`;
  }
  #click(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return; const d = b.dataset, L = this.draft;
    if (d.r === 'x') return this.close();
    if (d.r === 'ok') return this.#ok();
    if (d.tab) { this.tab = d.tab; return this.#draw(); }
    if (d.b) L.b = d.b; else if (d.sk) L.sk = SKIN[+d.sk]; else if (d.ey) L.ey = EYES[+d.ey]; else if (d.hc) L.hc = HAIRC[+d.hc];
    else if (d.hs) L.hs = d.hs; else if (d.fb) L.fb = +d.fb;
    else if (d.k) { const k = d.k, id = d.id;
      if (k === 'gl') L.gl = id || null;
      else if (k === 'hat') L.hat = id ? [id, L.hat?.[1] ?? COLS[1]] : null;
      else L[k] = [id, L[k]?.[1] ?? COLS[3]];
    } else if (d.ck) { if (L[d.ck]) L[d.ck][1] = COLS[+d.ci]; } else return;
    this.onLook?.(L); this.#draw();
  }
  #ok() {
    const due = this.#due(), total = due.reduce((a, d) => a + d[2][2], 0);
    if (due.length && !this.shop) { this.toast('👕 Aún no es tuyo', 'Cómpralo en Moda Valde, en Valde cerca de la plaza'); return; }
    if (total > this.wallet.money) { this.toast('💸 No te llega', `Son ${total} € y tienes ${this.wallet.money} €`); this.sound?.('fail'); return; }
    if (total) { act('ropa'); this.wallet.money -= total; for (const [k, id] of due) this.state.owned.push(k + ':' + id); this.toast('👕 ¡Te queda genial!', `Has pagado ${total} €. Ya es tuyo para siempre`); this.sound?.('ok'); }
    this.state.look = clone(this.draft); this.onLook?.(this.state.look); this.onChange?.(); this.close(true);
  }
}
