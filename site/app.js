// Bücherregal Web-App (21.12.2026): sieht aus wie die Xcode-App, Daten über GitHub.
// Liest stand.json (vom Mac) und aenderungen.json; eigene Änderungen werden nur angehängt.
// Versionsnummer an den Modulen: Sonst kann ein zwischengespeichertes altes Modul die neue App am Start hindern (22.12.2026).
import { anwenden, lesejahr, buchDicke, farbGruppe, startUeberblick, vergleichText, sortiert, suche as sucheIn, seitenZahl, zusammenAenderungen, rundeTitel, stoebern, filtern, initialen, regalGenres, faellig, menuePunkte, eintraege } from './logic.js?v=2026-12-26c';
import { createSync, encodeContent, readLink, linkFuer, kuerzelPruefen, STANDARD_REPO, SyncError } from './sync.js?v=2026-12-26c';
import { vonUnten } from './blatt.js?v=2026-12-26c';
import { gedruecktHalten, wischbar, gleitend, amWerk, stapelTasten, herunterziehen } from './gesten.js?v=2026-12-26c';
import { leisteWischen } from './leiste.js?v=2026-12-26c';
import { sucheOpenLibrary } from './suche.js?v=2026-12-26c';

const $ = (s) => document.querySelector(s);
const jetzt = () => new Date().getFullYear(); // immer frisch: die App bleibt auch über Silvester offen
const namen = { start: 'Start', gelesen: 'Gelesen', leseliste: 'Leseliste', vorschlaege: 'Vorschläge', neu: 'Hinzufügen', verbinden: 'Verbindung', lesejahr: 'Lesejahr' };
const demo = new URLSearchParams(location.search).has('demo');
const speicher = demo ? sessionStorage : localStorage;
// Alle Schlüssel mit „br-“: Die Trainings-App teilt sich die Adresse und damit den Speicher.
const lies = (k, d) => { try { return JSON.parse(speicher.getItem('br-' + k)) ?? d; } catch { return d; } };
const merke = (k, v) => speicher.setItem('br-' + k, JSON.stringify(v));

// Schlüssel aus einem Verbindungslink übernehmen und aus der Adresse löschen.
// Ein Link mit „&repo=“ verbindet ein anderes Regal (z. B. Lauras, 21.12.2026).
const link = readLink(location.hash);
if (link) {
  if (localStorage.getItem('br-repo') !== link.repo && (localStorage.getItem('br-repo') || link.repo)) {
    // Anderes Regal: alten Stand vergessen, damit keine fremden Bücher stehen bleiben.
    ['stand', 'schlange', 'offen', 'zuletzt', 'kuerzel'].forEach((k) => localStorage.removeItem('br-' + k));
  }
  localStorage.setItem('br-token', link.token);
  if (link.kuerzel) localStorage.setItem('br-kuerzel', link.kuerzel);
  if (link.repo) localStorage.setItem('br-repo', link.repo); else localStorage.removeItem('br-repo');
  history.replaceState(null, '', location.pathname + location.search);
}
const repo = demo ? STANDARD_REPO : localStorage.getItem('br-repo') || STANDARD_REPO;

let token = demo ? 'demo' : localStorage.getItem('br-token');
let stand = lies('stand', null);           // letzter Stand vom Mac
let schlange = lies('schlange', []);       // Warteschlange auf GitHub (vom Mac noch nicht übernommen)
let offen = lies('offen', []);             // eigene Änderungen, noch nicht hochgeladen
let zuletzt = lies('zuletzt', null);       // Zeit des letzten Abgleichs
let fehler = null;                         // { kind, text }
let tab = namen[localStorage.getItem('br-tab')] && localStorage.getItem('br-tab') !== 'verbinden' ? localStorage.getItem('br-tab') : 'start';
if (!token) tab = 'verbinden';
let suche = '';
let stoebernOffen = false;                 // Übersicht unter der Suche (Genres, Autor:innen), 22.12.2026
let filter = null;                         // { art: 'genre' | 'autor' | 'lieblinge' | 'kaufen', wert, titel }
let filterTeil = 'alle';                   // alle | gelesen | leseliste
let alleAutoren = false;
let blatt = null;
const stellen = {};                        // Bereich → Rollstelle
const herkunft = { lesejahr: 'start', verbinden: 'start' }; // Unterseite → wohin der Zurück-Pfeil führt
let gelesenWahl = false;
let stapelWahl = null;                     // im Bücherstapel gewähltes Buch (id); null = das zuletzt gelesene
let lesejahrWahl = null;                   // im Lesejahr gewähltes Jahr; null = das neueste
let neu = { titel: '', autor: '', treffer: null, laeuft: false, fehler: '' };
let beschaeftigt = false;
let laedt = false;
let inzwischen = [];                       // während eines Abgleichs hochgeladene eigene Änderungen

const esc = (s) => String(s ?? '').replace(/[\u0080-\u009f]/g, '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const anzahl = (n) => `${n} ${n === 1 ? 'Buch' : 'Bücher'}`;
const sterne = (n) => (n ? '★'.repeat(n) : '');
const reihe = (b) => (b.reihe ? (b.band ? `${b.reihe} · Band ${b.band}` : b.reihe) : '');
const zahlText = (n) => n.toLocaleString('de-DE');
const uhrzeit = (iso) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const genre = (b) => (b.genre ? String(b.genre).split(/[,;]/)[0].trim() : '');

// Suchzeile mit Platz für die Filtermarke und „Abbrechen“. Im Skript gebaut statt in index.html,
// damit eine noch zwischengespeicherte alte Seite mit dem neuen Skript nicht bricht (22.12.2026).
{
  const feld = $('#suche');
  const zeile = document.createElement('div'); zeile.className = 'suchzeile';
  zeile.innerHTML = '<div class="suchrahmen"><span class="filtermarke" id="filterMarke" hidden></span></div><button type="button" class="abbrechen" id="abbrechen" hidden>Abbrechen</button>';
  feld.replaceWith(zeile);
  zeile.firstChild.append(feld);
  // Schmale Zeile mit dem kleinen Titel, sobald der große hinausgerollt ist (24.12.2026).
  const oben = document.createElement('div'); oben.id = 'oben'; oben.setAttribute('aria-hidden', 'true');
  oben.innerHTML = '<span></span>';
  oben.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  document.body.prepend(oben);
  // Zurück aus „Lesejahr“ und „Verbindung“: neben dem großen Titel und in der schmalen Zeile (24.12.2026).
  for (const ort of [document.querySelector('.kopfzeile'), oben]) {
    const k = document.createElement('button');
    k.type = 'button'; k.className = 'rund zurueck'; k.hidden = true;
    k.setAttribute('aria-label', 'Zurück'); if (ort === oben) k.tabIndex = -1;
    k.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5.5M11.5 6l-6 6 6 6"/></svg>';
    k.addEventListener('click', (e) => { e.stopPropagation(); zurueck(); });
    ort.prepend(k);
  }
}

/** Was die App zeigt: Stand vom Mac plus alle noch nicht übernommenen Änderungen. */
let ansicht = null;
function neuBerechnen() { ansicht = stand ? anwenden(stand, zusammenAenderungen(schlange, offen)) : null; }
neuBerechnen();

// Demo (?demo=1): dieselbe Oberfläche mit einer Kopie unter demo/, nichts geht ins Netz.
function demoFetch() {
  const echt = globalThis.fetch.bind(globalThis);
  return async (url, opts = {}) => {
    const pfad = decodeURIComponent(new URL(url).pathname.split('/contents/')[1] ?? '');
    const antwort = (status, body) => ({ status, ok: status < 300, json: async () => body, arrayBuffer: async () => body });
    if (opts.method === 'PUT') { sessionStorage.setItem('demo:' + pfad, JSON.parse(opts.body).content); return antwort(200, {}); }
    if (pfad.startsWith('cover/')) { const r = await echt(`demo/${pfad}`); return antwort(r.status, await r.arrayBuffer()); }
    const da = sessionStorage.getItem('demo:' + pfad);
    if (da) return antwort(200, { sha: String(da.length), content: da });
    if (pfad === 'stand.json') { const r = await echt('demo/stand.json'); return r.ok ? antwort(200, { sha: 'd', content: encodeContent(await r.json()) }) : antwort(404, {}); }
    return antwort(404, {});
  };
}
const sync = () => createSync(demo ? { token, fetch: demoFetch() } : { token, repo });

// Abgleich
let lauf = null;
/** Läuft schon ein Abgleich, wartet man auf denselben. */
function laden() { return token ? lauf ??= abgleichen().finally(() => { lauf = null; }) : Promise.resolve(); }
async function abgleichen() {
  laedt = true;
  inzwischen = [];
  try {
    const s = sync();
    const [st, q] = await Promise.all([s.ladeStand(), s.ladeAenderungen()]);
    if (st) { stand = st; merke('stand', st); }
    // Was während des Ladens hochgeladen wurde, fehlt in q noch; sonst springt z. B. eine Bewertung zurück (22.12.2026).
    schlange = zusammenAenderungen(q, inzwischen); merke('schlange', schlange);
    if (offen.length) await hochladen(s);
    fehler = null;
    zuletzt = new Date().toISOString(); merke('zuletzt', zuletzt);
    if (!st) fehler = { kind: 'leer', text: 'Noch kein Stand vom Mac. In der Mac-App einmal „Mit GitHub abgleichen“ wählen.' };
  } catch (e) {
    fehler = { kind: e instanceof SyncError ? e.kind : 'other', text: e.message };
  } finally {
    laedt = false;
  }
  neuBerechnen();
  // Das Formular unter „Hinzufügen“ nicht neu zeichnen, sonst geht beim Tippen die Tastatur zu.
  // Und nicht, solange ein Finger wischt oder das Menü offen ist: Dann danach.
  zeichnenWartet = amWerk();
  if (tab !== 'neu' && !zeichnenWartet) zeichnen(); else zustandZeigen();
  blattAuffrischen();
}

let zeichnenWartet = false;
function nachGeste() { if (zeichnenWartet && !amWerk()) { zeichnenWartet = false; if (tab !== 'neu') zeichnen(); } }

async function hochladen(s = sync()) {
  const mit = faellig(offen, Date.now());
  if (!mit.length) return;
  const q = await s.senden(mit.map(({ bis, ...x }) => x));
  const ids = new Set(mit.map((x) => x.id));
  offen = offen.filter((x) => !ids.has(x.id)); merke('offen', offen);
  if (laedt) inzwischen.push(...mit);
  schlange = q; merke('schlange', q);
}

function einreihen(eintrag, text, blattNeu = true) {
  // Eine Änderung oder mehrere zusammen, dann in einem Rutsch hochgeladen.
  // Was sich noch zurücknehmen ließ, gilt damit: Sonst käme es erst nach dieser Änderung an.
  if (offen.some((x) => x.bis)) { offen = offen.map(({ bis, ...x }) => x); $('#hinweis').classList.remove('zeigen'); }
  offen.push(...eintraege([eintrag].flat(), Date.now(), () => crypto.randomUUID()));
  merke('offen', offen);
  neuBerechnen(); zeichnen(); if (blatt && blattNeu) blattZeichnen();
  if (text) hinweis(text);
  hochladenLeise();
}
function hochladenLeise() {
  hochladen().then(() => { fehler = null; }).catch((e) => { fehler = { kind: e.kind ?? 'other', text: e.message }; }).finally(() => { neuBerechnen(); zustandZeigen(); });
}
const aendern = (aktion, text) => einreihen({ aktion }, text);

function zustandZeigen() {
  const ohneNetz = fehler && fehler.kind !== 'leer';
  $('#verbindung').classList.toggle('zeigen', !!fehler && tab !== 'verbinden');
  $('#verbindungText').textContent = !fehler ? '' : fehler.kind === 'auth' ? 'Der Schlüssel passt nicht mehr. Bitte unter „Verbindung“ neu eintragen.'
    : fehler.kind === 'offline' ? `Keine Verbindung.${offen.length ? ' Deine Änderungen werden später hochgeladen.' : ''}` : fehler.text;
  $('#nochmal').style.display = fehler?.kind === 'leer' ? 'none' : '';
  $('#zumVerbinden').classList.toggle('warn', !!ohneNetz);
  kreisZeigen();
  if (tab === 'verbinden') $('#inhalt').innerHTML = verbindenSeite();
}

// Oben rechts: Kreis mit dem eigenen Buchstaben wie ein angemeldetes Konto (Cedrik, 22.12.2026).
// Der Buchstabe bleibt nur auf dem Gerät; ohne ihn steht ein Personen-Symbol im Kreis.
const personSymbol = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8.5" r="3.6"/><path d="M5 19.5c1.3-3.4 4-5 7-5s5.7 1.6 7 5"/></svg>';
function kreisZeigen() {
  const k = localStorage.getItem('br-kuerzel');
  const knopf = $('#zumVerbinden');
  const inhalt = k ? `<span class="kuerzel">${esc(k)}</span>` : personSymbol;
  if (knopf.dataset.inhalt !== inhalt) { knopf.innerHTML = inhalt; knopf.dataset.inhalt = inhalt; }
  knopf.classList.add('konto');
  knopf.setAttribute('aria-label', fehler && fehler.kind !== 'leer' ? 'Verbindung, Abgleich gestört' : 'Verbindung');
}

function hinweis(text, zurueck = null) {
  const h = $('#hinweis');
  h.textContent = text;
  if (zurueck) {
    const k = document.createElement('button');
    k.type = 'button'; k.textContent = 'Rückgängig';
    k.addEventListener('click', () => { h.classList.remove('zeigen'); zurueck(); }, { once: true });
    h.append(k);
  }
  h.classList.toggle('mit-knopf', !!zurueck);
  h.classList.add('zeigen');
  clearTimeout(hinweis.t);
  hinweis.t = setTimeout(() => h.classList.remove('zeigen'), zurueck ? BEDENK_MS - 1000 : 2400);
}

// Statt einer Rückfrage: sofort weg, aber erst nach BEDENK_MS hochgeladen. So lange nimmt „Rückgängig“ es spurlos zurück (24.12.2026).
// Schließt man die App vorher, geht die Änderung beim nächsten Öffnen hoch.
const BEDENK_MS = 7000, FRAGE_MS = 55000; // FRAGE_MS: solange nach den Sternen gefragt wird; unter der Grenze in faellig()
const setzeOffen = (liste) => { offen = liste; merke('offen', offen); neuBerechnen(); gleitend($('#inhalt'), zeichnen); };
const nachFrist = (ms) => setTimeout(() => { if (faellig(offen, Date.now()).length) hochladenLeise(); }, ms + 50);
/** Trägt Änderungen ein und hält sie `ms` zurück. Liefert ihre Kennungen. */
function vormerken(aktionen, ms) {
  const jetztMs = Date.now();
  const neue = eintraege(aktionen.map((aktion) => ({ aktion, bis: jetztMs + ms })), jetztMs, () => crypto.randomUUID());
  setzeOffen([...offen, ...neue]);
  nachFrist(ms);
  return neue.map((x) => x.id);
}
/** Hinweis mit „Rückgängig“ für vorgemerkte Änderungen; ab jetzt läuft die Bedenkzeit. Was schon hochgeladen wird, lässt sich nicht mehr zurücknehmen. */
function anbieten(kennungen, text) {
  const jetztMs = Date.now();
  const ids = new Set(offen.filter((x) => kennungen.includes(x.id) && x.bis > jetztMs).map((x) => x.id));
  if (!ids.size) { hinweis(text); return; }
  offen = offen.map((x) => (ids.has(x.id) ? { ...x, bis: jetztMs + BEDENK_MS } : x)); merke('offen', offen);
  nachFrist(BEDENK_MS);
  hinweis(text, () => { setzeOffen(offen.filter((x) => !ids.has(x.id))); blattAuffrischen(); });
}
function mitRueckweg(aktionen, text) {
  const ids = vormerken(aktionen, BEDENK_MS);
  if (blatt) blattZeichnen();
  anbieten(ids, text);
}
const sternText = (n) => (!n ? 'Bewertung entfernt' : n === 1 ? '1 Stern' : `${n} Sterne`);

/** „Fertig gelesen“: gleich nach den Sternen fragen, außer das Buch hat schon welche. „Rückgängig“ kommt danach und nimmt beides zurück. */
function fertigLesen(f) {
  const p = menuePunkte(f, jetzt()).find((x) => x.name === 'fertig');
  if (!p) return;
  if (f.b.bewertung) { mitRueckweg(p.aktionen, p.meldung); return; }
  oeffnen({ art: 'sterne', id: f.b.id, ids: vormerken(p.aktionen, FRAGE_MS), meldung: p.meldung });
}

function finde(id) {
  if (!ansicht) return null;
  for (const b of ansicht.gelesen) if (b.id === id) return { b, art: 'buch' };
  for (const b of ansicht.leseliste) if (b.id === id) return { b, art: 'buch' };
  for (const r of ansicht.runden) for (const b of r.buecher) if (b.id === id) return { b, art: 'vorschlag' };
  return null;
}

// Cover: aus dem privaten Repository, einmal geladen und im Gerät gespeichert (Name + Prüfsumme).
const coverURLs = new Map();
const ohneCover = (titel) => Object.assign(document.createElement('div'), { className: 'ohne', textContent: titel });
let warten = Promise.resolve();
const coverSchluessel = (name, sha) => `https://cover.buecherregal/${encodeURIComponent(name)}@${sha}`;
async function coverHolen(name, sha) {
  const schluessel = coverSchluessel(name, sha);
  if (coverURLs.has(schluessel)) return coverURLs.get(schluessel);
  const cache = 'caches' in globalThis ? await caches.open('regal-cover-v1') : null;
  let blob = cache ? await (await cache.match(schluessel))?.blob() : null;
  if (!blob) {
    // Höchstens ein Cover zur Zeit laden: schont das Limit von GitHub.
    const dran = warten.then(() => sync().coverDaten(name));
    warten = dran.catch(() => {});
    blob = new Blob([await dran], { type: 'image/jpeg' });
    if (cache) await cache.put(schluessel, new Response(blob, { headers: { 'Content-Type': 'image/jpeg' } }));
  }
  const url = URL.createObjectURL(blob);
  coverURLs.set(schluessel, url);
  return url;
}
const beobachter = 'IntersectionObserver' in globalThis ? new IntersectionObserver((eintraege) => {
  for (const e of eintraege) if (e.isIntersecting) { beobachter.unobserve(e.target); coverSetzen(e.target); }
}, { rootMargin: '400px' }) : null;
function coverSetzen(img) {
  coverHolen(img.dataset.cover, img.dataset.sha).then((u) => { img.src = u; }).catch(() => img.replaceWith(ohneCover(img.dataset.titel)));
}
function coverFuellen(wurzel) {
  wurzel.querySelectorAll('img[data-cover]:not([src])').forEach((img) => (beobachter ? beobachter.observe(img) : coverSetzen(img)));
}

function huelle(b, extra = '') {
  const sha = b.cover && ansicht?.cover?.[b.cover];
  let bild;
  const da = sha && coverURLs.get(coverSchluessel(b.cover, sha)); // schon geladen: sofort zeigen, sonst blitzt es beim Neuzeichnen
  if (da) bild = `<img src="${esc(da)}" alt="">`;
  else if (sha) bild = `<img data-cover="${esc(b.cover)}" data-sha="${esc(sha)}" data-titel="${esc(b.titel)}" alt="" decoding="async">`;
  else if (b.coverUrl) bild = `<img src="${esc(b.coverUrl)}" alt="" loading="lazy" decoding="async">`;
  else bild = `<div class="ohne">${esc(b.titel)}</div>`;
  return `<div class="huelle">${bild}${extra}</div>`;
}

// Zeichen für Menü und Wischen, im Strich der Leiste unten.
const zeichen = Object.fromEntries(Object.entries({
  lesezeichen: '<path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4.5L6 20V5a1 1 0 0 1 1-1z"/>',
  haken: '<circle cx="12" cy="12" r="8.2"/><path d="m8.4 12.3 2.5 2.5 4.8-5.3"/>',
  kreuz: '<circle cx="12" cy="12" r="8.2"/><path d="m9 9 6 6M15 9l-6 6"/>',
  buch: '<path d="M12 6.8C10.3 5.4 7.8 5 4 5v13c3.8 0 6.3.4 8 1.8 1.7-1.4 4.2-1.8 8-1.8V5c-3.8 0-6.3.4-8 1.8zM12 6.8v13"/>',
  tasche: '<path d="M5.5 8.5h13l.9 10.3a1.2 1.2 0 0 1-1.2 1.2H5.8a1.2 1.2 0 0 1-1.2-1.2z"/><path d="M8.8 11V7.5a3.2 3.2 0 0 1 6.4 0V11"/>',
}).map(([k, d]) => [k, `<svg class="z-${k}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`]));

function karte(b, mitNr) {
  let extra = '';
  if (mitNr && b.nr && b.jahrGelesen) extra += `<span class="nr">${b.nr}</span>`;
  if (b.liestGerade) extra += `<span class="marke lesen">Lese ich</span>`;
  else if (b.nochKaufen) extra += `<span class="marke">Noch zu kaufen</span>`;
  return `<button type="button" class="karte" data-id="${esc(b.id)}">${huelle(b, extra)}
    <div class="t">${esc(b.titel)}</div><div class="a">${esc(b.autor)}</div>${b.bewertung ? `<div class="sterne">${sterne(b.bewertung)}</div>` : ''}</button>`;
}

function abschnitt(name, buecher, mitNr) {
  if (!buecher.length) return '';
  return `<section class="abschnitt"><h2>${esc(name)}<small>${anzahl(buecher.length)}</small></h2><div class="raster">${buecher.map((b) => karte(b, mitNr)).join('')}</div></section>`;
}

function vzeile(b, text) {
  return `<div class="wisch"><div class="hinter" aria-hidden="true">${zeichen.lesezeichen}${zeichen.kreuz}</div><button type="button" class="vzeile" data-id="${esc(b.id)}">${huelle(b)}<div class="text">
    <div class="t">${esc(b.titel)}</div><div class="a">${esc(b.autor)}${genre(b) ? ' · ' + esc(genre(b)) : ''}</div>${text ? `<div class="klein">${esc(text)}</div>` : ''}</div></button></div>`;
}

function startSeite() {
  const s = startUeberblick(ansicht, 10);
  let html = '<div class="start">';
  for (const b of s.lesend) {
    const f = [genre(b), seitenZahl(b.seiten) ? `${seitenZahl(b.seiten)} Seiten` : ''].filter(Boolean);
    html += `<section class="lesend"><h2>Lese ich gerade</h2><div class="zeile2"><button type="button" class="karte" data-id="${esc(b.id)}">${huelle(b)}</button>
      <div><div class="t2">${esc(b.titel)}</div><div class="a2">${esc(b.autor)}</div>${f.map((x) => `<div class="f2">${esc(x)}</div>`).join('')}
      <button type="button" class="klein-knopf" data-fertig="${esc(b.id)}">Fertig gelesen</button></div></div></section>`;
  }
  const v = vergleichText(s.diesesJahr, s.vorjahr, s.jahr === jetzt());
  html += `<section class="jahrkasten" data-ziel="lesejahr" role="button" tabindex="0"><div class="j">${s.jahr}<span class="mehr">Lesejahr ›</span></div><div class="zahlen"><div><b>${s.diesesJahr.buecher}</b><span>${s.diesesJahr.buecher === 1 ? 'Buch' : 'Bücher'}</span></div>
    <div><b>${zahlText(s.diesesJahr.seiten)}</b><span>Seiten</span></div></div>${v ? `<div class="v">${esc(v)}</div>` : ''}</section>`;
  const band = (titel, unter, liste, ziel) => (liste.length ? `<section><div class="reihe-kopf"><h2>${esc(titel)}</h2><button type="button" data-ziel="${ziel}">Alle</button></div>
    ${unter ? `<div class="reihe-unter">${esc(unter)}</div>` : ''}<div class="band">${liste.map((b) => karte(b, false)).join('')}</div></section>` : '');
  html += band('Als Nächstes', null, s.naechste, 'leseliste');
  html += band('Neue Vorschläge', s.rundeName === 'Frühere Vorschläge' ? null : rundeTitel(s.rundeName), s.rundeBuecher, 'vorschlaege');
  return html + '</div>';
}

// Lesejahr wie in der Mac-App, für schmale Bildschirme untereinander (21.12.2026, Cedrik:
// „Bekommen wir das Lesejahr in die mobile Version?“). Die Bücherstapel der Mac-App fehlen hier.
function lesejahrSeite() {
  const l = lesejahr([...ansicht.gelesen, ...ansicht.leseliste], lesejahrWahl ?? ansicht.jahr ?? jetzt());
  if (!l) return '<div class="leer">Noch keine Zahlen</div>';
  const mitBuechern = l.jahre.filter((j) => j.buecher > 0).map((j) => j.jahr);
  const i = mitBuechern.indexOf(l.fokus);
  const pfeil = (j, z, name) => `<button type="button" class="pfeil"${j == null ? ' disabled' : ` data-lj="${j}"`} aria-label="${name}">${z}</button>`;
  const fakt = (titel, wert, unten) => `<div class="fakt"><div class="ft">${esc(titel)}</div><div class="fw">${esc(wert)}</div><div class="fu">${esc(unten ?? '')}</div></div>`;
  const w = l.werte;
  let html = `<div class="lj"><div class="lj-wahl">${pfeil(mitBuechern[i - 1], '‹', 'Jahr davor')}<b>${l.fokus}</b>${pfeil(mitBuechern[i + 1], '›', 'Jahr danach')}</div>
    <section class="jahrkasten"><div class="zahlen"><div><b>${w.buecher}</b><span>${w.buecher === 1 ? 'Buch' : 'Bücher'}</span></div>
    <div><b>${zahlText(w.seiten)}</b><span>Seiten</span></div></div>${l.vergleich ? `<div class="v">${esc(l.vergleich)}</div>` : ''}
    <div class="fakten">
      ${fakt('Seiten pro Buch', l.seitenProBuch == null ? '–' : zahlText(l.seitenProBuch), 'im Schnitt')}
      ${fakt('Seiten am Tag', l.seitenProTag == null ? '–' : zahlText(l.seitenProTag), l.laufend ? 'bisher in diesem Jahr' : 'übers Jahr gerechnet')}
      ${fakt('Längstes Buch', l.laengstes ? `${zahlText(l.laengstes.seiten)} Seiten` : '–', l.laengstes?.buch.titel)}
      ${l.erstes ? fakt('Autor:innen', String(l.alle), 'verschiedene') : fakt('Neu entdeckt', `${l.neu} von ${l.alle}`, 'zum ersten Mal gelesen')}
    </div></section>`;
  if (l.jahre.length > 1) {
    const max = Math.max(...l.jahre.map((j) => j.buecher), 1);
    html += `<section class="lj-block"><h3>Bücher pro Jahr</h3><div class="balken">${l.jahre.map((j) => `<button type="button" class="balken-j${j.jahr === l.fokus ? ' an' : ''}"${j.buecher ? ` data-lj="${j.jahr}"` : ' disabled'} aria-label="${j.jahr}: ${anzahl(j.buecher)}">
      <span class="bz">${j.buecher || ''}</span><span class="bs" style="height:${Math.round((j.buecher / max) * 100)}%"></span><span class="bj">’${String(j.jahr).slice(2)}</span></button>`).join('')}</div></section>`;
  }
  html += `<section class="lj-block"><div class="reihe-kopf"><h3>Gelesen ${l.fokus}</h3><button type="button" data-ziel="gelesen">Alle</button></div>
    ${stapelBild(l)}</section>`;
  if (l.mehrfach.length) {
    html += `<section class="lj-block"><h3>Autor:innen mit mehreren Büchern</h3><div class="zeilen">${l.mehrfach.map((a) => `<button type="button" class="vzeile autorzeile" data-autor="${esc(a.name)}">
      <div class="stapel">${a.buecher.slice(0, 4).map((b) => huelle(b)).join('')}</div><div class="text"><div class="t">${esc(a.name)}</div><div class="a">${a.anzahl} Bücher</div></div></button>`).join('')}</div></section>`;
  }
  if (l.ohne) html += `<div class="lj-ohne">${anzahl(l.ohne)} ohne Lesejahr ${l.ohne === 1 ? 'ist' : 'sind'} hier nicht mitgezählt.</div>`;
  return html + '</div>';
}

// Bücherstapel wie in der Mac-App (21.12.2026, Cedrik: „Bekommen wir den Bücherstapel sauber in die mobile
// Version?“): je Stapel bis 200 Punkte hoch, das zuerst gelesene Buch unten, die Dicke nach Seiten, die Farbe
// nach Genre. Antippen wählt ein Buch, die Karte darüber zeigt es und öffnet die Details (26.12.2026).
const fest = (t) => [...String(t)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) & 0xffff, 7);
function stapelBild(l) {
  const klasse = (g) => (g == null ? 'g-ohne' : g === '' ? 'g-weitere' : `g${l.farbGenres.indexOf(g)}`);
  const name = (g) => (g == null ? 'Ohne Genre' : g === '' ? 'Weitere' : g);
  const legende = `<div class="legende">${l.legende.map((e) => `<span><i class="${klasse(e.gruppe)}"></i>${esc(name(e.gruppe))} <b>${e.anzahl}</b></span>`).join('')}</div>`;
  const lage = (b, i) => {
    const h = fest(b.id);
    const breite = 90 + (h % 9);                              // 90–98 %: nicht alle Bücher gleich lang
    const versatz = ((h >> 4) % 7) - 3;                       // leicht verschoben wie bei einem echten Stapel
    const art = (h >> 8) % 3;
    const ohne = seitenZahl(b.seiten) == null;
    return `<button type="button" class="lage ${klasse(farbGruppe(b, l.farbGenres))} art${art}${ohne ? ' ohne-s' : ''}${b === wahl ? ' an' : ''}" data-id="${esc(b.id)}"
      style="height:${buchDicke(b).toFixed(1)}px;width:${breite}%;transform:translateX(${versatz * 1.2}px)" aria-label="${esc(b.titel)}"></button>`;
  };
  const alle = l.stapel.flat(), wahl = alle.find((b) => b.id === stapelWahl) ?? alle.at(-1);
  return `${legende}<div class="stapelwahl" aria-live="polite">${wahl ? stapelKarte(wahl) : ''}</div><div class="stapelreihe">${l.stapel.map((st) => `<div class="stapel-s">${st.map(lage).join('')}</div>`).join('')}</div>`;
}

const stapelKarte = (b) => `<button type="button" class="vzeile" data-id="${esc(b.id)}">${huelle(b)}<div class="text"><div class="t">${esc(b.titel)}</div><div class="a">${esc(b.autor)}</div>
  <div class="klein">${[seitenZahl(b.seiten) ? `${zahlText(seitenZahl(b.seiten))} Seiten` : '', esc(genre(b)), b.bewertung ? `<span class="sterne">${sterne(b.bewertung)}</span>` : ''].filter(Boolean).join(' · ')}</div></div>
  <svg class="weiter" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>`;
/** Nur Karte und Markierung wechseln, der Stapel bleibt stehen. */
function stapelWaehlen(el) {
  const f = finde(el.dataset.id), reihe = el.closest('.stapelreihe'), karte = reihe?.previousElementSibling;
  if (!f || !karte) return;
  stapelWahl = f.b.id;
  reihe.querySelectorAll('.lage.an').forEach((x) => x.classList.remove('an'));
  el.classList.add('an');
  karte.innerHTML = stapelKarte(f.b); coverFuellen(karte);
}

function verbindenSeite() {
  const n = offen.length;
  const zustand = !token ? 'Nicht verbunden' : laedt ? 'Wird abgeglichen …' : fehler && fehler.kind !== 'leer' ? fehler.text : zuletzt ? `Abgeglichen um ${uhrzeit(zuletzt)}` : 'Noch nicht abgeglichen';
  return `<div class="verbinden">
    <p>Die Bücher liegen in einem privaten GitHub-Repository. Die Mac-App gleicht es ab; diese App braucht dafür einen Schlüssel, der nur auf diesem Gerät bleibt.</p>
    <div class="gruppe">
      <div class="zeile"><b>Zustand</b><span>${esc(zustand)}</span></div>
      ${stand ? `<div class="zeile"><b>Stand vom Mac</b><span>${esc(new Date(stand.erzeugt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }))}</span></div>` : ''}
      <label class="zeile"><b>Buchstabe oben rechts</b><input id="kuerzel" class="kuerzel-feld" maxlength="2" autocomplete="off" autocapitalize="characters" placeholder="z. B. C" value="${esc(localStorage.getItem('br-kuerzel') || '')}"></label>
      ${n ? `<div class="zeile"><b>Noch nicht hochgeladen</b><span>${n} ${n === 1 ? 'Änderung' : 'Änderungen'}</span></div>` : ''}
    </div>
    ${demo ? '' : `<form id="schluesselForm"><h3>Schlüssel</h3><input class="eingabe" id="schluessel" type="password" autocomplete="off" placeholder="${token ? 'Gespeichert' : 'github_pat_…'}">
      <button class="knopf" type="submit">Speichern</button></form>`}
    ${token ? `<button type="button" class="knopf zweit" id="jetzt">Jetzt abgleichen</button>` : ''}
    ${token && !demo ? `<button type="button" class="knopf zweit" id="teilen">Gerät verbinden</button>
      <div class="unterzeile">Schickt einen Link mit dem Schlüssel. Nur an eigene Geräte senden.</div>` : ''}
    <button type="button" class="knopf zweit" id="neuLaden">App neu laden</button>
    ${token && !demo ? `<button type="button" class="knopf warn" id="abmelden">Schlüssel entfernen</button>` : ''}
  </div>`;
}

/** Farbklasse eines Genres wie im Lesejahr; andere Genres bekommen den Ton für „Weitere“. */
function genreKlasse(g) {
  const i = regalGenres([...ansicht.gelesen, ...ansicht.leseliste]).indexOf(g);
  return i >= 0 ? `g${i}` : 'g-weitere';
}

function stoebernSeite() {
  const s = stoebern([...ansicht.gelesen, ...ansicht.leseliste]);
  const autoren = alleAutoren ? s.autoren : s.autoren.slice(0, 3);
  let html = '<div class="stoebern"><div class="chips">';
  if (s.lieblinge) html += `<button type="button" class="chip" data-filter="lieblinge"><span class="stern">★</span>Lieblinge <i>${s.lieblinge}</i></button>`;
  if (s.kaufen) html += `<button type="button" class="chip" data-filter="kaufen">Noch zu kaufen <i>${s.kaufen}</i></button>`;
  html += '</div>';
  if (s.genres.length) html += `<h2>Genres</h2><div class="kacheln">${s.genres.map((g) => `<button type="button" class="kachel ${genreKlasse(g.name)}" data-filter="genre" data-wert="${esc(g.name)}"><b></b><span>${esc(g.name)}</span><i>${g.anzahl}</i></button>`).join('')}</div>`;
  if (s.autoren.length) {
    html += `<div class="reihe-kopf"><h2>Autor:innen</h2>${s.autoren.length > 3 ? `<button type="button" data-alle-autoren>${alleAutoren ? 'Weniger' : `Alle ${s.autoren.length}`}</button>` : ''}</div>
      <div class="personen">${autoren.map((a) => `<button type="button" class="person" data-filter="autor" data-wert="${esc(a.name)}"><span class="initialen" aria-hidden="true">${esc(initialen(a.name))}</span><span>${esc(a.name)}</span><i>${a.anzahl}</i></button>`).join('')}</div>`;
  }
  return html + '</div>';
}

function filterSeite(passend) {
  const alle = sortiert(filtern([...ansicht.gelesen, ...ansicht.leseliste], filter));
  const n = { gelesen: alle.filter((b) => b.status === 'gelesen').length, leseliste: alle.filter((b) => b.status === 'leseliste').length };
  const teil = n.gelesen && n.leseliste ? filterTeil : 'alle';
  const l = passend(teil === 'alle' ? alle : alle.filter((b) => b.status === teil));
  let html = `<section class="abschnitt"><h2>${esc(filter.titel)}<small>${anzahl(alle.length)}</small></h2>`;
  if (n.gelesen && n.leseliste) {
    const knopf = (t, name) => `<button type="button" data-teil="${t}" aria-pressed="${teil === t}">${name}</button>`;
    html += `<div class="teile">${knopf('alle', 'Alle')}${knopf('gelesen', `Gelesen ${n.gelesen}`)}${knopf('leseliste', `Leseliste ${n.leseliste}`)}</div>`;
  }
  html += l.length ? `<div class="raster">${l.map((b) => karte(b, false)).join('')}</div>` : `<div class="leer">Kein Buch passt zur Suche.</div>`;
  return html + '</section>';
}

/** Kopfzeile passend zum Stöbern: Marke im Suchfeld, „Abbrechen“ daneben. */
function sucheZeigen() {
  const m = $('#filterMarke');
  m.hidden = !filter;
  m.className = `filtermarke ${filter?.art === 'genre' ? genreKlasse(filter.wert) : ''}`;
  m.innerHTML = filter ? `<span>${esc(filter.titel)}</span><button type="button" id="filterWeg" aria-label="Filter entfernen">×</button>` : '';
  $('#suche').style.paddingLeft = filter ? `${m.offsetWidth + 40}px` : '';
  $('#suche').placeholder = filter ? 'Darin suchen' : 'Titel oder Autor suchen';
  $('#abbrechen').hidden = !stoebernOffen;
  kopfMasse();
}

/** Beim Suchen bleibt die Suchzeile oben stehen, sonst rollt der ganze Kopf hinaus und die schmale Zeile kommt. */
function kopfMasse() {
  const wurzel = document.documentElement.style, kopf = $('#kopf');
  document.body.classList.toggle('sucht', stoebernOffen);
  if (stoebernOffen) {
    const ab = document.querySelector('.suchzeile').offsetTop - parseFloat(getComputedStyle(kopf).paddingTop);
    wurzel.setProperty('--suchab', `${ab}px`); wurzel.setProperty('--kopf', `${kopf.offsetHeight - ab}px`);
  } else wurzel.removeProperty('--kopf');
  kopfStand();
}
function kopfStand() {
  const y = window.scrollY, oben = $('#oben');
  oben.classList.toggle('streifen', !stoebernOffen && y > 2);
  oben.classList.toggle('zeigen', !stoebernOffen && y > $('#titel').offsetHeight + 2);
  $('#kopf').classList.toggle('gescrollt', y > 4);
}

function zeichnen() {
  const markiert = tab === 'lesejahr' ? 'start' : tab; // das Lesejahr gehört zur Startseite
  const leiste = document.querySelector('nav'), knoepfe = [...leiste.querySelectorAll('button')], platz = knoepfe.findIndex((k) => k.dataset.tab === markiert);
  knoepfe.forEach((k, i) => (i === platz ? k.setAttribute('aria-current', 'page') : k.removeAttribute('aria-current')));
  leiste.classList.toggle('ohne-wahl', platz < 0);
  if (platz >= 0) leiste.style.setProperty('--i', platz);
  document.querySelectorAll('.zurueck').forEach((k) => { k.hidden = !token || !(tab in herkunft); });
  $('#titel').textContent = namen[tab]; $('#oben span').textContent = namen[tab];
  $('#suche').style.display = tab === 'neu' || tab === 'verbinden' || tab === 'lesejahr' ? 'none' : '';
  // Kreis oben rechts auf allen Seiten außer „Hinzufügen“ (Cedrik, 22.12.2026).
  $('#zumVerbinden').style.visibility = tab === 'neu' ? 'hidden' : '';
  $('#zumVerbinden').toggleAttribute('aria-current', tab === 'verbinden');
  document.querySelector('nav').style.display = token ? '' : 'none';
  const main = $('#inhalt');
  zustandZeigen();
  sucheZeigen();
  if (tab === 'verbinden') { $('#zahl').textContent = ''; return; }
  if (tab === 'neu') { $('#zahl').textContent = ''; main.innerHTML = neuSeite(); coverFuellen(main); return; }
  if (!ansicht) { main.innerHTML = `<div class="status">${laedt ? 'Bücher werden geladen …' : 'Noch keine Bücher geladen.'}</div>`; return; }
  let html = '';
  const passend = (l) => sucheIn(l, suche);
  if (stoebernOffen && tab !== 'lesejahr' && (filter || !suche)) {
    $('#zahl').textContent = '';
    main.innerHTML = filter ? filterSeite(passend) : stoebernSeite();
    coverFuellen(main);
    return;
  }
  if (tab === 'lesejahr') {
    $('#zahl').textContent = '';
    html = lesejahrSeite();
  } else if (tab === 'start') {
    $('#zahl').textContent = '';
    if (suche) {
      const l = passend(sortiert([...ansicht.gelesen, ...ansicht.leseliste]));
      html = abschnitt('Treffer', l, false);
    } else html = startSeite();
  } else if (tab === 'gelesen') {
    const l = passend(sortiert(ansicht.gelesen));
    $('#zahl').textContent = anzahl(ansicht.gelesen.length);
    // Was ich gerade lese, steht oben und nicht noch einmal im Jahr (außer bei der Suche).
    const jahrListe = suche ? l : l.filter((b) => !b.liestGerade);
    if (!suche) html += abschnitt('Lese ich gerade', l.filter((b) => b.liestGerade), false);
    const jahre = [...new Set(jahrListe.map((b) => b.jahrGelesen ?? 0))];
    for (const j of jahre) html += abschnitt(j ? String(j) : 'Jahr unbekannt', jahrListe.filter((b) => (b.jahrGelesen ?? 0) === j), true);
  } else if (tab === 'leseliste') {
    const l = passend(sortiert(ansicht.leseliste));
    $('#zahl').textContent = anzahl(ansicht.leseliste.length);
    html += abschnitt('Als Nächstes', l.filter((b) => !b.nochKaufen), false);
    html += abschnitt('Noch zu kaufen', l.filter((b) => b.nochKaufen), false);
  } else {
    const n = ansicht.runden.reduce((s, r) => s + r.buecher.length, 0);
    $('#zahl').textContent = n ? `${n} ${n === 1 ? 'Vorschlag' : 'Vorschläge'} von Claude` : '';
    for (const r of ansicht.runden) {
      const l = passend(r.buecher);
      if (l.length) html += `<section class="abschnitt"><h2>${esc(rundeTitel(r.name))}<small>${l.length} ${l.length === 1 ? 'Vorschlag' : 'Vorschläge'}</small></h2><div class="zeilen">${l.map((b) => vzeile(b, b.grund)).join('')}</div></section>`;
    }
    if (!n) html = `<div class="leer">Noch keine Vorschläge</div>`;
  }
  if (offen.length && tab !== 'start') html += `<div class="offen-hinweis">${offen.length === 1 ? '1 Änderung wartet' : `${offen.length} Änderungen warten`} aufs Hochladen.</div>`;
  main.innerHTML = html || `<div class="leer">${suche ? 'Kein Buch passt zur Suche.' : 'Hier ist noch nichts.'}</div>`;
  coverFuellen(main);
}

function neuSeite() {
  let html = `<form class="formular" id="suchform">
    <input class="eingabe" id="neuTitel" placeholder="Titel" value="${esc(neu.titel)}" autocomplete="off" enterkeyhint="next">
    <input class="eingabe" id="neuAutor" placeholder="Autor (optional)" value="${esc(neu.autor)}" autocomplete="off" enterkeyhint="search">
    <button class="knopf" type="submit"${neu.laeuft ? ' disabled' : ''}>${neu.laeuft ? 'Suche im Katalog …' : 'Suchen'}</button></form>`;
  if (neu.fehler) html += `<div class="status">${esc(neu.fehler)}</div>`;
  if (neu.liste) {
    html += neu.liste.length
      ? `<section class="abschnitt"><h2>Treffer<small>Antippen zum Eintragen</small></h2><div class="zeilen">${neu.liste.map((t, i) =>
          `<button type="button" class="vzeile" data-treffer="${i}">${huelle({ titel: 'Kein Cover', coverUrl: t.coverUrl })}
           <div class="text"><div class="t">${esc(t.titel)}</div><div class="a">${esc(t.autor)}</div><div class="klein">${esc([t.untertitel, t.info].filter(Boolean).join(' · '))}</div></div></button>`).join('')}</div></section>`
      : `<div class="status">Im Katalog nichts gefunden.</div>`;
    html += `<button type="button" class="ohnesuche" id="ohneSuche">Ohne Suche eintragen</button>`;
  }
  return html;
}

async function suchen() {
  neu.titel = $('#neuTitel').value.trim();
  neu.autor = $('#neuAutor').value.trim();
  if (!neu.titel) { hinweis('Bitte einen Titel eingeben'); return; }
  document.activeElement?.blur();
  neu.laeuft = true; neu.fehler = ''; zeichnen();
  try { neu.liste = await sucheOpenLibrary(neu.titel, neu.autor); } catch (e) { neu.fehler = e.message; neu.liste = null; }
  neu.laeuft = false; zeichnen();
}

// Blatt (Detailansicht von unten). Geht weich auf und zu und lässt sich überall herunterziehen; gerollter Inhalt rollt zuerst nach oben (24.12.2026).
const fenster = vonUnten($('#blatt'), { griff: '.blatt-kopf', schliesse: () => schliessen(), losgelassen: () => { if (blattWartet) setTimeout(blattAuffrischen, 300); } });
let blattWartet = false;
/** Nach einem Abgleich. Nicht, solange der Finger darauf liegt oder die Notiz geschrieben wird. */
function blattAuffrischen() {
  blattWartet = !!blatt && fenster.amFinger();
  if (blatt && !blattWartet && document.activeElement?.id !== 'notiz') blattZeichnen();
}
function oeffnen(neuesBlatt, mitJahr = false) {
  blatt = neuesBlatt; gelesenWahl = mitJahr;
  $('#blatt').classList.toggle('kompakt', blatt.art === 'sterne');
  $('#zu').textContent = blatt.art === 'sterne' ? 'Später' : 'Fertig';
  blattZeichnen();
  $('#blatt').classList.remove('geht'); $('#blatt').classList.add('auf'); $('#schleier').classList.add('auf');
  $('#blattInhalt').scrollTop = 0;
  fenster.auf();
  document.documentElement.style.overflow = 'hidden';
}
function schliessen() {
  if (!blatt) return;
  const notiz = $('#notiz');
  if (notiz) notizSichern(notiz);
  const frage = blatt.art === 'sterne' ? blatt : null;
  blatt = null;
  if ($('#blatt').contains(document.activeElement)) document.activeElement.blur(); // sonst bleibt die Tastatur stehen
  // Die Seite dahinter ist sofort bedienbar, nur das Bild gleitet noch hinaus.
  $('#blatt').classList.add('geht'); $('#blatt').classList.remove('auf'); $('#schleier').classList.remove('auf');
  fenster.zu(() => $('#blatt').classList.remove('geht'));
  document.documentElement.style.overflow = '';
  if (frage) anbieten(frage.ids, frage.meldung);
}

function jahrOptionen(gewaehlt) {
  const min = Math.min(2010, ...((ansicht?.gelesen || []).map((b) => b.jahrGelesen).filter(Boolean)));
  let o = '';
  for (let j = jetzt(); j >= min; j--) o += `<option value="${j}"${gewaehlt === j ? ' selected' : ''}>${j}</option>`;
  return o + `<option value=""${gewaehlt == null ? ' selected' : ''}>Weiß ich nicht</option>`;
}

function blattZeichnen() {
  const ziel = $('#blattInhalt');
  if (blatt.art === 'neu') { ziel.innerHTML = neuBlatt(); return; }
  const f = finde(blatt.id);
  if (!f) { schliessen(); return; }
  const b = f.b;
  if (blatt.art === 'sterne') { ziel.innerHTML = sterneBlatt(b); coverFuellen(ziel); return; }
  const fakten = [b.genre, b.seiten, [b.verlag, b.erschienen].filter(Boolean).join(' ')].filter(Boolean).join(' · ');
  let html = `<div class="kopfbuch">${huelle(b)}<div><h2 class="titel">${esc(b.titel)}</h2>
    ${b.untertitel ? `<p class="unter">${esc(b.untertitel)}</p>` : ''}<p class="autor">${esc(b.autor)}</p>
    ${reihe(b) ? `<p class="reihe">${esc(reihe(b))}</p>` : ''}</div></div>
    ${fakten ? `<p class="fakten">${esc(fakten)}</p>` : ''}`;
  if (f.art === 'vorschlag') {
    if (b.grund) html += `<div class="grund"><b>Warum Claude es vorschlägt</b>${esc(b.grund)}</div>`;
    html += `<button type="button" class="knopf" data-act="annehmen">Auf die Leseliste</button>`;
    if (gelesenWahl) {
      html += `<div class="gruppe"><label class="zeile"><span>Gelesen im Jahr</span><select id="vorschlagJahr">${jahrOptionen(jetzt())}</select></label></div>
        <button type="button" class="knopf zweit" data-act="annehmenGelesen">Als gelesen eintragen</button>`;
    } else {
      html += `<div class="paar"><button type="button" class="knopf zweit" data-act="gelesenWahl">Schon gelesen</button>
        <button type="button" class="knopf warn" data-act="ablehnen">Kein Interesse</button></div>`;
    }
  } else if (b.status === 'gelesen') {
    if (!b.liestGerade) {
      html += `<div class="gruppe">${sternwahl(b.bewertung)}
        <div class="sternhinweis">${b.bewertung ? '' : 'Noch nicht bewertet'}</div></div>`;
    }
    html += `<div class="gruppe"><label class="zeile"><span>Lese ich gerade</span><input type="checkbox" class="schalter" data-act="lesend"${b.liestGerade ? ' checked' : ''}></label>
      <label class="zeile"><span>Gelesen im Jahr</span><select data-act="jahr">${jahrOptionen(b.jahrGelesen ?? null)}</select></label></div>`;
    if (b.nr && b.jahrGelesen) html += `<div class="unterzeile">Das ${b.nr}. gelesene Buch im Jahr ${b.jahrGelesen}</div>`;
    html += `<button type="button" class="knopf zweit" data-act="zurLeseliste">Auf die Leseliste verschieben</button>`;
  } else {
    html += `<div class="gruppe"><label class="zeile"><span>Muss ich noch kaufen</span><input type="checkbox" class="schalter" data-act="kaufen"${b.nochKaufen ? ' checked' : ''}></label></div>
      <button type="button" class="knopf" data-act="gelesen">Als gelesen eintragen (${jetzt()})</button>`;
  }
  if (f.art === 'buch') html += `<h3>Notiz</h3><textarea id="notiz" placeholder="Eigene Gedanken zum Buch">${esc(b.notiz)}</textarea>`;
  if (b.inhalt) html += `<h3>Inhalt</h3><p class="inhalt">${esc(b.inhalt)}</p>${b.inhaltQuelle ? `<div class="quelle">Quelle: ${esc(b.inhaltQuelle)}</div>` : ''}`;
  ziel.innerHTML = html;
  coverFuellen(ziel);
}

const sternwahl = (n) => `<div class="sternwahl">${[1, 2, 3, 4, 5].map((i) => `<button type="button" data-stern="${i}" class="${(n || 0) >= i ? 'an' : ''}" aria-label="${i === 1 ? '1 Stern' : `${i} Sterne`}">★</button>`).join('')}</div>`;
const sterneBlatt = (b) => `<div class="frage">${huelle(b)}<h2>Wie hat dir das Buch gefallen?</h2><p>${esc(b.titel)}</p>${sternwahl(b.bewertung)}</div>`;

function neuBlatt() {
  const t = neu.treffer;
  const titel = t ? t.titel : neu.titel;
  const autor = t ? t.autor : (neu.autor || 'Autor unbekannt');
  const w = neu.wahl;
  let html = `<div class="kopfbuch">${huelle({ titel, coverUrl: t?.coverUrl })}
    <div><h2 class="titel">${esc(titel)}</h2><p class="autor">${esc(autor)}</p>${t && t.info ? `<p class="unter">${esc(t.info)}</p>` : ''}
    </div></div>
    <div class="segment"><button type="button" data-status="leseliste" class="${w.status === 'leseliste' ? 'an' : ''}">Leseliste</button>
    <button type="button" data-status="gelesen" class="${w.status === 'gelesen' ? 'an' : ''}">Gelesen</button></div>`;
  if (w.status === 'gelesen') {
    html += `<div class="gruppe"><label class="zeile"><span>Gelesen im Jahr</span><select id="neuJahr">${jahrOptionen(w.jahr)}</select></label>
      <label class="zeile"><span>Lese ich gerade</span><input type="checkbox" class="schalter" id="neuLesend"${w.lesend ? ' checked' : ''}></label></div>`;
    if (!w.lesend) html += `<div class="gruppe"><div class="sternwahl">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-neustern="${n}" class="${w.sterne >= n ? 'an' : ''}" aria-label="${n} Sterne">★</button>`).join('')}</div>
      <div class="sternhinweis">${w.sterne ? 'Bewertung' : 'Bewerten (optional)'}</div></div>`;
  } else {
    html += `<div class="gruppe"><label class="zeile"><span>Muss ich noch kaufen</span><input type="checkbox" class="schalter" id="neuKaufen"${w.kaufen ? ' checked' : ''}></label></div>`;
  }
  html += `<button type="button" class="knopf" data-act="eintragen">Eintragen</button>
    <div class="unterzeile">Der Mac ergänzt Cover und Angaben beim nächsten Abgleich.</div>`;
  return html;
}

function eintragen() {
  const w = neu.wahl, t = neu.treffer;
  const titel = t ? t.titel : neu.titel;
  einreihen({ neu: { buchId: crypto.randomUUID(), titel, autor: t ? t.autor : neu.autor, status: w.status,
    jahr: w.status === 'gelesen' ? w.jahr : null, kaufen: w.status === 'leseliste' && w.kaufen,
    lesend: w.status === 'gelesen' && w.lesend, sterne: w.status === 'gelesen' && !w.lesend && w.sterne ? w.sterne : null,
    isbn: t?.isbn ?? null, coverUrl: t?.coverUrl ?? null } });
  schliessen();
  neu = { titel: '', autor: '', treffer: null, laeuft: false, fehler: '' };
  wechseln(w.status);
  hinweis(`„${titel}“ eingetragen`);
}

function notizSichern(feld) {
  const f = finde(blatt?.id);
  if (!f || f.art !== 'buch') return;
  const text = feld.value.trim();
  if (text === (f.b.notiz || '').trim()) return;
  // Das Blatt nicht neu zeichnen: Sonst verschwindet der Knopf, auf den gerade getippt wird (22.12.2026).
  einreihen({ aktion: { id: f.b.id, aktion: 'notiz', text } }, 'Notiz gesichert', false);
}

// Jeder Bereich merkt sich, wie weit gerollt war; über die Leiste und den Zurück-Pfeil geht es dort weiter (24.12.2026).
// Unterseiten merken sich außerdem, woher man kam.
function wechseln(ziel, stelle = 0) {
  if (ziel !== tab) {
    stellen[tab] = stoebernOffen ? 0 : window.scrollY;
    if (ziel in herkunft) herkunft[ziel] = tab;
  }
  tab = ziel; if (ziel !== 'verbinden') localStorage.setItem('br-tab', tab);
  suche = ''; $('#suche').value = '';
  stoebernOffen = false; filter = null; filterTeil = 'alle';
  zeichnen(); window.scrollTo(0, stelle);
}
function zurueck() {
  const ziel = herkunft[tab], woher = herkunft[ziel];
  wechseln(ziel, stellen[ziel]);
  if (ziel in herkunft) herkunft[ziel] = woher; // der Rückweg ist kein neuer Hinweg
}

if ('ResizeObserver' in globalThis) new ResizeObserver(kopfMasse).observe($('#kopf'));

// Ereignisse
document.querySelector('nav').addEventListener('click', (e) => {
  const k = e.target.closest('button[data-tab]');
  if (!k) return;
  if (k.dataset.tab === tab) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
  wechseln(k.dataset.tab, stellen[k.dataset.tab]);
});
leisteWischen(document, 'nav', 'button', { zeige: (leiste, i) => leiste.querySelectorAll('button').forEach((k, n) => (n === i ? k.setAttribute('aria-current', 'page') : k.removeAttribute('aria-current'))) });
$('#zumVerbinden').addEventListener('click', () => wechseln('verbinden'));
$('#suche').addEventListener('input', (e) => { suche = e.target.value; zeichnen(); });
$('#suche').addEventListener('focus', () => { if (!stoebernOffen) { stoebernOffen = true; zeichnen(); window.scrollTo(0, 0); } });
$('#abbrechen').addEventListener('click', () => {
  stoebernOffen = false; filter = null; filterTeil = 'alle'; suche = ''; $('#suche').value = ''; $('#suche').blur();
  zeichnen(); window.scrollTo(0, 0);
});
$('#filterMarke').addEventListener('click', (e) => {
  if (!e.target.closest('#filterWeg')) return;
  filter = null; filterTeil = 'alle'; zeichnen(); window.scrollTo(0, 0);
});
// Vor dem Tippen angemeldet: Ein Wisch oder das Loslassen nach dem Halten zählt nicht als Tipp.
gedruecktHalten($('#inhalt'), '.karte[data-id], .vzeile[data-id]', {
  inhalt(el) {
    const f = finde(el.dataset.id);
    if (!f) return '';
    const sternreihe = f.art === 'buch' && f.b.status === 'gelesen' && !f.b.liestGerade
      ? `<div class="menue-sterne">${[1, 2, 3, 4, 5].map((n) => `<button type="button" role="menuitem" data-m="stern-${n}" class="${(f.b.bewertung || 0) >= n ? 'voll' : ''}" aria-label="${n} Sterne">★</button>`).join('')}</div>` : '';
    return sternreihe + menuePunkte(f, jetzt()).map((p) => `<button type="button" role="menuitem" data-m="${p.name}"${p.rot ? ' class="rot"' : ''}>${zeichen[p.bild]}<span>${esc(p.text)}</span></button>`).join('');
  },
  waehle(el, wert) {
    const f = finde(el.dataset.id);
    if (!f) return;
    if (wert.startsWith('stern-')) {
      const n = +wert.slice(6), zahl = f.b.bewertung === n ? 0 : n;
      mitRueckweg([{ id: f.b.id, aktion: 'bewerten', zahl }], sternText(zahl));
      return;
    }
    if (wert === 'fertig') { fertigLesen(f); return; }
    if (wert === 'schon') { oeffnen({ art: 'buch', id: f.b.id }, true); return; }
    const p = menuePunkte(f, jetzt()).find((x) => x.name === wert);
    if (p) mitRueckweg(p.aktionen, p.meldung);
  },
  zu: nachGeste,
});
stapelTasten($('#inhalt'), '.stapelreihe', '.lage', { waehle: stapelWaehlen, losgelassen: nachGeste });
herunterziehen({
  darf: () => !!token && !blatt && tab !== 'neu',
  async lade() {
    await laden();
    if (!fehler && !$('#hinweis').matches('.zeigen.mit-knopf')) hinweis('Aktualisiert');
  },
});
wischbar($('#inhalt'), {
  fertig(id, ziel) {
    const f = finde(id);
    const p = f && menuePunkte(f, jetzt()).find((x) => x.name === (ziel === 'rechts' ? 'liste' : 'weg'));
    if (p) mitRueckweg(p.aktionen, p.meldung); else zeichnen();
  },
  losgelassen: nachGeste,
});
$('#inhalt').addEventListener('click', (e) => {
  const fertig = e.target.closest('[data-fertig]');
  if (fertig) {
    const f = finde(fertig.dataset.fertig);
    if (f) fertigLesen(f);
    return;
  }
  const lj = e.target.closest('[data-lj]');
  if (lj) { lesejahrWahl = +lj.dataset.lj; stapelWahl = null; zeichnen(); return; }
  const fi = e.target.closest('[data-filter]');
  if (fi) {
    const art = fi.dataset.filter, wert = fi.dataset.wert;
    filter = { art, wert, titel: art === 'lieblinge' ? 'Lieblinge' : art === 'kaufen' ? 'Noch zu kaufen' : wert };
    filterTeil = 'alle'; suche = ''; $('#suche').value = ''; $('#suche').blur();
    zeichnen(); window.scrollTo(0, 0); return;
  }
  if (e.target.closest('[data-alle-autoren]')) { alleAutoren = !alleAutoren; zeichnen(); return; }
  const te = e.target.closest('[data-teil]');
  if (te) { filterTeil = te.dataset.teil; zeichnen(); return; }
  const au = e.target.closest('[data-autor]');
  if (au) {
    // Aus dem Lesejahr: alle Bücher der Person wie beim Stöbern (22.12.2026).
    wechseln('gelesen'); stoebernOffen = true; filter = { art: 'autor', wert: au.dataset.autor, titel: au.dataset.autor };
    zeichnen(); return;
  }
  const z = e.target.closest('[data-ziel]');
  if (z) { wechseln(z.dataset.ziel); return; }
  const k = e.target.closest('[data-id]');
  if (k) { oeffnen({ art: 'buch', id: k.dataset.id }); return; }
  const t = e.target.closest('[data-treffer]');
  if (t) { neu.treffer = neu.liste[+t.dataset.treffer]; neu.wahl = { status: 'leseliste', jahr: jetzt(), lesend: false, kaufen: false, sterne: 0 }; oeffnen({ art: 'neu' }); return; }
  if (e.target.closest('#ohneSuche')) {
    neu.titel = $('#neuTitel').value.trim(); neu.autor = $('#neuAutor').value.trim();
    if (!neu.titel) { hinweis('Bitte einen Titel eingeben'); return; }
    neu.treffer = null; neu.wahl = { status: 'leseliste', jahr: jetzt(), lesend: false, kaufen: false, sterne: 0 }; oeffnen({ art: 'neu' });
    return;
  }
  if (e.target.closest('#jetzt')) { laden().then(() => hinweis(fehler && fehler.kind !== 'leer' ? fehler.text : 'Abgeglichen')); zustandZeigen(); return; }
  if (e.target.closest('#neuLaden')) { location.reload(); return; }
  if (e.target.closest('#abmelden') && confirm('Schlüssel von diesem Gerät entfernen?')) {
    localStorage.removeItem('br-token'); token = null; fehler = null; wechseln('verbinden'); return;
  }
  if (e.target.closest('#teilen')) {
    const url = linkFuer(location.origin + location.pathname, token, repo, localStorage.getItem('br-kuerzel'));
    if (navigator.share) navigator.share({ title: 'Bücherregal verbinden', url }).catch(() => {});
    else navigator.clipboard?.writeText(url).then(() => hinweis('Link kopiert'));
  }
});
$('#inhalt').addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id === 'suchform') { suchen(); return; }
  if (e.target.id === 'schluesselForm') {
    const t = $('#schluessel').value.trim();
    if (!/^[A-Za-z0-9_]+$/.test(t)) { hinweis('Das sieht nicht nach einem Schlüssel aus'); return; }
    localStorage.setItem('br-token', t); token = t; fehler = null;
    hinweis('Schlüssel gespeichert');
    wechseln('start'); laden();
  }
});
$('#inhalt').addEventListener('change', (e) => {
  if (e.target.id !== 'kuerzel') return;
  const k = kuerzelPruefen(e.target.value);
  if (k) localStorage.setItem('br-kuerzel', k); else localStorage.removeItem('br-kuerzel');
  e.target.value = k || '';
  kreisZeigen();
  hinweis(k ? 'Buchstabe gespeichert' : 'Buchstabe entfernt');
});
$('#inhalt').addEventListener('input', (e) => { if (e.target.id === 'neuTitel') neu.titel = e.target.value; if (e.target.id === 'neuAutor') neu.autor = e.target.value; });
$('#zu').addEventListener('click', schliessen);
$('#schleier').addEventListener('click', schliessen);
$('#nochmal').addEventListener('click', () => (fehler?.kind === 'auth' ? wechseln('verbinden') : laden()));

$('#blattInhalt').addEventListener('click', (e) => {
  if (blatt?.art === 'neu') {
    const s = e.target.closest('[data-status]');
    if (s) { neu.wahl.status = s.dataset.status; blattZeichnen(); return; }
    const st = e.target.closest('[data-neustern]');
    if (st) { const n = +st.dataset.neustern; neu.wahl.sterne = neu.wahl.sterne === n ? 0 : n; blattZeichnen(); return; }
    if (e.target.closest('[data-act="eintragen"]')) eintragen();
    return;
  }
  const id = blatt?.id;
  if (!id) return;
  // Bleibt der Cursor beim Tippen auf einen Knopf im Notizfeld, die Notiz zuerst sichern.
  const n = $('#notiz');
  if (n && e.target !== n) notizSichern(n);
  const st = e.target.closest('[data-stern]');
  if (st) {
    const f = finde(id), n = +st.dataset.stern;
    if (blatt.art === 'sterne') {
      if (blatt.gewaehlt) return;
      const frage = blatt;
      frage.gewaehlt = true;
      frage.ids.push(...vormerken([{ id, aktion: 'bewerten', zahl: n }], FRAGE_MS));
      frage.meldung = `Fertig gelesen, ${sternText(n)}`;
      blattZeichnen();
      setTimeout(() => { if (blatt === frage) schliessen(); }, 450); // die Sterne kurz leuchten lassen
      return;
    }
    const zahl = f && f.b.bewertung === n ? 0 : n;
    mitRueckweg([{ id, aktion: 'bewerten', zahl }], sternText(zahl));
    return;
  }
  const k = e.target.closest('button[data-act]');
  if (!k) return;
  switch (k.dataset.act) {
    case 'annehmen': mitRueckweg([{ id, aktion: 'annehmen', text: 'leseliste' }], 'Auf die Leseliste gelegt'); break;
    case 'gelesenWahl': gelesenWahl = true; blattZeichnen(); break;
    case 'annehmenGelesen': {
      const v = $('#vorschlagJahr').value;
      mitRueckweg([{ id, aktion: 'annehmen', text: 'gelesen', jahr: v ? +v : null }], 'Als gelesen eingetragen');
      break;
    }
    case 'ablehnen': schliessen(); mitRueckweg([{ id, aktion: 'ablehnen' }], 'Vorschlag ausgeblendet'); break;
    case 'zurLeseliste': mitRueckweg([{ id, aktion: 'status', text: 'leseliste' }], 'Auf die Leseliste verschoben'); break;
    case 'gelesen': mitRueckweg([{ id, aktion: 'status', text: 'gelesen', jahr: jetzt() }], 'Als gelesen eingetragen'); break;
  }
});
$('#blattInhalt').addEventListener('change', (e) => {
  const t = e.target;
  if (blatt?.art === 'neu') {
    if (t.id === 'neuJahr') neu.wahl.jahr = t.value ? +t.value : null;
    if (t.id === 'neuLesend') { neu.wahl.lesend = t.checked; blattZeichnen(); }
    if (t.id === 'neuKaufen') neu.wahl.kaufen = t.checked;
    return;
  }
  const id = blatt?.id;
  if (!id) return;
  if (t.id === 'notiz') { notizSichern(t); return; }
  if (t.dataset.act === 'lesend') aendern({ id, aktion: 'lesend', an: t.checked });
  if (t.dataset.act === 'kaufen') aendern({ id, aktion: 'kaufen', an: t.checked });
  if (t.dataset.act === 'jahr') aendern({ id, aktion: 'jahr', jahr: t.value ? +t.value : null });
});

window.addEventListener('scroll', kopfStand, { passive: true });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { const n = $('#notiz'); if (n) notizSichern(n); } // beim Wechseln in eine andere App sichern
  else if (!beschaeftigt) laden();
});
setInterval(() => { if (!document.hidden) laden(); }, 60000);
if ('serviceWorker' in navigator && !demo && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
zeichnen();
laden();
