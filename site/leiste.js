// Durch die Leiste unten wischen und beim Loslassen öffnen, wie in iOS 27 (Cedrik, 26.12.2026).
// Dieselbe Datei liegt in Bücherregal, Duo und News Hub. Wer sie ändert, ändert alle drei.
const LOS = 8, WEG_VON = 60;

/** Platz der Fläche (0 bis n - 1, auch dazwischen), wenn sie mittig unter dem Finger bei `x` steht. */
export function stelleUnter(x, links, breite, n) { return Math.min(n - 1, Math.max(0, (x - links) / breite - .5)); }

/**
 * `leiste` und `feld` sind Auswahlen; die Leiste darf zwischendurch neu entstehen. Die Fläche folgt über `--i`, währenddessen trägt
 * die Leiste die Klasse `zieht`. Dann darf auf ihrem Platz kein Übergang liegen: Er finge bei jeder Bewegung neu an und hinkte hinterher. `zeige(leiste, i, stelle)` hebt Feld i hervor (-1: keins), `aktuell(leiste, felder)` nennt das gewählte.
 * Geöffnet wird mit einem Klick auf das Feld, also genau wie beim Antippen.
 */
export function leisteWischen(wurzel, leiste, feld, { zeige = () => {}, aktuell = (l, felder) => felder.findIndex((f) => f.getAttribute('aria-current')) } = {}) {
  let zug = null, schluckt = 0;
  const stelle = (z, i) => { z.l.style.setProperty('--i', i); };
  const ende = (e, gilt) => {
    if (!zug || e.pointerId !== zug.id) return;
    const z = zug;
    zug = null;
    if (!z.zieht) return;
    schluckt = performance.now() + 400; // das iPhone schickt nach kurzem Ziehen manchmal noch einen Klick
    z.l.classList.remove('zieht');
    if (!z.l.isConnected) return;
    const neu = gilt && z.i !== z.von && z.i >= 0;
    zeige(z.l, neu ? z.i : z.von, neu ? z.s : z.von);
    stelle(z, neu ? z.i : z.von < 0 ? z.vorher || 0 : z.von);
    if (neu) z.felder[z.i].click();
    if (!z.vorher) z.l.style.removeProperty('--i'); // im News Hub setzt das Stylesheet den Platz
  };
  wurzel.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) return;
    zug = null; schluckt = 0;
    const l = e.pointerType !== 'mouse' && e.target.closest(leiste);
    if (!l) return;
    const felder = [...l.querySelectorAll(feld)], r = felder[0].getBoundingClientRect(), rand = l.getBoundingClientRect();
    zug = { l, felder, id: e.pointerId, x: e.clientX, links: r.left, breite: r.width, oben: rand.top, unten: rand.bottom, von: aktuell(l, felder), vorher: l.style.getPropertyValue('--i'), i: -1, zieht: false };
  });
  wurzel.addEventListener('pointermove', (e) => {
    const z = zug;
    if (!z || e.pointerId !== z.id) return;
    if (!z.zieht) {
      if (Math.abs(e.clientX - z.x) < LOS) return;
      z.zieht = true;
      z.l.classList.add('zieht');
    }
    const nah = e.clientY > z.oben - WEG_VON && e.clientY < z.unten + WEG_VON;
    const s = nah ? stelleUnter(e.clientX, z.links, z.breite, z.felder.length) : Math.max(0, z.von);
    z.i = nah ? Math.round(s) : z.von;
    z.s = s;
    stelle(z, s);
    // Einmal weich heranholen: der Weg von der alten Stelle zum Finger, der Rest folgt sofort.
    if (!z.geholt && z.von >= 0) z.l.animate({ translate: [(z.von - s) * z.breite + 'px', '0px'] }, { duration: 160, easing: 'ease-out', composite: 'add', pseudoElement: '::before' });
    z.geholt = true;
    zeige(z.l, z.i, s);
  });
  wurzel.addEventListener('pointerup', (e) => ende(e, true));
  wurzel.addEventListener('pointercancel', (e) => ende(e, false));
  wurzel.addEventListener('click', (e) => {
    if (e.isTrusted && performance.now() < schluckt && e.target.closest(leiste)) { e.preventDefault(); e.stopPropagation(); }
  }, true);
}
