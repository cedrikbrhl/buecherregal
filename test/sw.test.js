// Review 21.12.2026: Die Trainings-App liegt unter derselben Adresse (cedrikbrhl.github.io).
// Der Service Worker darf nur eigene Caches (regal-…) löschen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

test('aktivieren löscht nur alte eigene Caches', async () => {
  const quelle = readFileSync(new URL('../site/sw.js', import.meta.url), 'utf8');
  const aktuell = quelle.match(/NAME = '([^']+)'/)[1];
  const geloescht = [];
  const hoerer = {};
  let warten;
  const self = { addEventListener: (n, f) => { hoerer[n] = f; }, skipWaiting() {}, clients: { claim() {} } };
  const caches = {
    keys: async () => ['regal-v0', 'regal-v1', aktuell, 'regal-cover-v1', 'tt-v3', 'cover-v1'],
    delete: async (n) => { geloescht.push(n); return true; },
  };
  vm.runInNewContext(quelle, { self, caches, location: { origin: 'x' } });
  hoerer.activate({ waitUntil: (p) => { warten = p; } });
  await warten;
  assert.deepEqual(geloescht.sort(), ['regal-v0', 'regal-v1']);
});

test('App benutzt eigene Namen für Speicher und Cover-Cache', () => {
  const app = readFileSync(new URL('../site/app.js', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /localStorage\.(getItem|setItem|removeItem)\('(?!br-)/);
  assert.doesNotMatch(app, /caches\.open\('(?!regal-)/);
});

// 22.12.2026: Ohne Netz kam das alte sync.js statt der Fassung mit Versionsnummer, und die App startete nicht.
const seite = 'https://x.test/regal/';
function ohneNetz(gespeichert) {
  const hoerer = {};
  const ohneSuche = (u) => u.split('?')[0];
  const caches = {
    match: async (r, o = {}) => gespeichert.find((u) => (o.ignoreSearch ? ohneSuche(u) === ohneSuche(r.url) : u === r.url)),
  };
  const self = { addEventListener: (n, f) => { hoerer[n] = f; }, skipWaiting() {} };
  vm.runInNewContext(readFileSync(new URL('../site/sw.js', import.meta.url), 'utf8'),
    { self, caches, URL, location: { origin: 'https://x.test' }, fetch: async () => { throw new TypeError('offline'); } });
  return async (pfad) => {
    let antwort;
    hoerer.fetch({ request: { url: seite + pfad, method: 'GET' }, respondWith: (p) => { antwort = p; } });
    return antwort;
  };
}

test('ohne Netz: genau die verlangte Fassung, nicht eine alte ohne Versionsnummer', async () => {
  const hole = ohneNetz([seite + 'sync.js', seite + 'sync.js?v=2']);
  assert.equal(await hole('sync.js?v=2'), seite + 'sync.js?v=2');
});

test('ohne Netz: Seite mit Zusatz in der Adresse findet die gespeicherte Seite', async () => {
  assert.equal(await ohneNetz([seite + 'index.html'])('index.html?x=1'), seite + 'index.html');
});

test('Installation speichert jedes Modul mit genau der Adresse, unter der es geladen wird', () => {
  const lies = (n) => readFileSync(new URL(`../site/${n}`, import.meta.url), 'utf8');
  const schale = lies('sw.js').match(/SCHALE = \[([^\]]*)\]/)[1];
  const module = ['app.js', 'sync.js', 'logic.js', 'suche.js', 'gesten.js'].flatMap((n) => [...lies(n).matchAll(/from '\.\/([^']+)'/g)].map((m) => m[1]));
  assert.ok(module.length >= 4);
  for (const m of new Set(module)) assert.ok(schale.includes(`'${m}'`), `${m} fehlt in SCHALE`);
  assert.equal(new Set(module.map((m) => m.split('?v=')[1])).size, 1, 'alle Module mit derselben Versionsnummer');
});
