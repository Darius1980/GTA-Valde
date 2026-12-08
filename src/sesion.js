// (3.2.40) Una partida solo se juega en un sitio a la vez. Si se abre el juego en otra pestaña del mismo navegador, o la
// cuenta (con PIN) en otro dispositivo, este deja de guardar y lo dice: si siguieran los dos, cada uno pisaría el dinero y
// las cosas del otro al guardar (así se perdía dinero). Para seguir aquí se recarga, y se coge la partida más nueva.
export const SID = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
let kicked = false, onKick = null;
export const isKicked = () => kicked;
// la pestaña nueva avisa en cuanto empieza a cargar (antes de coger la cuenta) y las demás se paran
try {
  const bc = new BroadcastChannel('valde.sesion');
  bc.onmessage = (e) => { if (e.data?.t === 'hola' && e.data.sid !== SID) kick('tab'); };
  bc.postMessage({ t: 'hola', sid: SID });
} catch (_) {}
export function kick(where) {
  if (kicked) return; kicked = true;
  window.__valdeFrozen = true; // no se guarda nada más desde aquí (save.js, valde.resume, ranking)
  try { onKick?.(where); } catch (_) {}
  const box = document.createElement('div'); box.id = 'sesbox';
  box.innerHTML = `<div><b>${where === 'tab' ? '🗂️ El juego está abierto en otra pestaña' : '📱 Tu cuenta se ha abierto en otro dispositivo'}</b>
    <span>${where === 'tab' ? 'Solo se puede jugar en una pestaña a la vez, para que no se pierda el dinero ni la partida. Esta pestaña ya no guarda nada.'
      : 'Solo se puede jugar con la misma cuenta en un sitio a la vez, para que no se pierdan el dinero, los puntos ni la partida. Aquí ya no se guarda nada; tu partida sigue en el otro dispositivo.'}</span>
    <button>▶️ Jugar aquí</button><small>${where === 'tab' ? 'La otra pestaña dejará de guardar.' : 'Se carga la partida guardada más nueva y el otro dispositivo deja de guardar.'}</small></div>`;
  for (const ev of ['keydown', 'keyup', 'pointerdown', 'touchstart', 'mousedown', 'wheel']) box.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  box.querySelector('button').addEventListener('click', () => { box.querySelector('button').disabled = true; location.reload(); });
  document.body.appendChild(box);
}
// tabs: la pestaña nueva avisa y las demás se paran. account(): {url, id} de la cuenta o null; se pregunta cada 20 s
// (y al volver a la pestaña) si esta sigue siendo la sesión buena
export function startSession({ account, pause }) {
  onKick = () => pause?.();
  if (kicked) pause?.();
  let busy = false;
  const check = async () => {
    const a = account(); if (kicked || busy || !a || document.hidden) return;
    busy = true;
    try {
      const ctl = new AbortController(); setTimeout(() => ctl.abort(), 8000);
      const r = await fetch(a.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'ses', id: a.id, sid: SID }), signal: ctl.signal });
      if (r.ok) { const j = await r.json(); if (j.mine === false) kick('device'); }
    } catch (_) {}
    busy = false;
  };
  setInterval(check, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}
