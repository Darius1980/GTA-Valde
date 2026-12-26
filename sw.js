// Guarda los ficheros del juego en el móvil: la segunda vez carga sin descargar casi nada.
// La página principal se pide siempre a la red (si hay), así se entera de que hay versión nueva;
// cada versión publicada usa su propia caché (sw.js?v=...) y borra la anterior.
const C = 'valde-' + (new URL(location).searchParams.get('v') || '0');
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || r.headers.has('range')) return;
  const page = r.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('.html') || u.pathname.endsWith('.webmanifest');
  e.respondWith(caches.open(C).then(async c => {
    if (page) { // red primero; sin conexión, la copia guardada
      try { const res = await fetch(r, { cache: 'no-cache' }); if (res.ok) c.put(r, res.clone()); return res; }
      catch (_) { return (await c.match(r, { ignoreSearch: true })) || Response.error(); }
    }
    const hit = await c.match(r);
    if (hit) return hit;
    const res = await fetch(r); if (res.ok) c.put(r, res.clone()); return res;
  }));
});
