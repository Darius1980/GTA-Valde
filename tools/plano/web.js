// (3.1.18) El plano en la web de Darío: da a la página lo mismo que le daba Claude (window.claude.use 'db', 'user',
// 'comments') pero contra plano.php. La página (app.js) casi no cambia: los datos llegan preguntando cada pocos segundos.
window.PLANO_WEB = true;
{
  const API = 'plano.php', LS = 'valde.plano.idk';
  const rnd = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
  // id y clave de este navegador; ?k=id.clave (enlace personal que da Darío) los trae de otro dispositivo
  let idk = null; try { idk = JSON.parse(localStorage.getItem(LS) || 'null'); } catch {}
  const q = new URLSearchParams(location.search).get('k');
  if (q && /^[a-z0-9]{12,40}\.[a-z0-9]{16,80}$/.test(q)) { const [id, key] = q.split('.'); idk = { id, key }; history.replaceState(null, '', location.pathname); }
  if (!idk?.id || !idk?.key) idk = { id: rnd(20), key: rnd(32) };
  try { localStorage.setItem(LS, JSON.stringify(idk)); } catch {}
  const H = { 'X-Plano-Id': idk.id, 'X-Plano-Key': idk.key };
  let rev = 0, cols = {}, names = {}, me = { role: 'visit' }, first = null, timer = 0, failing = false;
  const subs = new Set();
  const docSnap = (c, id) => { const v = cols[c]?.[id]; return { id, exists: v !== undefined, data: () => v === undefined ? undefined : JSON.parse(JSON.stringify(v)) }; };
  const colSnap = c => ({ docs: Object.keys(cols[c] || {}).map(id => docSnap(c, id)) });
  async function poll() {
    clearTimeout(timer);
    try {
      const r = await fetch(API + '?op=all&rev=' + rev, { headers: H, cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json(), roleWas = me.role; me = j.me || me; failing = false;
      if (j.cols) { cols = j.cols; names = j.names || {}; rev = j.rev; subs.forEach(f => f()); }
      if (first) { first(); first = null; }
      else if ((roleWas === 'owner') !== (me.role === 'owner')) location.reload(); // la sesión de Darío caducó o empezó en otra pestaña
    } catch (e) { if (!failing) { failing = true; subs.forEach(f => f(e)); } }
    timer = setTimeout(poll, document.hidden ? 20000 : 4000);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  const ready = new Promise(res => { first = res; }); poll();
  async function post(body) {
    const r = await fetch(API, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' });
    let j = {}; try { j = await r.json(); } catch {}
    if (!r.ok) { const e = new Error(j.error || ('HTTP ' + r.status)); e.code = j.falta || r.status; throw e; }
    return j;
  }
  const write = async (body) => { const j = await post(body); setTimeout(poll, 50); return j; };
  const db = {
    collection: c => ({
      doc: id => ({
        id,
        set: doc => write({ op: 'set', col: c, id, doc }).then(() => { (cols[c] ||= {})[id] = doc; }),
        delete: () => write({ op: 'del', col: c, id }).then(() => { if (cols[c]) delete cols[c][id]; }),
        get: async () => { await ready; return docSnap(c, id); },
        onSnapshot: (cb, err) => { const f = e => e ? err?.(e) : cb(docSnap(c, id)); subs.add(f); ready.then(() => f()); return () => subs.delete(f); },
      }),
      onSnapshot: (cb, err) => { const f = e => e ? err?.(e) : cb(colSnap(c)); subs.add(f); ready.then(() => f()); return () => subs.delete(f); },
    }),
  };
  const user = {
    isOwner: async () => { await ready; return me.role === 'owner'; }, canEdit: async () => { await ready; return me.role === 'owner'; },
    id: async () => idk.id, profiles: async ids => Object.fromEntries(ids.map(i => [i, { name: names[i] || '' }])),
  };
  const comments = { // «Generar el juego»: lo lanza plano.php en GitHub, sin Claude
    web: true,
    canSendToClaude: async () => { await ready; return me.role === 'owner' ? 'available' : 'off'; },
    anchorFor: async () => null, create: async () => {},
    generar: () => post({ op: 'generar' }), estado: () => post({ op: 'estado' }), gh: (token) => post({ op: 'gh', token }),
  };
  window.claude = { use: async n => n === 'db' ? db : n === 'user' ? user : n === 'comments' ? comments : null };
  window.planoWeb = { post, ready, me: () => me, link: id => post({ op: 'link', id }) };

  // entrar como Darío (la contraseña del panel de administración) y salir
  ready.then(() => {
    const hd = document.querySelector('header'), box = document.createElement('span'); box.id = 'webLogin'; hd.appendChild(box);
    const pn = document.getElementById('pideName'); if (pn) pn.hidden = false;
    if (me.role === 'owner') {
      box.innerHTML = '<button id="wOut" class="gen" title="Salir del modo Darío">Salir</button>';
      box.querySelector('#wOut').onclick = async () => { await post({ op: 'logout' }).catch(() => {}); location.reload(); };
    } else {
      box.innerHTML = '<button id="wIn" class="gen" title="Solo para Darío">Entrar</button><form id="wForm" hidden><input id="wPass" type="password" placeholder="Contraseña del panel" autocomplete="current-password" aria-label="Contraseña"><button class="go">Entrar</button></form>';
      const f = box.querySelector('#wForm');
      box.querySelector('#wIn').onclick = () => { f.hidden = !f.hidden; if (!f.hidden) box.querySelector('#wPass').focus(); };
      f.onsubmit = async e => {
        e.preventDefault(); const st = document.getElementById('status');
        try { await post({ op: 'login', p: box.querySelector('#wPass').value }); location.reload(); } catch (er) { st.textContent = er.message; }
      };
    }
  });
}
// (3.1.19, Darío) enlace a la guía con capturas
{ const guia = () => { const h = document.querySelector('#howto'); if (h && !document.getElementById('guiaLink')) h.insertAdjacentHTML('afterend', '<a id="guiaLink" href="guia.html" target="_blank" rel="noopener" style="font-weight:600;color:inherit;margin-left:10px;white-space:nowrap">📖 Guía</a>'); };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', guia); else guia(); }
