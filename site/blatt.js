// Fenster von unten: gehen weich auf und zu und lassen sich überall herunterziehen (24.12.2026, aus der Einkaufs-App: antrieb.js und rollen.js).
// Dieselbe Datei liegt in Bücherregal, Duo und News Hub. Wer sie ändert, ändert alle drei.
const KURVE = 'cubic-bezier(.24, .23, .16, 1)', AUF_MS = 560, ZU_MS = 460, ZURUECK_MS = 500, WEIT = 7, SCHNELL = 4;

// Normale Animationen zeigt Safari 27.3 nur mit 60 Bildern je Sekunde, gerollt wird mit bis zu 120.
// Darum rollt auf dem iPhone ein unsichtbarer Bereich, und das Fenster hängt an seiner Rollstelle (ScrollTimeline).
/** So lange rollt das iPhone bei `behavior: 'smooth'`, immer, sanft an und sanft aus. Gemessen in iOS 27.3. */
const ROLLT_MS = 300, WEG = 3000, STUFEN = 60;
const kannTreiben = typeof window !== 'undefined' && 'ScrollTimeline' in window && 'onscrollend' in window && CSS.supports('-webkit-touch-callout', 'none');
const ruhig = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** `cubic-bezier(…)` als Funktion von 0..1. */
export function bezier(text) {
  const [x1, y1, x2, y2] = text.match(/-?[\d.]+/g).map(Number);
  const f = (a, b, s) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let von = 0, bis = 1;
    for (let i = 0; i < 40; i++) { const m = (von + bis) / 2; if (f(x1, x2, m) < x) von = m; else bis = m; }
    return f(y1, y2, von);
  };
}
/** Eine längere Bewegung aus drei Rollbereichen, die sich überlappen und addieren. Je Bereich: `ab` ms und Stufen [Rollstelle 0..1, Anteil am Weg]. */
export function etappen(kurve, dauer) {
  const ab = [0, .5, 1].map((x) => x * Math.max(0, dauer - ROLLT_MS));
  const blende = (i, ms) => {
    if (i === 0) return 1;
    const von = ab[i], bis = ab[i - 1] + ROLLT_MS;
    return ms <= von ? 0 : ms >= bis ? 1 : (1 - Math.cos(Math.PI * (ms - von) / (bis - von))) / 2;
  };
  const gewicht = (i, ms) => (i === 0 ? 1 : blende(1, ms)) * (i === 2 ? blende(2, ms) : 1 - blende(i + 1, ms));
  return ab.map((start, i) => {
    const stufen = [[0, 0]], takt = ROLLT_MS / STUFEN / 5;
    for (let n = 1, summe = 0; n <= STUFEN * 5; n++) {
      const bis = start + n * takt;
      summe += (kurve(bis / dauer) - kurve((bis - takt) / dauer)) * gewicht(i, bis - takt / 2);
      if (n % 5 === 0) stufen.push([n === STUFEN * 5 ? 1 : (1 - Math.cos(Math.PI * n / 5 / STUFEN)) / 2, summe]);
    }
    return { ab: start, stufen };
  });
}
/** Schiebt `el` senkrecht von `von` nach `nach` (px), angetrieben vom Rollen. `stand()` rechnet aus, wo es gerade ist: Bis Neues zu sehen ist, läuft es noch etwa 25 ms weiter. */
function treibe(el, von, nach, dauer) {
  const bogen = bezier(KURVE), teile = etappen(bogen, dauer).map(({ ab, stufen }, i) => {
    const rolle = document.createElement('div'), hoch = document.createElement('i');
    rolle.className = 'antrieb'; rolle.inert = true; rolle.append(hoch); hoch.style.cssText = `display:block;height:${WEG + 1}px`;
    rolle.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;overflow-y:scroll;opacity:.01;pointer-events:none'; // muss gemalt werden, sonst rollt es nicht
    document.body.append(rolle);
    const bild = el.animate(stufen.map(([offset, anteil]) => ({ offset, transform: `translateY(${((i ? 0 : von) + anteil * (nach - von)).toFixed(3)}px)` })),
      { timeline: new ScrollTimeline({ source: rolle, axis: 'block' }), fill: 'both', composite: i ? 'add' : 'replace' });
    return { ab, rolle, bild };
  });
  let uhren = [], beginn = null;
  const lauf = {
    onfinish: null,
    stand: () => von + (nach - von) * (beginn === null ? 0 : bogen((performance.now() - beginn + 25) / dauer)),
    play() {
      const fertig = () => { if (uhren.length) { uhren.forEach(clearTimeout); uhren = []; lauf.onfinish?.(); } };
      const los = ({ rolle }) => rolle.scrollTo({ top: WEG, behavior: 'smooth' });
      const [erst, ...dann] = teile;
      beginn = performance.now();
      dann.at(-1).rolle.addEventListener('scrollend', fertig, { once: true });
      uhren = [...dann.map((t) => setTimeout(los, t.ab, t)), setTimeout(fertig, dauer + 500)];
      los(erst);
    },
    cancel() { uhren.forEach(clearTimeout); uhren = []; for (const { bild, rolle } of teile) { bild.cancel(); rolle.remove(); } },
  };
  return lauf;
}
function schiebe(el, von, nach, dauer) {
  const bild = el.animate([{ transform: `translateY(${von}px)` }, { transform: `translateY(${nach}px)` }], { duration: dauer, easing: KURVE, fill: 'both' });
  bild.pause();
  const lauf = { onfinish: null, stand: () => new DOMMatrix(getComputedStyle(el).transform).m42, play: () => bild.play(), cancel: () => bild.cancel() };
  bild.onfinish = () => lauf.onfinish?.();
  return lauf;
}

/** Tempo beim Loslassen in px/ms, aus den letzten Punkten `[zeit, ort]`. Wer vor dem Loslassen stillhält, gibt keinen Schwung mit. */
export function tempo(punkte, jetzt) {
  const p = punkte.filter(([t]) => jetzt - t <= 90);
  if (p.length < 2) return 0;
  const [t0, a] = p[0], [t1, b] = p.at(-1);
  return t1 - t0 < 8 ? 0 : Math.max(-SCHNELL, Math.min(SCHNELL, (b - a) / (t1 - t0)));
}
/** Beim Loslassen zu: weit genug gezogen oder mit Schwung nach unten. Wer zuletzt wieder nach oben schiebt, will es behalten. */
export const gehtZu = (weg, v) => v > -.15 && (weg > 110 || (weg > 24 && v > .5));

/**
 * Macht aus `el` ein Fenster, das von unten kommt. Zeigen und verstecken macht die App selbst.
 * `griff`: Auswahl für den Kopf, an dem es immer geht und an dem auch die Maus zieht.
 * `schliesse()`: Cedrik hat es weggezogen; die App schließt wie beim Knopf „Fertig“. `gilt()`: ob es gerade von unten kommt (am Mac oft nicht).
 */
export function vonUnten(el, { griff = null, schliesse, gilt = () => true, losgelassen = () => {} }) {
  let fahrt = null, zug = null, schluckt = 0, gezogenBis = 0;
  const halt = () => { fahrt?.cancel(); fahrt = null; };
  const steht = () => (fahrt ? fahrt.stand() : new DOMMatrix(getComputedStyle(el).transform).m42);
  /** Bis es ganz unter dem Bildrand ist, samt Abstand darunter. */
  const hinaus = () => el.offsetHeight + Math.max(0, innerHeight - el.getBoundingClientRect().bottom + new DOMMatrix(getComputedStyle(el).transform).m42);
  function fahre(von, nach, dauer, fertig) {
    halt();
    const mein = fahrt = (kannTreiben ? treibe : schiebe)(el, von, nach, dauer);
    mein.onfinish = () => { if (fahrt !== mein) return; fertig?.(); mein.cancel(); fahrt = null; };
    // Erst loslegen, wenn der neue Inhalt gemalt ist: Sonst fehlen am Anfang Bilder und es springt.
    requestAnimationFrame(() => requestAnimationFrame(() => { if (fahrt === mein) mein.play(); }));
  }
  const folge = (weg) => { el.style.transition = 'none'; el.style.transform = `translateY(${weg}px)`; };
  const frei = () => { el.style.transform = ''; void el.offsetWidth; el.style.transition = ''; };

  const darf = (e) => {
    if (!gilt()) return false;
    const amGriff = griff && e.target.closest(griff);
    if (e.pointerType !== 'touch') return !!amGriff && !e.target.closest('button, a, input, textarea, select');
    if (amGriff) return true;
    for (let k = e.target; k && k !== el.parentElement; k = k.parentElement) if (k.scrollTop > 0) return false; // gerollter Inhalt rollt zuerst nach oben
    return true;
  };
  const runter = (p) => p.clientY - zug.y > Math.abs(p.clientX - zug.x);
  el.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) return;
    schluckt = 0; zug = null;
    if (e.button === 0 && darf(e)) zug = { id: e.pointerId, x: e.clientX, y: e.clientY, am: e.timeStamp, ziel: e.target, imFeld: e.target.matches('input, textarea'), zieht: false, ab: 0, weg: 0, punkte: [] };
  });
  // Das iPhone muss gleich am Anfang erfahren, dass diese Bewegung nicht zum Rollen gehört. Ein Zittern zählt noch nicht: Danach soll es noch rollen können.
  el.addEventListener('touchmove', (e) => { if (zug && e.cancelable && (zug.zieht || (e.touches.length === 1 && e.touches[0].clientY - zug.y > 3 && runter(e.touches[0])))) e.preventDefault(); }, { passive: false });
  const bewegt = (e) => {
    if (!zug || e.pointerId !== zug.id) return;
    if (!zug.zieht) {
      // Lange im Textfeld gehalten oder Text markiert: Dann gehört der Finger der Schrift.
      if (!zug.ziel.isConnected || (zug.imFeld && e.timeStamp - zug.am > 350) || getSelection()?.type === 'Range') { zug = null; return; }
      if (e.clientY - zug.y < WEIT || !runter(e)) return;
      zug.zieht = true; zug.ab = steht(); zug.y = e.clientY; // ohne Sprung um die Schwelle
      halt();
    }
    zug.punkte.push([e.timeStamp, e.clientY]);
    zug.weg = e.clientY - zug.y;
    folge(Math.max(0, zug.ab + zug.weg));
  };
  const ende = (e) => {
    if (!zug || e.pointerId !== zug.id) return;
    const { zieht, ab, weg, punkte } = zug, ort = Math.max(0, ab + weg);
    zug = null;
    if (zieht) {
      schluckt = e.timeStamp + 400;
      if (e.type === 'pointerup' && gehtZu(weg, tempo(punkte, e.timeStamp))) { gezogenBis = ort; schliesse(); gezogenBis = 0; }
      else if (ort && !ruhig()) fahre(ort, 0, ZURUECK_MS);
      frei();
    }
    losgelassen();
  };
  document.addEventListener('pointermove', bewegt);
  for (const art of ['pointerup', 'pointercancel']) document.addEventListener(art, ende);
  el.addEventListener('click', (e) => { if (e.timeStamp < schluckt) { e.preventDefault(); e.stopPropagation(); } schluckt = 0; }, true);

  return {
    /** Liegt ein Finger darauf, der es ziehen könnte? Dann den Inhalt nicht neu bauen: Sonst bricht die Berührung ab. */
    amFinger: () => !!zug,
    /** Direkt nach dem Zeigen aufrufen: Es gleitet herauf. */
    auf() { if (!ruhig() && gilt()) fahre(hinaus(), 0, AUF_MS); else halt(); },
    /** Es gleitet von dort hinaus, wo es gerade steht. `fertig()` versteckt es. `ab` vor dem Umbau mit `ort()` holen, falls die App es dafür umhängt. */
    zu(fertig, ab = gezogenBis || steht()) {
      zug = null;
      if (ruhig() || !gilt()) { halt(); fertig(); return; }
      fahre(ab, hinaus(), ZU_MS, fertig);
    },
    ort: () => gezogenBis || steht(),
    /** Räumt die Zuhörer am Dokument weg, wenn das Fenster nur einmal gebraucht wird. */
    weg() { halt(); document.removeEventListener('pointermove', bewegt); for (const art of ['pointerup', 'pointercancel']) document.removeEventListener(art, ende); },
  };
}
