// Logik der Web-App, gleich wie in der Mac-App (Modell.swift, Regal.anwenden). 21.12.2026.
// Reine Funktionen ohne Browser-Zugriff, damit sie mit node:test geprüft werden können.

const LISTEN = ['gelesen', 'leseliste'];

/** Seitenzahl aus „382“, „364 S.“, „XIV, 204 Seiten“; „6 Bände“ → null (wie Logik.seitenZahl). */
export function seitenZahl(text) {
  if (text == null) return null;
  const t = String(text).trim();
  if (t && /^\d+$/.test(t)) { const n = parseInt(t, 10); return n > 0 ? n : null; }
  if (!/(Seiten|S\.|\bS\b|pages|p\.)/.test(t)) return null;
  const m = t.match(/\d+/);
  const n = m ? parseInt(m[0], 10) : 0;
  return n > 0 ? n : null;
}

/** Reihenfolge wie in der Mac-App: Gelesen neuestes zuerst, Leseliste Nr. 1 zuerst, Kaufen ans Ende. */
export function sortiert(liste) {
  return [...liste].sort((a, b) => {
    if (a.status === 'leseliste' && b.status === 'leseliste' && (a.nochKaufen === true) !== (b.nochKaufen === true)) {
      return a.nochKaufen === true ? 1 : -1;
    }
    const ja = a.jahrGelesen ?? 0, jb = b.jahrGelesen ?? 0;
    if (ja !== jb) return jb - ja;
    const na = a.nr ?? 0, nb = b.nr ?? 0;
    if (na !== nb) return a.status === 'gelesen' ? nb - na : na - nb;
    return (b.eingetragen ?? '').localeCompare(a.eingetragen ?? '');
  });
}

function lesejahre(buecher) {
  const j = new Map();
  for (const b of buecher) {
    if (b.status !== 'gelesen' || b.liestGerade === true || b.jahrGelesen == null) continue;
    if (!j.has(b.jahrGelesen)) j.set(b.jahrGelesen, []);
    j.get(b.jahrGelesen).push(b);
  }
  return [...j.keys()].sort((a, b) => a - b).map((jahr) => {
    const l = j.get(jahr);
    return { jahr, buecher: l.length, seiten: l.reduce((s, b) => s + (seitenZahl(b.seiten) ?? 0), 0) };
  });
}

/** Autorinnen und Autoren aus „A, B & C und D“ (wie Logik.autoren). */
function autoren(a) {
  return String(a ?? '').split(/,|&| und /).map((x) => x.trim()).filter(Boolean);
}

const fertigGelesen = (b) => b.status === 'gelesen' && b.liestGerade !== true;

/** Genres eines Buchs: „Krimi · Humor“ → ["Krimi", "Humor"] (wie Logik.genres). */
const genresVon = (g) => String(g ?? '').split('·').map((x) => x.trim()).filter(Boolean);

/** Dicke eines liegenden Buchs im Stapel (wie Logik.buchDicke): 1/28 Punkt je Seite, mindestens 8, ohne Angabe wie 350. */
export const buchDicke = (b) => Math.max(8, (seitenZahl(b.seiten) ?? 350) / 28);

/** Bücher in Lesereihenfolge auf Stapel bis zur Höhe `hoehe`; dann beginnt rechts ein neuer (wie Logik.hoehenStapel). */
export function hoehenStapel(imJahr, hoehe, luecke = 2) {
  const stapel = [];
  let aktuell = [], h = 0;
  for (const x of [...imJahr].sort((a, b) => (a.nr ?? 0) - (b.nr ?? 0))) {
    const d = buchDicke(x) + luecke;
    if (aktuell.length && h + d > hoehe) { stapel.push(aktuell); aktuell = []; h = 0; }
    aktuell.push(x); h += d;
  }
  if (aktuell.length) stapel.push(aktuell);
  return stapel;
}

/** Die `n` häufigsten ersten Genres aller gelesenen Bücher bekommen eine eigene Farbe (wie Logik.regalGenres). */
export function regalGenres(buecher, n = 6) {
  const z = new Map();
  for (const b of buecher) {
    const g = b.status === 'gelesen' ? genresVon(b.genre)[0] : null;
    if (g) z.set(g, (z.get(g) ?? 0) + 1);
  }
  return [...z].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de')).slice(0, n).map(([g]) => g);
}

/** Farbgruppe: erstes Genre mit eigener Farbe, "" für andere Genres, null ohne Genre (wie Logik.farbGruppe). */
export function farbGruppe(b, farbGenres) {
  const g = genresVon(b.genre)[0];
  if (!g) return null;
  return farbGenres.includes(g) ? g : '';
}

/** Legende: Bücher je Farbgruppe, die meisten zuerst; „Weitere“ und „ohne Genre“ am Ende (wie Logik.farbLegende). */
export function farbLegende(imJahr, farbGenres) {
  const gruppen = imJahr.map((b) => farbGruppe(b, farbGenres));
  const zaehle = (g) => { const n = gruppen.filter((x) => x === g).length; return n ? { gruppe: g, anzahl: n } : null; };
  const farbig = farbGenres.map((g, i) => [zaehle(g), i]).filter(([e]) => e).sort((a, b) => b[0].anzahl - a[0].anzahl || a[1] - b[1]).map(([e]) => e);
  return [...farbig, zaehle(''), zaehle(null)].filter(Boolean);
}

/**
 * Lesejahr wie LesejahrInhalt der Mac-App (21.12.2026): Zahlen des gewählten Jahres, alle Jahre lückenlos
 * für das Balkendiagramm, Kennzahlen und Autor:innen mit mehreren Büchern. Ohne Lesejahr: null.
 */
export function lesejahr(buecher, wunsch, heute = new Date()) {
  const jahre = lesejahre(buecher);
  if (!jahre.length) return null;
  const fokus = jahre.some((w) => w.jahr === wunsch) ? wunsch : jahre[jahre.length - 1].jahr;
  const werte = jahre.find((w) => w.jahr === fokus);
  const vorher = [...jahre].reverse().find((w) => w.jahr < fokus) ?? null;
  const imJahr = buecher.filter((b) => fertigGelesen(b) && b.jahrGelesen === fokus).sort((a, b) => (a.nr ?? 0) - (b.nr ?? 0));
  const voll = [];
  for (let y = jahre[0].jahr; y <= jahre[jahre.length - 1].jahr; y++) voll.push(jahre.find((w) => w.jahr === y) ?? { jahr: y, buecher: 0, seiten: 0 });
  const mitSeiten = imJahr.map((b) => ({ buch: b, seiten: seitenZahl(b.seiten) })).filter((x) => x.seiten);
  const laengstes = mitSeiten.reduce((m, x) => (!m || x.seiten > m.seiten ? x : m), null);
  // Seiten am Tag: im laufenden Jahr bis heute, sonst über das ganze Jahr.
  let seitenProTag = null;
  const jetzt = heute.getFullYear();
  if (werte.seiten > 0 && fokus <= jetzt) {
    const tage = fokus === jetzt
      ? Math.floor((Date.UTC(jetzt, heute.getMonth(), heute.getDate()) - Date.UTC(jetzt, 0, 1)) / 864e5) + 1
      : ((fokus % 4 === 0 && fokus % 100 !== 0) || fokus % 400 === 0 ? 366 : 365);
    seitenProTag = Math.round(werte.seiten / tage);
  }
  const erstesJahr = new Map();
  for (const b of buecher) {
    if (!fertigGelesen(b) || b.jahrGelesen == null) continue;
    for (const a of autoren(b.autor)) erstesJahr.set(a, Math.min(erstesJahr.get(a) ?? b.jahrGelesen, b.jahrGelesen));
  }
  const zaehler = new Map();
  for (const b of imJahr) for (const a of autoren(b.autor)) zaehler.set(a, (zaehler.get(a) ?? 0) + 1);
  const imJahrAutoren = [...zaehler.keys()];
  const mehrfach = [...zaehler].filter(([, n]) => n > 1)
    .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0], 'de'))
    .slice(0, 8)
    .map(([name, anzahl]) => ({ name, anzahl, buecher: imJahr.filter((b) => autoren(b.autor).includes(name)) }));
  return {
    fokus, jahre: voll, werte, vergleich: vergleichText(werte, vorher, fokus === jetzt), imJahr,
    seitenProBuch: mitSeiten.length ? Math.round(mitSeiten.reduce((s, x) => s + x.seiten, 0) / mitSeiten.length) : null,
    seitenProTag, laengstes, erstes: jahre[0].jahr === fokus,
    neu: imJahrAutoren.filter((a) => erstesJahr.get(a) === fokus).length, alle: imJahrAutoren.length,
    mehrfach, laufend: fokus === jetzt,
    farbGenres: regalGenres(buecher), stapel: hoehenStapel(imJahr, 200),
    legende: farbLegende(imJahr, regalGenres(buecher)),
    ohne: buecher.filter((b) => fertigGelesen(b) && b.jahrGelesen == null).length,
  };
}

/** Startseite wie Logik.start. */
export function startUeberblick(stand, anzahl = 6) {
  const buecher = [...stand.gelesen, ...stand.leseliste];
  const jahr = stand.jahr;
  const jahre = lesejahre(buecher);
  const runde = (stand.runden ?? [])[0] ?? null;
  return {
    lesend: sortiert(buecher.filter((b) => b.status === 'gelesen' && b.liestGerade === true)),
    naechste: sortiert(buecher.filter((b) => b.status === 'leseliste' && b.nochKaufen !== true)).slice(0, anzahl),
    jahr,
    diesesJahr: jahre.find((w) => w.jahr === jahr) ?? { jahr, buecher: 0, seiten: 0 },
    vorjahr: jahre.find((w) => w.jahr === jahr - 1) ?? null,
    rundeName: runde?.name ?? null,
    rundeBuecher: (runde?.buecher ?? []).slice(0, anzahl),
  };
}

/** „3 mehr als 2025“, „So viele wie 2025“; im laufenden Jahr nur „2025 waren es 38“, weil es noch nicht fertig ist. null ohne Vorjahr. */
export function vergleichText(w, v, laufend = false) {
  if (!v) return null;
  if (laufend) return `${v.jahr} ${v.buecher === 1 ? 'war' : 'waren'} es ${v.buecher}`;
  const d = w.buecher - v.buecher;
  return d === 0 ? `So viele wie ${v.jahr}` : `${Math.abs(d)} ${d > 0 ? 'mehr' : 'weniger'} als ${v.jahr}`;
}

/** Zum Vergleichen wie Logik.normalisiert: klein, ohne Akzente, „ß“ wie „ss“, Satzzeichen (auch ' und ’) als Leerzeichen. */
const normalisiert = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/ß/g, 'ss').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Suche in Titel, Autor und Reihe; jedes Wort muss vorkommen. */
export function suche(liste, text) {
  const woerter = normalisiert(text).split(' ').filter(Boolean);
  if (!woerter.length) return liste;
  return liste.filter((b) => {
    const h = normalisiert(`${b.titel} ${b.untertitel ?? ''} ${b.autor} ${b.reihe ?? ''}`);
    return woerter.every((w) => h.includes(w));
  });
}

/** Zwei Warteschlangen vereinen: jede id einmal, nach Zeit (dann id) sortiert (wie Abgleich.zusammen). */
export function zusammenAenderungen(a, b) {
  const m = new Map();
  for (const x of [...a, ...b]) if (!m.has(x.id)) m.set(x.id, x);
  return [...m.values()].sort((x, y) => (x.zeit < y.zeit ? -1 : x.zeit > y.zeit ? 1 : x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
}

const heute = () => new Date().toISOString().slice(0, 10);
const gleicheGruppe = (a, b) => a.status === b.status && (a.status !== 'gelesen' || (a.jahrGelesen ?? null) === (b.jahrGelesen ?? null));

function naechsteNr(buecher, status, jahr) {
  const p = buecher.filter((b) => b.status === status && (status !== 'gelesen' || (b.jahrGelesen ?? null) === (jahr ?? null)));
  return Math.max(0, ...p.map((b) => b.nr ?? 0)) + 1;
}

/** Nummern der alten Gruppe ohne Lücken neu vergeben (wie Logik.lueckenSchliessen). */
function lueckenSchliessen(buecher, muster) {
  const gruppe = sortiert(buecher.filter((b) => gleicheGruppe(b, muster)));
  const nr = new Map(gruppe.map((b, i) => [b.id, b.status === 'gelesen' ? gruppe.length - i : i + 1]));
  return buecher.map((b) => (nr.has(b.id) ? { ...b, nr: nr.get(b.id) } : b));
}

function ohneLeer(b) {
  const x = { ...b };
  for (const k of Object.keys(x)) if (x[k] === undefined) delete x[k];
  return x;
}

/** Eine Änderung auf { buecher, runden } anwenden; unpassende Änderungen werden übersprungen (wie Regal.anwenden). */
function eine(z, a) {
  if (a.neu) {
    const n = a.neu;
    if (z.buecher.some((b) => b.id === n.buchId) || !LISTEN.includes(n.status)) return z;
    const jahr = n.status === 'gelesen' ? (n.jahr ?? null) : null;
    const b = ohneLeer({
      id: n.buchId, titel: n.titel, autor: (n.autor ?? '').trim() || 'Unbekannt', status: n.status,
      jahrGelesen: jahr, nr: naechsteNr(z.buecher, n.status, jahr), eingetragen: heute(),
      isbn: n.isbn || undefined, coverUrl: n.coverUrl || undefined,
      nochKaufen: n.status === 'leseliste' && n.kaufen ? true : undefined,
      liestGerade: n.status === 'gelesen' && n.lesend ? true : undefined,
      bewertung: n.status === 'gelesen' && !n.lesend && n.sterne >= 1 && n.sterne <= 5 ? n.sterne : undefined,
    });
    return { ...z, buecher: [...z.buecher, b] };
  }
  const x = a.aktion;
  if (!x) return z;
  if (x.aktion === 'annehmen' || x.aktion === 'ablehnen') {
    const runde = z.runden.find((r) => r.buecher.some((b) => b.id === x.id));
    if (!runde) return z;
    const v = runde.buecher.find((b) => b.id === x.id);
    const runden = z.runden.map((r) => ({ ...r, buecher: r.buecher.filter((b) => b.id !== x.id) })).filter((r) => r.buecher.length);
    if (x.aktion === 'ablehnen') return { ...z, runden };
    if (!LISTEN.includes(x.text)) return z;
    const jahr = x.text === 'gelesen' ? (x.jahr ?? null) : null;
    const b = ohneLeer({ ...v, runde: undefined, status: x.text, jahrGelesen: jahr,
      nochKaufen: x.an === true && x.text === 'leseliste' ? true : undefined,
      nr: naechsteNr(z.buecher, x.text, jahr), eingetragen: heute() });
    return { buecher: [...z.buecher, b], runden };
  }
  const alt = z.buecher.find((b) => b.id === x.id);
  if (!alt) return z;
  const setze = (f) => ({ ...z, buecher: z.buecher.map((b) => (b.id === x.id ? ohneLeer(f({ ...b })) : b)) });
  switch (x.aktion) {
    case 'bewerten':
      if (!(x.zahl >= 0 && x.zahl <= 5) || alt.status !== 'gelesen') return z;
      return setze((b) => ({ ...b, bewertung: x.zahl === 0 ? undefined : x.zahl }));
    case 'kaufen':
      if (alt.status !== 'leseliste') return z;
      return setze((b) => ({ ...b, nochKaufen: x.an === true ? true : undefined }));
    case 'lesend':
      if (alt.status !== 'gelesen') return z;
      return setze((b) => ({ ...b, liestGerade: x.an === true ? true : undefined }));
    case 'notiz': {
      const t = (x.text ?? '').trim();
      return setze((b) => ({ ...b, notiz: t || undefined }));
    }
    case 'jahr': {
      if (alt.status !== 'gelesen' || (alt.jahrGelesen ?? null) === (x.jahr ?? null)) return z;
      const neu = setze((b) => ({ ...b, jahrGelesen: x.jahr ?? null, nr: naechsteNr(z.buecher, 'gelesen', x.jahr ?? null) }));
      return { ...neu, buecher: lueckenSchliessen(neu.buecher, alt) };
    }
    case 'status': {
      const s = x.text;
      if (!LISTEN.includes(s) || alt.status === s) {
        return s === 'gelesen' && alt.status === 'gelesen' ? eine(z, { aktion: { ...x, aktion: 'jahr' } }) : z;
      }
      const jahr = s === 'gelesen' ? (x.jahr ?? null) : null;
      const neu = setze((b) => ({ ...b, status: s, jahrGelesen: jahr, nr: naechsteNr(z.buecher, s, jahr),
        nochKaufen: s === 'leseliste' ? b.nochKaufen : undefined, liestGerade: s === 'gelesen' ? b.liestGerade : undefined }));
      return { ...neu, buecher: lueckenSchliessen(neu.buecher, alt) };
    }
    default:
      return z;
  }
}

/** Stand vom Mac plus noch nicht übernommene Änderungen vom iPhone; das Original bleibt unverändert. */
export function anwenden(stand, aenderungen) {
  let z = { buecher: [...stand.gelesen, ...stand.leseliste], runden: stand.runden ?? [] };
  for (const a of zusammenAenderungen(aenderungen, [])) z = eine(z, a);
  return { ...stand, gelesen: z.buecher.filter((b) => b.status === 'gelesen'),
    leseliste: z.buecher.filter((b) => b.status === 'leseliste'), runden: z.runden };
}

/** Kurzer Titel einer Vorschlagsrunde: „Vorschläge vom 20.12.2026, Runde 2“ wird „Runde 2 · 20.12.2026“,
 *  die erste Runde eines Tages nur das Datum; andere Namen bleiben (Cedrik, 22.12.2026). */
export function rundeTitel(name) {
  const m = /^Vorschläge vom (\d{2}\.\d{2}\.\d{4})(?:, Runde (\d+))?$/.exec(name ?? '');
  if (!m) return name;
  return m[2] ? `Runde ${m[2]} · ${m[1]}` : m[1];
}

// Stöbern unter der Suche (Cedrik, 22.12.2026): wie die Seitenleiste der Mac-App,
// Genres ab 3 Büchern und Autor:innen ab 2 Büchern aus Gelesen und Leseliste.
const eigene = (l) => l.filter((b) => b.status === 'gelesen' || b.status === 'leseliste');
function haeufigkeit(werte) {
  const z = new Map();
  for (const w of werte) z.set(w, (z.get(w) ?? 0) + 1);
  return [...z].map(([name, anzahl]) => ({ name, anzahl }))
    .sort((a, b) => b.anzahl - a.anzahl || a.name.localeCompare(b.name, 'de'));
}

/** Übersicht fürs Stöbern: Genres, Autor:innen, Zahl der Lieblinge und der Bücher zum Kaufen. */
export function stoebern(buecher) {
  const l = eigene(buecher);
  return {
    genres: haeufigkeit(l.map((b) => genresVon(b.genre)[0]).filter(Boolean)).filter((x) => x.anzahl >= 3),
    autoren: haeufigkeit(l.flatMap((b) => autoren(b.autor))).filter((x) => x.anzahl >= 2),
    lieblinge: l.filter((b) => b.status === 'gelesen' && b.bewertung === 5).length,
    kaufen: l.filter((b) => b.status === 'leseliste' && b.nochKaufen).length,
  };
}

/** Bücher zu einem Filter aus dem Stöbern: { art: 'genre' | 'autor' | 'lieblinge' | 'kaufen', wert }. */
export function filtern(buecher, f) {
  const l = eigene(buecher);
  if (f.art === 'genre') return l.filter((b) => genresVon(b.genre)[0] === f.wert);
  if (f.art === 'autor') return l.filter((b) => autoren(b.autor).includes(f.wert));
  if (f.art === 'lieblinge') return l.filter((b) => b.status === 'gelesen' && b.bewertung === 5);
  if (f.art === 'kaufen') return l.filter((b) => b.status === 'leseliste' && b.nochKaufen);
  return [];
}

/** Initialen aus Vor- und Nachname: „Erika Muster“ → „EM“ (wie Logik.initialen). */
export function initialen(name) {
  const w = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!w.length) return '';
  const erst = (x) => x.replace(/^[^\p{L}]+/u, '').charAt(0).toUpperCase();
  return w.length === 1 ? erst(w[0]) : erst(w[0]) + erst(w[w.length - 1].split('-')[0]);
}


/** „Fertig gelesen“ auf der Startseite: Das Buch zählt zu dem Jahr, in dem es beendet wurde (wie Logik.fertigGelesen, 22.12.2026). */
export function fertigAktionen(b, jahr) {
  const fertig = { id: b.id, aktion: 'lesend', an: false };
  return (b.jahrGelesen ?? null) === jahr ? [fertig] : [{ id: b.id, aktion: 'jahr', jahr }, fertig];
}

/** Eigene Änderungen, die jetzt hochgeladen werden dürfen. `bis`: so lange lässt sich eine noch zurücknehmen (24.12.2026).
    Liegt `bis` weit in der Zukunft, wurde die Uhr verstellt: dann nicht ewig warten. */
export const faellig = (offen, jetzt) => offen.filter((x) => !(x.bis > jetzt && x.bis - jetzt < 60000));

/** Menü beim Gedrückthalten eines Buches (24.12.2026). `f`: { b, art } wie aus finde(). `aktionen` gehen zusammen hoch, `meldung` steht im Hinweis mit „Rückgängig“. */
export function menuePunkte({ b, art }, jahr) {
  const id = b.id;
  const zurListe = { name: 'liste', text: 'Auf die Leseliste', bild: 'lesezeichen', meldung: 'Auf die Leseliste gelegt' };
  if (art === 'vorschlag') return [
    { ...zurListe, aktionen: [{ id, aktion: 'annehmen', text: 'leseliste' }] },
    { name: 'schon', text: 'Schon gelesen …', bild: 'haken' }, // öffnet die Buchdetails mit der Frage nach dem Jahr
    { name: 'weg', text: 'Kein Interesse', bild: 'kreuz', rot: true, meldung: 'Vorschlag ausgeblendet', aktionen: [{ id, aktion: 'ablehnen' }] },
  ];
  const verschieben = { ...zurListe, aktionen: [{ id, aktion: 'status', text: 'leseliste' }] };
  if (b.status === 'gelesen') {
    if (!b.liestGerade) return [verschieben];
    const aktionen = fertigAktionen(b, jahr);
    return [{ name: 'fertig', text: 'Fertig gelesen', bild: 'haken', meldung: aktionen.length > 1 ? `Fertig gelesen, zählt zu ${jahr}` : 'Fertig gelesen', aktionen }, verschieben];
  }
  return [
    { name: 'lesend', text: 'Lese ich gerade', bild: 'buch', meldung: 'Viel Spaß beim Lesen', aktionen: [{ id, aktion: 'status', text: 'gelesen', jahr }, { id, aktion: 'lesend', an: true }] },
    { name: 'gelesen', text: 'Als gelesen eintragen', bild: 'haken', meldung: 'Als gelesen eingetragen', aktionen: [{ id, aktion: 'status', text: 'gelesen', jahr }] },
    b.nochKaufen ? { name: 'gekauft', text: 'Schon gekauft', bild: 'tasche', meldung: 'Als gekauft markiert', aktionen: [{ id, aktion: 'kaufen', an: false }] }
      : { name: 'kaufen', text: 'Muss ich noch kaufen', bild: 'tasche', meldung: 'Noch zu kaufen', aktionen: [{ id, aktion: 'kaufen', an: true }] },
  ];
}

/** Einträge für die Warteschlange. Jeder eine Millisekunde später: Bei gleicher Zeit entschiede der Zufall über die Reihenfolge. */
export const eintraege = (liste, jetzt, neueId) => liste.map((e, i) => ({ id: neueId(), zeit: new Date(jetzt + i).toISOString(), ...e }));
