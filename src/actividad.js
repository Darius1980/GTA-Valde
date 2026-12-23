// (3.2.58, Darío) Actividad: lo que hacen los demás jugadores sale en pantalla («📣 Pepito ha comprado el Bar La Plaza»,
// «🏺 Pachi ha encontrado un botijo en Otero»…) y queda un registro en la pausa («📣 Lo último en la comarca»).
// Cualquier parte del juego llama a act(tipo, dato); aquí se juntan y se mandan a actividad.php (junto al chat y la
// presencia: solo funciona conectado y el nombre lo pone el servidor). En claude.ai no hay servidor y no hace nada.
const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pend = [];
// (3.3.39) cada cosa se apunta con el pueblo donde está el jugador (main.js pone actWhere)
let where = () => '';
export const actWhere = (f) => { where = f; };
// apuntar un logro del jugador (se manda en la próxima vuelta)
export function act(k, a = '') { if (pend.length < 20) { let w = ''; try { w = String(where() || ''); } catch (_) {} pend.push([k, String(a ?? '').slice(0, 48), w.slice(0, 48)]); } }

// texto de cada tipo: [icono, frase] (n = nombre del jugador, a = dato)
const TXT = {
  botijo: ['🏺', (n, a) => `<b>${n}</b> ha encontrado un botijo${a ? ' en ' + a : ''}`],
  botijos: ['🏆', (n) => `<b>${n}</b> ha encontrado todos los botijos`],
  radar: ['📸', (n, a) => { const [v, r] = a.split('|'); return `<b>${n}</b> ha pasado el radar ${r || ''} a ${v} km/h`; }],
  casa: ['🏠', (n, a) => `<b>${n}</b> se ha comprado una casa en ${a}`],
  garaje: ['🏠', (n, a) => `<b>${n}</b> se ha comprado un garaje en ${a}`],
  local: ['🏪', (n, a) => `<b>${n}</b> ha comprado un local en ${a}`],
  traspaso: ['💰', (n, a) => `<b>${n}</b> se ha quedado con ${a || 'un negocio'}`],
  negocio: ['🎉', (n, a) => `<b>${n}</b> ha abierto un negocio: ${a}`],
  coche: ['🚗', (n, a) => `<b>${n}</b> se ha comprado ${a || 'un coche'}`],
  carrera: ['🏁', (n, a) => `<b>${n}</b> ha ganado la carrera ${a}`],
  sala: ['👥', (n, a) => `<b>${n}</b> busca rivales en el centro de competición de ${a}`],
  record: ['⏱️', (n, a) => `<b>${n}</b> ha batido el récord de ${a}`],
  foto: ['📷', (n, a) => `<b>${n}</b> ha fotografiado ${a || 'un animal'} para su álbum`],
  encargo: ['📰', (n, a) => `<b>${n}</b> ha cumplido el encargo del periódico: ${a}`],
  caza: ['🎯', (n, a) => `<b>${n}</b> ha cazado ${a}`],
  pesca: ['🎣', (n, a) => `<b>${n}</b> ha pescado ${a}`],
  ropa: ['👕', (n) => `<b>${n}</b> estrena ropa de Moda Valde`],
  estrellas: ['🚨', (n) => `<b>${n}</b> tiene a la Guardia Civil detrás: ¡5 estrellas!`],
  robo: ['🚓', (n) => `<b>${n}</b> ha robado un coche de la ${a || 'Guardia Civil'}`],
  explota: ['💥', (n, a) => `¡Ha explotado ${a || 'el coche'} de <b>${n}</b>!`],
  pan: ['🥖', (n) => `<b>${n}</b> ha repartido el pan a tiempo`],
  escuela: ['✈️', (n, a) => `<b>${n}</b> ha terminado ${a || 'un circuito de la escuela de vuelo'}`],
  licencia: ['📜', (n, a) => `<b>${n}</b> se ha sacado la licencia de ${a}`],
  atropello: ['🚑', (n) => `A <b>${n}</b> le ha atropellado un coche`],
  rescate: ['🚁', (n) => `<b>${n}</b> ha llamado al 112 y le rescata el helicóptero`],
  premio: ['🏅', (n, a) => `<b>${n}</b> ${a}`],
  // (3.3.64) «pueblo|focos a la vez|segundos»
  incendio: ['🚒', (n, a) => { const [v, pk, t] = a.split('|'); return `<b>${n}</b> ha apagado un incendio${v ? ' en ' + v : ''}${pk ? ` (${pk} focos a la vez${t ? `, en ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : ''})` : ''}`; }],
  // (3.3.39, Darío) por dónde se mueve y qué le pasa
  entra: ['👋', (n, a) => `<b>${n}</b> ha empezado a jugar${a ? ' en ' + a : ''}`],
  llega: ['📍', (n, a) => { const [v, m] = a.split('|'); return `<b>${n}</b> ha llegado a ${v}${m ? ' ' + m : ''}`; }],
  choque: ['💢', (n, a) => `<b>${n}</b> ha tenido un accidente${a ? ' con ' + a : ''}`],
  desmayo: ['😵', (n) => `<b>${n}</b> se ha desmayado (sin comer ni dormir) y ha acabado en el médico`],
  detenido: ['🚓', (n, a) => `La Guardia Civil ha detenido a <b>${n}</b>${a ? ': ' + a + ' € de multa' : ''}`],
  escapa: ['💨', (n) => `<b>${n}</b> ha despistado a la Guardia Civil`],
  trabajo: ['💼', (n, a) => `<b>${n}</b> ha terminado un trabajo: ${a}`],
  tren: ['🚆', (n, a) => `<b>${n}</b> ha cogido el tren${a ? ' hacia ' + a : ''}`],
  taxi: ['🚕', (n, a) => `<b>${n}</b> ha ido en taxi${a ? ' a ' + a : ''}`],
  vuelo: ['🛫', (n, a) => `<b>${n}</b> ha despegado en ${a || 'avioneta'}`],
  compra: ['🛒', (n, a) => `<b>${n}</b> ha comprado: ${a}`],
};
// lo que pasa a menudo solo va al registro, no sale en la pantalla de los demás
const QUIET = new Set(['llega', 'entra', 'taxi', 'tren', 'compra', 'trabajo']);
export const actText = (e) => { const t = TXT[e.k]; return t ? `${t[0]} ${t[1](esc(e.n), esc(e.a || ''))}` : ''; };
// dónde estaba (debajo, en pequeño), si no lo dice ya la frase
const actWhereTxt = (e) => e.w && e.k !== 'llega' && e.k !== 'entra' && !(e.a || '').includes(e.w) ? `<small class="w">📍 ${esc(e.w)}</small>` : '';

export class Actividad {
  constructor({ online, ranking, sound }) {
    Object.assign(this, { online, ranking, sound });
    this.url = online.url ? online.url.replace(/presencia\.php$/, 'actividad.php') : null;
    this.list = []; this.seq = 0; this.first = true; this.t = 3; this.busy = false; this.fails = 0; this.shown = [];
    this.el = document.createElement('div'); this.el.id = 'actfeed'; document.body.appendChild(this.el);
  }
  get on() { return !!this.url && !!this.ranking.cred; } // (3.3.39) también sin nombre (antes no se apuntaba nada)
  update(dt) {
    if (!this.on) { if (!this.url) pend.length = 0; return; }
    const now = performance.now() / 1000;
    const every = this.fails > 3 ? 40 : this.online.count ? 8 : 20;
    if ((now >= this.t || (pend.length && now >= this.t - every + 1.5)) && !this.busy) { this.t = now + every; this.#sync(); }
    // los avisos en pantalla: como mucho 2 a la vez, 7 s cada uno
    if (this.shown.length < 2 && this.q?.length) { const e = this.q.shift(); this.#show(e); }
  }
  async #sync(all = false) {
    this.busy = true;
    const ev = pend.slice(0, 5);
    try {
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 12000); // (3.3.44) que una petición colgada no deje el registro parado para siempre
      const r = await fetch(this.url, { signal: ctl.signal, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: this.ranking.cred?.id, key: this.ranking.cred?.key, after: this.seq, ev, ...(all ? { all: 1 } : {}) }) });
      clearTimeout(to);
      if (r.status === 403) { this.err = 'el servidor no reconoce tu conexión (403)'; this.t = performance.now() / 1000 + 5; this.busy = false; this.redraw?.(); return; } // aún sin presencia: se queda en la cola
      if (!r.ok) throw new Error('error ' + r.status);
      const txt = await r.text(); let j; try { j = JSON.parse(txt); } catch (_) { throw new Error('respuesta rara del servidor: ' + txt.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)); }
      this.fails = 0; this.err = null; this.okAt = Date.now(); pend.splice(0, ev.length);
      this.#take(j);
    } catch (e) { this.fails++; this.err = String(e?.message || e) || 'sin conexión'; if (this.fails > 6) pend.length = 0; window.__crashEv?.('actividad: ' + this.err); }
    this.redraw?.();
    this.busy = false;
  }
  #take({ e = [], s = 0 }) {
    const me = this.ranking.cred?.id;
    for (const x of e) {
      if (this.list.some(y => y.i === x.i)) continue;
      this.list.push({ ...x, at: Date.now() / 1000 - x.age });
      // en pantalla solo lo de los demás que acaba de pasar (lo de antes de entrar queda en el registro)
      if (!this.first && x.p !== me && x.age < 90 && TXT[x.k] && !QUIET.has(x.k)) (this.q ||= []).push(x);
    }
    this.list.sort((a, b) => a.i - b.i); if (this.list.length > 300) this.list = this.list.slice(-300);
    if (this.q?.length > 4) this.q = this.q.slice(-4);
    this.seq = s; this.first = false;
  }
  #show(x) {
    const d = document.createElement('div'); d.innerHTML = actText(x); this.el.appendChild(d); this.shown.push(d);
    this.sound?.('chat');
    setTimeout(() => d.classList.add('old'), 6500);
    setTimeout(() => { d.remove(); this.shown = this.shown.filter(y => y !== d); }, 7600);
  }
  show() {
    document.getElementById('rankbox')?.remove(); this.t = performance.now() / 1000 + 8;
    if (this.on && !this.busy) this.#sync(true); // al abrir, todo lo de los últimos días (no solo lo de desde que entraste)
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox';
    const draw = () => { box.innerHTML = `<div class="rk"><div class="rkh"><b>📣 Lo último en la comarca</b><button data-r="x">✕</button></div><p><small>Lo que han hecho los jugadores en los últimos días: compras, carreras, accidentes, pueblos por los que han pasado… Lo más llamativo de los demás también sale arriba en la pantalla mientras juegas.</small></p>${this.html()}</div>`;
      box.querySelector('[data-r=x]').addEventListener('click', () => { clearInterval(iv); box.remove(); }); };
    this.redraw = () => { if (box.isConnected && !box.querySelector('.actlog:hover')) draw(); };
    draw(); const iv = setInterval(() => { if (!box.isConnected) clearInterval(iv); else if (!box.querySelector('.actlog:hover')) draw(); }, 4000);
    document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  }
  // registro para la pausa: lo último que ha pasado, lo más nuevo arriba
  html() {
    if (!this.url) return '<p>Lo que hacen los demás jugadores se ve jugando en valdesantamaria.com, en GitHub o en la app.</p>';
    // (3.3.44) cómo va la conexión con el servidor, para saber qué pasa si no sale nada
    const st = this.err ? `<p class="actst bad">⚠️ No se puede leer el registro: ${esc(this.err)}. Se vuelve a intentar solo cada pocos segundos.</p>`
      : !this.okAt ? '<p class="actst">⏳ Cargando lo último…</p>'
      : `<p class="actst">🟢 Al día · ${this.list.length} cosa${this.list.length === 1 ? '' : 's'} en el registro</p>`;
    if (!this.list.length) return st + (this.okAt && !this.err ? '<p>Todavía no ha pasado nada… ¡sé el primero en dar que hablar!</p>' : '');
    // (3.3.39, Darío) el texto a la izquierda y la hora (la de aquí, en punto) a la derecha, por días
    const now = Date.now() / 1000, me = this.ranking.cred?.id;
    const ago = (s) => s < 90 ? 'ahora' : s < 3600 ? `hace ${Math.round(s / 60)} min` : s < 86400 ? `hace ${Math.round(s / 3600)} h` : '';
    const two = (v) => String(v).padStart(2, '0'), day0 = new Date(); day0.setHours(0, 0, 0, 0);
    const dayName = (d) => { const k = Math.round((day0 - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
      return k === 0 ? 'Hoy' : k === 1 ? 'Ayer' : d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase()); };
    let last = '', out = '';
    for (const x of this.list.slice().reverse()) {
      const d = new Date(x.at * 1000), dn = dayName(d), a = ago(now - x.at);
      if (dn !== last) { out += `<li class="day">${dn}</li>`; last = dn; }
      out += `<li${x.p === me ? ' class="me"' : ''}><span>${actText(x)}${actWhereTxt(x)}</span><time>${two(d.getHours())}:${two(d.getMinutes())}${a ? `<small>${a}</small>` : ''}</time></li>`;
    }
    return st + '<ul class="actlog">' + out + '</ul>';
  }
}
