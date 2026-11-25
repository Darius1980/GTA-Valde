// Grabar vídeo desde el dron (1.41, pedido de Darío): graba lo que se ve en el juego (sin los botones ni el mapa)
// con MediaRecorder sobre el lienzo. Se guarda como la foto: en Descargas, en Documentos › GTA Valde en la app de
// Android, o con la capacidad de descargas dentro de claude.ai.
const MAX = 180; // segundos: el vídeo vive en memoria hasta que se guarda
const TYPES = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];

export class VideoRec {
  constructor({ canvas, toast, sound }) {
    Object.assign(this, { canvas, toast, sound }); this.rec = null; this.t0 = 0;
    this.type = typeof MediaRecorder !== 'undefined' && canvas.captureStream ? TYPES.find(t => MediaRecorder.isTypeSupported?.(t)) || '' : null;
    const b = this.btn = document.createElement('div'); b.id = 'recb'; b.title = 'Grabar vídeo desde el dron (G)'; b.textContent = '🔴'; b.style.display = 'none';
    const go = (e) => { e.preventDefault(); e.stopPropagation(); this.toggle(); };
    b.addEventListener('click', go); b.addEventListener('touchstart', go, { passive: false });
    document.querySelector('#hud .toprow')?.insertBefore(b, document.getElementById('viewb'));
  }
  get supported() { return this.type !== null; }
  get on() { return !!this.rec; }
  // el botón solo sale con el dron en el aire
  show(v) { const d = v && this.supported ? '' : 'none'; if (this.btn.style.display !== d) this.btn.style.display = d; if (!v && this.rec) this.stop(); }
  toggle() { if (this.rec) this.stop(); else this.start(); }
  start() {
    if (!this.supported) { this.toast('🎥 Vídeo', 'Este navegador no deja grabar vídeo'); return; }
    try {
      const stream = this.canvas.captureStream(30), chunks = [];
      const rec = new MediaRecorder(stream, { ...(this.type ? { mimeType: this.type } : {}), videoBitsPerSecond: 6e6 });
      rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
      rec.onstop = () => { stream.getTracks().forEach(t => t.stop()); const type = rec.mimeType || this.type || 'video/webm'; this.save(new Blob(chunks, { type }), type); };
      rec.start(1000); this.rec = rec; this.t0 = performance.now(); this.btn.classList.add('rec'); this.sound?.('ok');
      this.onStart?.(); this.toast('🎥 Grabando', `Se graba lo que ve el dron (hasta ${MAX / 60} minutos). 🔴 o G para parar`);
      this.timer = setInterval(() => { const s = Math.floor((performance.now() - this.t0) / 1000); this.btn.textContent = `⏺ ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (s >= MAX) this.stop(); }, 500);
    } catch (e) { console.warn(e); this.rec = null; this.toast('🎥 Vídeo', 'No se ha podido empezar a grabar'); }
  }
  stop() {
    const rec = this.rec; if (!rec) return; this.rec = null; clearInterval(this.timer); this.btn.textContent = '🔴'; this.btn.classList.remove('rec');
    try { rec.stop(); } catch (_) {} this.onStop?.();
  }
  async save(blob, type) {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    const name = `valde-dron-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${type.includes('mp4') ? 'mp4' : 'webm'}`;
    const size = blob.size > 1e6 ? (blob.size / 1e6).toFixed(1).replace('.', ',') + ' MB' : Math.round(blob.size / 1e3) + ' kB';
    if (!blob.size) { this.toast('🎥 Vídeo', 'El vídeo ha salido vacío'); return; }
    const fs = window.Capacitor?.Plugins?.Filesystem;
    if (fs) {
      try {
        const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = rej; fr.readAsDataURL(blob); });
        await fs.writeFile({ path: 'GTA Valde/' + name, data, directory: 'DOCUMENTS', recursive: true });
        this.toast('🎥 Vídeo guardado', `En el móvil: Documentos › GTA Valde › ${name} (${size})`); return;
      } catch (e) { console.warn(e); }
    }
    const dl = window.claude?.use ? await Promise.race([window.claude.use('downloads').catch(() => null), new Promise(r => setTimeout(() => r(null), 1500))]) : null;
    if (dl) {
      try { await dl.save({ filename: name, data: blob }); this.toast('🎥 Vídeo guardado', `${name} · ${size} en Descargas`); }
      catch (e) { this.toast('🎥 Vídeo', e?.code === 'declined' ? 'No guardado' : 'No se ha podido guardar el vídeo'); }
      return;
    }
    try {
      const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      this.toast('🎥 Vídeo guardado', `${name} · ${size} en Descargas`);
    } catch (_) { this.toast('🎥 Vídeo', 'No se ha podido guardar el vídeo'); }
  }
}
