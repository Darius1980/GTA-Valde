// Guarda los ficheros del juego en el móvil: la segunda vez carga sin descargar nada.
// Cada versión publicada usa su propia caché (sw.js?v=...) y borra la anterior.
const C = 'valde-' + (new URL(location).searchParams.get('v') || '0');
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || r.headers.has('range')) return;
  e.respondWith(caches.open(C).then(async c => {
    const hit = await c.match(r, { ignoreSearch: r.mode === 'navigate' });
    if (hit) return hit;
    const res = await fetch(r); if (res.ok) c.put(r, res.clone()); return res;
  }));
});
