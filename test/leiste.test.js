// 26.12.2026: Leiste nur mit Symbolen, Herunterziehen zum Aktualisieren, Auswahl im Bücherstapel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { zugAnteil, naechstes } from '../site/gesten.js';

test('Leiste: nur Symbole, aber jedes hat einen Namen zum Vorlesen', () => {
  const html = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
  const knoepfe = [...html.matchAll(/<button[^>]*data-tab="([^"]+)"[^>]*>([\s\S]*?)<\/button>/g)];
  assert.deepEqual(knoepfe.map((k) => k[1]), ['start', 'gelesen', 'leseliste', 'vorschlaege', 'neu']);
  for (const [ganz, , innen] of knoepfe) {
    assert.match(ganz, /aria-label="[^"]+"/);
    assert.equal(innen.replace(/<[^>]*>/g, '').trim(), '');
  }
});

test('Herunterziehen: voll ab 75 Punkten, nie über 1, nach unten gerollt zählt nicht', () => {
  assert.equal(zugAnteil(0), 0);
  assert.equal(zugAnteil(37.5), .5);
  assert.equal(zugAnteil(75), 1);
  assert.equal(zugAnteil(200), 1);
  assert.equal(zugAnteil(-50), 0);
});

test('Bücherstapel: der Tipp trifft das nächste Buch, auch knapp daneben; weit weg keins', () => {
  // Zwei Stapel: links drei dünne Bücher, rechts eins.
  const r = [{ x: 0, y: 90, b: 100, h: 8 }, { x: 0, y: 80, b: 100, h: 8 }, { x: 0, y: 70, b: 100, h: 8 }, { x: 110, y: 78, b: 100, h: 20 }];
  assert.equal(naechstes(50, 84, r), 1);
  assert.equal(naechstes(50, 88.5, r), 1);   // in der Fuge, näher am mittleren
  assert.equal(naechstes(104, 74, r), 2);    // zwischen den Stapeln, näher am linken
  assert.equal(naechstes(150, 60, r), 3);
  assert.equal(naechstes(150, 10, r), -1);
  assert.equal(naechstes(5, 5, []), -1);
});

// Cedrik, 26.12.2026: „eindeutig … und gut aussehen im ausgewählten und abgewählten Zustand“
test('jedes Symbol füllt sich beim Auswählen, „Gelesen“ zeigt drei Bücher statt eines Schranks', () => {
  const nav = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8').match(/<nav>[\s\S]*<\/nav>/)[0];
  const tasten = nav.match(/<button[\s\S]*?<\/button>/g);
  assert.equal(tasten.length, 5);
  for (const t of tasten) assert.match(t, /class="f"/);
  assert.equal(tasten[1].match(/<rect class="f"/g)?.length, 3);
});
