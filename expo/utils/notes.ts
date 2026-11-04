/**
 * A bet's notes. A bet can have several — "The Conglomerate", "30% Boost" —
 * kept together on one line with a dot between them, "The Conglomerate ·
 * 30% Boost", the way Tag Bets has always put one note in front of another.
 * So exports, backups, search and the Stats note filter carry them as before,
 * and a bet saved before there could be more than one reads the same.
 *
 * Pure — no storage.
 */

/** What goes between two notes. */
export const NOTE_SEPARATOR = ' · ';

const SPLIT_RE = /\s*·\s*/;

const normal = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

/** The same note, whatever its case or spacing: "the conglomerate" is "The Conglomerate". */
export function sameNote(a: string, b: string): boolean {
  return normal(a) === normal(b);
}

/** A bet's notes, in order, each once. */
export function splitNotes(note: string | null | undefined): string[] {
  if (!note) return [];
  const out: string[] = [];
  note.split(SPLIT_RE).forEach(part => {
    const n = part.replace(/\s+/g, ' ').trim();
    if (n && !out.some(o => sameNote(o, n))) out.push(n);
  });
  return out;
}

/** Notes as a bet keeps them: on one line, or null for none. */
export function joinNotes(notes: readonly string[]): string | null {
  const out = splitNotes(notes.join(NOTE_SEPARATOR));
  return out.length > 0 ? out.join(NOTE_SEPARATOR) : null;
}

/**
 * The note a bet is saved with: its notes, and on the end anything typed and
 * not added yet. Left exactly as it was when nothing's been typed.
 */
export function notesToSave(note: string, draft: string): string | null {
  if (!draft.trim()) return note.trim() || null;
  return joinNotes([...splitNotes(note), ...splitNotes(draft)]);
}

/** Whether this is one of a bet's notes. */
export function hasNote(note: string | null | undefined, wanted: string): boolean {
  return normal(wanted) !== '' && splitNotes(note).some(n => sameNote(n, wanted));
}

/**
 * Every note on these bets, the most used first, then the most recent — to
 * pick from rather than type again. Each written the way it's written most.
 */
export function knownNotes(bets: readonly { note: string | null; date?: string }[]): string[] {
  const seen = new Map<string, { uses: number; last: number; spellings: Map<string, { uses: number; last: number }> }>();
  bets.forEach(bet => {
    const t = bet.date ? new Date(bet.date).getTime() : 0;
    const when = Number.isFinite(t) ? t : 0;
    splitNotes(bet.note).forEach(note => {
      const key = normal(note);
      const entry = seen.get(key) ?? { uses: 0, last: 0, spellings: new Map() };
      entry.uses += 1;
      entry.last = Math.max(entry.last, when);
      const spelling = entry.spellings.get(note) ?? { uses: 0, last: 0 };
      spelling.uses += 1;
      spelling.last = Math.max(spelling.last, when);
      entry.spellings.set(note, spelling);
      seen.set(key, entry);
    });
  });
  const written = (e: { spellings: Map<string, { uses: number; last: number }> }) =>
    [...e.spellings.entries()].sort((a, b) => b[1].uses - a[1].uses || b[1].last - a[1].last)[0][0];
  return [...seen.values()]
    .map(e => ({ note: written(e), uses: e.uses, last: e.last }))
    .sort((a, b) => b.uses - a.uses || b.last - a.last || a.note.localeCompare(b.note))
    .map(s => s.note);
}

/** A note that's a boost: "30% Boost", "30% Profit Boost", "Boosted". */
const BOOST_RE = /\bboost(?:ed)?\b/i;
/** Its percentage. */
const BOOST_PERCENT_RE = /(\d+(?:\.\d+)?)\s?%/;

/**
 * A bet's boost, from its notes: the percentage in the one that's a boost,
 * "30% Boost" (or "30% Profit Boost", as older notes put it). Null for no
 * boost, or one that doesn't say how much ("Boost").
 */
export function boostPercent(note: string | null | undefined): number | null {
  for (const n of splitNotes(note)) {
    if (!BOOST_RE.test(n)) continue;
    const found = BOOST_PERCENT_RE.exec(n);
    const percent = found ? parseFloat(found[1]) : NaN;
    if (percent > 0) return percent;
  }
  return null;
}

/**
 * A bet's notes, each as these bets write it most — "30% boost" on one and
 * "30% Boost" on the rest are one note — for adding bets up by note.
 */
export function noteSpeller(bets: readonly { note: string | null; date?: string }[]): (note: string | null | undefined) => string[] {
  const written = new Map(knownNotes(bets).map(n => [normal(n), n]));
  return note => splitNotes(note).map(n => written.get(normal(n)) ?? n);
}

/**
 * The notes to offer for what's typed: ones that start with it, then ones with
 * it in them, leaving out those the bet has. With nothing typed, the most used.
 */
export function suggestNotes(known: readonly string[], typed: string, has: readonly string[], limit = 5): string[] {
  const t = normal(typed);
  const left = known.filter(k => !has.some(h => sameNote(h, k)));
  if (!t) return left.slice(0, limit);
  const starts = left.filter(k => normal(k).startsWith(t) || normal(k).split(' ').some(w => w.startsWith(t)));
  const within = left.filter(k => !starts.includes(k) && normal(k).includes(t));
  return [...starts, ...within].slice(0, limit);
}
