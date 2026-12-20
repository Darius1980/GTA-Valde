// (3.3.8, Darío) Barra de arriba más despejada:
// - 📋 Encargos: los encargos que tienes pendientes (foto para el periódico, pieza de caza o pesca para un
//   restaurante…) ya no están siempre escritos en pantalla; el botón lleva un número y se abre al tocarlo.
// - 🎒 Actividades: cámara, dron, escopeta y caña en un solo botón desplegable. Si una está en
//   marcha, el botón muestra su icono resaltado y al tocarlo la apaga.
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const visible = (el) => el && !el.hidden && el.style.display !== 'none';
const tap = (el, f) => { el.addEventListener('click', f); el.addEventListener('touchstart', e => { e.preventDefault(); e.stopPropagation(); f(e); }, { passive: false }); };
const stopAll = (el) => { for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) el.addEventListener(ev, e => e.stopPropagation(), { passive: true }); };

export class HudMenu {
  constructor({ sources = [], sound, almacen } = {}) {
    this.sources = sources; this.sound = sound; this.seen = new Set(); this.open = null;
    const row = document.querySelector('#hud .toprow'), view = document.getElementById('viewb');
    // 📋 encargos
    const eb = this.encB = document.createElement('div'); eb.id = 'encb'; eb.className = 'hpill'; eb.title = 'Encargos (J)'; eb.innerHTML = '📋<i hidden></i>'; eb.hidden = true;
    const em = this.encM = document.createElement('div'); em.id = 'encmenu'; em.className = 'hmenu'; em.hidden = true;
    // 🎒 actividades
    const ab = this.actB = document.createElement('div'); ab.id = 'actb'; ab.className = 'hpill'; ab.title = 'Actividades: foto, dron, caza, pesca'; ab.textContent = '🎒'; ab.hidden = true;
    const am = this.actM = document.createElement('div'); am.id = 'actmenu'; am.className = 'hmenu'; am.hidden = true;
    // (3.3.51, Darío) 📦 tu almacén: cosecha, leña, caza y pesca que llevas y dónde venderlo (tecla I)
    const sb = this.almB = document.createElement('div'); sb.id = 'almb'; sb.className = 'hpill'; sb.title = 'Tu almacén (I)'; sb.textContent = '📦';
    if (almacen) { tap(sb, () => { this.close(); almacen(); }); addEventListener('keydown', e => { if (e.code === 'KeyI' && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) { if (document.querySelector('#rankbox')) document.querySelector('#rankbox').remove(); else almacen(); } }); }
    if (row) { row.insertBefore(eb, view); row.insertBefore(ab, view); if (almacen) row.insertBefore(sb, view); }
    document.body.append(em, am); stopAll(em); stopAll(am);
    // lo que va dentro de Actividades (se mueven ahí los botones que ya existían, con sus propios manejadores)
    this.items = ['photob', 'droneb'].map(id => document.getElementById(id)).concat([...document.querySelectorAll('#hud .cazab')]).filter(Boolean);
    const NAMES = { photob: 'Cámara de fotos', droneb: 'Dron' };
    for (const it of this.items) {
      const w = document.createElement('div'); w.className = 'hitem';
      const lab = document.createElement('span'); lab.textContent = NAMES[it.id] || (it.title || '').replace(/\s*\(.*\)$/, '');
      w.append(it, lab); am.appendChild(w); it._w = w;
      w.addEventListener('click', e => { if (e.target === w || e.target === lab) it.click(); });
      w.addEventListener('touchstart', e => { if (e.target === w || e.target === lab) { e.preventDefault(); it.click(); } }, { passive: false });
    }
    // al tocar algo del menú, se cierra (en captura: los botones paran la propagación)
    for (const ev of ['touchstart', 'click']) am.addEventListener(ev, () => setTimeout(() => this.close(), 0), { capture: true });
    tap(ab, () => { const a = this.active(); if (a) { a.click(); this.close(); return; } this.toggle('act'); });
    tap(eb, () => this.toggle('enc'));
    // tocar fuera cierra el menú abierto
    addEventListener('pointerdown', e => { if (this.open && !e.target.closest?.('.hmenu, #encb, #actb')) this.close(); }, { capture: true });
    addEventListener('keydown', e => { if (e.code === 'KeyJ' && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) this.toggle('enc'); });
    this.t = 0; this.sig = '';
  }
  // la actividad que está en marcha (o null)
  active() {
    const b = document.body.classList;
    return this.items.find(it => visible(it) && (it.classList.contains('on') || (it.id === 'photob' && b.contains('photo')) || (it.id === 'droneb' && b.contains('drone')))) || null;
  }
  list() { const out = []; for (const f of this.sources) { try { const e = f(); if (e) out.push(...(Array.isArray(e) ? e : [e])); } catch (_) {} } return out; }
  toggle(k) { if (this.open === k) return this.close(); this.close(); this.open = k; this.#place(k); (k === 'act' ? this.actM : this.encM).hidden = false; if (k === 'enc') { this.#drawEnc(); for (const e of this.list()) this.seen.add(e.id); this.encB.classList.remove('new'); }  }
  close() { this.open = null; this.actM.hidden = this.encM.hidden = true; }
  #place(k) { // debajo de su botón
    const b = (k === 'act' ? this.actB : this.encB).getBoundingClientRect(), m = k === 'act' ? this.actM : this.encM;
    m.style.top = `${Math.round(b.bottom + 6)}px`; m.style.right = `${Math.max(8, Math.round(innerWidth - b.right - 40))}px`;
  }
  #drawEnc() {
    const L = this.list();
    this.encM.innerHTML = `<b>📋 Encargos</b>` + (L.length ? L.map(e => `<div class="enc"><i>${e.icon}</i><div><em>${esc(e.title)}</em><small>${esc(e.sub || '')}</small></div>${e.pay ? `<span>${e.pay} €</span>` : ''}</div>`).join('')
      : '<p>Ahora no tienes encargos. Irán llegando: fotos para el periódico, piezas de caza o pesca para los restaurantes…</p>');
  }
  update(dt) {
    if ((this.t -= dt) > 0) return; this.t = 0.25;
    const L = this.list(), n = L.length, sig = L.map(e => e.id).join('|');
    const badge = this.encB.querySelector('i'); if (badge.textContent !== String(n)) badge.textContent = n; badge.hidden = !n;
    this.encB.hidden = false;
    if (sig !== this.sig) { this.sig = sig; if (L.some(e => !this.seen.has(e.id))) this.encB.classList.add('new'); if (this.open === 'enc') this.#drawEnc(); }
    // actividades: solo si hay alguna disponible; con una en marcha, su icono
    let any = false; for (const it of this.items) { const v = visible(it); if (it._w.hidden === v) it._w.hidden = !v; any ||= v; }
    const a = this.active(), ic = a ? a.textContent.trim() || '🎒' : '🎒';
    if (this.actB.textContent !== ic) this.actB.textContent = ic;
    this.actB.classList.toggle('on', !!a); this.actB.hidden = !any;
    if (!any && this.open === 'act') this.close();
  }
}
