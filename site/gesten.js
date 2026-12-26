// Gesten wie in iOS-Apps (24.12.2026): Buch gedrückt halten öffnet ein Menü, Vorschläge lassen sich zur Seite wischen.
// 26.12.2026: Herunterziehen aktualisiert, im Bücherstapel wählt der Finger ein Buch.
import { tempo } from './blatt.js?v=2026-12-26c';

const KURVE = 'cubic-bezier(.24, .23, .16, 1)', HALTE_MS = 420, ZITTERN = 8, RAND = 12, FUGE = 10;
const ruhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const klemme = (x, von, bis) => Math.max(von, Math.min(bis, x));

/** Wohin geht der Wisch beim Loslassen? 'rechts', 'links' oder null (federt zurück). Wer zuletzt zurückschiebt, will es behalten. */
export function wischZiel(dx, breite, v = 0) {
  const w = Math.abs(dx), mit = v * Math.sign(dx);
  if (mit < -.15) return null;
  return w > breite * .38 || (w > 48 && mit > .6) ? (dx > 0 ? 'rechts' : 'links') : null;
}

/** Platz fürs Menü: unter dem Buch, sonst darüber, sonst rückt das Buch (`hebe`). `r`: Buch, `m`: Größe des Menüs, `f`: Fenster mit freiem Rand. */
export function menueOrt(r, m, f) {
  const links = r.x + r.b / 2 <= f.b / 2;
  const x = klemme(links ? r.x : r.x + r.b - m.b, RAND, Math.max(RAND, f.b - m.b - RAND));
  const unten = f.h - f.unten;
  if (r.y >= f.oben && r.y + r.h + FUGE + m.h <= unten) return { x, y: r.y + r.h + FUGE, hebe: 0, links, darunter: true };
  if (r.y + r.h <= unten && r.y - FUGE - m.h >= f.oben) return { x, y: r.y - FUGE - m.h, hebe: 0, links, darunter: false };
  const y = Math.max(f.oben, Math.min(r.y, unten - m.h - FUGE - r.h));
  return { x, y: Math.min(y + r.h + FUGE, unten - m.h), hebe: y - r.y, links, darunter: true };
}

/** Wie weit ist oben heruntergezogen? 0 bis 1; ab 1 lädt das Loslassen neu. */
export const zugAnteil = (d) => klemme(d / 75, 0, 1);

/** Welches Rechteck liegt dem Punkt am nächsten? Index oder -1, wenn alle weiter weg sind als ein Fingerbreit. */
export function naechstes(x, y, rechtecke, weit = 28) {
  let wahl = -1, best = weit;
  rechtecke.forEach((r, i) => {
    const d = Math.hypot(Math.max(r.x - x, 0, x - r.x - r.b), Math.max(r.y - y, 0, y - r.y - r.h));
    if (d < best) { best = d; wahl = i; }
  });
  return wahl;
}

let menue = null, wisch = null, tastet = false;
/** Solange ein Finger wischt, über den Stapel fährt oder ein Menü offen ist, darf die Liste nicht neu gezeichnet werden. */
export const amWerk = () => !!menue || !!wisch || tastet;

const maß = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, b: r.width, h: r.height }; };

function menueZu(danach) {
  const m = menue;
  if (!m || m.geht) return;
  m.geht = true;
  document.removeEventListener('keydown', m.taste, true);
  const ende = () => {
    m.alles.remove(); m.quelle.style.visibility = ''; menue = null;
    if (m.fokus && m.el.isConnected) m.el.focus({ preventScroll: true });
    danach?.(); m.zu();
  };
  m.alles.classList.remove('auf'); m.alles.classList.add('geht');
  m.bild.style.transform = '';
  if (ruhig()) ende(); else setTimeout(ende, 200);
}

/** `inhalt`: HTML des Menüs, wählbar ist alles mit data-m. `waehle(wert)` kommt, sobald es zu ist. */
function menueAuf(el, inhalt, { waehle, zu, finger = null, tastatur = false }) {
  if (menue) return;
  const quelle = el.classList.contains('karte') ? el.querySelector('.huelle') : el, r = maß(quelle);
  const alles = document.createElement('div'); alles.className = 'menue';
  alles.innerHTML = `<div class="menue-schleier"></div><div class="menue-bild"></div><div class="menue-karte" role="menu">${inhalt}</div>`;
  const [schleier, bild, karte] = alles.children, kopie = quelle.cloneNode(true);
  kopie.removeAttribute('data-id'); bild.inert = true; bild.append(kopie);
  Object.assign(bild.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.b}px`, height: `${r.h}px` });
  document.body.append(alles);
  const rand = getComputedStyle(karte), ort = menueOrt(r, { b: karte.offsetWidth, h: karte.offsetHeight },
    { b: innerWidth, h: innerHeight, oben: parseFloat(rand.scrollMarginTop) || RAND, unten: parseFloat(rand.scrollMarginBottom) || RAND });
  Object.assign(karte.style, { left: `${ort.x}px`, top: `${ort.y}px`, transformOrigin: `${ort.links ? '15%' : '85%'} ${ort.darunter ? 'top' : 'bottom'}` });
  quelle.style.visibility = 'hidden';
  const nimm = (k) => { const wert = k.dataset.m; menueZu(() => waehle(wert)); };
  const taste = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); menueZu(); return; }
    if (e.key === 'Tab') { e.preventDefault(); return; }
    const schritt = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!schritt) return;
    e.preventDefault();
    const k = [...karte.querySelectorAll('[data-m]')], i = k.indexOf(document.activeElement);
    k[(i + schritt + k.length) % k.length].focus();
  };
  menue = { alles, el, quelle, bild, karte, zu, taste, nimm, finger, start: null, fokus: tastatur, geht: false };
  document.addEventListener('keydown', taste, true);
  // Nur Tipps, die im offenen Menü begonnen haben: Das Loslassen nach dem Halten trifft sonst schon den Schleier.
  let begonnen = false;
  alles.addEventListener('pointerdown', () => { begonnen = true; });
  alles.addEventListener('click', (e) => {
    if (!begonnen && e.detail) return;
    const k = e.target.closest('[data-m]');
    if (k) nimm(k); else if (e.target === schleier) menueZu();
  });
  void alles.offsetWidth;
  alles.classList.add('auf');
  bild.style.transform = `translateY(${ort.hebe}px) scale(1.05)`;
  if (tastatur) karte.querySelector('[data-m]').focus();
}

/**
 * Gedrückt halten (Finger), Rechtsklick (Maus) oder Menütaste auf `auswahl` in `wurzel`.
 * `inhalt(el)` liefert das HTML des Menüs oder '' für keines, `waehle(el, wert)` führt es aus, `zu()` kommt nach jedem Schließen.
 */
export function gedruecktHalten(wurzel, auswahl, { inhalt, waehle, zu = () => {} }) {
  let halt = null, schluckt = 0;
  const lass = () => { if (!halt) return; clearTimeout(halt.uhr); clearTimeout(halt.druck); halt.el.classList.remove('gedrueckt'); halt = null; };
  const oeffne = (el, mehr) => { const html = inhalt(el); if (html) menueAuf(el, html, { ...mehr, waehle: (w) => waehle(el, w), zu }); };
  wurzel.addEventListener('pointerdown', (e) => {
    lass(); schluckt = 0;
    const el = e.target.closest(auswahl);
    if (!el || !e.isPrimary || e.pointerType === 'mouse' || amWerk()) return;
    halt = { el, id: e.pointerId, x: e.clientX, y: e.clientY,
      druck: setTimeout(() => el.classList.add('gedrueckt'), 110),
      uhr: setTimeout(() => {
        const { id, x, y } = halt; lass();
        if (!el.isConnected || wisch) return;
        schluckt = Infinity;
        oeffne(el, { finger: { id, x, y, weit: false } });
      }, HALTE_MS) };
  });
  // Das iPhone würde sonst rollen, sobald der Finger im offenen Menü weiterfährt.
  wurzel.addEventListener('touchmove', (e) => { if (menue && e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('pointermove', (e) => {
    if (halt && e.pointerId === halt.id && Math.hypot(e.clientX - halt.x, e.clientY - halt.y) > ZITTERN) lass();
    const f = menue?.finger;
    if (!f || e.pointerId !== f.id) return;
    if (Math.hypot(e.clientX - f.x, e.clientY - f.y) > ZITTERN) f.weit = true;
    // Mit demselben Finger weiter zum Eintrag fahren und loslassen, wie in iOS.
    const k = f.weit ? document.elementFromPoint(e.clientX, e.clientY)?.closest('.menue [data-m]') : null;
    if (k !== f.k) { f.k?.classList.remove('an'); k?.classList.add('an'); f.k = k; }
  });
  for (const art of ['pointerup', 'pointercancel']) document.addEventListener(art, (e) => {
    lass();
    if (schluckt === Infinity) schluckt = performance.now() + 400;
    const f = menue?.finger;
    if (!f || e.pointerId !== f.id) return;
    menue.finger = null;
    if (art === 'pointerup' && f.k) menue.nimm(f.k);
  });
  window.addEventListener('scroll', lass, { passive: true });
  wurzel.addEventListener('contextmenu', (e) => {
    const el = e.target.closest(auswahl);
    if (!el) return;
    e.preventDefault();
    if (halt || amWerk()) return; // der Finger wartet noch oder hat es schon geöffnet
    oeffne(el, { tastatur: e.button !== 2 });
  });
  // Das Loslassen nach dem Halten ist kein Tipp auf das Buch.
  wurzel.addEventListener('click', (e) => { if (performance.now() < schluckt) { e.preventDefault(); e.stopPropagation(); } schluckt = 0; }, true);
}

/**
 * Zeilen `.wisch` in `wurzel` zur Seite wischen; darin liegen `.hinter` (Farbe und Zeichen) und die Karte selbst.
 * `fertig(id, ziel)` kommt, wenn die Karte hinausgeglitten ist, `losgelassen()` nach jedem Wisch.
 */
export function wischbar(wurzel, { fertig, losgelassen = () => {} }) {
  let start = null, schluckt = 0;
  const folge = (dx, dauer = 0) => {
    const { karte, hinter, breite } = wisch, t = dauer ? `${dauer}ms ${KURVE}` : 'none';
    karte.style.transition = dauer ? `transform ${t}` : 'none'; karte.style.transform = dx ? `translateX(${dx}px)` : '';
    hinter.style.transition = dauer ? `width ${t}` : 'none'; hinter.style.width = `${klemme(Math.abs(dx) - 8, 0, breite)}px`;
    if (!dauer) { hinter.dataset.seite = dx > 0 ? 'rechts' : 'links'; hinter.classList.toggle('scharf', !!wischZiel(dx, breite)); }
  };
  wurzel.addEventListener('pointerdown', (e) => {
    schluckt = 0; start = null;
    const zeile = e.target.closest('.wisch');
    if (zeile && e.isPrimary && e.pointerType === 'touch' && !amWerk()) start = { zeile, id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  document.addEventListener('pointermove', (e) => {
    if (start && e.pointerId === start.id && !menue) {
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { start = null; return; }
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
      const { zeile } = start;
      wisch = { zeile, id: e.pointerId, x: e.clientX, dx: 0, karte: zeile.querySelector('[data-id]'), hinter: zeile.querySelector('.hinter'), breite: zeile.offsetWidth, punkte: [], frei: false };
      start = null;
    }
    if (!wisch || wisch.frei || e.pointerId !== wisch.id) return;
    wisch.dx = e.clientX - wisch.x;
    wisch.punkte.push([e.timeStamp, e.clientX]);
    folge(wisch.dx);
  });
  for (const art of ['pointerup', 'pointercancel']) document.addEventListener(art, (e) => {
    if (start?.id === e.pointerId) start = null;
    if (!wisch || wisch.frei || e.pointerId !== wisch.id) return;
    schluckt = performance.now() + 400;
    const w = wisch, ziel = art === 'pointerup' ? wischZiel(w.dx, w.breite, tempo(w.punkte, e.timeStamp)) : null;
    w.frei = true;
    if (ziel) w.hinter.classList.add('scharf');
    const dauer = ruhig() ? 0 : ziel ? 240 : 380;
    if (dauer) folge(ziel ? Math.sign(w.dx) * (w.breite + 30) : 0, dauer);
    setTimeout(() => {
      if (!ziel) for (const el of [w.karte, w.hinter]) el.removeAttribute('style');
      wisch = null;
      if (ziel) fertig(w.karte.dataset.id, ziel);
      losgelassen();
    }, dauer);
  });
  wurzel.addEventListener('click', (e) => { if (performance.now() < schluckt) { e.preventDefault(); e.stopPropagation(); } schluckt = 0; }, true);
}

/**
 * Bücherstapel `reihe` (Auswahl) in `wurzel`: Antippen oder kurz halten und darüberfahren wählt das nächste `teil`.
 * `waehle(el)` kommt bei jedem Wechsel, `losgelassen()` nach dem Darüberfahren. Ohne Halten rollt die Seite wie gewohnt.
 */
export function stapelTasten(wurzel, reihe, teil, { waehle, losgelassen = () => {} }) {
  let start = null, zuletzt = null;
  const nimm = (r, x, y) => {
    const l = [...r.querySelectorAll(teil)], el = l[naechstes(x, y, l.map(maß))];
    if (el && el !== zuletzt) { zuletzt = el; waehle(el); }
  };
  const lass = () => { clearTimeout(start?.uhr); start = null; };
  wurzel.addEventListener('pointerdown', (e) => {
    lass(); zuletzt = null;
    const r = e.target.closest(reihe);
    if (!r || !e.isPrimary || e.pointerType === 'mouse' || amWerk()) return;
    start = { r, id: e.pointerId, x: e.clientX, y: e.clientY, uhr: setTimeout(() => { tastet = true; nimm(r, start.x, start.y); }, 170) };
  });
  document.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.id) return;
    if (tastet) nimm(start.r, e.clientX, e.clientY);
    else if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > ZITTERN) lass();
  });
  wurzel.addEventListener('touchmove', (e) => { if (tastet && e.cancelable) e.preventDefault(); }, { passive: false });
  for (const art of ['pointerup', 'pointercancel']) document.addEventListener(art, (e) => {
    if (!start || e.pointerId !== start.id) return;
    lass();
    if (tastet) { tastet = false; losgelassen(); }
  });
  wurzel.addEventListener('click', (e) => {
    const r = e.target.closest(reihe);
    if (!r) return;
    e.stopPropagation(); // sonst öffnet der Tipp das Buch sofort
    // Mit Tastatur oder VoiceOver gibt es keine Stelle, nur das Buch selbst.
    if (e.detail) nimm(r, e.clientX, e.clientY); else { const el = e.target.closest(teil); if (el) waehle(el); }
  }, true);
}

/**
 * Herunterziehen zum Aktualisieren, nur in der App vom Homescreen (Browser haben das selbst). Wie im News Hub (src/pull.js):
 * Das Gummiband des iPhones zieht, scrollY wird negativ, der Pfeil steht in der Lücke darüber. `lade()` liefert ein Versprechen.
 */
export function herunterziehen({ darf, lade }) {
  if (!navigator.standalone) return;
  const el = document.createElement('div');
  let von = false, bereit = false, laeuft = false;
  el.className = 'zug'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>';
  document.body.append(el);
  // Nur wer schon oben steht und mit einem Finger zieht; das Nachfedern nach schnellem Rollen zählt nicht.
  addEventListener('touchstart', (e) => { von = !laeuft && e.touches.length === 1 && scrollY <= 0 && !amWerk() && darf(); bereit = false; }, { passive: true });
  addEventListener('scroll', () => {
    if (laeuft) return;
    const p = von ? zugAnteil(-scrollY) : 0;
    bereit = p === 1;
    el.classList.remove('fertig'); el.classList.toggle('bereit', bereit);
    el.style.opacity = p; el.style.transform = `rotate(${Math.round(p * 270)}deg)`;
  }, { passive: true });
  addEventListener('touchcancel', () => { bereit = false; }, { passive: true });
  addEventListener('touchend', async () => {
    if (laeuft || !von || !bereit) return;
    laeuft = true; bereit = false;
    el.removeAttribute('style'); el.className = 'zug laeuft';
    // Kurz sichtbar bleiben, auch wenn der Abgleich sofort fertig ist.
    await Promise.allSettled([lade(), new Promise((r) => setTimeout(r, 650))]);
    el.className = 'zug fertig'; laeuft = false; von = false;
  }, { passive: true });
}

/** Führt `tun()` aus (zeichnet die Liste neu) und lässt alles mit data-id an seinen neuen Platz gleiten, statt zu springen. */
export function gleitend(wurzel, tun) {
  if (ruhig()) { tun(); return; }
  const teile = () => {
    const zahl = new Map(), l = new Map();
    for (const k of wurzel.querySelectorAll('[data-id]')) {
      const el = k.closest('.wisch') ?? k, r = el.getBoundingClientRect(), n = (zahl.get(k.dataset.id) ?? 0) + 1;
      zahl.set(k.dataset.id, n);
      if (r.bottom > -400 && r.top < innerHeight + 400) l.set(`${k.dataset.id}#${n}`, { el, x: r.left, y: r.top });
    }
    return l;
  };
  const alt = teile();
  tun();
  for (const [id, { el, x, y }] of teile()) {
    const a = alt.get(id);
    if (!a) { if (alt.size) el.animate([{ opacity: 0, scale: .94 }, { opacity: 1, scale: 1 }], { duration: 360, easing: KURVE }); continue; }
    const dx = a.x - x, dy = a.y - y;
    // `translate` statt `transform`: Die Buchrücken im Stapel haben schon ein eigenes.
    if (dx || dy) el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: 440, easing: KURVE });
  }
}
