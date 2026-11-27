// Reportar un fallo desde el menú de pausa: se envía el motivo que escribe el jugador junto con dónde está
// (coordenadas, pueblo, a pie / en coche), desde dónde juega (web, GitHub, app; móvil o PC), la versión
// y una captura pequeña de la pantalla. Se guarda en reportes.php del servidor propio.
import { VERSION } from './novedades.js';
const REPORT_URL = 'https://valdesantamaria.com/gta-valde/reportes.php';
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TIPOS = ['Carretera o puente', 'Edificio o terreno', 'Coche o tráfico', 'Personaje', 'Controles', 'Jugabilidad', 'Va lento o se cuelga', 'Misiones y carreras', 'Otro'];

export function origin() {
  if (window.Capacitor) return 'App de Android';
  if (window.claude?.use) return 'claude.ai';
  if (/github\.io$/.test(location.hostname)) return 'GitHub Pages';
  return location.hostname || 'archivo local';
}

export class Report {
  // info(): {x, y, z, heading, place, mode, quality, fps}; snap(): dataURL jpg o null; name(): nombre del jugador
  constructor({ info, snap, name, touch, toast }) {
    Object.assign(this, { info, snap, name, touch, toast });
    const web = /^https?:$/.test(location.protocol) && !/github\.io$/.test(location.hostname) && !window.Capacitor && !window.claude?.use;
    this.srv = web ? new URL('reportes.php', location.href).href : REPORT_URL;
  }

  show() {
    const inf = this.info(); let img = null;
    try { img = this.snap(); } catch (_) { img = null; }
    const box = document.createElement('div'); box.id = 'rankbox'; box.className = 'repbox';
    const where = `${inf.place} · ${Math.round(inf.x)}, ${Math.round(inf.z)} · ${inf.mode === 'coche' ? 'en coche' : inf.mode === 'avion' ? 'en avioneta' : inf.mode === 'heli' ? 'en helicóptero' : 'a pie'}`;
    box.innerHTML = `<form class="rk"><div class="rkh"><b>🐞 Reportar fallo</b><button type="button" data-r="x">✕</button></div>
      <p class="rpw">📍 ${esc(where)}<br>📱 ${esc(origin())} · ${this.touch ? 'móvil o tablet' : 'ordenador'} · versión ${esc(VERSION)}</p>
      ${img ? `<label class="rpi"><img src="${img}" alt=""><span><input type="checkbox" checked> Enviar esta captura</span></label>` : ''}
      <select required><option value="">¿Qué tipo de fallo es?</option>${TIPOS.map(t => `<option>${t}</option>`).join('')}</select>
      <textarea maxlength="1000" rows="4" required placeholder="Cuenta qué pasa: qué estabas haciendo y qué esperabas que pasara"></textarea>
      <button type="submit" class="go">Enviar reporte</button><p class="n"></p></form>`;
    document.body.appendChild(box);
    for (const ev of ['keydown', 'keyup', 'keypress']) box.addEventListener(ev, e => { if (e.code !== 'Escape') e.stopPropagation(); });
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'pointerdown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true }); // que no mueva el juego de debajo
    const f = box.querySelector('form'), ta = f.querySelector('textarea'), sel = f.querySelector('select'), note = f.querySelector('.n'), send = f.querySelector('.go');
    box.querySelector('[data-r=x]').addEventListener('click', () => box.remove());
    if (!this.touch) setTimeout(() => ta.focus(), 50);
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const motivo = ta.value.trim();
      if (!sel.value) { note.textContent = 'Elige el tipo de fallo.'; return; }
      if (motivo.length < 4) { note.textContent = 'Escribe un poco qué pasa.'; return; }
      send.disabled = true; send.textContent = 'Enviando…'; note.textContent = '';
      const withImg = img && f.querySelector('.rpi input')?.checked;
      const body = {
        tipo: sel.value, motivo, nombre: this.name() || '',
        x: Math.round(inf.x * 10) / 10, y: Math.round(inf.y * 10) / 10, z: Math.round(inf.z * 10) / 10, rumbo: Math.round(inf.heading * 100) / 100,
        lugar: inf.place, modo: inf.mode, origen: origin(), dispositivo: this.touch ? 'móvil' : 'pc', version: VERSION,
        pantalla: `${innerWidth}x${innerHeight}`, calidad: inf.quality || '', fps: inf.fps || 0, navegador: navigator.userAgent.slice(0, 200),
        captura: withImg ? img : '',
      };
      try {
        const r = await fetch(this.srv, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.error || r.status);
        box.remove(); this.toast?.('🐞 Reporte enviado', '¡Gracias! Lo revisaremos');
      } catch (err) {
        send.disabled = false; send.textContent = 'Enviar reporte';
        note.textContent = 'No se ha podido enviar' + (window.claude?.use ? ' desde aquí: abre el juego en valdesantamaria.com/gta-valde' : '. Comprueba la conexión y vuelve a intentarlo.');
      }
    });
  }
}
