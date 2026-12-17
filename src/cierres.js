// (3.2.26, Darío: «algunos usuarios dicen que el juego les echa de repente; son de iPhone») registro de cierres
// inesperados. Mientras se juega, cada 5 s se apunta en localStorage cómo va la partida (dónde, calidad, fps, memoria
// de la tarjeta, errores). Si la página se cierra bien (pagehide) el apunte se borra; si el navegador mata la pestaña
// (en iPhone, casi siempre por memoria) no le da tiempo, y al volver a abrir el juego encontramos el apunte y lo
// mandamos a cierres.php del servidor. Darío lo ve en admin.php → «Cierres inesperados».
import { VERSION } from './novedades.js';
import { origin } from './report.js';

const KEY = 'valde.alive', PEND = 'valde.alive.pend', URL_ = 'https://valdesantamaria.com/gta-valde/cierres.php';
const ls = { get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) { return null; } }, set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (_) {} }, del() { try { localStorage.removeItem(KEY); } catch (_) {} } };

export function startCrashLog({ info, renderer, name, canvas }) {
  if (window.claude?.use) return; // dentro de claude.ai no hay servidor
  const web = /^https?:$/.test(location.protocol) && !/github\.io$/.test(location.hostname) && !window.Capacitor;
  const srv = web ? new URL('cierres.php', location.href).href : URL_;
  // (3.3.30, Darío: «hay móviles a los que no les carga la página») los cierres pendientes van a una cola que no se
  // borra hasta que el servidor dice que los ha recibido. Antes se mandaban a los 8 s y el apunte nuevo machacaba el
  // viejo: si el móvil se volvía a caer al cargar (o sin cobertura), el cierre se perdía y nunca llegaba al admin.
  const prev = ls.get();
  let pend = []; try { pend = JSON.parse(localStorage.getItem(PEND) || '[]'); if (!Array.isArray(pend)) pend = []; } catch (_) { pend = []; }
  if (prev?.last && prev.v) { // la vez anterior el juego no se cerró bien
    pend.push({ ...prev, gap: Math.round((Date.now() - prev.last) / 1000), tries: 0 });
    ls.del();
  }
  pend = pend.filter(r => r && r.v && (r.tries || 0) < 6).slice(-4);
  const savePend = () => { try { if (pend.length) localStorage.setItem(PEND, JSON.stringify(pend)); else localStorage.removeItem(PEND); } catch (_) {} };
  savePend();
  const sendPend = async () => {
    for (const r of [...pend]) {
      r.tries = (r.tries || 0) + 1; savePend();
      try {
        const res = await fetch(srv, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...r, pend: pend.length }), keepalive: true });
        if (res.ok || res.status === 400 || res.status === 429) { pend = pend.filter(x => x !== r); savePend(); }
      } catch (_) {}
    }
  };
  if (pend.length) setTimeout(sendPend, 1500);
  const rec = { t0: Date.now(), v: VERSION, o: origin(), ua: navigator.userAgent.slice(0, 220), scr: `${screen.width}x${screen.height}@${Math.round((devicePixelRatio || 1) * 100) / 100}`, dm: navigator.deviceMemory || null, errs: [], bg: false, lost: 0, peakTex: 0, peakGeo: 0, hist: [], ev: [] };
  // (3.3.10, Darío: «más datos para el log») el aparato (tarjeta gráfica, núcleos, límite de memoria de JS) y, además
  // del último apunte, un historial de los últimos ~3 min (un apunte cada 5 s) y los últimos sucesos (pasar a segundo
  // plano, congelar, perder el WebGL, tirones largos, errores, empezar, calidad...)
  try {
    const gl = renderer.getContext(), di = gl.getExtension('WEBGL_debug_renderer_info');
    rec.gpu = String(di ? gl.getParameter(di.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).slice(0, 90);
    rec.dev = { cores: navigator.hardwareConcurrency || null, maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE), heapMax: performance.memory ? Math.round(performance.memory.jsHeapSizeLimit / 1e6) : null, net: navigator.connection?.effectiveType || null, w: innerWidth, h: innerHeight, pr: Math.round(renderer.getPixelRatio() * 100) / 100 };
  } catch (_) {}
  const save = () => ls.set(rec), sec = () => Math.round((Date.now() - rec.t0) / 1000);
  const ev = (msg) => { const hp = performance.memory ? ` · JS ${Math.round(performance.memory.usedJSHeapSize / 1e6)} MB` : ''; rec.ev.push([sec(), String(msg).slice(0, 110) + hp]); if (rec.ev.length > 90) rec.ev.shift(); save(); };
  window.__crashEv = ev; // otros módulos apuntan sucesos (main.js: empezar, calidad, modo ligero...)
  const beat = () => {
    try {
      const i = info(), m = renderer.info.memory, r = renderer.info.render;
      Object.assign(rec, { last: Date.now(), x: Math.round(i.x), z: Math.round(i.z), place: String(i.place || '').slice(0, 60), mode: i.mode, q: i.quality, fps: i.fps, tex: m.textures, geo: m.geometries, name: String(name() || '').slice(0, 30) });
      rec.peakTex = Math.max(rec.peakTex, m.textures); rec.peakGeo = Math.max(rec.peakGeo, m.geometries);
      if (performance.memory) { rec.heap = Math.round(performance.memory.usedJSHeapSize / 1e6); rec.heapTot = Math.round(performance.memory.totalJSHeapSize / 1e6); }
      rec.hist.push([sec(), rec.x, rec.z, rec.mode || '', rec.fps ?? null, rec.heap ?? null, m.textures, m.geometries, r.calls, Math.round(r.triangles / 1000), document.hidden ? 0 : 1]);
      if (rec.hist.length > 36) rec.hist.shift();
    } catch (_) { rec.last = Date.now(); }
    save();
  };
  beat(); setInterval(() => { if (!document.hidden) beat(); }, 5000);
  ev('empieza');
  addEventListener('pagehide', () => ls.del()); // cierre normal (o recarga): no es un fallo
  addEventListener('pageshow', e => { if (e.persisted) { rec.last = Date.now(); ev('vuelve de la caché'); } }); // vuelve de la caché del navegador
  document.addEventListener('visibilitychange', () => { rec.bg = document.hidden; rec.bgAt = document.hidden ? Date.now() : null; if (!document.hidden) rec.last = Date.now(); else beat(); ev(document.hidden ? 'oculto (segundo plano)' : 'visible otra vez'); });
  document.addEventListener('freeze', () => ev('congelado por el navegador'));
  document.addEventListener('resume', () => ev('descongelado'));
  addEventListener('blur', () => ev('pierde el foco'));
  // tirones: un fotograma de más de 1 s con el juego delante
  let lastF = performance.now(); const tick = (t) => { if (!document.hidden && t - lastF > 1000) ev(`tirón de ${((t - lastF) / 1000).toFixed(1)} s`); lastF = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  const err = s => { rec.errs.push(String(s).slice(0, 240)); if (rec.errs.length > 5) rec.errs.shift(); ev('error: ' + String(s).slice(0, 100)); };
  addEventListener('error', e => err(`${e.message} @ ${(e.filename || '').split('/').pop()}:${e.lineno}`));
  addEventListener('unhandledrejection', e => err('promesa: ' + (e.reason?.message || e.reason)));
  canvas?.addEventListener('webglcontextlost', () => { rec.lost++; ev('perdió el WebGL'); });
  canvas?.addEventListener('webglcontextrestored', () => ev('WebGL recuperado'));
}
