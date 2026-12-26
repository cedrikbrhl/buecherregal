// Bücherregal: Abgleich mit dem privaten Repository cedrikbrhl/buecherregal-daten (21.12.2026).
// Liest stand.json (schreibt nur der Mac) und hängt Änderungen an aenderungen.json an.
// Der Schlüssel (fein abgestufter Token, nur dieses Repository, nur Inhalte) liegt nur auf dem Gerät.
import { zusammenAenderungen } from './logic.js?v=2026-12-26d';

export class SyncError extends Error {
  constructor(kind, message) {
    super(message);
    this.kind = kind; // 'auth' | 'offline' | 'limit' | 'other'
  }
}

export function encodeContent(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data, null, 1));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function decodeContent(b64) {
  const bin = atob(String(b64).replace(/\s/g, ''));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(bytes));
}

/** Cedriks Regal. Ein anderes Regal (z. B. Lauras, 21.12.2026) kommt über den Verbindungslink. */
export const STANDARD_REPO = 'cedrikbrhl/buecherregal-daten';

/** „besitzer/name“, auch aus einer kopierten GitHub-Adresse; sonst null. */
export function repoPruefen(eingabe) {
  const s = String(eingabe ?? '').trim().replace(/^(https?:\/\/)?github\.com\//, '').replace(/\.git$/, '').replace(/\/$/, '');
  return /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(s) ? s : null;
}

/** Buchstabe für den Kreis oben rechts: ein bis zwei Buchstaben, groß geschrieben (22.12.2026). */
export function kuerzelPruefen(eingabe) {
  const b = [...String(eingabe ?? '')].filter((z) => /\p{L}/u.test(z)).slice(0, 2).join('').toUpperCase();
  return b || null;
}

/** Liest Schlüssel, Repository und Buchstaben aus einem Verbindungslink (…/#sync=<token>[&repo=<besitzer/name>][&name=<Buchstabe>]). */
export function readLink(hash) {
  const m = /^#sync=([A-Za-z0-9_]+)((?:&[a-z]+=[^&]*)*)$/.exec(hash || '');
  if (!m) return null;
  const teile = new URLSearchParams(m[2].slice(1));
  const wert = (k) => { const v = teile.get(k); return v ? v : null; };
  return { token: m[1], repo: wert('repo') ? repoPruefen(wert('repo')) : null, kuerzel: wert('name') ? kuerzelPruefen(wert('name')) : null };
}

export function readLinkToken(hash) {
  return readLink(hash)?.token ?? null;
}

/** Link für ein weiteres eigenes Gerät; das Repository nur, wenn es nicht Cedriks ist. */
export function linkFuer(basis, token, repo, kuerzel) {
  return `${basis}#sync=${token}${repo && repo !== STANDARD_REPO ? `&repo=${repo}` : ''}${kuerzel ? `&name=${encodeURIComponent(kuerzel)}` : ''}`;
}

export function createSync({ token, repo = STANDARD_REPO, fetch = globalThis.fetch.bind(globalThis) }) {
  const basis = `https://api.github.com/repos/${repo}/contents/`;
  const kopf = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  const pfad = (p) => p.split('/').map(encodeURIComponent).join('/');

  async function rufe(p, opts = {}) {
    try {
      const url = opts.method === 'PUT' ? basis + pfad(p) : `${basis}${pfad(p)}?t=${Date.now()}`;
      return await fetch(url, { ...opts, headers: { ...kopf, ...(opts.headers || {}) }, cache: 'no-store' });
    } catch {
      throw new SyncError('offline', 'Keine Verbindung');
    }
  }

  /** GitHub bremst bei zu vielen Anfragen mit 429 oder 403; das ist kein falscher Schlüssel (22.12.2026). */
  async function pruefeGrenze(res) {
    if (res.status !== 403 && res.status !== 429) return;
    const text = await res.json().then((b) => String(b?.message ?? ''), () => '');
    if (res.status === 429 || /rate limit/i.test(text)) throw new SyncError('limit', 'GitHub macht kurz Pause. Der Abgleich läuft später weiter.');
  }

  async function pruefe(res) {
    await pruefeGrenze(res);
    if (res.status === 401 || res.status === 403) throw new SyncError('auth', 'Schlüssel ungültig oder abgelaufen');
    if (!res.ok) throw new SyncError('other', `GitHub antwortet mit ${res.status}`);
  }

  async function lies(p) {
    const res = await rufe(p);
    if (res.status === 404) return null;
    await pruefe(res);
    const body = await res.json();
    return { daten: decodeContent(body.content || ''), sha: body.sha };
  }

  /** Schnappschuss vom Mac; null, wenn der Mac noch nie abgeglichen hat. */
  async function ladeStand() {
    return (await lies('stand.json'))?.daten ?? null;
  }

  async function ladeAenderungen() {
    const d = (await lies('aenderungen.json'))?.daten;
    return Array.isArray(d?.aenderungen) ? d.aenderungen : [];
  }

  /** Eigene Änderungen anhängen (jede id nur einmal); gibt die Warteschlange danach zurück. */
  async function senden(liste) {
    for (let versuch = 0; versuch < 4; versuch++) {
      const alt = await lies('aenderungen.json');
      const vorher = Array.isArray(alt?.daten?.aenderungen) ? alt.daten.aenderungen : [];
      const neu = zusammenAenderungen(vorher, liste);
      if (alt && neu.length === zusammenAenderungen(vorher, []).length) return neu;
      const body = { message: `iPhone (${liste.length})`, content: encodeContent({ version: 1, aenderungen: neu }) };
      if (alt?.sha) body.sha = alt.sha;
      const res = await rufe('aenderungen.json', { method: 'PUT', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } });
      if (res.ok) return neu;
      if (res.status === 409 || res.status === 422) continue; // der Mac war schneller: neu laden und nochmal
      await pruefeGrenze(res);
      if (res.status === 401 || res.status === 403 || res.status === 404) throw new SyncError('auth', 'Schlüssel ungültig oder ohne Schreibrecht');
      throw new SyncError('other', `GitHub antwortet mit ${res.status}`);
    }
    throw new SyncError('other', 'Zu viele gleichzeitige Änderungen, bitte später nochmal');
  }

  /** Cover als Rohdaten (ArrayBuffer); das Zwischenspeichern übernimmt die Oberfläche. */
  async function coverDaten(datei) {
    const res = await rufe(`cover/${datei}`, { headers: { Accept: 'application/vnd.github.raw' } });
    await pruefe(res);
    return res.arrayBuffer();
  }

  return { ladeStand, ladeAenderungen, senden, coverDaten };
}
