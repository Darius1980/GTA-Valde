// (3.2.26, Darío: «algunos usuarios dicen que el juego les echa de repente; son de iPhone») registro de cierres
// inesperados. Mientras se juega, cada 5 s se apunta en localStorage cómo va la partida (dónde, calidad, fps, memoria
// de la tarjeta, errores). Si la página se cierra bien (pagehide) el apunte se borra; si el navegador mata la pestaña
// (en iPhone, casi siempre por memoria) no le da tiempo, y al volver a abrir el juego encontramos el apunte y lo
// mandamos a cierres.php del servidor. Darío lo ve en admin.php → «Cierres inesperados».
import { VERSION } from './novedades.js';
import { origin } from './report.js';

const KEY = 'valde.alive', URL_ = 'https://valdesantamaria.com/gta-valde/cierres.php';
const ls = { get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) { return null; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (_) {} }, del() { try { localStorage.removeItem(KEY); } catch (_) {} } };

export function startCrashLog({ info, renderer, name, canvas }) {
  if (window.claude?.use) return; // dentro de claude.ai no hay servidor
  const web = /^https?:$/.test(location.protocol) && !/github\.io$/.test(location.hostname) && !window.Capacitor;
  const srv = web ? new URL('cierres.php', location.href).href : URL_;
  const prev = ls.get();
  if (prev?.last && prev.v) { // la vez anterior el juego no se cerró bien
    const body = { ...prev, gap: Math.round((Date.now() - prev.last) / 1000) };
    setTimeout(() => fetch(srv, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true }).catch(() => {}), 8000);
  }
  const rec = { t0: Date.now(), v: VERSION, o: origin(), ua: navigator.userAgent.slice(0, 220), scr: `${screen.width}x${screen.height}@${Math.round((devicePixelRatio || 1) * 100) / 100}`, dm: navigator.deviceMemory || null, errs: [], bg: false, lost: 0, peakTex: 0, peakGeo: 0 };
  const save = () => ls.set(rec);
  const beat = () => {
    try {
      const i = info(), m = renderer.info.memory;
      Object.assign(rec, { last: Date.now(), x: Math.round(i.x), z: Math.round(i.z), place: String(i.place || '').slice(0, 60), mode: i.mode, q: i.quality, fps: i.fps, tex: m.textures, geo: m.geometries, name: String(name() || '').slice(0, 30) });
      rec.peakTex = Math.max(rec.peakTex, m.textures); rec.peakGeo = Math.max(rec.peakGeo, m.geometries);
      if (performance.memory) rec.heap = Math.round(performance.memory.usedJSHeapSize / 1e6);
    } catch (_) { rec.last = Date.now(); }
    save();
  };
  beat(); setInterval(() => { if (!document.hidden) beat(); }, 5000);
  addEventListener('pagehide', () => ls.del()); // cierre normal (o recarga): no es un fallo
  addEventListener('pageshow', e => { if (e.persisted) { rec.last = Date.now(); save(); } }); // vuelve de la caché del navegador
  document.addEventListener('visibilitychange', () => { rec.bg = document.hidden; rec.bgAt = document.hidden ? Date.now() : null; if (!document.hidden) rec.last = Date.now(); save(); });
  const err = s => { rec.errs.push(String(s).slice(0, 240)); if (rec.errs.length > 5) rec.errs.shift(); save(); };
  addEventListener('error', e => err(`${e.message} @ ${(e.filename || '').split('/').pop()}:${e.lineno}`));
  addEventListener('unhandledrejection', e => err('promesa: ' + (e.reason?.message || e.reason)));
  canvas?.addEventListener('webglcontextlost', () => { rec.lost++; save(); });
}
