// (3.2.58, Darío) Actividad: lo que hacen los demás jugadores sale en pantalla («📣 Pepito ha comprado el Bar La Plaza»,
// «🏺 Pachi ha encontrado un botijo en Otero»…) y queda un registro en la pausa («📣 Lo último en la comarca»).
// Cualquier parte del juego llama a act(tipo, dato); aquí se juntan y se mandan a actividad.php (junto al chat y la
// presencia: solo funciona conectado y el nombre lo pone el servidor). En claude.ai no hay servidor y no hace nada.
const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pend = [];
// apuntar un logro del jugador (se manda en la próxima vuelta)
export function act(k, a = '') { if (pend.length < 12) pend.push([k, String(a ?? '').slice(0, 48)]); }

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
};
export const actText = (e) => { const t = TXT[e.k]; return t ? `${t[0]} ${t[1](esc(e.n), esc(e.a || ''))}` : ''; };

export class Actividad {
  constructor({ online, ranking, sound }) {
    Object.assign(this, { online, ranking, sound });
    this.url = online.url ? online.url.replace(/presencia\.php$/, 'actividad.php') : null;
    this.list = []; this.seq = 0; this.first = true; this.t = 3; this.busy = false; this.fails = 0; this.shown = [];
    this.el = document.createElement('div'); this.el.id = 'actfeed'; document.body.appendChild(this.el);
  }
  get on() { return !!this.url && this.online.on; }
  update(dt) {
    if (!this.on) { if (!this.url) pend.length = 0; return; }
    const now = performance.now() / 1000;
    const every = this.fails > 3 ? 40 : this.online.count ? 8 : 20;
    if ((now >= this.t || (pend.length && now >= this.t - every + 1.5)) && !this.busy) { this.t = now + every; this.#sync(); }
    // los avisos en pantalla: como mucho 2 a la vez, 7 s cada uno
    if (this.shown.length < 2 && this.q?.length) { const e = this.q.shift(); this.#show(e); }
  }
  async #sync() {
    this.busy = true;
    const ev = pend.slice(0, 5);
    try {
      const r = await fetch(this.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...this.ranking.cred, after: this.seq, ev }) });
      if (r.status === 403) { this.t = performance.now() / 1000 + 5; this.busy = false; return; } // aún sin presencia: se queda en la cola
      if (!r.ok) throw new Error(r.status);
      const j = await r.json(); this.fails = 0; pend.splice(0, ev.length);
      this.#take(j);
    } catch (_) { this.fails++; if (this.fails > 6) pend.length = 0; }
    this.busy = false;
  }
  #take({ e = [], s = 0 }) {
    const me = this.ranking.cred?.id;
    for (const x of e) {
      if (this.list.some(y => y.i === x.i)) continue;
      this.list.push({ ...x, at: Date.now() / 1000 - x.age });
      // en pantalla solo lo de los demás que acaba de pasar (lo de antes de entrar queda en el registro)
      if (!this.first && x.p !== me && x.age < 90 && TXT[x.k]) (this.q ||= []).push(x);
    }
    this.list.sort((a, b) => a.i - b.i); if (this.list.length > 60) this.list = this.list.slice(-60);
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
    document.getElementById('rankbox')?.remove(); this.t = 0;
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'albumbox shopbox';
    const draw = () => { box.innerHTML = `<div class="rk"><div class="rkh"><b>📣 Lo último en la comarca</b><button data-r="x">✕</button></div><p><small>Lo que han hecho los jugadores en los últimos días. Lo nuevo de los demás también sale arriba en la pantalla mientras juegas.</small></p>${this.html()}</div>`;
      box.querySelector('[data-r=x]').addEventListener('click', () => { clearInterval(iv); box.remove(); }); };
    draw(); const iv = setInterval(() => { if (!box.isConnected) clearInterval(iv); else if (!box.querySelector('.actlog:hover')) draw(); }, 4000);
    document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  }
  // registro para la pausa: lo último que ha pasado, lo más nuevo arriba
  html() {
    if (!this.url) return '<p>Lo que hacen los demás jugadores se ve jugando en valdesantamaria.com, en GitHub o en la app.</p>';
    if (!this.list.length) return '<p>Todavía no ha pasado nada… ¡sé el primero en dar que hablar!</p>';
    const now = Date.now() / 1000, ago = (s) => s < 90 ? 'ahora' : s < 3600 ? `hace ${Math.round(s / 60)} min` : s < 86400 ? `hace ${Math.round(s / 3600)} h` : `hace ${Math.round(s / 86400)} d`;
    return '<ul class="actlog">' + this.list.slice().reverse().map(x => `<li>${actText(x)} <small>${ago(now - x.at)}</small></li>`).join('') + '</ul>';
  }
}
