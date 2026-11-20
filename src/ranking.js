// Nombre del jugador, estadísticas propias y ranking compartido (carreras, récords y dinero ganado).
// Las estadísticas se guardan siempre en el navegador; dentro de claude.ai además se suben a la base de
// datos del artifact (un documento por jugador en ranking/<id>) y desde ahí se lee el ranking de todos.
const KEY = 'valde.stats';
// servidor propio del ranking (ranking.php). Si el juego está en el mismo servidor se usa el de al lado;
// desde GitHub Pages o la app de Android se usa esta dirección (vacía = sin ranking compartido)
const RANK_URL = 'https://valdesantamaria.com/gta-valde/ranking.php';
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtT = (t) => t >= 60 ? `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}` : `${t.toFixed(1)} s`;
const fmtE = (n) => `${Math.round(n).toLocaleString('es-ES')} €`;

export class Ranking {
  constructor({ toast }) {
    this.toast = toast;
    let s = null; try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {}
    this.s = Object.assign({ name: '', earned: 0, races: 0, wins: 0, podiums: 0, best: {} }, s && typeof s === 'object' ? s : {});
    this.db = null; this.uid = null; this.dirty = false; this.lastPush = 0; this.canWrite = true;
    const inClaude = !!window.claude?.use, web = /^https?:$/.test(location.protocol) && !/github\.io$/.test(location.hostname) && !window.Capacitor;
    this.srv = inClaude ? null : web ? new URL('ranking.php', location.href).href : RANK_URL || null; // en un servidor propio, el de al lado
    if (this.srv) {
      let c = null; try { c = JSON.parse(localStorage.getItem('valde.rid') || 'null'); } catch (_) {}
      if (!c?.id || !c?.key) { c = { id: rid(), key: rid() + rid() }; try { localStorage.setItem('valde.rid', JSON.stringify(c)); } catch (_) {} }
      this.cred = c; this.uid = c.id; if (this.s.name) setTimeout(() => this.push(true), 3000);
    } else this.#connect();
    // al salir o cambiar de app se sube lo pendiente
    addEventListener('visibilitychange', () => { if (document.hidden && this.dirty) this.push(true); });
  }
  get name() { return this.s.name; }
  async #connect() {
    try {
      const use = window.claude?.use; if (!use) return;
      const [db, user] = await Promise.all([use('db'), use('user')]);
      if (!db || !user) return;
      const uid = await user.id(); if (!uid) return;
      this.db = db; this.uid = uid;
      if ((await user.can?.('data.write')) === false) this.canWrite = false;
      if (this.s.name) this.push(true);
    } catch (_) { this.db = null; }
  }
  #save() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch (_) {} this.dirty = true; }
  // sube mis datos (como mucho cada 20 s salvo que se fuerce)
  async push(force = false) {
    if (!(this.db || this.srv) || !this.uid || !this.canWrite || !this.s.name) return;
    const now = performance.now(); if (!force && (!this.dirty || now - this.lastPush < 20000)) return;
    this.lastPush = now; this.dirty = false;
    const { name, earned, races, wins, podiums, best } = this.s;
    if (this.srv) {
      try {
        const r = await fetch(this.srv, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...this.cred, name, earned: Math.round(earned), races, wins, podiums, best }) });
        if (r.status === 403 || r.status === 404) this.canWrite = false; else if (!r.ok) this.dirty = true;
      } catch (_) { this.dirty = true; }
      return;
    }
    try { await this.db.doc('ranking/' + this.uid).set({ name: name.slice(0, 20), earned: Math.round(earned), races, wins, podiums, best, t: Date.now() }); }
    catch (e) { if (e?.code === 'invalid_argument') this.canWrite = false; else this.dirty = true; }
  }
  update() { if (this.dirty) this.push(); }
  earn(n) { if (n > 0) { this.s.earned += n; this.#save(); } }
  // resultado de una carrera o contrarreloj terminada
  result({ name, time, place, trial }) {
    if (!trial) { this.s.races++; if (place === 1) this.s.wins++; if (place <= 3) this.s.podiums++; }
    const old = this.s.best[name]; if (!old || time < old) this.s.best[name] = Math.round(time * 10) / 10;
    this.#save(); this.push(true);
  }
  setName(n) { this.s.name = n.trim().slice(0, 20); this.#save(); this.push(true); }

  // pide el nombre al entrar si aún no lo tiene; resuelve cuando lo pone (o lo cambia)
  ask(change = false) {
    if (this.s.name && !change) return Promise.resolve(this.s.name);
    return new Promise(res => {
      const box = document.createElement('div'); box.id = 'namebox';
      box.innerHTML = `<form><b>${change ? 'Cambiar nombre' : '¿Cómo te llamas?'}</b><span>Es el nombre con el que sales en el ranking de carreras y dinero.</span>
        <input maxlength="20" autocomplete="nickname" placeholder="Tu nombre" value="${esc(this.s.name)}"><button>Jugar</button></form>`;
      document.body.appendChild(box);
      const inp = box.querySelector('input'), f = box.querySelector('form');
      for (const ev of ['keydown', 'keyup']) inp.addEventListener(ev, e => e.stopPropagation());
      setTimeout(() => inp.focus(), 50);
      f.addEventListener('submit', e => {
        e.preventDefault(); const v = inp.value.trim(); if (!v) { inp.focus(); return; }
        this.setName(v); box.remove(); res(v);
      });
    });
  }

  // ventana del ranking (desde el menú de pausa)
  async show() {
    const box = document.createElement('div'); box.id = 'rankbox';
    box.innerHTML = `<div class="rk"><div class="rkh"><b>🏆 Ranking</b><button data-r="x">✕</button></div>
      <div class="rkt"><button data-t="earned" class="on">Dinero ganado</button><button data-t="wins">Carreras ganadas</button><button data-t="best">Récords</button></div>
      <select hidden></select><div class="rkl">Cargando…</div>
      <div class="rkf"><span>Juegas como <b>${esc(this.s.name || '—')}</b></span><button data-r="name">Cambiar nombre</button></div></div>`;
    document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    const list = box.querySelector('.rkl'), sel = box.querySelector('select');
    let rows = null, tab = 'earned', note = '';
    const me = { id: this.uid || 'yo', name: this.s.name || 'Tú', earned: this.s.earned, wins: this.s.wins, races: this.s.races, best: this.s.best };
    if (this.srv) {
      try {
        const r = await fetch(this.srv, { cache: 'no-store' }); if (!r.ok) throw 0;
        rows = ((await r.json()).players || []).filter(r => r && r.name);
        if (!rows.some(r => r.id === me.id)) rows.push(me); else rows = rows.map(r => r.id === me.id ? me : r);
      } catch (_) { rows = null; }
    } else if (this.db) {
      try {
        const snap = await this.db.collection('ranking').limit(300).get();
        rows = snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(r => r && r.name);
        if (!rows.some(r => r.id === me.id)) rows.push(me); else rows = rows.map(r => r.id === me.id ? me : r);
        if (!this.canWrite) note = 'Puedes ver el ranking, pero con tu acceso a esta página tus resultados no se suben.';
      } catch (_) { rows = null; }
    }
    if (!rows) { rows = [me]; note = this.srv ? 'No se ha podido conectar con el ranking. Aquí ves tus propios datos.' : 'Esta versión no tiene ranking compartido. Aquí ves tus propios datos.'; }
    const circuits = [...new Set(rows.flatMap(r => Object.keys(r.best || {})))].sort((a, b) => a.localeCompare(b, 'es'));
    sel.innerHTML = circuits.map(c => `<option>${esc(c)}</option>`).join('');
    const draw = () => {
      sel.hidden = tab !== 'best';
      let rs, val;
      if (tab === 'best') {
        const c = sel.value; if (!c) { list.innerHTML = `<p>Aún no hay récords. Termina una carrera o una contrarreloj.</p>${note ? `<p class="n">${note}</p>` : ''}`; return; }
        rs = rows.filter(r => r.best?.[c]).sort((a, b) => a.best[c] - b.best[c]); val = r => fmtT(r.best[c]);
      } else if (tab === 'wins') { rs = [...rows].sort((a, b) => b.wins - a.wins || (b.podiums || 0) - (a.podiums || 0)); val = r => r.races ? `${r.wins} de ${r.races}` : "sin carreras"; }
      else { rs = [...rows].sort((a, b) => b.earned - a.earned); val = r => fmtE(r.earned); }
      list.innerHTML = (rs.length ? `<ol>${rs.slice(0, 50).map((r, i) => `<li class="${r.id === me.id ? 'me' : ''}"><i>${i + 1}</i><span>${esc(r.name)}</span><em>${val(r)}</em></li>`).join('')}</ol>` : '<p>Todavía no hay nadie en esta lista.</p>') + (note ? `<p class="n">${note}</p>` : '');
    };
    draw();
    sel.addEventListener('change', draw);
    for (const b of box.querySelectorAll('[data-t]')) b.addEventListener('click', () => { tab = b.dataset.t; box.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x === b)); draw(); });
    box.querySelector('[data-r=x]').addEventListener('click', () => box.remove());
    box.querySelector('[data-r=name]').addEventListener('click', async () => { box.remove(); await this.ask(true); this.toast?.('Nombre cambiado', this.s.name); });
  }
}
