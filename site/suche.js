// Bücher suchen über Open Library (geht direkt aus dem Browser; die DNB erlaubt das nicht).
// Die Mac-App ergänzt neue Bücher später mit ihrer eigenen Suche (DNB, Google Books). 21.12.2026.

const FELDER = 'title,subtitle,author_name,isbn,cover_i,first_publish_year,language';

function isbnWahl(liste) {
  if (!Array.isArray(liste) || !liste.length) return null;
  return liste.find((i) => i.startsWith('9783')) ?? liste.find((i) => i.length === 13) ?? liste[0];
}

export async function sucheOpenLibrary(titel, autor, fetch = globalThis.fetch.bind(globalThis)) {
  // Freie Suche statt title=/author=: findet auch deutsche Ausgaben, deren Werk englisch heißt.
  const p = new URLSearchParams({ q: [titel, autor].map((x) => (x ?? '').trim()).filter(Boolean).join(' '), lang: 'de' });
  p.set('limit', '20');
  p.set('fields', FELDER);
  let res;
  try { res = await fetch(`https://openlibrary.org/search.json?${p}`); } catch { throw new Error('Keine Verbindung zum Katalog'); }
  if (!res.ok) return [];
  const docs = (await res.json())?.docs;
  if (!Array.isArray(docs)) return [];
  const deutsch = (d) => (Array.isArray(d.language) && d.language.includes('ger')) || (d.isbn ?? []).some((i) => i.startsWith('9783'));
  return [...docs.filter(deutsch), ...docs.filter((d) => !deutsch(d))].filter((d) => d.title).map((d) => ({
    titel: d.title,
    untertitel: d.subtitle ?? null,
    autor: (d.author_name ?? []).join(', ') || 'Unbekannt',
    info: d.first_publish_year ? `Erstmals ${d.first_publish_year}` : null,
    isbn: isbnWahl(d.isbn),
    coverUrl: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null,
  }));
}
