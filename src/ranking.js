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
// lo que forma la partida de un jugador con cuenta: se guarda también en el servidor para seguir en otro dispositivo
const PARTIDA = ['valde.save.v1', 'valde.album', 'valde.gear', 'valde.best', 'valde.flybest'];
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (_) {} } };
const readCred = () => { try { return JSON.parse(ls.get('valde.rid') || 'null'); } catch (_) { return null; } };
// dirección del ranking.php que toca (null = sin servidor: dentro de claude.ai se usa la base de datos del artifact)
function serverUrl() {
  if (window.claude?.use) return null;
  const web = /^https?:$/.test(location.protocol) && !/github\.io$/.test(location.hostname) && !window.Capacitor;
  return web ? new URL('ranking.php', location.href).href : RANK_URL || null; // en un servidor propio, el de al lado
}
const partidaNow = () => { const d = {}; for (const k of PARTIDA) { const v = ls.get(k); if (v != null) d[k] = v; } return d; };
const applyPartida = (d) => { for (const k of PARTIDA) ls.set(k, d && typeof d[k] === 'string' ? d[k] : null); };
const post = async (url, body, opts = {}) => {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), ...opts });
  let j = null; try { j = await r.json(); } catch (_) {}
  return { ok: r.ok, status: r.status, j: j || {} };
};
const fmtE = (n) => `${Math.round(n).toLocaleString('es-ES')} €`;

// junta dos estadísticas: los contadores se quedan con el mayor y cada circuito con el mejor tiempo
function mergeStats(a, b, keepName = false) {
  const m = { ...a, best: { ...(a.best || {}) } };
  for (const f of ['earned', 'races', 'wins', 'podiums']) m[f] = Math.max(+a[f] || 0, +b[f] || 0);
  for (const [c, t] of Object.entries(b.best || {})) if (!(m.best[c] <= t)) m.best[c] = t;
  if (!keepName && b.name) m.name = b.name; if (!m.name) m.name = b.name || '';
  return m;
}
export class Ranking {
  // al arrancar (antes de leer la partida): una cuenta recoge la partida si se ha jugado después en otro dispositivo
  static async pull() {
    const url = serverUrl(), c = readCred(); if (!url || !c?.cuenta) return;
    try {
      const ctl = new AbortController(); setTimeout(() => ctl.abort(), 6000);
      const { ok, j } = await post(url, { op: 'get', id: c.id, key: c.key }, { signal: ctl.signal }); if (!ok) return;
      if (j.partida && j.pt > (c.pt || 0)) { applyPartida(j.partida); c.pt = j.pt; ls.set('valde.rid', JSON.stringify(c)); }
      if (j.me) { let s = null; try { s = JSON.parse(ls.get(KEY) || 'null'); } catch (_) {} ls.set(KEY, JSON.stringify(mergeStats(s || {}, j.me))); }
    } catch (_) {}
  }
  constructor({ toast }) {
    this.toast = toast;
    let s = null; try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {}
    this.s = Object.assign({ name: '', earned: 0, races: 0, wins: 0, podiums: 0, best: {} }, s && typeof s === 'object' ? s : {});
    this.db = null; this.uid = null; this.dirty = false; this.lastPush = 0; this.canWrite = true; this.frozen = false;
    this.srv = serverUrl(); this.lastPartida = 0; this.sentPartida = null;
    if (this.srv) {
      let c = readCred();
      if (!c?.id || !c?.key) { c = { id: rid(), key: rid() + rid() }; ls.set('valde.rid', JSON.stringify(c)); }
      this.cred = c; this.uid = c.id; if (this.s.name) setTimeout(() => this.push(true), 3000);
    } else this.#connect();
    // al salir o cambiar de app se sube lo pendiente (la partida la sube main.js justo después de guardarla)
    addEventListener('visibilitychange', () => { if (document.hidden && this.dirty) this.push(true); });
  }
  get name() { return this.s.name; }
  get cuenta() { return !!this.cred?.cuenta; }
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
  #save() { if (this.frozen) return; try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch (_) {} this.dirty = true; }
  #cred(c) { this.cred = c; this.uid = c.id; ls.set('valde.rid', JSON.stringify(c)); }
  // sube mis datos (como mucho cada 20 s salvo que se fuerce). Con cuenta, también la partida (cada minuto o al salir)
  async push(force = false, partida = false) {
    if (this.frozen || !(this.db || this.srv) || !this.uid || !this.canWrite || !this.s.name) return;
    const now = performance.now();
    const wantP = this.srv && this.cuenta && (partida || now - this.lastPartida > 60000);
    if (!force && !wantP && (!this.dirty || now - this.lastPush < 20000)) return;
    this.lastPush = now; this.dirty = false;
    const { name, earned, races, wins, podiums, best } = this.s;
    if (this.srv) {
      const body = { id: this.cred.id, key: this.cred.key, name, earned: Math.round(earned), races, wins, podiums, best };
      let pj = null;
      if (wantP) { this.lastPartida = now; const d = partidaNow(); pj = JSON.stringify(d); if (pj !== this.sentPartida) body.partida = d; else pj = null; }
      try {
        const str = JSON.stringify(body);
        const { ok, status, j } = await post(this.srv, body, { keepalive: str.length < 60000 });
        if (status === 403) this.canWrite = false;
        else if (!ok) this.dirty = true;
        else {
          if (pj && j.pt) { this.sentPartida = pj; this.#cred({ ...this.cred, pt: j.pt }); }
          // el servidor nunca baja los puntos: si allí hay más (de antes o de otro dispositivo), se recuperan aquí
          if (j.me) { const m = mergeStats(this.s, j.me); if (JSON.stringify(m) !== JSON.stringify(this.s)) { this.s = m; try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (_) {} } }
        }
      } catch (_) { this.dirty = true; }
      return;
    }
    try { await this.db.doc('ranking/' + this.uid).set({ name: name.slice(0, 20), earned: Math.round(earned), races, wins, podiums, best, t: Date.now() }); }
    catch (e) { if (e?.code === 'invalid_argument') this.canWrite = false; else this.dirty = true; }
  }
  update() { if (this.dirty || this.cuenta) this.push(); }
  earn(n) { if (n > 0) { this.s.earned += n; this.#save(); } }
  // resultado de una carrera o contrarreloj terminada
  result({ name, time, place, trial }) {
    if (!trial) { this.s.races++; if (place === 1) this.s.wins++; if (place <= 3) this.s.podiums++; }
    const old = this.s.best[name]; if (!old || time < old) this.s.best[name] = Math.round(time * 10) / 10;
    this.#save(); this.push(true);
  }
  setName(n) { this.s.name = n.trim().slice(0, 20); this.#save(); this.push(true); }

  // cuenta: poner un PIN al jugador de este dispositivo
  async setPin(pin) {
    if (!this.srv) return 'Esta versión no tiene ranking compartido';
    await this.push(true);
    try {
      const { ok, j } = await post(this.srv, { op: 'pin', id: this.cred.id, key: this.cred.key, pin });
      if (!ok) return j.error || 'No se ha podido crear la cuenta';
      this.#cred({ ...this.cred, cuenta: true }); this.push(true, true); return null;
    } catch (_) { return 'No hay conexión con el servidor'; }
  }
  // cuenta: entrar desde este dispositivo. Recupera puntos y partida y vuelve a cargar el juego
  async login(name, pin) {
    if (!this.srv) return 'Esta versión no tiene ranking compartido';
    try {
      const { ok, j } = await post(this.srv, { op: 'login', name, pin, from: this.cuenta ? null : { id: this.cred.id, key: this.cred.key } });
      if (!ok) return j.error || 'No se ha podido entrar';
      this.frozen = true; window.__valdeFrozen = true; // que nada vuelva a guardar la partida vieja al recargar
      const me = j.me || {}, s = { name: me.name, earned: me.earned || 0, races: me.races || 0, wins: me.wins || 0, podiums: me.podiums || 0, best: me.best || {} };
      ls.set(KEY, JSON.stringify(this.cuenta ? s : mergeStats(this.s, s)));
      if (j.partida) applyPartida(j.partida);
      ls.set('valde.rid', JSON.stringify({ id: j.id, key: j.key, cuenta: true, pt: j.pt || 0 }));
      setTimeout(() => location.reload(), 900); return null;
    } catch (_) { return 'No hay conexión con el servidor'; }
  }

  // caja de cuenta: crear PIN o entrar con nombre y PIN
  account(mode = this.cuenta ? 'login' : 'pin') {
    return new Promise(res => {
      document.getElementById('namebox')?.remove();
      const box = document.createElement('div'); box.id = 'namebox';
      const draw = () => {
        const pinMode = mode === 'pin';
        box.innerHTML = `<form><b>${pinMode ? '🔒 Protege tus puntos' : '🔑 Entrar con tu cuenta'}</b>
          <span>${pinMode ? `Ponle un PIN a <b class="nm">${esc(this.s.name)}</b>. Así no pierdes el dinero, las carreras ni la partida aunque se borre el navegador, y puedes seguir en otro móvil u ordenador entrando con tu nombre y tu PIN.`
            : 'Pon el nombre y el PIN de tu cuenta. Este dispositivo seguirá la partida de la cuenta, y lo que hayas ganado aquí se suma a ella.'}</span>
          ${pinMode ? '' : `<input name="n" maxlength="20" autocomplete="username" placeholder="Tu nombre" value="${esc(this.s.name)}">`}
          <input name="p" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="8" autocomplete="${pinMode ? 'new-password' : 'current-password'}" placeholder="PIN (4 a 8 cifras)">
          <em class="err"></em>
          <button>${pinMode ? 'Crear cuenta' : 'Entrar'}</button>
          <div class="nbl"><a href="#" data-m="${pinMode ? 'login' : 'pin'}">${pinMode ? 'Ya tengo cuenta: entrar' : (this.cuenta ? '' : 'No tengo cuenta: crear PIN')}</a><a href="#" data-m="x">Ahora no</a></div></form>`;
        const f = box.querySelector('form'), err = box.querySelector('.err'), inputs = box.querySelectorAll('input');
        for (const i of inputs) for (const ev of ['keydown', 'keyup']) i.addEventListener(ev, e => e.stopPropagation());
        setTimeout(() => inputs[inputs.length - 1].focus(), 50);
        box.querySelector('[data-m=x]').addEventListener('click', e => { e.preventDefault(); box.remove(); res(false); });
        const sw = box.querySelector('[data-m=login],[data-m=pin]');
        if (sw?.textContent) sw.addEventListener('click', e => { e.preventDefault(); if (sw.dataset.m === 'pin' && !this.s.name) { box.remove(); res(false); return; } mode = sw.dataset.m; draw(); }); else sw?.remove();
        f.addEventListener('submit', async e => {
          e.preventDefault(); const pin = f.p.value.trim(), n = f.n?.value.trim();
          if (!/^\d{4,8}$/.test(pin)) { err.textContent = 'El PIN tiene que tener de 4 a 8 cifras'; return; }
          if (!pinMode && !n) { err.textContent = 'Pon tu nombre'; return; }
          const btn = f.querySelector('button'); btn.disabled = true; err.textContent = '';
          const e2 = pinMode ? await this.setPin(pin) : await this.login(n, pin);
          btn.disabled = false;
          if (e2) { err.textContent = e2; return; }
          if (pinMode) { box.remove(); this.toast?.('🔒 Cuenta creada', `Entra con «${this.s.name}» y tu PIN en otro dispositivo`); res(true); }
          else { f.innerHTML = `<b>✅ Dentro</b><span>Cargando tu partida…</span>`; res(true); }
        });
      };
      draw(); document.body.appendChild(box);
    });
  }

  // pide el nombre al entrar si aún no lo tiene; resuelve cuando lo pone (o lo cambia)
  ask(change = false) {
    if (this.s.name && !change) {
      // a quien ya juega sin cuenta se le ofrece una vez crear el PIN
      if (this.srv && !this.cuenta && !ls.get('valde.pinask')) { ls.set('valde.pinask', '1'); return this.account('pin').then(() => this.s.name); }
      return Promise.resolve(this.s.name);
    }
    return new Promise(res => {
      const box = document.createElement('div'); box.id = 'namebox';
      box.innerHTML = `<form><b>${change ? 'Cambiar nombre' : '¿Cómo te llamas?'}</b><span>Es el nombre con el que sales en el ranking de carreras y dinero.</span>
        <input maxlength="20" autocomplete="nickname" placeholder="Tu nombre" value="${esc(this.s.name)}"><button>Jugar</button>
        ${this.srv && !change && !this.cuenta ? '<div class="nbl"><a href="#" data-m="login">Ya tengo cuenta: entrar con mi PIN</a></div>' : ''}</form>`;
      document.body.appendChild(box);
      const inp = box.querySelector('input'), f = box.querySelector('form');
      for (const ev of ['keydown', 'keyup']) inp.addEventListener(ev, e => e.stopPropagation());
      setTimeout(() => inp.focus(), 50);
      box.querySelector('[data-m=login]')?.addEventListener('click', e => { e.preventDefault(); box.remove(); this.account('login').then(ok => { if (!ok) this.ask(change).then(res); }); });
      f.addEventListener('submit', e => {
        e.preventDefault(); const v = inp.value.trim(); if (!v) { inp.focus(); return; }
        this.setName(v); box.remove();
        if (!change && this.srv && !this.cuenta) { ls.set('valde.pinask', '1'); this.account('pin').then(() => res(v)); } else res(v);
      });
    });
  }

  // ventana del ranking (desde el menú de pausa)
  async show() {
    const box = document.createElement('div'); box.id = 'rankbox';
    box.innerHTML = `<div class="rk"><div class="rkh"><b>🏆 Ranking</b><button data-r="x">✕</button></div>
      <div class="rkt"><button data-t="earned" class="on">Dinero ganado</button><button data-t="wins">Carreras ganadas</button><button data-t="best">Récords</button></div>
      <select hidden></select><div class="rkl">Cargando…</div>
      <div class="rkf"><span>Juegas como <b>${esc(this.s.name || '—')}</b>${this.cuenta ? ' 🔒' : ''}</span><button data-r="name">Cambiar nombre</button></div>
      ${this.srv ? `<div class="rkf rka"><span>${this.cuenta ? 'Tu cuenta tiene PIN: tus puntos y tu partida están guardados en el servidor.' : 'Sin PIN, tus puntos solo están en este navegador.'}</span>
        <button data-r="acc">${this.cuenta ? '🔑 Entrar con otra cuenta' : '🔒 Crear PIN'}</button>${this.cuenta ? '' : '<button data-r="login">🔑 Entrar</button>'}</div>` : ''}</div>`;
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
    box.querySelector('[data-r=acc]')?.addEventListener('click', () => { box.remove(); this.account(); });
    box.querySelector('[data-r=login]')?.addEventListener('click', () => { box.remove(); this.account('login'); });
  }
}
