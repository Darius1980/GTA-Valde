// (1.94) Chat entre los jugadores conectados: mensajes cortos por escrito que ven todos los que están jugando.
// Los mensajes van a chat.php (junto a presencia.php, en el servidor propio): solo escribe quien está conectado y
// con su nombre de jugador. Abajo a la izquierda se ven los últimos mensajes (se borran solos a los pocos segundos)
// y encima del jugador que lo escribe sale un bocadillo. Se abre con Y, con el botón 💬 o desde la pausa (con el mando
// se abre manteniendo Select; A abre los mensajes rápidos, ▲ ▼ eligen, A manda y B cierra). En claude.ai no hay servidor y no aparece.
const LEN = 140;
const FRASES = ['👋 ¡Hola!', '🏁 ¿Echamos una carrera?', '📍 ¿Dónde estás?', '🚗 Voy para allá', '⏳ Espérame', '🙌 ¡Buena!', '😂 Jajaja', '👍 Vale', '🙏 Gracias', '👋 Me voy, ¡hasta luego!'];
const esc = (t) => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Chat {
  constructor({ online, ranking, input, toast, sound }) {
    Object.assign(this, { online, ranking, input, toast, sound });
    this.url = online.url ? online.url.replace(/presencia\.php$/, 'chat.php') : null;
    this.msgs = []; this.seq = 0; this.dv = -1; this.t = 0; this.busy = false; this.fails = 0; this.unread = 0; this.first = true;
    this.isOpen = false; this.pick = -1; this.queue = [];
    // botón 💬 arriba (con los mensajes sin leer) y lista de los últimos mensajes abajo a la izquierda
    this.btn = document.createElement('div'); this.btn.id = 'chatb'; this.btn.title = 'Chat con los conectados (Y)'; this.btn.hidden = true; this.btn.innerHTML = '💬<i hidden></i>';
    const row = document.querySelector('#hud .toprow'); if (row) row.insertBefore(this.btn, row.firstChild); else document.body.appendChild(this.btn);
    const go = (e) => { e?.preventDefault(); e?.stopPropagation(); this.toggle(); };
    this.btn.addEventListener('click', go); this.btn.addEventListener('touchstart', go, { passive: false });
    this.feed = document.createElement('div'); this.feed.id = 'chatfeed'; document.body.appendChild(this.feed);
  }
  get on() { return !!this.url && this.online.on; }

  update(dt) {
    if (!this.on) { if (!this.btn.hidden) this.btn.hidden = true; return; }
    if (this.btn.hidden) this.btn.hidden = false;
    const now = performance.now() / 1000;
    // más a menudo con la ventana abierta o con gente conectada; si falla, cada vez más despacio
    const every = this.fails > 3 ? 20 : this.isOpen ? 1.5 : this.online.count ? 3 : 12;
    if ((now >= this.t || this.queue.length) && !this.busy) { this.t = now + every; this.#sync(); }
    if (now - (this.ft || 0) > 0.5) { this.ft = now; this.#drawFeed(); }
    if (this.isOpen) this.#pad();
  }
  // mando con la ventana abierta: se abre la lista de mensajes rápidos; ▲ ▼ eligen, A manda, B cierra (y no llegan al juego)
  #pad() {
    const P = this.input.pressed; if (!P) return;
    if (P.has('Escape')) { P.delete('Escape'); if (this.quick) this.#closeQuick(); else this.close(); return; } // Esc sin estar escribiendo
    const n = FRASES.length, used = ['pad:right', 'pad:left', 'pad:up', 'pad:down', 'btn:action', 'btn:jump', 'KeyN'];
    if (!this.quick) {
      if (P.has('btn:action') || P.has('pad:down') || P.has('pad:up')) this.#openQuick();
      else if (P.has('btn:jump')) this.close();
    } else {
      if (P.has('pad:down') || P.has('pad:right')) { this.pick = (this.pick + 1) % n; this.#drawPick(); }
      if (P.has('pad:up') || P.has('pad:left')) { this.pick = (this.pick - 1 + n) % n; this.#drawPick(); }
      if (P.has('btn:action') && this.pick >= 0) { this.send(FRASES[this.pick]); this.#closeQuick(); }
      if (P.has('btn:jump')) this.#closeQuick();
    }
    for (const c of used) P.delete(c);
  }

  send(text) {
    text = String(text || '').replace(/\s+/g, ' ').trim().slice(0, LEN);
    if (!text || !this.on) return false;
    if (this.queue.length >= 2) { this.#note('Espera a que se manden los anteriores'); return false; }
    this.queue.push(text); this.t = 0;
    return true;
  }

  async #sync() {
    this.busy = true;
    const msg = this.queue[0];
    const body = { ...this.ranking.cred, after: this.seq, dv: this.dv }; if (msg) body.msg = msg;
    try {
      const r = await fetch(this.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 403) { this.fails = 0; this.t = performance.now() / 1000 + 4; if (msg) { this.queue.shift(); this.#note('Todavía no estás conectado: prueba en unos segundos'); } this.busy = false; return; }
      if (!r.ok) throw new Error(r.status);
      this.fails = 0;
      if (msg) { this.queue.shift(); if (j.err) this.#note(j.err); else this.#note(''); }
      this.#take(j);
    } catch (_) { this.fails++; if (msg && this.fails > 2) { this.queue.shift(); this.#note('No se ha podido mandar (sin conexión)'); } }
    this.busy = false;
  }
  #take({ m = [], s = 0, dv = 0, full }) {
    const me = this.ranking.cred?.id, now = performance.now() / 1000;
    if (full) { const keep = new Set(m.map(x => x.i)); this.msgs = this.msgs.filter(x => keep.has(x.i)); } // lo que el administrador ha borrado desaparece
    let sound = false;
    for (const x of m) {
      if (this.msgs.some(y => y.i === x.i)) continue;
      // los de antes de entrar se ven solo en la ventana; los nuevos también abajo, en el bocadillo y con un aviso suave
      const fresh = !this.first && x.age < 30, k = { ...x, at: now - x.age, show: fresh ? now : -1 };
      this.msgs.push(k);
      if (fresh && x.p !== me) { sound = true; if (!this.isOpen) this.unread++; this.online.bubble?.(x.p, x.x); }
    }
    this.msgs.sort((a, b) => a.i - b.i); if (this.msgs.length > 60) this.msgs = this.msgs.slice(-60);
    if (sound) this.sound?.('chat');
    this.seq = s; this.dv = dv; this.first = false;
    this.#drawBadge(); if (this.isOpen) this.#drawList();
  }

  #drawFeed() {
    const now = performance.now() / 1000;
    const vis = this.isOpen ? [] : this.msgs.filter(x => x.show > 0 && now - x.show < 14).slice(-5);
    const html = vis.map(x => `<div class="${now - x.show > 11 ? 'old' : ''}"><b>${esc(x.n)}:</b> ${esc(x.x)}</div>`).join('');
    if (this.feed.innerHTML !== html) this.feed.innerHTML = html;
  }
  #drawBadge() { const i = this.btn.querySelector('i'); i.hidden = !this.unread; i.textContent = this.unread > 9 ? '9+' : this.unread; }

  toggle() { if (this.isOpen) this.close(); else this.open(); }
  open() {
    if (!this.on) { this.toast?.('💬 Chat', 'El chat funciona jugando en valdesantamaria.com, en GitHub o en la app'); return; }
    if (this.isOpen) return;
    this.isOpen = true; this.unread = 0; document.body.classList.add('chatopen'); this.#drawBadge(); this.t = 0;
    document.exitPointerLock?.(); this.input.keys?.clear?.();
    const touch = this.input.touch;
    const box = this.box = document.createElement('div'); box.id = 'chatbox'; if (touch) box.className = 'touch';
    box.innerHTML = `<div class="ch"><b>💬 Chat</b><span class="cn"></span><button type="button" data-c="x" title="Cerrar">✕</button></div>
      <div class="cl"></div>
      <div class="cf"><button type="button" class="cqb" data-c="q" title="Mensajes rápidos">⚡</button><textarea rows="1" maxlength="${LEN}" placeholder="Escribe un mensaje…" enterkeyhint="send" autocomplete="off" autocorrect="on" spellcheck="false" data-lpignore="true" data-1p-ignore data-form-type="other" aria-label="Mensaje"></textarea><button type="button" class="go" data-c="s">Enviar</button></div>
      <p class="ce"></p><p class="ck">${touch ? '⚡ mensajes rápidos' : 'Intro: enviar · Esc: cerrar · ⚡ mensajes rápidos'}<span class="padhint"> · 🎮 A: mensajes rápidos · B: cerrar</span></p>`;
    document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup', 'keypress']) box.addEventListener(ev, e => {
      if (e.code === 'Escape' && ev === 'keydown') { e.preventDefault(); this.close(); }
      e.stopPropagation();
    });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    // casilla de texto (textarea y sin <form>: en una casilla normal Chrome ofrecía rellenar las tarjetas de crédito)
    const inp = box.querySelector('textarea');
    const go = () => {
      if (!inp.value.trim()) { if (!touch) this.close(); return; }
      if (this.send(inp.value)) { inp.value = ''; if (!touch) this.close(); }
    };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(); } });
    inp.addEventListener('input', () => { if (/\n/.test(inp.value)) inp.value = inp.value.replace(/\n+/g, ' '); });
    box.querySelector('[data-c=s]').addEventListener('click', go);
    box.querySelector('[data-c=x]').addEventListener('click', () => this.close());
    box.querySelector('[data-c=q]').addEventListener('click', () => this.#openQuick());
    if (!touch && !this.input.pad) setTimeout(() => inp.focus(), 30);
    this.pick = 0;
    this.#drawList();
  }
  // (1.95) mensajes rápidos: un botón ⚡ abre una ventana con todas las frases; se toca una y se manda
  #openQuick() {
    if (!this.box || this.quick) return;
    const touch = this.input.touch;
    const q = this.quick = document.createElement('div'); q.id = 'chatquick';
    q.innerHTML = `<div class="qk"><div class="ch"><b>⚡ Mensajes rápidos</b><button type="button" data-c="x" title="Cerrar">✕</button></div>
      <div class="ql">${FRASES.map((f, i) => `<button type="button" data-q="${i}">${esc(f)}</button>`).join('')}</div>
      <p class="ck">Toca uno para mandarlo<span class="padhint"> · 🎮 ▲ ▼ elegir · A mandar · B volver</span></p></div>`;
    document.body.appendChild(q);
    for (const ev of ['keydown', 'keyup', 'keypress']) q.addEventListener(ev, e => { if (e.code === 'Escape' && ev === 'keydown') { e.preventDefault(); this.#closeQuick(); } e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) q.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    q.addEventListener('click', e => { if (e.target === q) this.#closeQuick(); }); // tocar fuera cierra
    q.querySelector('[data-c=x]').addEventListener('click', () => this.#closeQuick());
    for (const b of q.querySelectorAll('[data-q]')) b.addEventListener('click', () => { const ok = this.send(FRASES[+b.dataset.q]); this.#closeQuick(); if (ok && !touch && !this.input.pad) this.close(); });
    this.pick = Math.max(0, this.pick); this.#drawPick();
  }
  #closeQuick() { this.quick?.remove(); this.quick = null; }
  close() {
    if (!this.isOpen) return;
    this.#closeQuick(); this.isOpen = false; document.body.classList.remove('chatopen'); this.box?.querySelector('textarea')?.blur(); this.box?.remove(); this.box = null;
    this.input.keys?.clear?.();
  }
  #drawList() {
    const el = this.box?.querySelector('.cl'); if (!el) return;
    const me = this.ranking.cred?.id, now = performance.now() / 1000;
    const ago = (s) => s < 60 ? 'ahora' : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h`;
    el.innerHTML = this.msgs.length ? this.msgs.map(x => `<div class="${x.p === me ? 'me' : ''}"><b>${esc(x.n)}</b> <small>${ago(now - x.at)}</small><br>${esc(x.x)}</div>`).join('')
      : '<p class="c0">Todavía no hay mensajes. ¡Saluda!</p>';
    el.scrollTop = el.scrollHeight;
    const n = this.online.count, cn = this.box.querySelector('.cn');
    cn.textContent = n ? `${n + 1} conectados` : 'no hay nadie más ahora (lo verán al entrar)';
  }
  #drawPick() { if (!this.input.pad) return; for (const b of this.quick?.querySelectorAll('[data-q]') || []) b.classList.toggle('on', +b.dataset.q === this.pick); this.quick?.querySelector(`[data-q="${this.pick}"]`)?.scrollIntoView?.({ block: 'nearest' }); }
  #note(t) { const e = this.box?.querySelector('.ce'); if (e) e.textContent = t; else if (t) this.toast?.('💬 Chat', t); }
}
