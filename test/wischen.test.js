// Cedrik, 26.12.2026: „Durch die Leiste wischen und bei loslassen die Stelle öffnen wie in iOS 27“
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stelleUnter, leisteWischen } from '../site/leiste.js';

test('die Fläche steht mittig unter dem Finger und bleibt in der Leiste', () => {
  assert.equal(stelleUnter(50, 0, 100, 4), 0);
  assert.equal(stelleUnter(175, 0, 100, 4), 1.25);
  assert.equal(stelleUnter(-30, 0, 100, 4), 0);
  assert.equal(stelleUnter(900, 0, 100, 4), 3);
});

/** Leiste mit vier Feldern zu 100 × 50, oben bei y = 700. */
function aufbau({ gewaehlt = 0, platz = String(gewaehlt) } = {}) {
  const hoerer = {}, stil = platz === null ? {} : { '--i': platz }, geholt = [], klassen = new Set(), geklickt = [], gezeigt = [];
  const leiste = {
    isConnected: true,
    style: { setProperty: (k, v) => { stil[k] = v; }, getPropertyValue: (k) => stil[k] ?? '', removeProperty: (k) => { delete stil[k]; } },
    classList: { add: (k) => klassen.add(k), remove: (k) => klassen.delete(k) },
    animate: (bilder, wie) => geholt.push([bilder, wie]),
    getBoundingClientRect: () => ({ top: 700, bottom: 750 }),
    querySelectorAll: () => felder,
  };
  const felder = [0, 1, 2, 3].map((i) => ({
    getAttribute: () => (i === gewaehlt ? 'page' : null),
    getBoundingClientRect: () => ({ left: i * 100, width: 100 }),
    click: () => geklickt.push(i),
  }));
  const wurzel = { addEventListener: (art, f) => { hoerer[art] = f; } };
  leisteWischen(wurzel, 'nav', 'button', { zeige: (l, i) => gezeigt.push(i) });
  const los = (art, x, y, mehr = {}) => hoerer[art]({ pointerId: 1, isPrimary: true, pointerType: 'touch', clientX: x, clientY: y, target: { closest: () => leiste }, ...mehr });
  return { hoerer, stil, geholt, klassen, geklickt, gezeigt, leiste, los };
}

test('ziehen und loslassen öffnet das Feld unter dem Finger, und zwar erst beim Loslassen', () => {
  const a = aufbau();
  a.los('pointerdown', 50, 720); a.los('pointermove', 120, 720); a.los('pointermove', 260, 725);
  assert.ok(a.klassen.has('zieht'));
  assert.equal(+a.stil['--i'], 2.1);
  assert.equal(a.gezeigt.at(-1), 2);
  assert.deepEqual(a.geklickt, []);
  a.los('pointerup', 260, 725);
  assert.deepEqual(a.geklickt, [2]);
  assert.ok(!a.klassen.has('zieht'));
});

// Cedrik, 26.12.2026: „die Fläche ist sehr träge“. Ein Übergang fing bei jeder Bewegung neu an, die Fläche hing ein halbes Feld zurück.
test('beim Ziehen klebt die Fläche am Finger: kein Übergang auf ihrem Platz', () => {
  const regel = readFileSync(new URL('../site/app.css', import.meta.url), 'utf8').match(/nav\.zieht::before ?\{([^}]*)\}/)[1];
  const dauer = regel.match(/transition: ?([^;}]*)/)[1];
  assert.doesNotMatch(dauer, /translate|all/);
  assert.match(dauer, /^transform /); // nur das Abheben ist weich
  assert.doesNotMatch(regel, /translateX/);
});

test('zu Beginn holt der Finger die Fläche einmal weich heran, danach nicht mehr', () => {
  const a = aufbau({ gewaehlt: 3 });
  a.los('pointerdown', 50, 720); a.los('pointermove', 60, 720); a.los('pointermove', 80, 720); a.los('pointermove', 180, 720);
  assert.equal(a.geholt.length, 1);
  const [bilder, wie] = a.geholt[0];
  assert.deepEqual(bilder.translate, ['290px', '0px']); // Feld 3 steht bei 300, der Finger will 10
  assert.equal(wie.composite, 'add');
  assert.equal(wie.pseudoElement, '::before');
  assert.ok(wie.duration <= 200);
});

test('normales Tippen bleibt dem Knopf überlassen', () => {
  const a = aufbau();
  a.los('pointerdown', 250, 720); a.los('pointermove', 254, 722); a.los('pointerup', 254, 722);
  assert.deepEqual(a.geklickt, []);
  assert.deepEqual(a.gezeigt, []);
  let geschluckt = false;
  a.hoerer.click({ isTrusted: true, target: { closest: () => a.leiste }, preventDefault: () => { geschluckt = true; }, stopPropagation() {} });
  assert.equal(geschluckt, false);
});

test('weit weg von der Leiste oder abgebrochen: alles springt zurück, nichts öffnet sich', () => {
  for (const ende of ['pointerup', 'pointercancel']) {
    const a = aufbau({ gewaehlt: 1 });
    a.los('pointerdown', 150, 720); a.los('pointermove', 350, 720);
    a.los('pointermove', 350, ende === 'pointerup' ? 500 : 720);
    a.los(ende, 350, ende === 'pointerup' ? 500 : 720);
    assert.deepEqual(a.geklickt, []);
    assert.equal(a.gezeigt.at(-1), 1);
    assert.equal(+a.stil['--i'], 1);
  }
});

test('setzt das Stylesheet den Platz (News Hub), bleibt nach dem Loslassen nichts am Element stehen', () => {
  const a = aufbau({ platz: null });
  a.los('pointerdown', 50, 720); a.los('pointermove', 260, 720); a.los('pointerup', 260, 720);
  assert.deepEqual(a.geklickt, [2]);
  assert.equal(a.stil['--i'], undefined);
});

test('beim Öffnen meldet die Geste das Feld noch einmal ohne „zieht“, damit die App aufräumen kann', () => {
  const a = aufbau();
  a.los('pointerdown', 50, 720); a.los('pointermove', 260, 720);
  const vorher = a.gezeigt.length;
  a.los('pointerup', 260, 720);
  assert.deepEqual(a.gezeigt.slice(vorher), [2]);
});

test('zurück auf dem alten Feld losgelassen: nichts öffnet sich, der Klick des iPhones danach zählt nicht', () => {
  const a = aufbau();
  a.los('pointerdown', 50, 720); a.los('pointermove', 150, 720); a.los('pointermove', 40, 720); a.los('pointerup', 40, 720);
  assert.deepEqual(a.geklickt, []);
  let geschluckt = false;
  a.hoerer.click({ isTrusted: true, target: { closest: () => a.leiste }, preventDefault: () => { geschluckt = true; }, stopPropagation() {} });
  assert.equal(geschluckt, true);
});

test('die App bindet die Geste ein, und die Leiste gibt die Bewegung nicht ans Rollen ab', () => {
  const lies = (f) => readFileSync(new URL(`../site/${f}`, import.meta.url), 'utf8');
  assert.match(lies('app.js'), /leisteWischen\(/);
  assert.match(lies('app.css'), /nav \{[^}]*touch-action: none/);
});
