import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ParsedSlip } from '@/utils/slipParser';

/**
 * Knowing a slip's sportsbook by its look, learned from the user's own picks.
 * Whenever a scanned bet is saved, the slip's look is kept under the book it
 * was saved with, and a later slip that looks the same has that book filled
 * in. It covers what the slip's text alone doesn't give away
 * (findSportsbook in utils/slipParser.ts), including the user's own names
 * for books.
 *
 * A look is three things, none of them the bet itself:
 * - the book's wording, from its headings, captions and buttons, with the
 *   figures masked and the picks' own words taken out: "total charged
 *   including fees", "reuse selection"
 * - the shape of its bet IDs: "us-ks:01m32xf00ne5dafb0w6rx1a13p" and every
 *   other FanDuel ID come out as 26 lowercase letters and digits
 * - its colours: how much of the screenshot is each tone of background and
 *   each hue of accent
 *
 * All of it stays on the phone.
 */

export interface SlipLook {
  /** Words and pairs of words from the book's own lines, figures as "#". */
  words: string[];
  /** The shapes of the IDs on the slip (see codeShape). */
  codes: string[];
  /** See colorProfile. Null when the image couldn't be sampled. */
  colors: number[] | null;
}

/** The looks kept for each book, newest first. */
export type KnownLooks = Record<string, SlipLook[]>;

/** A screenshot shrunk to a few thousand pixels: red, green, blue, row by row. */
export interface ImageSample {
  width: number;
  height: number;
  rgb: readonly number[];
}

// ===========================================================================
// Colours
// ===========================================================================

/** Background and text: black, dark, light, white. */
const TONES = 4;
/** Accents, by hue: red, orange, yellow, and on round in 30° steps. */
const HUES = 12;

/**
 * How much of an image is each colour: the share of it in each of four tones
 * of grey, then in each of twelve hues, dark and bright. A tint too faint or
 * a shade too dark to read as a colour counts as grey.
 */
export function colorProfile(sample: ImageSample): number[] | null {
  const pixels = Math.floor(sample.width) * Math.floor(sample.height);
  if (!(pixels > 0) || sample.rgb.length < pixels * 3) return null;
  const counts = new Array<number>(TONES + HUES * 2).fill(0);
  for (let i = 0; i < pixels; i++) {
    const r = sample.rgb[i * 3] / 255;
    const g = sample.rgb[i * 3 + 1] / 255;
    const b = sample.rgb[i * 3 + 2] / 255;
    const max = Math.max(r, g, b);
    const spread = max - Math.min(r, g, b);
    if (max < 0.2 || spread / max < 0.25) {
      counts[Math.min(TONES - 1, Math.floor(max * TONES))] += 1;
      continue;
    }
    let hue: number;
    if (max === r) hue = 60 * (((g - b) / spread + 6) % 6);
    else if (max === g) hue = 60 * ((b - r) / spread + 2);
    else hue = 60 * ((r - g) / spread + 4);
    const sector = Math.floor(((hue + 15) % 360) / 30);
    counts[TONES + sector * 2 + (max >= 0.6 ? 1 : 0)] += 1;
  }
  return counts.map(c => Math.round((c / pixels) * 1000) / 1000);
}

function sum(values: readonly number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

/** How much two sets of shares overlap, each made to add up to one first. */
function overlap(a: readonly number[], b: readonly number[]): number {
  const totalA = sum(a);
  const totalB = sum(b);
  return sum(a.map((x, i) => Math.min(x / totalA, b[i] / totalB)));
}

/** Tones say light or dark mode; the accents are the book's own. */
function colorLikeness(a: readonly number[], b: readonly number[]): number {
  const tones = overlap(a.slice(0, TONES), b.slice(0, TONES));
  const accentA = a.slice(TONES);
  const accentB = b.slice(TONES);
  const plainA = sum(accentA) < 0.01;
  const plainB = sum(accentB) < 0.01;
  const accents = plainA && plainB ? 1 : plainA || plainB ? 0 : overlap(accentA, accentB);
  return 0.35 * tones + 0.65 * accents;
}

// ===========================================================================
// Wording and IDs
// ===========================================================================

/**
 * A run of letters and digits too long and too mixed to be a word or a
 * figure: a bet ID or reference. "DK639256222121673749", "20S0Y78ZJU",
 * "QvWfP+UQv54T2VUfGVdRI5LDh3o=".
 */
function isCode(part: string): boolean {
  if (part.length < 8 || !/^[A-Za-z0-9+/]+=*$/.test(part)) return false;
  const digits = (part.match(/\d/g) ?? []).length;
  const letters = (part.match(/[A-Za-z]/g) ?? []).length;
  return (digits >= 2 && letters >= 1) || digits >= 10;
}

/**
 * What an ID looks like, without what it says: its runs of digits (9),
 * lowercase (a) and capitals (A), and its length. A code that switches
 * between them over and over is random, so only which it uses counts:
 * "DK639256222121673749" is "A9:20", "TH5433887861W" "A9A:13", and every
 * FanDuel ID "9a*:26".
 */
function codeShape(code: string): string {
  const body = code.replace(/=+$/, '');
  const padding = code.slice(body.length);
  const runs = body
    .replace(/[+/]/g, '')
    .replace(/\d+/g, '9')
    .replace(/[a-z]+/g, 'a')
    .replace(/[A-Z]+/g, 'A');
  if (runs.length <= 3) return `${runs}:${body.length}${padding}`;
  const kinds = ['9', 'a', 'A'].filter(k => runs.includes(k)).join('');
  return `${kinds}*:${body.length}${padding}`;
}

/** Words that change with the date, not the book. */
const CALENDAR = new Set([
  'jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec',
  'january', 'february', 'march', 'april', 'june', 'july', 'august', 'september', 'october',
  'november', 'december',
  'mon', 'tue', 'tues', 'wed', 'thu', 'thur', 'thurs', 'fri', 'sat', 'sun',
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'today', 'tomorrow', 'tonight', 'yesterday', 'am', 'pm',
]);

/** Words nearly every slip has. They count, but for less. */
const COMMON = new Set([
  'bet', 'bets', 'wager', 'stake', 'risk', 'odds', 'to', 'win', 'to win', 'payout', 'total',
  'total payout', 'potential', 'potential payout', 'share', 'cash', 'out', 'cash out', 'done',
  'close', 'placed', 'bet placed', 'boost', 'profit', 'profit boost', 'odds boost', 'parlay',
  'same', 'game', 'same game', 'game parlay', 'straight', 'id', 'bet id', 'the', 'of', 'and',
  'on', 'at', 'in', 'your', 'my', 'for', 'with', 'is', 'you',
]);

function wordsOf(text: string): string[] {
  return text.toLowerCase().match(/[a-z][a-z']*/g) ?? [];
}

/** Whether `line` holds `phrase` as whole words. */
function mentions(line: string, phrase: string): boolean {
  const words = wordsOf(phrase).join(' ');
  return words.length > 0 && ` ${wordsOf(line).join(' ')} `.includes(` ${words} `);
}

/**
 * The look of a scanned slip: its wording and IDs from `slip`, and the
 * colours sampled off the image. Null when there's too little to know a book
 * by — a crop down to the picks, say.
 *
 * Whoever and whatever the bet is on says nothing about the book, and the
 * same game bet at two books would make their slips look alike. So a line
 * naming one of the picks, either team, or any team or player in
 * `knownNames` — the user's history — is left out, and so are the words of
 * the picks themselves.
 */
export function lookOf(
  slip: Pick<ParsedSlip, 'chrome' | 'legs' | 'gameTeams'>,
  colors: number[] | null,
  knownNames: readonly string[] = [],
): SlipLook | null {
  const names = [...slip.legs.map(l => l.team), ...slip.gameTeams, ...knownNames].filter(n => wordsOf(n).length > 0);
  const betWords = new Set(slip.legs.flatMap(l => wordsOf(`${l.team} ${l.betType}`)));

  const words = new Set<string>();
  const codes = new Set<string>();
  slip.chrome.forEach(line => {
    if (names.some(n => mentions(line, n))) return;
    const tokens: string[] = [];
    line.split(/\s+/).forEach(token => {
      token.split(':').forEach(piece => {
        const part = piece.replace(/^[^A-Za-z0-9+/]+|[^A-Za-z0-9+/=]+$/g, '');
        if (isCode(part)) {
          codes.add(codeShape(part));
          tokens.push('');
          return;
        }
        (piece.toLowerCase().match(/\$?\d[\d,.]*|[a-z][a-z']*/g) ?? []).forEach(t => {
          if (/\d/.test(t)) tokens.push(t.startsWith('$') ? '$#' : '#');
          else tokens.push(t.length >= 2 && !CALENDAR.has(t) && !betWords.has(t) ? t : '');
        });
      });
    });
    tokens.forEach((t, i) => {
      if (/[a-z]/.test(t)) words.add(t);
      const next = tokens[i + 1];
      if (t && next && (/[a-z]/.test(t) || /[a-z]/.test(next))) words.add(`${t} ${next}`);
    });
  });

  if (words.size < 4 && codes.size === 0) return null;
  return { words: [...words].sort(), codes: [...codes].sort(), colors };
}

function wordLikeness(a: readonly string[], b: readonly string[]): number {
  const weight = (w: string) => (COMMON.has(w) ? 1 / 3 : 1);
  const inB = new Set(b);
  let shared = 0;
  let all = 0;
  a.forEach(w => {
    all += weight(w);
    if (inB.has(w)) shared += weight(w);
  });
  const inA = new Set(a);
  b.forEach(w => {
    if (!inA.has(w)) all += weight(w);
  });
  return all > 0 ? shared / all : 0;
}

/**
 * How alike two looks are, from 0 to 1. Wording counts most. IDs count when
 * both slips show one, and colours when both were sampled.
 */
export function likeness(a: SlipLook, b: SlipLook): number {
  let score = 0.5 * wordLikeness(a.words, b.words);
  let weight = 0.5;
  if (a.codes.length > 0 && b.codes.length > 0) {
    score += 0.3 * (a.codes.some(c => b.codes.includes(c)) ? 1 : 0);
    weight += 0.3;
  }
  if (a.colors && b.colors && a.colors.length === b.colors.length) {
    score += 0.2 * colorLikeness(a.colors, b.colors);
    weight += 0.2;
  }
  return score / weight;
}

// ===========================================================================
// Recognizing, and remembering
// ===========================================================================

/**
 * How alike a slip has to be to one kept for a book to be taken for that
 * book, when its text doesn't say. Two different books' slips come out under
 * 0.3; two of one book's, on the same screen, over 0.5.
 */
const MATCH = 0.35;
/** How alike it has to be to overrule what its text says. */
const OVERRULE = 0.5;
/** How much more alike to that book than to any other. */
const MARGIN = 0.1;
/** Past this, two looks are the same slip, or its twin. */
const SAME_SLIP = 0.9;
/** How alike the colours of one book's slips are, at the least. */
const SAME_COLORS = 0.7;
/** Looks kept per book: the newest. */
const PER_BOOK = 12;

/**
 * The book whose kept looks this one is most like, if it's clearly that
 * book: alike enough, and more alike to it than to any other. Only ever a
 * book the pickers offer, in their spelling.
 */
export function recognizeBook(
  look: SlipLook,
  known: KnownLooks,
  offered: readonly string[],
): { book: string; score: number } | null {
  const byLower = new Map(offered.map(b => [b.toLowerCase(), b]));
  const scores = new Map<string, number>();
  for (const [book, looks] of Object.entries(known)) {
    const offeredAs = byLower.get(book.toLowerCase());
    if (!offeredAs) continue;
    looks.forEach(kept => scores.set(offeredAs, Math.max(scores.get(offeredAs) ?? 0, likeness(look, kept))));
  }
  const ranked = [...scores].sort((a, b) => b[1] - a[1]);
  if (ranked.length === 0) return null;
  const [book, score] = ranked[0];
  const runnerUp = ranked.length > 1 ? ranked[1][1] : 0;
  return score >= MATCH && score - runnerUp >= MARGIN ? { book, score } : null;
}

/** The sportsbook a scanned slip is filled in with, and whether its look chose it. */
export interface BookChoice {
  book: string | null;
  byLook: boolean;
}

/**
 * What its text says (findSportsbook in utils/slipParser.ts) or what its
 * look says. The look fills in a book the text doesn't give away, and
 * overrules the text when it's the image of a slip the user saved under
 * another name — theirs for the book, say.
 */
export function chooseBook(
  fromText: string | null,
  look: SlipLook | null,
  known: KnownLooks,
  offered: readonly string[],
): BookChoice {
  const learned = look ? recognizeBook(look, known, offered) : null;
  if (learned && learned.book !== fromText && (fromText === null || learned.score >= OVERRULE)) {
    return { book: learned.book, byLook: true };
  }
  return { book: fromText, byLook: false };
}

/**
 * Whether one book's slips, surely: the wording and IDs alike enough to
 * overrule a slip's text, and the colours no different. Two books that run
 * the same app in their own colours stay apart.
 */
function sameBook(a: SlipLook, b: SlipLook): boolean {
  const alike = likeness(a, b);
  if (alike < OVERRULE) return false;
  if (!a.colors || !b.colors) return alike >= SAME_SLIP;
  return colorLikeness(a.colors, b.colors) >= SAME_COLORS;
}

/**
 * `known` with `look` kept under `book`, newest first.
 *
 * The user saying which book a slip is overrides whatever was kept before:
 * looks from other books that are surely this one's were saved under the
 * wrong book, and go. So do any that just filled the slip in as `misread` —
 * the book its look was taken for, when the user then picked another. A look
 * of this book's own that's the same slip again makes way for the new one.
 */
export function rememberLook(known: KnownLooks, book: string, look: SlipLook, misread: string | null = null): KnownLooks {
  const next: KnownLooks = {};
  for (const [other, looks] of Object.entries(known)) {
    if (other === book) continue;
    const kept = looks.filter(q => !sameBook(look, q) && !(other === misread && likeness(look, q) >= MATCH));
    if (kept.length > 0) next[other] = kept;
  }
  const mine = (known[book] ?? []).filter(q => likeness(look, q) < SAME_SLIP);
  next[book] = [look, ...mine].slice(0, PER_BOOK);
  return next;
}

// ===========================================================================
// Storage
// ===========================================================================

const LOOKS_KEY = '@summr_slip_looks';

function isStrings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(v => typeof v === 'string');
}

function isLook(value: unknown): value is SlipLook {
  const look = value as Partial<SlipLook> | null;
  return !!look && isStrings(look.words) && isStrings(look.codes) &&
    (look.colors === null || (Array.isArray(look.colors) && look.colors.every(c => typeof c === 'number')));
}

/** Whatever is stored, as looks. Anything unreadable is dropped rather than trusted. */
function readLooks(raw: string | null): KnownLooks {
  const out: KnownLooks = {};
  if (!raw) return out;
  try {
    const parsed = JSON.parse(raw) as { books?: Record<string, unknown> } | null;
    Object.entries(parsed?.books ?? {}).forEach(([book, looks]) => {
      const valid = Array.isArray(looks) ? looks.filter(isLook).slice(0, PER_BOOK) : [];
      if (valid.length > 0) out[book] = valid;
    });
  } catch {
    // Unreadable: start over.
  }
  return out;
}

/** What's stored. Nothing kept, or nothing readable, is none. */
async function readStored(): Promise<KnownLooks> {
  try {
    return readLooks(await AsyncStorage.getItem(LOOKS_KEY));
  } catch {
    return {};
  }
}

// Saves run one after another, so two close together can't both start from
// what was there before either.
let saving: Promise<void> = Promise.resolve();

/**
 * The looks kept so far, once any being saved are in — so the next of
 * several slips imported together knows the book the last was saved with.
 */
export async function loadLooks(): Promise<KnownLooks> {
  await saving.catch(() => undefined);
  return readStored();
}

/** Keeps `look` under `book` (see rememberLook). */
export function saveLook(book: string, look: SlipLook, misread: string | null = null): Promise<void> {
  saving = saving
    .catch(() => undefined)
    .then(async () => {
      const next = rememberLook(await readStored(), book, look, misread);
      await AsyncStorage.setItem(LOOKS_KEY, JSON.stringify({ version: 1, books: next }));
    });
  return saving;
}
