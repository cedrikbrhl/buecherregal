// 24.12.2026: Fenster herunterziehen und „Rückgängig“ statt Rückfrage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bezier, etappen, gehtZu, tempo } from '../site/blatt.js';
import { faellig } from '../site/logic.js';

test('zu geht es nach weitem Zug oder mit Schwung, nicht nach kurzem Zug oder Umkehr', () => {
  assert.equal(gehtZu(120, 0), true);
  assert.equal(gehtZu(40, .9), true);
  assert.equal(gehtZu(70, 0), false);
  assert.equal(gehtZu(200, -.6), false);
});
test('wer vor dem Loslassen stillhält, gibt keinen Schwung mit', () => {
  assert.equal(tempo([[0, 0], [20, 60]], 300), 0);
  assert.ok(tempo([[0, 0], [20, 30], [40, 60]], 45) > 1);
});
test('die drei Rollbereiche ergeben zusammen genau den ganzen Weg', () => {
  const summe = etappen(bezier('cubic-bezier(.24, .23, .16, 1)'), 560).reduce((a, t) => a + t.stufen.at(-1)[1], 0);
  assert.ok(Math.abs(summe - 1) < 1e-6);
});
test('eine zurücknehmbare Änderung wartet, alle anderen gehen sofort hoch', () => {
  const offen = [{ id: 'a' }, { id: 'b', bis: 5000 }, { id: 'c', bis: 900 }, { id: 'd', bis: 9e9 }];
  assert.deepEqual(faellig(offen, 1000).map((x) => x.id), ['a', 'c', 'd']);
});
