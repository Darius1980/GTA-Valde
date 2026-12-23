// Nombre del jugador, estadísticas propias y ranking compartido (carreras, récords y dinero ganado).
// Las estadísticas se guardan siempre en el navegador; dentro de claude.ai además se suben a la base de
// datos del artifact (un documento por jugador en ranking/<id>) y desde ahí se lee el ranking de todos.
import { SID, kick } from './sesion.js';
const KEY = 'valde.stats';
// servidor propio del ranking (ranking.php). Si el juego está en el mismo servidor se usa el de al lado;
// desde GitHub Pages o la app de Android se usa esta dirección (vacía = sin ranking compartido)
const RANK_URL = 'https://valdesantamaria.com/gta-valde/ranking.php';
const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmtT = (t) => t >= 60 ? `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}` : `${t.toFixed(1)} s`;
// lo que forma la partida de un jugador con cuenta: se guarda también en el servidor para seguir en otro dispositivo
const PARTIDA = ['valde.save.v1', 'valde.album', 'valde.gear', 'valde.best', 'valde.flybest', 'valde.caza'];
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
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`;
// (3.3.64) ranking de bomberos. fuego = { n apagados, p perdidos, l litros soltados, fires: los incendios que más
// cuentan (los más virulentos y los más rápidos), cada uno { w pueblo, t segundos, pk focos a la vez, f focos en total,
// l litros, h helibalde, m monte, d cuándo } }. Se guardan pocos por jugador: los que pueden salir en las listas
const FIRES = 8;
export function keepFires(list) {
  const seen = new Set(), all = [];
  for (const f of list || []) { if (!f || typeof f !== 'object' || !(f.d > 0) || seen.has(f.d)) continue; seen.add(f.d); all.push(f); }
  const vir = [...all].sort((a, b) => b.pk - a.pk || b.f - a.f).slice(0, FIRES / 2), fast = [...all].sort((a, b) => a.t - b.t).slice(0, FIRES / 2);
  return [...new Set([...vir, ...fast])].sort((a, b) => b.d - a.d);
}
const mergeFuego = (a = {}, b = {}) => ({ n: Math.max(+a.n || 0, +b.n || 0), p: Math.max(+a.p || 0, +b.p || 0), l: Math.max(+a.l || 0, +b.l || 0), fires: keepFires([...(a.fires || []), ...(b.fires || [])]) });
const fireTxt = (f) => `${f.pk} focos a la vez · ${f.f} en total · ${mmss(f.t)}`;

// junta dos estadísticas: los contadores se quedan con el mayor y cada circuito con el mejor tiempo
function mergeStats(a, b, keepName = false) {
  const m = { ...a, best: { ...(a.best || {}) } };
  for (const f of ['earned', 'races', 'wins', 'podiums']) m[f] = Math.max(+a[f] || 0, +b[f] || 0);
  for (const [c, t] of Object.entries(b.best || {})) if (!(m.best[c] <= t)) m.best[c] = t;
  if (a.fuego || b.fuego) m.fuego = mergeFuego(a.fuego, b.fuego);
  if (!keepName && b.name) m.name = b.name; if (!m.name) m.name = b.name || '';
  return m;
}
export class Ranking {
  // al arrancar (antes de leer la partida): una cuenta recoge la partida si se ha jugado después en otro dispositivo
  static async pull() {
    const url = serverUrl(), c = readCred(); if (!url || !c?.cuenta) return;
    try {
      const ctl = new AbortController(); setTimeout(() => ctl.abort(), 6000);
      // (3.2.40) con sid: este dispositivo se queda la cuenta y el que la tuviera abierta deja de guardar
      const { ok, j } = await post(url, { op: 'get', id: c.id, key: c.key, sid: SID }, { signal: ctl.signal }); if (!ok) return;
      Ranking.claimed = true;
      if (j.partida && j.pt > (c.pt || 0)) { applyPartida(j.partida); c.pt = j.pt; ls.set('valde.rid', JSON.stringify(c)); }
      if (j.me) { let s = null; try { s = JSON.parse(ls.get(KEY) || 'null'); } catch (_) {} ls.set(KEY, JSON.stringify(mergeStats(s || {}, j.me))); }
    } catch (_) {}
  }
  constructor({ toast }) {
    this.toast = toast;
    let s = null; try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {}
    this.s = Object.assign({ name: '', earned: 0, races: 0, wins: 0, podiums: 0, best: {} }, s && typeof s === 'object' ? s : {});
    // (3.3.64) los incendios apagados antes de haber ranking de bomberos (solo se contaban en este navegador)
    if (!this.s.fuego) { const n = +ls.get('valde.incendios') || 0; this.s.fuego = { n, p: 0, l: 0, fires: [] }; if (n) this.dirty = true; }
    this.db = null; this.uid = null; this.dirty = !!this.dirty; this.lastPush = 0; this.canWrite = true; this.frozen = false;
    this.srv = serverUrl(); this.lastPartida = 0; this.sentPartida = null;
    if (this.srv) {
      let c = readCred();
      if (!c?.id || !c?.key) { c = { id: rid(), key: rid() + rid() }; ls.set('valde.rid', JSON.stringify(c)); }
      this.cred = c; this.uid = c.id;
      const now = ls.get('valde.pushnow'); ls.set('valde.pushnow', null);
      if (this.s.name) setTimeout(() => this.push(true, !!now), now ? 8000 : 3000);
    } else this.#connect();
    // al salir o cambiar de app se sube lo pendiente (la partida la sube main.js justo después de guardarla)
    addEventListener('visibilitychange', () => { if (document.hidden && this.dirty) this.push(true); });
  }
  get name() { return this.s.name; }
  get cuenta() { return !!this.cred?.cuenta; }
  // para sesion.js: a quién preguntar si la cuenta sigue abierta aquí
  get session() { return this.srv && this.cuenta && Ranking.claimed ? { url: this.srv, id: this.cred.id } : null; }
  // (3.2.40) si al arrancar no se pudo hablar con el servidor, la cuenta se coge antes de subir nada. Si allí hay una
  // partida más nueva (jugada en otro sitio), se carga esa en vez de pisarla con la de aquí
  #claim() {
    return this.claimP ||= (async () => {
      try {
        const { ok, j } = await post(this.srv, { op: 'get', id: this.cred.id, key: this.cred.key, sid: SID }); if (!ok) return;
        Ranking.claimed = true;
        if (j.partida && j.pt > (this.cred.pt || 0)) {
          this.frozen = true; window.__valdeFrozen = true; applyPartida(j.partida); this.#cred({ ...this.cred, pt: j.pt });
          this.toast?.('🔄 Partida más nueva en tu cuenta', 'Se ha jugado en otro dispositivo: cargándola…'); setTimeout(() => location.reload(), 1500);
        }
      } catch (_) {} finally { this.claimP = null; }
    })();
  }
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
  #save() { if (this.frozen || window.__valdeFrozen) return; try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch (_) {} this.dirty = true; }
  #cred(c) { this.cred = c; this.uid = c.id; ls.set('valde.rid', JSON.stringify(c)); }
  // sube mis datos (como mucho cada 20 s salvo que se fuerce). Con cuenta, también la partida (cada minuto o al salir)
  async push(force = false, partida = false) {
    if (this.frozen || window.__valdeFrozen || !(this.db || this.srv) || !this.uid || !this.canWrite || !this.s.name) return;
    const now = performance.now();
    const wantP = this.srv && this.cuenta && (partida || now - this.lastPartida > 60000);
    if (!force && !wantP && (!this.dirty || now - this.lastPush < 20000)) return;
    if (this.srv && this.cuenta && !Ranking.claimed) { await this.#claim(); if (this.frozen || !Ranking.claimed) { this.dirty = true; return; } }
    this.lastPush = now; this.dirty = false;
    const { name, earned, races, wins, podiums, best, fuego } = this.s;
    if (this.srv) {
      const body = { id: this.cred.id, key: this.cred.key, sid: SID, name, earned: Math.round(earned), races, wins, podiums, best, fuego };
      let pj = null;
      if (wantP) { this.lastPartida = now; const d = partidaNow(); pj = JSON.stringify(d); if (pj !== this.sentPartida) body.partida = d; else pj = null; }
      try {
        const str = JSON.stringify(body);
        const { ok, status, j } = await post(this.srv, body, { keepalive: str.length < 60000 });
        if (status === 403) this.canWrite = false;
        else if (status === 409 && j.error === 'sesion') { this.frozen = true; kick('device'); }
        else if (!ok) this.dirty = true;
        else {
          if (pj && j.pt) { this.sentPartida = pj; this.#cred({ ...this.cred, pt: j.pt }); }
          // el servidor nunca baja los puntos: si allí hay más (de antes o de otro dispositivo), se recuperan aquí
          if (j.me) { const m = mergeStats(this.s, j.me); if (JSON.stringify(m) !== JSON.stringify(this.s)) { this.s = m; try { localStorage.setItem(KEY, JSON.stringify(m)); } catch (_) {} } }
        }
      } catch (_) { this.dirty = true; }
      return;
    }
    try { await this.db.doc('ranking/' + this.uid).set({ name: name.slice(0, 20), earned: Math.round(earned), races, wins, podiums, best, fuego, t: Date.now() }); }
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
  // (3.3.64) un incendio apagado (r de bombero.js) o perdido (null). Devuelve cuántos lleva apagados
  fire(r) {
    const F = this.s.fuego = mergeFuego(this.s.fuego, {});
    if (!r) { F.p++; this.#save(); return F.n; }
    F.n++; F.l += r.l || 0; const d = Math.floor(Date.now() / 1000), old = F.fires.map(f => f.d);
    F.fires = keepFires([...F.fires, { ...r, d: old.includes(d) ? d + 1 : d }]);
    // ¿es su incendio más virulento o el más rápido? (para avisarle)
    const nf = F.fires.find(f => f.d >= d), others = F.fires.filter(f => f !== nf); // con el primero apuntado no hay con qué comparar
    r.mejor = nf && others.length ? [others.every(f => f.pk < nf.pk) ? 'el más grande que has apagado' : '', others.every(f => f.t > nf.t) ? 'tu récord de rapidez' : ''].filter(Boolean) : [];
    this.#save(); this.push(true); return F.n;
  }
  setName(n) { this.s.name = n.trim().slice(0, 20); this.#save(); this.push(true); }
  // cambia el nombre comprobando en el servidor que no es el de otra cuenta. Devuelve null si va bien,
  // o { msg, taken } si no se puede (taken: es el nombre de una cuenta con PIN, que puede ser la suya)
  async rename(n) {
    n = n.trim().slice(0, 20);
    if (this.srv && this.cred) {
      try {
        const ctl = new AbortController(); setTimeout(() => ctl.abort(), 7000);
        const { ok, status, j } = await post(this.srv, { op: 'rename', id: this.cred.id, key: this.cred.key, name: n }, { signal: ctl.signal });
        if (status === 409) return { msg: j.msg || 'Ese nombre es de otra cuenta', taken: true };
        if (!ok && status !== 404 && status < 500) return { msg: j.error || 'No se ha podido cambiar el nombre' };
      } catch (_) {} // sin conexión: se cambia aquí y se sube después
    }
    this.setName(n); return null;
  }
  // salir de la cuenta en este dispositivo: la partida y los puntos quedan en el servidor; aquí se empieza de cero
  logout() {
    this.frozen = true; window.__valdeFrozen = true;
    for (const k of [KEY, 'valde.rid', 'valde.pinask', 'valde.resume', ...PARTIDA]) ls.set(k, null);
    setTimeout(() => location.reload(), 600);
  }
  // ventana «Jugador» (menú de pausa): quién eres y cómo cambiarlo
  player() {
    document.getElementById('namebox')?.remove();
    const box = document.createElement('div'); box.id = 'namebox';
    const acc = this.cuenta, srv = !!this.srv;
    box.innerHTML = `<form><b>👤 Jugador</b>
      <span>Juegas como <b class="nm">${esc(this.s.name || '—')}</b>${acc ? ' 🔒' : ''}<br>${!srv ? 'Esta versión no tiene ranking compartido.' : acc ? 'Tienes cuenta con PIN: tus puntos y tu partida están guardados en el servidor.' : 'Sin PIN: tus puntos y tu partida solo están en este navegador.'}</span>
      <button type="button" data-a="name">✏️ Cambiar nombre</button>
      ${srv ? `<button type="button" data-a="login" class="alt">🔑 ${acc ? 'Entrar con otra cuenta' : 'Entrar con mi cuenta (nombre y PIN)'}</button>` : ''}
      ${srv && !acc && this.s.name ? '<button type="button" data-a="pin" class="alt">🔒 Ponerle un PIN a este nombre</button>' : ''}
      ${acc ? '<button type="button" data-a="out" class="alt">🚪 Salir de la cuenta en este dispositivo</button>' : ''}
      <em class="err"></em>
      <div class="nbl"><span></span><a href="#" data-a="x">Cerrar</a></div></form>`;
    document.body.appendChild(box);
    const err = box.querySelector('.err');
    box.querySelector('form').addEventListener('submit', e => e.preventDefault());
    box.addEventListener('click', async e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; e.preventDefault();
      if (a === 'x') box.remove();
      else if (a === 'name') { box.remove(); const old = this.s.name; await this.ask(true); if (this.s.name !== old) this.toast?.('Nombre cambiado', this.s.name); }
      else if (a === 'login') { box.remove(); this.account('login'); }
      else if (a === 'pin') { box.remove(); this.account('pin'); }
      else if (a === 'out') {
        const b = e.target.closest('button');
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = '🚪 Pulsa otra vez para salir'; err.textContent = 'Tu partida sigue guardada en la cuenta: vuelves a ella entrando con tu nombre y PIN. Aquí empezarás como jugador nuevo.'; return; }
        box.querySelector('form').innerHTML = '<b>🚪 Has salido</b><span>Volviendo a empezar…</span>'; this.logout();
      }
    });
  }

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
      const { ok, j } = await post(this.srv, { op: 'login', name, pin, sid: SID, from: this.cuenta ? null : { id: this.cred.id, key: this.cred.key } });
      if (!ok) return j.error || 'No se ha podido entrar';
      this.frozen = true; window.__valdeFrozen = true; // que nada vuelva a guardar la partida vieja al recargar
      const me = j.me || {}, s = { name: me.name, earned: me.earned || 0, races: me.races || 0, wins: me.wins || 0, podiums: me.podiums || 0, best: me.best || {} };
      ls.set(KEY, JSON.stringify(this.cuenta ? s : mergeStats(this.s, s)));
      // (3.2.40) el dinero que se tenía aquí sin cuenta se suma al de la cuenta (antes se perdía: se cargaba solo el de la cuenta)
      let guest = 0; if (!this.cuenta) { try { guest = Math.max(0, +JSON.parse(ls.get('valde.save.v1') || 'null')?.money || 0); } catch (_) {} }
      if (j.partida) {
        applyPartida(j.partida);
        if (guest) { try { const sv = JSON.parse(ls.get('valde.save.v1') || 'null'); if (sv && typeof sv === 'object') { sv.money = (+sv.money || 0) + guest; ls.set('valde.save.v1', JSON.stringify(sv)); } else ls.set('valde.save.v1', JSON.stringify({ money: guest })); } catch (_) {} }
      }
      ls.set('valde.rid', JSON.stringify({ id: j.id, key: j.key, cuenta: true, pt: j.pt || 0 }));
      if (guest && j.partida) ls.set('valde.pushnow', '1'); // la partida con el dinero sumado sube en cuanto arranque
      setTimeout(() => location.reload(), 900); return null;
    } catch (_) { return 'No hay conexión con el servidor'; }
  }

  // caja de cuenta: crear PIN o entrar con nombre y PIN
  account(mode = this.cuenta ? 'login' : 'pin', preName = null) {
    return new Promise(res => {
      document.getElementById('namebox')?.remove();
      const box = document.createElement('div'); box.id = 'namebox';
      const draw = () => {
        const pinMode = mode === 'pin';
        box.innerHTML = `<form><b>${pinMode ? '🔒 Protege tus puntos' : '🔑 Entrar con tu cuenta'}</b>
          <span>${pinMode ? `Ponle un PIN a <b class="nm">${esc(this.s.name)}</b>. Así no pierdes el dinero, las carreras ni la partida aunque se borre el navegador, y puedes seguir en otro móvil u ordenador entrando con tu nombre y tu PIN.`
            : 'Pon el nombre y el PIN de tu cuenta. Este dispositivo seguirá la partida de la cuenta, y lo que hayas ganado aquí se suma a ella.'}</span>
          ${pinMode ? '' : `<input name="n" maxlength="20" autocomplete="username" placeholder="Tu nombre" value="${esc(preName ?? this.s.name)}">`}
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
        <input maxlength="20" autocomplete="nickname" placeholder="Tu nombre" value="${esc(this.s.name)}"><em class="err"></em><button>${change ? 'Cambiar' : 'Jugar'}</button>
        <div class="nbl">${this.srv && !this.cuenta ? '<a href="#" data-m="login">Ya tengo cuenta: entrar con mi PIN</a>' : '<span></span>'}${change ? '<a href="#" data-m="x">Cancelar</a>' : ''}</div></form>`;
      document.body.appendChild(box);
      const inp = box.querySelector('input'), f = box.querySelector('form');
      for (const ev of ['keydown', 'keyup']) inp.addEventListener(ev, e => e.stopPropagation());
      setTimeout(() => inp.focus(), 50);
      const err = box.querySelector('.err'), btn = box.querySelector('button');
      const toLogin = (n) => { box.remove(); this.account('login', n).then(ok => { if (!ok) this.ask(change).then(res); }); };
      box.querySelector('[data-m=login]')?.addEventListener('click', e => { e.preventDefault(); toLogin(null); });
      box.querySelector('[data-m=x]')?.addEventListener('click', e => { e.preventDefault(); box.remove(); res(this.s.name); });
      f.addEventListener('submit', async e => {
        e.preventDefault(); const v = inp.value.trim(); if (!v) { inp.focus(); return; }
        if (v === this.s.name && change) { box.remove(); res(v); return; }
        btn.disabled = true; err.textContent = '';
        const r = await this.rename(v); btn.disabled = false;
        if (r) {
          err.textContent = r.msg;
          if (r.taken) { const a = document.createElement('a'); a.href = '#'; a.textContent = ' Es mi cuenta: entrar'; a.style.color = '#f5c542'; a.addEventListener('click', ev => { ev.preventDefault(); toLogin(v); }); err.appendChild(a); }
          return;
        }
        box.remove();
        if (!change && this.srv && !this.cuenta) { ls.set('valde.pinask', '1'); this.account('pin').then(() => res(v)); } else res(v);
      });
    });
  }

  // ventana del ranking (desde el menú de pausa)
  async show() {
    const box = document.createElement('div'); box.id = 'rankbox';
    box.innerHTML = `<div class="rk"><div class="rkh"><b>🏆 Ranking</b><button data-r="x">✕</button></div>
      <div class="rkt"><button data-t="earned" class="on">Dinero ganado</button><button data-t="wins">Carreras ganadas</button><button data-t="best">Récords</button><button data-t="fuego">🚒 Bomberos</button></div>
      <select hidden></select><select hidden class="fz"><option value="n">Más incendios apagados</option><option value="pk">Incendios más virulentos</option><option value="t">Apagados más rápido</option><option value="l">Más agua soltada</option></select><div class="rkl">Cargando…</div>
      <div class="rkf"><span>Juegas como <b>${esc(this.s.name || '—')}</b>${this.cuenta ? ' 🔒' : ''}</span><button data-r="name">👤 Cambiar jugador</button></div>
      ${this.srv ? `<div class="rkf rka"><span>${this.cuenta ? 'Tu cuenta tiene PIN: tus puntos y tu partida están guardados en el servidor.' : 'Sin PIN, tus puntos solo están en este navegador.'}</span>
        <button data-r="acc">${this.cuenta ? '🔑 Entrar con otra cuenta' : '🔒 Crear PIN'}</button>${this.cuenta ? '' : '<button data-r="login">🔑 Entrar</button>'}</div>` : ''}</div>`;
    document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    const list = box.querySelector('.rkl'), sel = box.querySelector('select'), fz = box.querySelector('select.fz');
    let rows = null, tab = 'earned', note = '';
    const me = { id: this.uid || 'yo', name: this.s.name || 'Tú', earned: this.s.earned, wins: this.s.wins, races: this.s.races, best: this.s.best, fuego: this.s.fuego };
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
    // hasta la 1.44 el servidor cortaba los nombres a 20 letras: si el nombre cortado es de un solo circuito, se junta con
    // él; si vale para varios (Rionegro del Puente → …), no se sabe de cuál era y no se enseña
    const names = this.race?.circuits?.map(c => c.name) || [];
    const full = [...new Set([...rows.flatMap(r => Object.keys(r.best || {})), ...names])].filter(c => c.length > 20);
    rows = rows.map(r => { const b = {}; for (const [c, t] of Object.entries(r.best || {})) {
      let k = c; if (c.length <= 20 && !names.includes(c)) { const m = full.filter(f => f.slice(0, 20).trim() === c.trim()); if (m.length > 1) continue; if (m.length === 1) k = m[0]; }
      if (!(b[k] <= t)) b[k] = t; } return { ...r, best: b }; });
    const circuits = [...new Set(rows.flatMap(r => Object.keys(r.best || {})))].sort((a, b) => a.localeCompare(b, 'es'));
    sel.innerHTML = circuits.map(c => `<option>${esc(c)}</option>`).join('');
    const draw = () => {
      sel.hidden = tab !== 'best'; fz.hidden = tab !== 'fuego';
      let rs, val;
      if (tab === 'fuego') {
        const k = fz.value, li = (r, i, v, sub) => `<li class="${r.id === me.id ? 'me' : ''}"><i>${i + 1}</i><span>${esc(r.name)}${sub ? `<small>${sub}</small>` : ''}</span><em>${v}</em></li>`;
        let html;
        if (k === 'pk' || k === 't') { // cada incendio por separado, con quién lo apagó
          const fs = rows.flatMap(r => (r.fuego?.fires || []).map(f => ({ r, f })));
          fs.sort(k === 'pk' ? (a, b) => b.f.pk - a.f.pk || b.f.f - a.f.f || a.f.t - b.f.t : (a, b) => a.f.t - b.f.t || b.f.pk - a.f.pk);
          html = fs.length ? `<ol>${fs.slice(0, 50).map(({ r, f }, i) => li(r, i, k === 'pk' ? `🔥 ${f.pk}` : `⏱️ ${mmss(f.t)}`, `${f.m ? 'Monte' : 'Campo'} de ${esc(f.w || '?')}${f.h ? ' · 🚁 helibalde' : ' · ✈️ avioneta'} · ${fireTxt(f)}${f.d ? ' · ' + new Date(f.d * 1000).toLocaleDateString('es-ES') : ''}`)).join('')}</ol>` : '';
        } else {
          rs = rows.filter(r => r.fuego?.[k] > 0).sort((a, b) => b.fuego[k] - a.fuego[k] || (b.fuego.n || 0) - (a.fuego.n || 0));
          html = rs.length ? `<ol>${rs.slice(0, 50).map((r, i) => { const F = r.fuego; return li(r, i, k === 'l' ? `💧 ${Math.round(F.l / 1000).toLocaleString('es-ES')} m³` : `🚒 ${F.n}`, `${F.n} apagados${F.p ? ` · ${F.p} perdido${F.p > 1 ? 's' : ''}` : ''}${k === 'n' && F.l ? ` · ${Math.round(F.l / 1000).toLocaleString('es-ES')} m³ de agua` : ''}`); }).join('')}</ol>` : '';
        }
        list.innerHTML = (html || '<p>Todavía nadie ha apagado un incendio. Los encargos de bombero salen en el círculo «ENCARGOS» de los aeródromos, con la avioneta o con el helicóptero (helibalde).</p>') + (note ? `<p class="n">${note}</p>` : '');
        return;
      }
      if (tab === 'best') {
        const c = sel.value; if (!c) { list.innerHTML = `<p>Aún no hay récords. Termina una carrera o una contrarreloj.</p>${note ? `<p class="n">${note}</p>` : ''}`; return; }
        rs = rows.filter(r => r.best?.[c]).sort((a, b) => a.best[c] - b.best[c]); val = r => fmtT(r.best[c]);
      } else if (tab === 'wins') { rs = [...rows].sort((a, b) => b.wins - a.wins || (b.podiums || 0) - (a.podiums || 0)); val = r => r.races ? `${r.wins} de ${r.races}` : "sin carreras"; }
      else { rs = [...rows].sort((a, b) => b.earned - a.earned); val = r => fmtE(r.earned); }
      list.innerHTML = (rs.length ? `<ol>${rs.slice(0, 50).map((r, i) => `<li class="${r.id === me.id ? 'me' : ''}"><i>${i + 1}</i><span>${esc(r.name)}</span><em>${val(r)}</em></li>`).join('')}</ol>` : '<p>Todavía no hay nadie en esta lista.</p>') + (note ? `<p class="n">${note}</p>` : '');
    };
    draw();
    sel.addEventListener('change', draw); fz.addEventListener('change', draw);
    for (const b of box.querySelectorAll('[data-t]')) b.addEventListener('click', () => { tab = b.dataset.t; box.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x === b)); draw(); });
    box.querySelector('[data-r=x]').addEventListener('click', () => box.remove());
    box.querySelector('[data-r=name]').addEventListener('click', () => { box.remove(); this.player(); });
    box.querySelector('[data-r=acc]')?.addEventListener('click', () => { box.remove(); this.account(); });
    box.querySelector('[data-r=login]')?.addEventListener('click', () => { box.remove(); this.account('login'); });
  }
}
