import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sucheOpenLibrary } from '../site/suche.js';

const antwort = (docs) => async (url) => ({ ok: true, status: 200, url, json: async () => ({ docs }) });

test('Felder aus Open Library, deutsche ISBN und deutsche Ausgaben zuerst', async () => {
  let gefragt;
  const f = async (url) => { gefragt = url; return antwort([
    { title: 'The Name of the Wind', author_name: ['Patrick Rothfuss'], isbn: ['9780756404741'], cover_i: 1, first_publish_year: 2007, language: ['eng'] },
    { title: 'Der Name des Windes', subtitle: 'Die Königsmörder-Chronik', author_name: ['Patrick Rothfuss', 'X'], isbn: ['9780000000001', '9783608938159'], cover_i: 8231856, first_publish_year: 2008, language: ['ger'] },
  ])(url); };
  const t = await sucheOpenLibrary('Der Name des Windes', 'Rothfuss', f);
  assert.match(gefragt, /^https:\/\/openlibrary\.org\/search\.json\?q=Der\+Name\+des\+Windes\+Rothfuss&lang=de&limit=20&fields=/);
  assert.deepEqual(t[0], { titel: 'Der Name des Windes', untertitel: 'Die Königsmörder-Chronik', autor: 'Patrick Rothfuss, X',
    info: 'Erstmals 2008', isbn: '9783608938159', coverUrl: 'https://covers.openlibrary.org/b/id/8231856-M.jpg' });
  assert.equal(t[1].titel, 'The Name of the Wind');
  assert.equal(t[1].untertitel, null);
});

test('ohne Autor, ohne Cover, ohne ISBN', async () => {
  let gefragt;
  const t = await sucheOpenLibrary('Momo', '', async (url) => { gefragt = url; return antwort([{ title: 'Momo' }])(url); });
  assert.match(gefragt, /\?q=Momo&lang=de&/);
  assert.deepEqual(t, [{ titel: 'Momo', untertitel: null, autor: 'Unbekannt', info: null, isbn: null, coverUrl: null }]);
});

test('leere oder kaputte Antwort → []', async () => {
  assert.deepEqual(await sucheOpenLibrary('x', '', antwort([])), []);
  assert.deepEqual(await sucheOpenLibrary('x', '', async () => ({ ok: false, status: 500, json: async () => ({}) })), []);
});

test('ohne Netz → Fehler mit Text', async () => {
  await assert.rejects(sucheOpenLibrary('x', '', async () => { throw new TypeError('x'); }), /Keine Verbindung/);
});
