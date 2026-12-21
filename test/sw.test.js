// Review 21.12.2026: Die Trainings-App liegt unter derselben Adresse (cedrikbrhl.github.io).
// Der Service Worker darf nur eigene Caches (regal-…) löschen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

test('aktivieren löscht nur alte eigene Caches', async () => {
  const geloescht = [];
  const hoerer = {};
  let warten;
  const self = { addEventListener: (n, f) => { hoerer[n] = f; }, skipWaiting() {}, clients: { claim() {} } };
  const caches = {
    keys: async () => ['regal-v0', 'regal-v1', 'regal-cover-v1', 'tt-v3', 'cover-v1'],
    delete: async (n) => { geloescht.push(n); return true; },
  };
  vm.runInNewContext(readFileSync(new URL('../site/sw.js', import.meta.url), 'utf8'), { self, caches, location: { origin: 'x' } });
  hoerer.activate({ waitUntil: (p) => { warten = p; } });
  await warten;
  assert.deepEqual(geloescht.sort(), ['regal-v0']);
});

test('App benutzt eigene Namen für Speicher und Cover-Cache', () => {
  const app = readFileSync(new URL('../site/app.js', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /localStorage\.(getItem|setItem|removeItem)\('(?!br-)/);
  assert.doesNotMatch(app, /caches\.open\('(?!regal-)/);
});
