// (3.3.36, Darío: «que cuando el móvil entre a la web lo analice y le diga si es apto para jugar, apto en calidad baja o
// no apto; hay gente a la que le da fallo al entrar») prueba del aparato antes de descargar el mapa. Mira:
//  - si hay WebGL 2 y las capacidades que usa el juego (16 texturas por sombreador, imágenes de 4096 px),
//  - la memoria del aparato (Chrome en Android la dice: 0,5–8 GB) y el límite de memoria de la pestaña,
//  - la tarjeta gráfica (si es un dibujo por software o una de las muy viejas),
//  - una prueba gráfica de ~1 s: dibuja 8 capas de un sombreador parecido al del suelo sobre 1 Mpx y mide los ms,
//  - y si las veces anteriores el juego se cerró cargando o al poco de empezar (en iPhone es la mejor pista: no dice
//    cuánta memoria tiene, y lo que falla ahí es la memoria).
// Resultado: alta / media / baja (apto, con esa calidad) o no (no apto, aunque se puede intentar igual). Con la calidad
// en «Auto» el juego empieza con la recomendada; el resultado se apunta en el registro de cierres (admin «Cierres»).
import * as THREE from 'three';

const KEY = 'valde.apt';
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isMobile = matchMedia('(pointer: coarse)').matches;
const RANK = { no: 0, baja: 1, media: 2, alta: 3 };
const lower = (a, b) => (RANK[a] <= RANK[b] ? a : b);

// historial de arranques: cada carga apunta un intento; al empezar a jugar 90 s se da por bueno; si se cierra la página
// a propósito (pagehide) tampoco cuenta como fallo
const hist = { get() { try { const h = JSON.parse(localStorage.getItem(KEY) || '{}'); return h && typeof h === 'object' ? h : {}; } catch (_) { return {}; } },
  set(h) { try { localStorage.setItem(KEY, JSON.stringify(h)); } catch (_) {} } };

// antes de crear el dibujante del juego: sin WebGL 2 three.js ni arranca
export function probeGL() {
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2');
    if (!gl) return { ok: false, why: 'Tu navegador no tiene WebGL 2 (los gráficos 3D que usa el juego). Actualiza el navegador o prueba con Chrome.' };
    const out = { ok: true, units: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS), maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE) };
    const di = gl.getExtension('WEBGL_debug_renderer_info');
    out.gpu = String(di ? gl.getParameter(di.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).slice(0, 90);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return out;
  } catch (e) { return { ok: false, why: 'No se han podido abrir los gráficos 3D (' + (e.message || e) + ').' }; }
}

// prueba gráfica en la tarjeta del juego (sin abrir otro contexto: en iPhone hay pocos)
function bench(renderer) {
  const S = 1024, rt = new THREE.WebGLRenderTarget(S, S, { depthBuffer: false });
  const n = 256, d = new Uint8Array(n * n * 4); for (let i = 0; i < d.length; i++) d[i] = (i * 2654435761) >>> 24;
  const tex = new THREE.DataTexture(d, n, n); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    uniforms: { t: { value: tex }, k: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D t; uniform float k; varying vec2 vUv;
      void main(){ vec2 p = vUv * 7. + k; vec3 c = vec3(0.);
        for (int i = 0; i < 6; i++) { vec4 a = texture2D(t, p * (1. + float(i) * .37)); c += a.rgb * sin(p.x * 3.1 + a.a * 6.) * cos(p.y * 2.3 - a.g); p = p.yx * 1.13 + a.rg; }
        gl_FragColor = vec4(abs(c) / 6., .2); }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(quad); const cam = new THREE.Camera();
  const px = new Uint8Array(4), ac = renderer.autoClear; renderer.autoClear = false;
  const frame = () => { renderer.setRenderTarget(rt); renderer.clear(); for (let i = 0; i < 8; i++) { mat.uniforms.k.value = i * 0.11; renderer.render(sc, cam); } renderer.readRenderTargetPixels(rt, S >> 1, S >> 1, 1, 1, px); };
  const times = [];
  try {
    frame(); // compila el sombreador y sube la textura
    const t0 = performance.now();
    while (times.length < 12 && performance.now() - t0 < 1200) { const a = performance.now(); frame(); times.push(performance.now() - a); }
  } finally { renderer.setRenderTarget(null); renderer.autoClear = ac; rt.dispose(); tex.dispose(); mat.dispose(); quad.geometry.dispose(); }
  times.sort((a, b) => a - b);
  return times.length ? Math.round(times[times.length >> 1]) : 999;
}

// el informe: { level, title, why[], ms, ... }
export function evaluate(renderer, gl0) {
  const r = { level: 'alta', why: [], gpu: gl0?.gpu || '', cores: navigator.hardwareConcurrency || null, mem: navigator.deviceMemory || null,
    heapMax: performance.memory ? Math.round(performance.memory.jsHeapSizeLimit / 1e6) : null, ios: isIOS, mobile: isMobile };
  const cap = (lv, why) => { r.level = lower(r.level, lv); if (why) r.why.push(why); };
  // capacidades que el juego necesita
  if (gl0?.units && gl0.units < 16) cap('no', `la tarjeta gráfica solo admite ${gl0.units} texturas a la vez (el suelo del juego usa 16)`);
  if (gl0?.maxTex && gl0.maxTex < 4096) cap('baja', `imágenes de como mucho ${gl0.maxTex} px`);
  const g = r.gpu.toLowerCase();
  if (/swiftshader|llvmpipe|software|basic render/.test(g)) cap('no', 'no hay tarjeta gráfica: el navegador dibuja con el procesador (activa la aceleración por hardware)');
  else if (/mali-[45]\d\d|mali-t[67]|adreno \(tm\) [34]\d\d|powervr sgx|powervr rogue g[e6]|videocore/.test(g)) cap('baja', 'tarjeta gráfica antigua');
  // memoria
  if (r.mem != null) {
    if (r.mem <= 2) cap('no', `tiene ${r.mem} GB de memoria (el mapa necesita unos 4)`);
    else if (r.mem <= 4) cap('baja', `${r.mem} GB de memoria`);
    else if (r.mem < 8 && isMobile) cap('media', `${r.mem} GB de memoria`);
  }
  if (r.heapMax != null && r.heapMax < 800) cap(r.heapMax < 500 ? 'no' : 'baja', `el navegador deja ${r.heapMax} MB a la pestaña`);
  if (r.cores != null && r.cores <= 2) cap('baja', `procesador de ${r.cores} núcleos`);
  // en iPhone el navegador da poca memoria a cada pestaña, sea cual sea el modelo
  if (isIOS) cap('media', 'en iPhone y iPad el navegador da poca memoria a cada pestaña');
  // prueba gráfica (8 capas de 1 Mpx con un sombreador parecido al del suelo)
  try { r.ms = bench(renderer); } catch (e) { r.ms = null; r.why.push('la prueba gráfica falló'); }
  if (r.ms != null) {
    if (r.ms > 90) cap('no', `la prueba gráfica tarda ${r.ms} ms (iría a menos de 10 imágenes por segundo)`);
    else if (r.ms > 35) cap('baja', `gráficos lentos (${r.ms} ms en la prueba)`);
    else if (r.ms > 14) cap('media', `gráficos de gama media (${r.ms} ms en la prueba)`);
  }
  // las veces anteriores
  const h = hist.get(), at = (h.tries || []).filter(t => t && !t.ok && !t.closed && Date.now() - t.t < 14 * 864e5);
  const fails = []; for (let i = (h.tries || []).length - 1; i >= 0; i--) { const t = h.tries[i]; if (t.ok) break; if (!t.closed && at.includes(t)) fails.push(t); }
  r.fails = fails.length; r.okBefore = !!h.okAt;
  if (fails.length) {
    const lv = fails[0].lv || r.level; // la calidad con la que se cayó la última vez
    const where = fails[0].ph === 'juego' ? 'al poco de empezar a jugar' : 'mientras cargaba';
    if (fails.length >= 3 || (fails.length >= 2 && lv === 'baja')) cap('no', `el juego se ha cerrado ${fails.length} veces seguidas ${where}, también en calidad baja`);
    else cap(lv === 'alta' ? 'media' : 'baja', `la última vez el juego se cerró ${where} (en calidad ${lv})`);
  }
  r.title = { alta: 'Tu dispositivo es apto para jugar', media: 'Apto para jugar en calidad media', baja: 'Apto para jugar, pero en calidad baja', no: 'Tu dispositivo no parece apto para el juego' }[r.level];
  return r;
}

// cada carga apunta un intento; mark('juego') al primer dibujo, ok() tras 90 s jugando
export const attempt = {
  start(lv) { const h = hist.get(); h.tries = (h.tries || []).slice(-5); h.tries.push({ t: Date.now(), lv, ph: 'carga' }); hist.set(h);
    addEventListener('pagehide', () => { const h2 = hist.get(), t = h2.tries?.[h2.tries.length - 1]; if (t && !t.ok) { t.closed = 1; hist.set(h2); } }); },
  mark(ph) { const h = hist.get(), t = h.tries?.[h.tries.length - 1]; if (t) { t.ph = ph; hist.set(h); } },
  level(lv) { const h = hist.get(), t = h.tries?.[h.tries.length - 1]; if (t) { t.lv = lv; hist.set(h); } },
  ok() { const h = hist.get(), t = h.tries?.[h.tries.length - 1]; if (t) t.ok = 1; h.okAt = Date.now(); hist.set(h); },
};

// la tarjeta en la pantalla de carga. Devuelve la calidad con la que empezar ('alta' | 'media' | 'baja')
// quality = la que tiene puesta el jugador ('auto' o una fija)
export async function showAptitud({ renderer, gl0, quality, onApply }) {
  const box = document.createElement('div'); box.id = 'apt'; box.className = 'chk';
  box.innerHTML = '<div class="at">🔍 Comprobando tu dispositivo…</div><div class="ad">Gráficos, memoria y cierres anteriores</div>';
  const mp = document.getElementById('maps'); mp?.parentNode.insertBefore(box, mp);
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 30)));
  let r; try { r = evaluate(renderer, gl0); } catch (e) { r = { level: 'media', title: 'No se ha podido comprobar del todo', why: [String(e.message || e)] }; }
  const icon = { alta: '✅', media: '✅', baja: '🟡', no: '⛔' }[r.level];
  const rec = r.level === 'no' ? 'baja' : r.level;
  const fixed = quality !== 'auto' && RANK[quality] > RANK[rec]; // el jugador tiene puesta una calidad más alta que la recomendada
  box.className = 'res ' + r.level;
  const dets = [r.gpu && r.gpu.replace(/^ANGLE \(|\)$/g, '').slice(0, 60), r.mem && `${r.mem} GB`, r.cores && `${r.cores} núcleos`, r.ms != null && `prueba ${r.ms} ms`].filter(Boolean).join(' · ');
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const tip = r.level === 'no' ? 'Puedes intentarlo igualmente en calidad baja y con la versión ligera del mapa. Cierra antes otras apps y pestañas.'
    : r.level === 'baja' ? (quality === 'auto' ? 'Empezamos en calidad baja (se ve menos lejos, con menos detalle y sin sombras). Cierra otras apps y pestañas para que vaya mejor.' : '')
    : r.level === 'media' ? (quality === 'auto' ? 'Empezamos en calidad media.' : '') : '';
  box.innerHTML = `<div class="at">${icon} ${esc(r.title)}</div>`
    + (r.why.length ? `<div class="aw">${r.why.slice(0, 3).map(esc).join(' · ')}</div>` : '')
    + (tip ? `<div class="ad">${esc(tip)}</div>` : '')
    + (fixed ? `<div class="ad">Tienes puesta la calidad ${esc(quality)}; para este dispositivo recomendamos <b>${rec}</b>.</div>` : '')
    + `<div class="ab">${r.level === 'no' ? '<button class="go">Intentar igualmente</button>' : fixed ? `<button class="use">Usar calidad ${rec}</button>` : ''}${fixed ? `<button class="keep">Seguir en ${esc(quality)}</button>` : ''}</div>`
    + (dets ? `<div class="ax">${esc(dets)}</div>` : '');
  window.__crashEv?.(`aptitud: ${r.level} · ${r.why.join('; ').slice(0, 70)} · ${r.ms ?? '-'} ms`);
  let start = quality === 'auto' ? rec : quality;
  const needClick = r.level === 'no' || fixed;
  if (needClick && !navigator.webdriver) {
    document.getElementById('lmsg').textContent = r.level === 'no' ? 'Esperando a que elijas' : 'Elige la calidad';
    start = await new Promise(res => box.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      res(b.classList.contains('keep') ? quality : b.classList.contains('go') ? 'baja' : rec);
    }));
    if (start !== quality && quality !== 'auto') onApply?.(start); // fija la calidad elegida
    box.querySelector('.ab')?.remove(); document.getElementById('lmsg').textContent = 'Cargando…';
  }
  attempt.start(start);
  box.dataset.level = r.level;
  return { start, report: r };
}
