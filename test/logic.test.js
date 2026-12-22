import { test } from 'node:test';
import assert from 'node:assert/strict';
import { anwenden, lesejahr, hoehenStapel, buchDicke, regalGenres, farbLegende, startUeberblick, vergleichText, sortiert, suche, seitenZahl, zusammenAenderungen, rundeTitel, stoebern, filtern, initialen, fertigAktionen } from '../site/logic.js';

let n = 0;
const buch = (titel, o = {}) => ({ id: o.id ?? `id-${++n}`, titel, autor: o.autor ?? 'A', status: o.status ?? 'gelesen',
  jahrGelesen: o.jahr === undefined ? 2026 : o.jahr, nr: o.nr ?? null, eingetragen: o.eingetragen ?? '2026-12-19', ...o.mehr });
const standAus = (buecher, runden = []) => ({ version: 1, erzeugt: 'x', jahr: 2026, cover: {},
  gelesen: buecher.filter((b) => b.status === 'gelesen'), leseliste: buecher.filter((b) => b.status === 'leseliste'), runden });
const ae = (id, zeit, aktion) => ({ id, zeit, aktion });

test('Startseite wie Logik.start', () => {
  const lesend = buch('Jetzt', { mehr: { liestGerade: true } });
  const k = buch('Kaufen', { status: 'leseliste', jahr: null, nr: 1, mehr: { nochKaufen: true } });
  const l2 = buch('Als Zweites', { status: 'leseliste', jahr: null, nr: 3 });
  const l1 = buch('Als Erstes', { status: 'leseliste', jahr: null, nr: 2 });
  const alt = buch('Alt', { jahr: 2025, nr: 1, mehr: { seiten: '300 Seiten' } }), alt2 = buch('Alt2', { jahr: 2025, nr: 2 });
  const neu1 = buch('Neu1', { nr: 1, mehr: { seiten: '382' } }), neu2 = buch('Neu2', { nr: 2, mehr: { seiten: 'XIV, 204 S.' } });
  const runden = [{ name: 'Runde 2', buecher: [buch('V2', { status: 'leseliste', jahr: null })] }, { name: 'Runde 1', buecher: [] }];
  const s = startUeberblick(standAus([lesend, k, l2, l1, alt, alt2, neu1, neu2], runden), 3);
  assert.deepEqual(s.lesend.map((b) => b.titel), ['Jetzt']);
  assert.deepEqual(s.naechste.map((b) => b.titel), ['Als Erstes', 'Als Zweites']);
  assert.equal(s.diesesJahr.buecher, 2);
  assert.equal(s.diesesJahr.seiten, 382 + 204);
  assert.equal(s.vorjahr.buecher, 2);
  assert.equal(vergleichText(s.diesesJahr, s.vorjahr), 'So viele wie 2025');
  assert.equal(vergleichText({ jahr: 2026, buecher: 5 }, { jahr: 2025, buecher: 2 }), '3 mehr als 2025');
  assert.equal(vergleichText({ jahr: 2026, buecher: 1 }, { jahr: 2025, buecher: 2 }), '1 weniger als 2025');
  assert.equal(vergleichText({ jahr: 2026, buecher: 1 }, null), null);
  // Ein angefangenes Jahr nicht mit einem ganzen vergleichen (am 1. Januar stand sonst „38 weniger als 2026“)
  assert.equal(vergleichText({ jahr: 2027, buecher: 0 }, { jahr: 2026, buecher: 38 }, true), '2026 waren es 38');
  assert.equal(vergleichText({ jahr: 2027, buecher: 0 }, { jahr: 2026, buecher: 1 }, true), '2026 war es 1');
  assert.equal(vergleichText({ jahr: 2027, buecher: 0 }, null, true), null);
  assert.equal(s.rundeName, 'Runde 2');
  const leer = startUeberblick(standAus([]));
  assert.equal(leer.diesesJahr.buecher, 0); assert.equal(leer.vorjahr, null); assert.equal(leer.rundeName, null);
});

test('seitenZahl wie Logik.seitenZahl', () => {
  assert.equal(seitenZahl('382'), 382);
  assert.equal(seitenZahl('364 S.'), 364);
  assert.equal(seitenZahl('6 Bände'), null);
  assert.equal(seitenZahl(null), null);
});

test('sortiert: Gelesen neuestes Jahr und höchste Nr zuerst, Leseliste Nr 1 zuerst, Kaufen ans Ende', () => {
  const a = buch('a', { jahr: 2025, nr: 5 }), b = buch('b', { jahr: 2026, nr: 1 }), c = buch('c', { jahr: 2026, nr: 2 });
  assert.deepEqual(sortiert([a, b, c]).map((x) => x.titel), ['c', 'b', 'a']);
  const k = buch('k', { status: 'leseliste', jahr: null, nr: 1, mehr: { nochKaufen: true } });
  const l = buch('l', { status: 'leseliste', jahr: null, nr: 2 }), m = buch('m', { status: 'leseliste', jahr: null, nr: 3 });
  assert.deepEqual(sortiert([m, k, l]).map((x) => x.titel), ['l', 'm', 'k']);
});

test('mehrere Änderungen in Reihenfolge der Zeit', () => {
  const b = buch('B', { id: 'b' });
  const s = anwenden(standAus([b]), [ae('2', '2026-12-21T10:00:02Z', { id: 'b', aktion: 'bewerten', zahl: 5 }),
    ae('1', '2026-12-21T10:00:01Z', { id: 'b', aktion: 'bewerten', zahl: 3 })]);
  assert.equal(s.gelesen[0].bewertung, 5);
  assert.equal(b.bewertung, undefined, 'Original bleibt unverändert');
});

test('Änderung für fehlendes Buch wird ignoriert', () => {
  const s = anwenden(standAus([buch('B', { id: 'b' })]), [ae('1', 't', { id: 'weg', aktion: 'bewerten', zahl: 4 })]);
  assert.equal(s.gelesen.length, 1);
});

test('Aktionen wie Regal.anwenden', () => {
  const st = standAus([buch('G', { id: 'g', nr: 1 }), buch('L', { id: 'l', status: 'leseliste', jahr: null, nr: 1 }),
    buch('L2', { id: 'l2', status: 'leseliste', jahr: null, nr: 2, mehr: { nochKaufen: true } })]);
  let s = anwenden(st, [ae('1', 't1', { id: 'l', aktion: 'status', text: 'gelesen', jahr: 2026 })]);
  assert.equal(s.leseliste.length, 1);
  const l = s.gelesen.find((b) => b.id === 'l');
  assert.equal(l.jahrGelesen, 2026); assert.equal(l.nr, 2);
  assert.equal(sortiert(s.gelesen)[0].id, 'l', 'neu Gelesenes oben');
  s = anwenden(st, [ae('1', 't1', { id: 'l2', aktion: 'status', text: 'gelesen', jahr: null })]);
  const l2 = s.gelesen.find((b) => b.id === 'l2');
  assert.equal(l2.jahrGelesen, null); assert.equal(l2.nochKaufen, undefined, 'Kaufen-Markierung fällt weg');
  s = anwenden(st, [ae('1', 't', { id: 'g', aktion: 'lesend', an: true }), ae('2', 'u', { id: 'g', aktion: 'notiz', text: '  Toll ' })]);
  assert.equal(s.gelesen[0].liestGerade, true); assert.equal(s.gelesen[0].notiz, 'Toll');
  s = anwenden(st, [ae('1', 't', { id: 'l2', aktion: 'kaufen', an: false }), ae('2', 'u', { id: 'g', aktion: 'bewerten', zahl: 0 })]);
  assert.equal(s.leseliste.find((b) => b.id === 'l2').nochKaufen, undefined);
  assert.equal(s.gelesen[0].bewertung, undefined);
  s = anwenden(st, [ae('1', 't', { id: 'g', aktion: 'jahr', jahr: 2024 })]);
  assert.equal(s.gelesen[0].jahrGelesen, 2024);
  s = anwenden(st, [ae('1', 't', { id: 'l', aktion: 'bewerten', zahl: 3 })]);
  assert.equal(s.leseliste.find((b) => b.id === 'l').bewertung, undefined, 'Leseliste kann nicht bewertet werden');
});

test('annehmen und ablehnen entfernen den Vorschlag aus der Runde', () => {
  const v = buch('V', { id: 'v', status: 'leseliste', jahr: null, mehr: { runde: 'R', grund: 'weil' } });
  const w = buch('W', { id: 'w', status: 'leseliste', jahr: null, mehr: { runde: 'R' } });
  const st = standAus([], [{ name: 'R', buecher: [v, w] }]);
  let s = anwenden(st, [ae('1', 't', { id: 'v', aktion: 'annehmen', text: 'leseliste', an: true })]);
  assert.deepEqual(s.runden[0].buecher.map((b) => b.id), ['w']);
  assert.equal(s.leseliste[0].id, 'v'); assert.equal(s.leseliste[0].nochKaufen, true); assert.equal(s.leseliste[0].runde, undefined);
  s = anwenden(st, [ae('1', 't', { id: 'v', aktion: 'annehmen', text: 'gelesen', jahr: 2025 }),
    ae('2', 'u', { id: 'w', aktion: 'ablehnen' })]);
  assert.equal(s.runden.length, 0, 'leere Runde verschwindet');
  assert.equal(s.gelesen[0].jahrGelesen, 2025);
});

test('neu erscheint in der Leseliste am Ende, doppelt nur einmal', () => {
  const st = standAus([buch('L', { status: 'leseliste', jahr: null, nr: 4 })]);
  const neu = { id: 'n1', zeit: 't', neu: { buchId: 'B1', titel: 'Neu', autor: 'X', status: 'leseliste', kaufen: true, coverUrl: 'https://c/1.jpg' } };
  const s = anwenden(st, [neu, { ...neu, id: 'n2' }]);
  assert.equal(s.leseliste.length, 2);
  const b = s.leseliste.find((x) => x.id === 'B1');
  assert.equal(b.nr, 5); assert.equal(b.nochKaufen, true); assert.equal(b.coverUrl, 'https://c/1.jpg');
  const g = anwenden(st, [{ id: 'n3', zeit: 't', neu: { buchId: 'B2', titel: 'G', autor: '', status: 'gelesen', jahr: 2026, sterne: 4 } }]);
  assert.equal(g.gelesen[0].bewertung, 4); assert.equal(g.gelesen[0].autor, 'Unbekannt');
});

test('suche ohne Akzente in Titel und Autor', () => {
  const l = [buch('Der Leuchtturm', { autor: 'Anna Moers' }), buch('Élan', { autor: 'Joël Dicker' })];
  assert.deepEqual(suche(l, 'elan').map((b) => b.titel), ['Élan']);
  assert.deepEqual(suche(l, 'joel').map((b) => b.titel), ['Élan']);
  assert.deepEqual(suche(l, 'moers').map((b) => b.titel), ['Der Leuchtturm']);
});

test('zusammenAenderungen nach id, sortiert nach Zeit', () => {
  const z = zusammenAenderungen([ae('a', '1'), ae('b', '3')], [ae('b', '3'), ae('c', '2')]);
  assert.deepEqual(z.map((x) => x.id), ['a', 'c', 'b']);
});

test('Lesejahr wie LesejahrInhalt der Mac-App', () => {
  const b = [
    buch('A1', { jahr: 2024, nr: 1, autor: 'Erika Muster', mehr: { seiten: '200' } }),
    buch('A2', { jahr: 2026, nr: 1, autor: 'Erika Muster', mehr: { seiten: '300 Seiten' } }),
    buch('A3', { jahr: 2026, nr: 2, autor: 'Erika Muster & Hans Probe', mehr: { seiten: '500' } }),
    buch('A4', { jahr: 2026, nr: 3, autor: 'Neu Autor' }),
    buch('Jetzt', { jahr: 2026, mehr: { liestGerade: true, seiten: '900' } }),
    buch('Ohne', { jahr: null }),
    buch('Liste', { status: 'leseliste', jahr: null }),
  ];
  const l = lesejahr(b, 2026, new Date(2026, 1, 10));
  assert.equal(l.fokus, 2026);
  assert.deepEqual(l.jahre.map((j) => [j.jahr, j.buecher]), [[2024, 1], [2025, 0], [2026, 3]]);
  assert.equal(l.werte.buecher, 3);
  assert.equal(l.werte.seiten, 800);
  assert.equal(l.vergleich, '2024 war es 1');       // 2026 läuft noch
  assert.equal(lesejahr(b, 2026, new Date(2027, 0, 1)).vergleich, '2 mehr als 2024');
  assert.equal(l.seitenProBuch, 400);
  assert.equal(l.seitenProTag, 20);               // 800 Seiten bis 10. Februar (41. Tag)
  assert.deepEqual([l.laengstes.buch.titel, l.laengstes.seiten], ['A3', 500]);
  assert.deepEqual([l.neu, l.alle], [2, 3]);       // Hans Probe und Neu Autor zum ersten Mal
  assert.deepEqual(l.mehrfach.map((a) => [a.name, a.anzahl]), [['Erika Muster', 2]]);
  assert.deepEqual(l.mehrfach[0].buecher.map((x) => x.titel), ['A2', 'A3']);
  assert.equal(l.ohne, 1);
  assert.equal(l.erstes, false);
  assert.equal(lesejahr(b, 2025).fokus, 2026);      // Jahr ohne Bücher: das neueste
  const alt = lesejahr(b, 2024);
  assert.equal(alt.erstes, true);
  assert.equal(alt.seitenProTag, 1);                // 200 Seiten über 366 Tage
  assert.equal(alt.vergleich, null);
  assert.equal(lesejahr([], 2026), null);
});

test('Stapel wie Logik.hoehenStapel und Farben wie Logik.regalGenres/farbLegende', () => {
  assert.equal(buchDicke({ seiten: '280' }), 10);
  assert.equal(buchDicke({ seiten: '100' }), 8);           // mindestens 8
  assert.equal(buchDicke({}), 12.5);                       // ohne Seiten wie 350
  const b = [1, 2, 3, 4].map((nr) => buch(`S${nr}`, { nr, mehr: { seiten: '560' } }));   // je 20 dick
  assert.deepEqual(hoehenStapel(b, 45, 2).map((s) => s.map((x) => x.titel)), [['S1', 'S2'], ['S3', 'S4']]);
  assert.deepEqual(hoehenStapel([buch('Dick', { mehr: { seiten: '5000' } })], 45).length, 1);
  const g = [buch('K1', { mehr: { genre: 'Krimi' } }), buch('K2', { mehr: { genre: 'Krimi · Humor' } }),
    buch('R', { mehr: { genre: 'Roman' } }), buch('F', { mehr: { genre: 'Fantasy' } }), buch('O'),
    buch('L', { status: 'leseliste', jahr: null, mehr: { genre: 'Lyrik' } })];
  assert.deepEqual(regalGenres(g, 2), ['Krimi', 'Fantasy']);
  assert.deepEqual(farbLegende(g.slice(0, 5), ['Krimi', 'Fantasy']), [
    { gruppe: 'Krimi', anzahl: 2 }, { gruppe: 'Fantasy', anzahl: 1 }, { gruppe: '', anzahl: 1 }, { gruppe: null, anzahl: 1 }]);
  const l = lesejahr(g, 2026);
  assert.equal(l.stapel.flat().length, 5);
  assert.deepEqual(l.farbGenres.slice(0, 2), ['Krimi', 'Fantasy']);
});

test('Rundentitel kurz: „Runde 2 · 20.12.2026“ statt „Vorschläge vom 20.12.2026, Runde 2“ (22.12.2026)', () => {
  assert.equal(rundeTitel('Vorschläge vom 20.12.2026, Runde 2'), 'Runde 2 · 20.12.2026');
  assert.equal(rundeTitel('Vorschläge vom 20.12.2026'), '20.12.2026');
  assert.equal(rundeTitel('Frühere Vorschläge'), 'Frühere Vorschläge');
  assert.equal(rundeTitel('Sommerlektüre'), 'Sommerlektüre');
  assert.equal(rundeTitel(null), null);
});

test('Stöbern unter der Suche: Genres ab 3, Autor:innen ab 2, Lieblinge und Kaufen (22.12.2026)', () => {
  const b = (id, status, genre, autor, x = {}) => ({ id, titel: id, status, genre, autor, ...x });
  const l = [
    b('a', 'gelesen', 'Krimi · Humor', 'Erika Muster', { bewertung: 5 }),
    b('b', 'gelesen', 'Krimi', 'Erika Muster & Max Probe'),
    b('c', 'leseliste', 'Krimi', 'Max Probe', { nochKaufen: true }),
    b('d', 'gelesen', 'Roman', 'Lina Test', { bewertung: 4 }),
    b('e', 'vorschlag', 'Krimi', 'Erika Muster'),
  ];
  const s = stoebern(l);
  assert.deepEqual(s.genres, [{ name: 'Krimi', anzahl: 3 }]);
  assert.deepEqual(s.autoren, [{ name: 'Erika Muster', anzahl: 2 }, { name: 'Max Probe', anzahl: 2 }]);
  assert.equal(s.lieblinge, 1);
  assert.equal(s.kaufen, 1);
  assert.deepEqual(filtern(l, { art: 'genre', wert: 'Krimi' }).map((x) => x.id), ['a', 'b', 'c']);
  assert.deepEqual(filtern(l, { art: 'autor', wert: 'Max Probe' }).map((x) => x.id), ['b', 'c']);
  assert.deepEqual(filtern(l, { art: 'lieblinge' }).map((x) => x.id), ['a']);
  assert.deepEqual(filtern(l, { art: 'kaufen' }).map((x) => x.id), ['c']);
});

test('Initialen aus Vor- und Nachname (22.12.2026)', () => {
  assert.equal(initialen('Erika Muster'), 'EM');
  assert.equal(initialen('Anna de la Probe-Test'), 'AP');
  assert.equal(initialen('J. R. Muster'), 'JM');
  assert.equal(initialen('Homer'), 'H');
  assert.equal(initialen('  élise  maier '), 'ÉM');
  assert.equal(initialen(''), '');
});

test('suche: gebogener Apostroph und ss statt ß (22.12.2026)', () => {
  const l = [{ titel: "Käpt'n Muster", autor: 'Erika Muster' }, { titel: 'Große Reise', autor: 'Max Muster' }];
  assert.deepEqual(suche(l, 'Käpt’n').map((b) => b.titel), ["Käpt'n Muster"]);
  assert.deepEqual(suche(l, 'grosse').map((b) => b.titel), ['Große Reise']);
  assert.deepEqual(suche(l, 'große').map((b) => b.titel), ['Große Reise']);
});

test('Fertig gelesen: zählt zum Jahr, in dem das Buch beendet wurde (22.12.2026)', () => {
  const b = { id: 'x', status: 'gelesen', liestGerade: true, jahrGelesen: 2026, nr: 3 };
  assert.deepEqual(fertigAktionen(b, 2026), [{ id: 'x', aktion: 'lesend', an: false }]);
  assert.deepEqual(fertigAktionen(b, 2027), [{ id: 'x', aktion: 'jahr', jahr: 2027 }, { id: 'x', aktion: 'lesend', an: false }]);
});
