// Bücherregal: Seite auch ohne Netz öffnen. Immer zuerst das Netz, sonst die gespeicherte Fassung.
// Module mit genau der Adresse, unter der app.js und sync.js sie laden (22.12.2026). Neue Versionsnummer: hier mitändern
// und NAME hochzählen; test/sw.test.js prüft das.
const NAME = 'regal-v9';
const SCHALE = ['./', 'index.html', 'app.css', 'app.js', 'logic.js?v=2026-12-26d', 'sync.js?v=2026-12-26d', 'suche.js?v=2026-12-26d', 'blatt.js?v=2026-12-26d', 'gesten.js?v=2026-12-26d', 'leiste.js?v=2026-12-26d', 'manifest.webmanifest', 'symbol.png'];

self.addEventListener('install', (e) => { e.waitUntil(caches.open(NAME).then((c) => c.addAll(SCHALE.map((u) => new Request(u, { cache: 'reload' }))))); self.skipWaiting(); });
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
  }).catch(async () => (await caches.match(e.request)) ?? caches.match(e.request, { ignoreSearch: true })));
});
