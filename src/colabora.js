// (2.9, Darío) «Ayuda a mejorar tu pueblo»: un aviso discreto, al rato de jugar, invita a colaborar en el plano
// (colocar calles, casas, comercios…). Quien se apunta deja su correo y el pueblo; va a colabora.php del servidor
// propio y Darío lo ve en admin.php → Colaboradores, desde donde le escribe y le da una zona del plano.
const URL_SRV = 'https://valdesantamaria.com/gta-valde/colabora.php';
const KEY = 'valde.colab', AFTER = 8 * 60, AGAIN = 4 * 86400e3;
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ls = { get() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (_) { return {}; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (_) {} } };

export class Colabora {
  // name(): nombre del jugador; place(): pueblo donde está; pid(): id del jugador (o '')
  constructor({ name, place, pid, touch, toast }) {
    Object.assign(this, { name, place, pid, touch, toast });
    const web = /^https?:$/.test(location.protocol) && !/github\.io$/.test(location.hostname) && !window.Capacitor && !window.claude?.use;
    this.srv = web ? new URL('colabora.php', location.href).href : URL_SRV;
    this.t = 0; this.ban = null;
  }
  // se llama cada fotograma mientras se juega (no en menús)
  update(dt) {
    if (this.done || (this.t += dt) < AFTER) return;
    this.done = true; const s = ls.get();
    if (s.sent || s.never || (s.later && Date.now() - s.later < AGAIN)) return;
    this.banner();
  }
  banner() {
    if (this.ban) return;
    const b = this.ban = document.createElement('div'); b.id = 'colabBan';
    b.innerHTML = `<span>🏘️ <b>¿Quieres ayudar a mejorar tu pueblo?</b> Colocar sus calles, casas y comercios en el plano del juego.</span><button data-c="si" class="go">Me interesa</button><button data-c="no" aria-label="Ahora no">✕</button>`;
    for (const ev of ['touchstart', 'mousedown', 'pointerdown']) b.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    b.addEventListener('click', e => { const c = e.target.closest('button')?.dataset.c; if (!c) return; this.hideBanner(); if (c === 'si') this.show(); else ls.set({ ...ls.get(), later: Date.now() }); });
    document.body.appendChild(b); setTimeout(() => { if (this.ban === b) { this.hideBanner(); ls.set({ ...ls.get(), later: Date.now() }); } }, 45000);
  }
  hideBanner() { this.ban?.remove(); this.ban = null; }
  show() {
    this.hideBanner(); document.exitPointerLock?.();
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'repbox';
    box.innerHTML = `<form class="rk"><div class="rkh"><b>🏘️ Mejora tu pueblo</b><button type="button" data-r="x">✕</button></div>
      <p class="rpw">El juego tiene un plano donde se colocan las calles, las casas, los comercios, las tapias y los árboles de cada pueblo. Si conoces bien el tuyo y te apetece ayudar a que salga igual que el de verdad, déjanos tu correo y te mandamos la información.</p>
      <input type="email" required maxlength="120" placeholder="Tu correo" autocomplete="email">
      <input type="text" maxlength="60" placeholder="¿Qué pueblo quieres mejorar?" value="${esc(this.place?.() || '')}">
      <button type="submit" class="go">Quiero colaborar</button><button type="button" data-r="never">No me interesa, no volver a preguntar</button><p class="n"></p></form>`;
    document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup', 'keypress']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
    const f = box.querySelector('form'), [em, pu] = f.querySelectorAll('input'), note = f.querySelector('.n'), send = f.querySelector('.go');
    box.querySelector('[data-r=x]').addEventListener('click', () => box.remove());
    box.querySelector('[data-r=never]').addEventListener('click', () => { ls.set({ ...ls.get(), never: true }); box.remove(); });
    if (!this.touch) setTimeout(() => em.focus(), 50);
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); const email = em.value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { note.textContent = 'Escribe bien tu correo.'; return; }
      send.disabled = true; send.textContent = 'Enviando…'; note.textContent = '';
      try {
        const r = await fetch(this.srv, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, pueblo: pu.value.trim(), nombre: this.name?.() || '', pid: this.pid?.() || '' }) });
        const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) throw new Error(j.error || r.status);
        ls.set({ ...ls.get(), sent: Date.now() }); box.remove(); this.toast?.('🏘️ ¡Gracias!', 'Te escribiremos con la información para colaborar');
      } catch (err) {
        send.disabled = false; send.textContent = 'Quiero colaborar';
        note.textContent = 'No se ha podido enviar' + (window.claude?.use ? ' desde aquí: abre el juego en valdesantamaria.com/gta-valde' : (String(err.message).length > 4 ? ': ' + err.message : '. Comprueba la conexión y vuelve a intentarlo.'));
      }
    });
  }
}
