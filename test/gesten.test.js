// 24.12.2026: Menü beim Gedrückthalten, Vorschläge zur Seite wischen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wischZiel, menueOrt } from '../site/gesten.js';
import { menuePunkte, eintraege, anwenden } from '../site/logic.js';

test('wischen: weit oder mit Schwung gilt, kurz oder zurückgeschoben nicht', () => {
  assert.equal(wischZiel(160, 370), 'rechts');
  assert.equal(wischZiel(-160, 370), 'links');
  assert.equal(wischZiel(-70, 370, -.9), 'links');
  assert.equal(wischZiel(70, 370, 0), null);
  assert.equal(wischZiel(20, 370, 3), null);
  assert.equal(wischZiel(200, 370, -.5), null);
});

const f = { b: 400, h: 800, oben: 60, unten: 40 }, m = { b: 256, h: 160 };
test('Menü: unter dem Buch, unten darüber, sonst rückt das Buch; immer im Bild', () => {
  assert.deepEqual(menueOrt({ x: 16, y: 200, b: 110, h: 165 }, m, f), { x: 16, y: 375, hebe: 0, links: true, darunter: true });
  assert.deepEqual(menueOrt({ x: 280, y: 560, b: 104, h: 160 }, m, f), { x: 128, y: 390, hebe: 0, links: false, darunter: false });
  for (const r of [{ x: 16, y: -80, b: 368, h: 130 }, { x: 16, y: 720, b: 368, h: 130 }, { x: 16, y: 100, b: 368, h: 500 }, { x: 390, y: 300, b: 104, h: 160 }]) {
    const o = menueOrt(r, m, f);
    assert.ok(o.x >= 12 && o.x + m.b <= f.b - 12 && o.y >= f.oben && o.y + m.h <= f.h - f.unten, JSON.stringify([r, o]));
  }
});

const stand = { gelesen: [{ id: 'g', titel: 'G', autor: 'A', status: 'gelesen', jahrGelesen: 2025, nr: 1 }, { id: 'l', titel: 'L', autor: 'A', status: 'gelesen', jahrGelesen: 2026, nr: 1, liestGerade: true }],
  leseliste: [{ id: 'w', titel: 'W', autor: 'A', status: 'leseliste', nr: 1, nochKaufen: true }], runden: [{ name: 'R', buecher: [{ id: 'v', titel: 'V', autor: 'A' }] }] };
const punkt = (b, art, name) => menuePunkte({ b, art }, 2026).find((p) => p.name === name);
const tue = (p) => anwenden(stand, eintraege(p.aktionen.map((aktion) => ({ aktion })), 0, () => String(Math.random())));

test('Menü: passende Punkte je Buch, jede Aktion wirkt', () => {
  const v = stand.runden[0].buecher[0], w = stand.leseliste[0], [g, l] = stand.gelesen;
  assert.deepEqual(menuePunkte({ b: v, art: 'vorschlag' }, 2026).map((p) => p.name), ['liste', 'schon', 'weg']);
  assert.equal(tue(punkt(v, 'vorschlag', 'liste')).leseliste.length, 2);
  assert.equal(tue(punkt(v, 'vorschlag', 'weg')).runden.length, 0);
  assert.equal(tue(punkt(g, 'buch', 'liste')).leseliste.length, 2);
  assert.ok(!tue(punkt(l, 'buch', 'fertig')).gelesen.find((b) => b.id === 'l').liestGerade);
  assert.ok(!tue(punkt(w, 'buch', 'gekauft')).leseliste[0].nochKaufen);
  assert.equal(punkt({ ...w, nochKaufen: undefined }, 'buch', 'kaufen').aktionen[0].an, true);
});

test('„Lese ich gerade“ von der Leseliste: erst verschieben, dann markieren, unabhängig von den zufälligen Kennungen', () => {
  for (let i = 0; i < 30; i++) {
    const b = tue(punkt(stand.leseliste[0], 'buch', 'lesend')).gelesen.find((x) => x.id === 'w');
    assert.equal(b.liestGerade, true); assert.equal(b.jahrGelesen, 2026);
  }
});

test('Menü „Fertig gelesen“ sagt dazu, wenn das Buch in ein anderes Jahr rückt (24.12.2026)', () => {
  const punkt = (jahrGelesen) => menuePunkte({ art: 'buch', b: { id: 'a', status: 'gelesen', liestGerade: true, jahrGelesen } }, 2026).find((p) => p.name === 'fertig');
  assert.equal(punkt(2026).meldung, 'Fertig gelesen');
  assert.equal(punkt(2025).meldung, 'Fertig gelesen, zählt zu 2026');
  assert.equal(punkt(2025).aktionen.length, 2);
});
