// Bücherregal: Seite auch ohne Netz öffnen. Immer zuerst das Netz, sonst die gespeicherte Fassung.
const NAME = 'regal-v1';
const SCHALE = ['./', 'index.html', 'app.css', 'app.js', 'logic.js', 'sync.js', 'suche.js', 'manifest.webmanifest', 'symbol.png'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(NAME).then((c) => c.addAll(SCHALE))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  // Nur eigene Caches: Die Trainings-App liegt unter derselben Adresse.
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('regal-') && n !== NAME && n !== 'regal-cover-v1').map((n) => caches.delete(n)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/demo/')) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const k = r.clone(); caches.open(NAME).then((c) => c.put(e.request, k)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
