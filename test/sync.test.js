import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSync, encodeContent, decodeContent, readLinkToken, readLink, linkFuer, repoPruefen, kuerzelPruefen, STANDARD_REPO, SyncError } from '../site/sync.js';

function fakeFetch(antworten) {
  const anfragen = [];
  const f = async (url, opts = {}) => {
    anfragen.push({ url, ...opts });
    if (!antworten.length) throw new TypeError('offline');
    const [status, body] = antworten.shift();
    return { status, ok: status >= 200 && status < 300, json: async () => body,
      arrayBuffer: async () => new TextEncoder().encode(typeof body === 'string' ? body : JSON.stringify(body)).buffer };
  };
  f.anfragen = anfragen;
  return f;
}
const inhalt = (daten, sha) => ({ sha, content: encodeContent(daten).replace(/(.{10})/g, '$1\n') });

test('Umlaute gehen hin und zurück', () => {
  assert.deepEqual(decodeContent(encodeContent({ t: 'Bücher – Größe' })), { t: 'Bücher – Größe' });
});

test('Verbindungslink', () => {
  assert.equal(readLinkToken('#sync=github_pat_ABC_123'), 'github_pat_ABC_123');
  assert.equal(readLinkToken('#anders'), null);
});

test('Verbindungslink mit eigenem Repository (Lauras Regal, 21.12.2026)', async () => {
  assert.deepEqual(readLink('#sync=tok_1'), { token: 'tok_1', repo: null, kuerzel: null });
  assert.deepEqual(readLink('#sync=tok_1&repo=laura-muster/regal'), { token: 'tok_1', repo: 'laura-muster/regal', kuerzel: null });
  assert.deepEqual(readLink('#sync=tok_1&repo=kaputt'), { token: 'tok_1', repo: null, kuerzel: null });
  assert.equal(readLink('#anders'), null);
  assert.equal(linkFuer('https://x.de/b/', 'tok_1', STANDARD_REPO), 'https://x.de/b/#sync=tok_1');
  assert.equal(linkFuer('https://x.de/b/', 'tok_1', 'laura-muster/regal'), 'https://x.de/b/#sync=tok_1&repo=laura-muster/regal');
  assert.equal(repoPruefen(' https://github.com/laura-muster/regal.git '), 'laura-muster/regal');
  assert.equal(repoPruefen('a/b/c'), null);
  const f = fakeFetch([[404, {}]]);
  await createSync({ token: 'x', repo: 'laura-muster/regal', fetch: f }).ladeStand();
  assert.match(f.anfragen[0].url, /repos\/laura-muster\/regal\/contents\/stand\.json/);
});

test('ladeStand: Kopf, Repository, 404 → null', async () => {
  const f = fakeFetch([[404, {}], [200, inhalt({ version: 1, gelesen: [] }, 's')]]);
  const s = createSync({ token: 'x', fetch: f });
  assert.equal(await s.ladeStand(), null);
  assert.deepEqual(await s.ladeStand(), { version: 1, gelesen: [] });
  assert.match(f.anfragen[0].url, /repos\/cedrikbrhl\/buecherregal-daten\/contents\/stand\.json/);
  assert.equal(f.anfragen[0].headers.Authorization, 'Bearer x');
  assert.equal(f.anfragen[0].headers['X-GitHub-Api-Version'], '2022-11-28');
});

test('Fehlerarten', async () => {
  await assert.rejects(createSync({ token: 'x', fetch: fakeFetch([[401, {}]]) }).ladeStand(), (e) => e instanceof SyncError && e.kind === 'auth');
  await assert.rejects(createSync({ token: 'x', fetch: fakeFetch([]) }).ladeStand(), (e) => e.kind === 'offline');
  await assert.rejects(createSync({ token: 'x', fetch: fakeFetch([[500, {}]]) }).ladeStand(), (e) => e.kind === 'other');
});

test('senden hängt an, nach 409 neu geladen und nochmal', async () => {
  const alt = { id: 'a', zeit: '1', aktion: { id: 'b', aktion: 'bewerten', zahl: 3 } };
  const neu = { id: 'n', zeit: '2', aktion: { id: 'b', aktion: 'bewerten', zahl: 5 } };
  const f = fakeFetch([[200, inhalt({ version: 1, aenderungen: [] }, 's1')], [409, {}],
    [200, inhalt({ version: 1, aenderungen: [alt] }, 's2')], [201, {}]]);
  const q = await createSync({ token: 'x', fetch: f }).senden([neu]);
  assert.deepEqual(q.map((x) => x.id), ['a', 'n']);
  const puts = f.anfragen.filter((a) => a.method === 'PUT');
  assert.equal(puts.length, 2);
  const body = JSON.parse(puts[1].body);
  assert.equal(body.sha, 's2');
  assert.deepEqual(decodeContent(body.content).aenderungen.map((x) => x.id), ['a', 'n']);
});

test('senden: schon alles drin → kein PUT; leere Datei wird angelegt', async () => {
  const x = { id: 'n', zeit: '2', aktion: {} };
  const f = fakeFetch([[200, inhalt({ version: 1, aenderungen: [x] }, 's')]]);
  await createSync({ token: 'x', fetch: f }).senden([x]);
  assert.equal(f.anfragen.filter((a) => a.method === 'PUT').length, 0);
  const g = fakeFetch([[404, {}], [201, {}]]);
  await createSync({ token: 'x', fetch: g }).senden([x]);
  assert.equal(JSON.parse(g.anfragen[1].body).sha, undefined);
});

test('ladeAenderungen: fehlende Datei → leer', async () => {
  assert.deepEqual(await createSync({ token: 'x', fetch: fakeFetch([[404, {}]]) }).ladeAenderungen(), []);
});

test('coverDaten holt die Rohdatei', async () => {
  const f = fakeFetch([[200, 'JPEG']]);
  const d = await createSync({ token: 'x', fetch: f }).coverDaten('ab c.jpg');
  assert.equal(new TextDecoder().decode(d), 'JPEG');
  assert.match(f.anfragen[0].url, /contents\/cover\/ab%20c\.jpg/);
  assert.equal(f.anfragen[0].headers.Accept, 'application/vnd.github.raw');
});

test('Buchstabe im Kreis oben rechts kommt über den Link mit (22.12.2026)', () => {
  assert.deepEqual(readLink('#sync=tok_1&name=E'), { token: 'tok_1', repo: null, kuerzel: 'E' });
  assert.deepEqual(readLink('#sync=tok_1&repo=laura-muster/regal&name=l'), { token: 'tok_1', repo: 'laura-muster/regal', kuerzel: 'L' });
  assert.equal(readLink('#sync=tok_1&name=%3Cb%3E').kuerzel, 'B');
  assert.equal(kuerzelPruefen(' ém '), 'ÉM');
  assert.equal(kuerzelPruefen('Erika'), 'ER');
  assert.equal(kuerzelPruefen('1!'), null);
  assert.equal(kuerzelPruefen(''), null);
  assert.equal(linkFuer('https://x.de/b/', 'tok_1', STANDARD_REPO, 'E'), 'https://x.de/b/#sync=tok_1&name=E');
  assert.equal(linkFuer('https://x.de/b/', 'tok_1', 'laura-muster/regal', 'L'), 'https://x.de/b/#sync=tok_1&repo=laura-muster/regal&name=L');
});

test('GitHub-Pause wegen zu vieler Anfragen ist kein Schlüsselfehler (22.12.2026)', async () => {
  const grenze = [403, { message: 'API rate limit exceeded for user ID 1.' }];
  await assert.rejects(createSync({ token: 'x', fetch: fakeFetch([grenze]) }).ladeStand(), (e) => e.kind === 'limit');
  await assert.rejects(createSync({ token: 'x', fetch: fakeFetch([[429, {}]]) }).ladeStand(), (e) => e.kind === 'limit');
  const beimSchreiben = [[404, {}], [403, { message: 'You have exceeded a secondary rate limit.' }]];
  await assert.rejects(createSync({ token: 'x', fetch: fakeFetch(beimSchreiben) }).senden([{ id: '1', zeit: 'a' }]), (e) => e.kind === 'limit');
  const ohneRecht = [403, { message: 'Resource not accessible by personal access token' }];
  await assert.rejects(createSync({ token: 'x', fetch: fakeFetch([ohneRecht]) }).ladeStand(), (e) => e.kind === 'auth');
});
