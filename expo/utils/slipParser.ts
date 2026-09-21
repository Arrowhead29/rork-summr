import type { Bet } from '@/types/bet';
import { calculateToWin } from '@/utils/calculations';

/**
 * Turns the text read off a bet-slip screenshot into Add Bet fields.
 *
 * The OCR hands back loose lines in roughly reading order and nothing else —
 * no positions, no styling — and every sportsbook lays its slip out
 * differently. So this reads by *meaning* rather than by layout: it looks for
 * the vocabulary slips share ("Wager", "To Win", "Payout", "To Return"), dollar
 * amounts, American odds and selection lines, and checks the money against the
 * odds wherever it can. Whatever it can't pin down it leaves blank rather than
 * guessing, and everything lands in fields the user reviews before saving.
 *
 * Pure — no React, no native modules — so every rule here is unit tested.
 */

export interface ParsedLeg {
  team: string;
  betType: string;
}

/** How the To Win figure was arrived at, so the sheet can say so. */
export type ToWinSource = 'label' | 'payout' | 'odds';

export interface ParsedSlip {
  sportsbook: string | null;
  legs: ParsedLeg[];
  stake: number | null;
  /** Profit on a win — never the payout, which includes the stake. */
  toWin: number | null;
  toWinSource: ToWinSource | null;
  /** American odds, as printed on the slip. */
  odds: string | null;
  isFreeBet: boolean;
  placedAt: Date | null;
  /** Leagues named outright on the slip, in the pickers' spelling. */
  leagues: string[];
  /** The screenshot held more than one bet; only the first was read. */
  multipleBets: boolean;
  /** The cleaned lines, for "show what was read". */
  lines: string[];
}

export interface ParseOptions {
  /** Sportsbooks the pickers offer (built-ins switched on, plus custom). */
  sportsbooks: readonly string[];
  /** Leagues the pickers offer, likewise. */
  leagues: readonly string[];
  /** For working out the year of a date printed without one. */
  now?: Date;
}

// ===========================================================================
// Line cleanup
// ===========================================================================

/** Every dash a slip might print a minus sign as, including U+2212 itself. */
const DASHES = /[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g;

export function cleanLine(raw: string): string {
  return raw
    .replace(DASHES, '-')
    .replace(/[\u00A0\u2007\u202F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Every match of a regex, without relying on String.prototype.matchAll. */
function allMatches(re: RegExp, text: string): RegExpExecArray[] {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  const out: RegExpExecArray[] = [];
  let m: RegExpExecArray | null;
  while ((m = g.exec(text)) !== null) {
    out.push(m);
    if (m[0].length === 0) g.lastIndex++;
  }
  return out;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ===========================================================================
// Money and odds
// ===========================================================================

interface Span {
  index: number;
  end: number;
}

interface MoneyHit extends Span {
  value: number;
}

/** $10, $10.00, $1,250.50 — and "$ 10.00", which OCR sometimes spaces out. */
const MONEY_RE = /\$\s?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)/;

function moneyHits(line: string): MoneyHit[] {
  return allMatches(MONEY_RE, line)
    .map(m => ({ index: m.index, end: m.index + m[0].length, value: parseFloat(m[1].replace(/,/g, '')) }))
    .filter(h => isFinite(h.value));
}

/**
 * American odds: a sign and three to five digits standing on their own. The
 * three-digit floor keeps spreads (-3.5, +7) and totals out, and requiring a
 * non-word character before the sign keeps out scores ("98-105"), dates and
 * bet IDs ("DK12345-67890").
 */
const ODDS_RE = /(^|[^\w.$,])([+-])(\d{3,5})(?![\d.,])/;
const EVEN_RE = /(^|\s)(?:even|ev)(?=\s|$)/i;

export function oddsIn(line: string): string[] {
  const out: string[] = [];
  allMatches(ODDS_RE, line).forEach(m => {
    const n = parseInt(m[3], 10);
    if (n >= 100) out.push(`${m[2]}${n}`);
  });
  if (out.length === 0 && EVEN_RE.test(line)) out.push('+100');
  return out;
}

// ===========================================================================
// Money labels
// ===========================================================================

/**
 * What a dollar figure on a slip means:
 * - stake:    what was risked
 * - profit:   what a win adds on top of the stake ("To Win")
 * - payout:   stake plus profit ("To Pay", "To Return", "Payout")
 * - winnings: books disagree on whether this includes the stake, so it is
 *             settled against the odds when there are any
 */
type AmountKind = 'stake' | 'profit' | 'payout' | 'winnings';

// Most specific first: "potential payout" must never be read as a bare
// "payout", nor "to win" as "win". A profit boost is a promotion, not a figure.
const LABELS: { kind: AmountKind; re: RegExp }[] = [
  { kind: 'profit', re: /\bto win\b|\bpotential win\b(?!n)|\bwin amount\b|\bnet (?:win|profit)\b|\bprofit\b(?!\s*boost)/i },
  { kind: 'payout', re: /\bto (?:return|pay)\b|\b(?:total|potential|possible|est(?:imated)?\.?|max(?:imum)?)\s+(?:payout|return)s?\b|\bpayout\b|\breturn(?:s|ed)?\b|\bpaid(?: out)?\b/i },
  { kind: 'stake', re: /\b(?:total\s+)?(?:wager|stake|risk)(?:ed)?\b|\bbet amount\b|\bamount wagered\b|\bentry(?: fee| amount)?\b/i },
  { kind: 'winnings', re: /\b(?:potential\s+|possible\s+)?winnings\b|\bwon\b/i },
];

interface LabelHit extends Span {
  kind: AmountKind;
  text: string;
}

function labelHits(line: string): LabelHit[] {
  const hits: LabelHit[] = [];
  LABELS.forEach(def => {
    allMatches(def.re, line).forEach(m => {
      const end = m.index + m[0].length;
      // A looser, later pattern never re-labels text an earlier one owns.
      if (hits.some(h => m.index < h.end && end > h.index)) return;
      hits.push({ kind: def.kind, index: m.index, end, text: m[0].toLowerCase() });
    });
  });
  return hits.sort((a, b) => a.index - b.index);
}

/** Words left once the given spans are cut out — to tell a label from prose. */
function leftoverWords(line: string, spans: Span[]): number {
  let rest = line;
  [...spans].sort((a, b) => b.index - a.index).forEach(s => {
    rest = `${rest.slice(0, s.index)} ${rest.slice(s.end)}`;
  });
  return rest.split(/[^A-Za-z]+/).filter(w => w.length > 0 && !/^(?:usd|of|in|incl)$/i.test(w)).length;
}

/**
 * Status words that also read as money labels. On a line of their own they're
 * a badge ("WON", "PAID"), not the caption of a figure, and pairing one with
 * the next amount would put the stake in the payout's place.
 */
const STATUS_ONLY_RE = /^(?:won|win|lost|loss|push|paid|paid out|returned|open|pending|settled|void|cashed out)$/i;

/** Lines the money reader steps over without losing its place. */
const TRANSPARENT_RE = /^(?:odds:?|[+-]\d{3,5}|even|ev)$/i;

interface AmountPair {
  kind: AmountKind;
  value: number;
  label: string;
  line: number;
}

/**
 * Pairs the labels and amounts that share a line. "$10 to pay $30" names both
 * ends of the bet around one label. Otherwise a line that opens with an amount
 * ("$10.00 TOTAL WAGER") reads amount-then-label and anything else reads
 * label-then-amount ("Wager $10.00 To Win $9.09"). When one label owns several
 * amounts — a boosted payout printed after the struck-out original — the last
 * one is the one that counts.
 */
function pairWithinLine(lineNo: number, labels: LabelHit[], money: MoneyHit[]): AmountPair[] {
  if (
    money.length === 2 && labels.length === 1 &&
    money[0].index < labels[0].index && labels[0].index < money[1].index &&
    labels[0].kind !== 'stake'
  ) {
    return [
      { kind: 'stake', value: money[0].value, label: 'stake', line: lineNo },
      { kind: labels[0].kind, value: money[1].value, label: labels[0].text, line: lineNo },
    ];
  }

  const amountFirst = money[0].index < labels[0].index;
  const owned = new Map<LabelHit, number>();
  money.forEach(m => {
    const owner = amountFirst
      ? labels.find(l => l.index > m.index)
      : [...labels].reverse().find(l => l.index < m.index);
    if (owner) owned.set(owner, m.value);
  });
  return labels
    .filter(l => owned.has(l))
    .map(l => ({ kind: l.kind, value: owned.get(l)!, label: l.text, line: lineNo }));
}

type Token =
  | { type: 'label'; label: LabelHit; line: number }
  | { type: 'money'; value: number; line: number };

/**
 * Pairs labels and amounts the OCR split onto separate lines. Two layouts are
 * common — caption above figure, and figure above caption — and in either a
 * row of two ("Wager | To Win") can come back interleaved or grouped. Reading
 * the run first-in-first-out handles grouped and interleaved alike. Which way
 * round is whichever pairs more of the run; on a tie, the one that leaves the
 * payout at or above the stake, which a payout always is.
 */
function pairAcrossLines(run: Token[]): AmountPair[] {
  const forward: AmountPair[] = [];
  const labelsWaiting: Extract<Token, { type: 'label' }>[] = [];
  const backward: AmountPair[] = [];
  const moneyWaiting: Extract<Token, { type: 'money' }>[] = [];

  run.forEach(t => {
    if (t.type === 'label') {
      labelsWaiting.push(t);
      const m = moneyWaiting.shift();
      if (m) backward.push({ kind: t.label.kind, value: m.value, label: t.label.text, line: t.line });
    } else {
      moneyWaiting.push(t);
      const l = labelsWaiting.shift();
      if (l) forward.push({ kind: l.label.kind, value: t.value, label: l.label.text, line: t.line });
    }
  });

  if (forward.length !== backward.length) return forward.length > backward.length ? forward : backward;
  const forwardScore = plausibility(forward);
  const backwardScore = plausibility(backward);
  if (forwardScore !== backwardScore) return backwardScore > forwardScore ? backward : forward;
  // Nothing else to go on: a run that opens with a figure is figure-then-caption.
  return run[0]?.type === 'money' ? backward : forward;
}

function plausibility(pairs: AmountPair[]): number {
  const stake = pairs.find(p => p.kind === 'stake')?.value;
  const payout = pairs.find(p => p.kind === 'payout' || p.kind === 'winnings')?.value;
  if (stake === undefined || payout === undefined) return 0;
  return payout >= stake ? 1 : -1;
}

interface AmountReading {
  pairs: AmountPair[];
  /** Lines that were money or money captions, and so aren't picks. */
  amountLines: Set<number>;
}

function readAmounts(lines: string[]): AmountReading {
  const pairs: AmountPair[] = [];
  const amountLines = new Set<number>();
  let run: Token[] = [];
  const flush = () => {
    if (run.length > 0) pairs.push(...pairAcrossLines(run));
    run = [];
  };

  lines.forEach((line, i) => {
    if (TRANSPARENT_RE.test(line) || STATUS_ONLY_RE.test(line)) return;

    const labels = labelHits(line);
    const money = moneyHits(line);

    if (labels.length > 0 && money.length > 0) {
      flush();
      pairs.push(...pairWithinLine(i, labels, money));
      amountLines.add(i);
      return;
    }
    if (labels.length > 0 && leftoverWords(line, labels) === 0) {
      labels.forEach(l => run.push({ type: 'label', label: l, line: i }));
      amountLines.add(i);
      return;
    }
    if (money.length > 0 && leftoverWords(line, money) === 0) {
      money.forEach(m => run.push({ type: 'money', value: m.value, line: i }));
      amountLines.add(i);
      return;
    }
    flush();
  });
  flush();
  return { pairs, amountLines };
}

// ===========================================================================
// Line kinds
// ===========================================================================

type LineKind =
  | 'amount'      // money and money captions — read by readAmounts
  | 'odds'        // nothing but odds
  | 'lineValue'   // nothing but a spread or total: "-3.5", "O 47.5"
  | 'stat'        // a number and a stat: "250.5 Pass Yds", "2+ Passing TDs"
  | 'side'        // "More", "Less", "Over", "Under" on its own
  | 'market'      // nothing but market words: "Moneyline", "SPREAD BETTING"
  | 'matchup'     // "Bills @ Chiefs"
  | 'league'      // "NFL"
  | 'meta'        // times, dates, statuses, leg counts, app chrome
  | 'text';       // anything else — a candidate pick

/**
 * Words market names are built from. A line of nothing else ("SPREAD BETTING",
 * "Anytime TD Scorer", "Pass Yds") describes a bet rather than naming a pick.
 */
const MARKET_WORDS = new Set([
  'moneyline', 'money', 'line', 'ml', 'spread', 'point', 'points', 'pts', 'run', 'runs', 'puck',
  'total', 'totals', 'goal', 'goals', 'game', 'alternate', 'alt', 'player', 'prop', 'props',
  'to', 'win', 'winner', 'match', 'fight', 'betting', 'anytime', 'first', 'last', 'touchdown',
  'touchdowns', 'td', 'tds', 'scorer', 'score', 'passing', 'pass', 'rushing', 'rush',
  'receiving', 'yards', 'yds', 'yard', 'receptions', 'rec', 'recs', 'rebounds', 'reb', 'rebs',
  'assists', 'ast', 'asts', 'pra', 'threes', 'made', 'pointers', '3-pointers', '3pt', 'strikeouts',
  'ks', 'hits', 'bases', 'home', 'homer', 'homers', 'saves', 'shots', 'on', 'sog', 'o/u',
  'double', 'chance', 'draw', 'no', 'both', 'teams', 'btts', 'method', 'of', 'victory', 'round',
  'rounds', 'go', 'the', 'distance', 'half', 'quarter', 'period', 'inning', 'innings', 'set',
  'sets', 'handicap', 'result', 'way', '3-way', 'longest', 'completion', 'completions',
  'attempts', 'interceptions', 'ints', 'sacks', 'tackles', 'field', 'fg', 'extra', 'margin',
  'winning', 'series', 'outright', 'futures', 'mvp', 'record', 'a', 'and', 'or', 'fantasy',
  'combo', 'blocks', 'steals', 'turnovers', 'double-double', 'triple-double', 'earned',
  'allowed', 'pitcher', 'outs', 'singles', 'doubles', 'rbis', 'rbi', 'hitter', 'goalie',
  'powerplay', 'aces', 'kills', 'strokes', 'birdies', 'top', 'finish', 'make', 'cut', '1st',
  '2nd', '3rd', '4th', 'batter', 'bet',
]);

const MONEYLINE_MARKET_RE = /\b(?:money ?line|ml|to win|winner|match result)\b/i;

const META_RE = new RegExp([
  // clock times, and day names only as dates ("Sun 4:25 PM", "Sunday") so the
  // Sun Devils don't get read as a timestamp
  String.raw`\b\d{1,2}:\d{2}\b`,
  String.raw`\b(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\b(?=\s*(?:,|\d|$))`,
  String.raw`\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b`,
  String.raw`\b(?:today|tomorrow|yesterday|tonight)\b`,
  String.raw`^(?:final|live|halftime|in progress|postponed|suspended|delayed)(?:$|\s*[-:\u00B7\u2022(])`,
  String.raw`\b(?:1st|2nd|3rd|4th)\s+(?:qtr|quarter|half|period|inning)\b`,
  String.raw`\bplaced\b|\breceipt\b|\bconfirm`,
  // app chrome
  String.raw`^(?:my bets|active|all|upcoming|results|cash ?out.*|share.*|bet ?id.*|bet ?ref.*|ref(?:erence)?\b.*|ticket\b.*|id\b.*|details|view (?:details|more|less|all)|show (?:more|less|all)|hide.*|done|close|edit|remove|clear.*|reuse.*|keep picks?|bet ?slip|home|sports|casino|account|search|featured|promos?|trending|live now|a-z)$`,
  String.raw`^(?:straight|single|singles|parlay|parlays|sgp|sgpx|sgp\+|parlay\+|same game parlay\+?.*|teaser|round robin.*|power play|flex play|flex|power|pick'?em|pickem)$`,
  String.raw`\b(?:odds|profit|parlay|sgp) boost\b|\bboosted\b|\bno sweat\b|\bbonus bets? back\b|\bpromo\b`,
  String.raw`^(?:\d{1,3}%|\d+g|lte|wi-?fi)$`,
  String.raw`^(?:placed|potential|odds|legs?|picks?|selections?)$`,
  String.raw`^(?:@|vs\.?|at)\s`,
  // leg counts: "3 Leg Parlay", "2-Pick Power Play"
  String.raw`^\d{1,2}\s*-?\s*(?:leg|pick|team|selection)s?\b`,
].join('|'), 'i');

/** "KC - QB", "LAL · SF": a team abbreviation and a position, not a pick. */
const TEAM_POSITION_RE = /^[A-Z]{2,4}\s*[-\u00B7\u2022|]\s*[A-Z0-9]{1,4}$/;

const MATCHUP_RE = /^(.*[a-z].*?)\s+(?:@|at|vs\.?|v\.?)\s+(.*[a-z].*)$/i;
const LINE_VALUE_RE = /^(?:[+-]\d{1,2}(?:\.5)?|(?:over|under|o|u|more|less|higher|lower)\s*\d+(?:\.\d+)?(?:\s+[a-z].*)?)$/i;
/** An over/under that can stand as a pick on its own — a game total. */
const OU_LEAD_RE = /^(?:over|under|o|u|more|less|higher|lower)\s*\d/i;
const STAT_RE = /^(\d+(?:\.\d+)?\+?)\s+(.+)$/;
const SIDE_RE = /^(?:more|less|higher|lower|over|under)$/i;

function isMarketText(text: string): boolean {
  const words = text.toLowerCase().replace(/[():,.]/g, ' ').split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 6) return false;
  return words.every(w => MARKET_WORDS.has(w) || /^\d+(?:st|nd|rd|th)?\+?$/.test(w));
}

const FREE_BET_RE = /\b(?:bonus bet|free bet|freebet|bonus wager|bonus stake|bonus cash|site credit|free play|freeplay|free entry)s?\b/i;
// Promo copy mentions bonus bets without the bet being one: "get a bonus bet
// back if…", "No Sweat: refunded in bonus bets".
const PROMO_COPY_RE = /\b(?:back|refund(?:ed)?|if|get|earn|receive|up to|no sweat)\b/i;

function classify(line: string, isAmount: boolean, options: ParseOptions): LineKind {
  if (isAmount) return 'amount';
  if (/^(?:[+-]\d{3,5}|even|ev)$/i.test(line)) return 'odds';
  if (LINE_VALUE_RE.test(line)) return 'lineValue';
  if (SIDE_RE.test(line)) return 'side';
  const stat = STAT_RE.exec(line);
  if (stat && isMarketText(stat[2])) return 'stat';
  if (options.leagues.some(l => l.toLowerCase() === line.toLowerCase())) return 'league';
  if (META_RE.test(line) || TEAM_POSITION_RE.test(line) || STATUS_ONLY_RE.test(line)) return 'meta';
  if (FREE_BET_RE.test(line)) return 'meta';
  if (!/[a-z]{2}/i.test(line) || line.length > 60) return 'meta';
  // The sportsbook's own name in the header.
  if (line.split(/\s+/).length <= 3 && findSportsbook(line, options.sportsbooks)) return 'meta';
  if (MATCHUP_RE.test(line) && oddsIn(line).length === 0) return 'matchup';
  if (isMarketText(line)) return 'market';
  return 'text';
}

// ===========================================================================
// Sportsbooks, leagues, dates
// ===========================================================================

/** Brand text a slip might carry, mapped to the names the app uses. */
const BOOK_PATTERNS: [RegExp, string][] = [
  [/\bpick\s?6\b/i, 'DraftKings P6'],
  [/\bdraft\s?kings\b/i, 'DraftKings'],
  [/\bfan\s?duel\b/i, 'FanDuel'],
  [/\bbet\s?mgm\b/i, 'BetMGM'],
  [/\bcaesars\b/i, 'Caesars'],
  [/\bbet\s?365\b/i, 'bet365'],
  [/\bfanatics\b/i, 'Fanatics'],
  [/\bthe\s?score\b|\bespn\s?bet\b/i, 'theScore Bet'],
  [/\bprize\s?picks\b/i, 'PrizePicks'],
  [/\bbet\s?rivers\b/i, 'BetRivers'],
  [/\bhard\s?rock\s+bet\b/i, 'Hard Rock Bet'],
  [/\bbally\s?bet\b/i, 'Bally Bet'],
  // "Underdog" and "Sleeper" are ordinary words on a slip; only the brand counts.
  [/\bunderdog\s+(?:fantasy|sports|pick'?em)\b/i, 'Underdog'],
  [/\bsleeper\s+(?:picks|fantasy)\b/i, 'Sleeper'],
  [/\bfliff\b/i, 'Fliff'],
  [/\bbovada\b/i, 'Bovada'],
  [/\bbet\s?online\b/i, 'BetOnline'],
  [/\bcirca\s+sports\b/i, 'Circa'],
  [/\bwynn\s?bet\b/i, 'WynnBet'],
  [/\bboom\s+fantasy\b/i, 'Boom Fantasy'],
];

/**
 * Only ever returns a sportsbook the pickers offer, so a scanned bet can't
 * carry a book the user couldn't have chosen by hand. Their own custom books
 * are matched by name.
 */
export function findSportsbook(text: string, offered: readonly string[]): string | null {
  const byLower = new Map(offered.map(b => [b.toLowerCase(), b]));
  for (const [re, name] of BOOK_PATTERNS) {
    if (!re.test(text)) continue;
    const hit = byLower.get(name.toLowerCase());
    if (hit) return hit;
  }
  const known = new Set(BOOK_PATTERNS.map(([, name]) => name.toLowerCase()));
  for (const book of offered) {
    if (known.has(book.toLowerCase()) || book.trim().length < 3) continue;
    if (new RegExp(`(^|[^a-z0-9])${escapeRe(book.toLowerCase())}($|[^a-z0-9])`).test(text.toLowerCase())) return book;
  }
  return null;
}

/** A league named at the start of a line: "NFL", "NBA · Sun 7:30 PM". */
function findLeagues(lines: string[], offered: readonly string[]): string[] {
  const found: string[] = [];
  const longestFirst = [...offered].sort((a, b) => b.length - a.length);
  lines.forEach(line => {
    const hit = longestFirst.find(l => new RegExp(`^${escapeRe(l)}(?![A-Za-z0-9])`, 'i').test(line));
    if (hit && !found.includes(hit)) found.push(hit);
  });
  return found;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_NAME = String.raw`(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?`;

/**
 * A date and time out of free text: 9/14/2026, Sep 14, 2026, 14 Sep 2026, with
 * or without a year and a time. With no time it lands at local noon — the same
 * convention the CSV importer uses — so it can't slip a day across a timezone
 * or DST boundary. With no year, the most recent one that isn't in the future.
 */
export function parseDateText(text: string, now: Date): Date | null {
  let y: number | null = null;
  let mo = -1;
  let d = -1;

  const slash = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(text);
  const named = new RegExp(String.raw`\b${MONTH_NAME}\s+(\d{1,2})(?:st|nd|rd|th)?\b,?(?:\s+(\d{4}))?`, 'i').exec(text);
  const dayFirst = new RegExp(String.raw`\b(\d{1,2})\s+${MONTH_NAME}(?:\s+(\d{4}))?`, 'i').exec(text);

  if (slash) {
    mo = parseInt(slash[1], 10) - 1;
    d = parseInt(slash[2], 10);
    if (slash[3]) y = parseInt(slash[3], 10) + (slash[3].length === 2 ? 2000 : 0);
  } else if (named) {
    mo = MONTHS.indexOf(named[1].toLowerCase());
    d = parseInt(named[2], 10);
    if (named[3]) y = parseInt(named[3], 10);
  } else if (dayFirst) {
    d = parseInt(dayFirst[1], 10);
    mo = MONTHS.indexOf(dayFirst[2].toLowerCase());
    if (dayFirst[3]) y = parseInt(dayFirst[3], 10);
  }
  if (mo < 0 || mo > 11 || d < 1 || d > 31) return null;

  let hours = 12;
  let minutes = 0;
  const time = /\b(\d{1,2}):(\d{2})\s*([ap])\.?m?\.?(?![a-z])/i.exec(text) ?? /\b(\d{1,2}):(\d{2})\b/.exec(text);
  if (time) {
    hours = parseInt(time[1], 10);
    minutes = parseInt(time[2], 10);
    const ampm = time[3]?.toLowerCase();
    if (ampm === 'p' && hours < 12) hours += 12;
    if (ampm === 'a' && hours === 12) hours = 0;
    if (hours > 23 || minutes > 59) {
      hours = 12;
      minutes = 0;
    }
  }

  const build = (year: number) => new Date(year, mo, d, hours, minutes, 0, 0);
  let date = build(y ?? now.getFullYear());
  if (y === null && date.getTime() > now.getTime() + 36 * 3600 * 1000) date = build(now.getFullYear() - 1);
  // new Date(2026, 1, 31) quietly becomes March 3rd; a date that moved wasn't real.
  if (date.getMonth() !== mo || date.getDate() !== d) return null;
  return date;
}

/**
 * When the bet was placed — only from a line that says "placed". A slip also
 * prints game times, and a future's game can be months away from the bet.
 */
function findPlacedAt(lines: string[], now: Date): Date | null {
  for (let i = 0; i < lines.length; i++) {
    if (!/\bplaced\b/i.test(lines[i])) continue;
    // "Placed" can sit alone, with its date on the line below.
    const text = /^(?:bet |date )?placed:?$/i.test(lines[i]) ? `${lines[i]} ${lines[i + 1] ?? ''}` : lines[i];
    const date = parseDateText(text, now);
    if (date) return date;
  }
  return null;
}

// ===========================================================================
// Legs
// ===========================================================================

const SIDE_WORDS: Record<string, string> = {
  o: 'Over', over: 'Over', more: 'Over', higher: 'Over',
  u: 'Under', under: 'Under', less: 'Under', lower: 'Under',
};

/** Books shout market names ("PASSING YARDS"); people type them normally. */
function titleCaseMarket(market: string): string {
  if (market !== market.toUpperCase()) return market;
  return market
    .toLowerCase()
    .replace(/(^|[\s(/-])([a-z])/g, (_, pre: string, c: string) => pre + c.toUpperCase())
    .replace(/\b(Td|Tds|Ml|Sgp|Mvp|Rbi|Rbis|Pra|Btts)\b/g, w => w.toUpperCase());
}

function matchupLabel(line: string | undefined): string {
  if (!line) return '';
  const m = MATCHUP_RE.exec(line);
  return m ? `${m[1].trim()} @ ${m[2].trim()}` : '';
}

/**
 * Reads one pick into a leg. `market` and `matchup` are the lines found around
 * it, when there are any.
 */
export function parseSelection(selection: string, market?: string, matchup?: string): ParsedLeg | null {
  // Odds printed on the same line belong to the price, not the pick.
  const s = selection.replace(/\s+(?:[+-]\d{3,5}|even|ev)$/i, '').trim();
  // Needs some words to be a pick — though "U 215.5" is one with a single letter.
  if (!/[a-z]{2}/i.test(s) && !OU_LEAD_RE.test(s)) return null;

  const marketText = market ? titleCaseMarket(market) : '';
  const isMoneyline = market ? MONEYLINE_MARKET_RE.test(market) : false;

  // "Chiefs -3.5", "Duke +7", "Chiefs PK"
  const spread = /^(.*[a-z].*?)\s+([+-]\d{1,2}(?:\.5)?|pk|pick'?em)$/i.exec(s);
  if (spread) {
    return { team: spread[1].trim(), betType: /^p/i.test(spread[2]) ? 'PK' : spread[2] };
  }

  // "Over 47.5", "Mahomes Over 250.5 Passing Yards", "Mahomes More 250.5", "U 215.5"
  const ou = /^(?:(.*?)\s+)?(over|under|o|u|more|less|higher|lower)\s*(\d+(?:\.\d+)?)\s*(.*)$/i.exec(s);
  if (ou) {
    const prefix = (ou[1] ?? '').trim();
    const side = SIDE_WORDS[ou[2].toLowerCase()];
    const suffix = ou[4].trim();
    // Pure market words in front ("Game Total Over 47.5") name the market, not
    // a player, so the pick belongs to the game.
    const prefixIsMarket = prefix !== '' && isMarketText(prefix);
    const team = prefix && !prefixIsMarket ? prefix : matchupLabel(matchup);
    const described = suffix
      || (market && !isMoneyline && !/^(?:game\s+)?totals?\b/i.test(market) ? marketText : '');
    return { team, betType: [`${side} ${ou[3]}`, described ? titleCaseMarket(described) : ''].filter(Boolean).join(' ') };
  }

  // "Mahomes 2+ Passing TDs"
  const milestone = /^(.*[a-z].*?)\s+(\d+\+\s*.+)$/i.exec(s);
  if (milestone) return { team: milestone[1].trim(), betType: titleCaseMarket(milestone[2].trim()) };

  return { team: s, betType: isMoneyline ? 'ML' : marketText };
}

interface ClassifiedLine {
  text: string;
  kind: LineKind;
}

/**
 * Picks, in order. A pick starts at a line of plain text — a team or a player
 * — or at an over/under standing alone, which is a game total. The lines after
 * it, up to the next pick or figure, say what kind of bet it is.
 */
function extractLegs(lines: ClassifiedLine[]): ParsedLeg[] {
  const legs: ParsedLeg[] = [];
  const seen = new Set<string>();
  const pushLeg = (leg: ParsedLeg | null) => {
    if (!leg || !leg.team) return;
    const key = `${leg.team.toLowerCase()}|${leg.betType.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    legs.push(leg);
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const orphanTotal = line.kind === 'lineValue' && OU_LEAD_RE.test(line.text) && lines[i - 1]?.kind !== 'text';
    if (line.kind !== 'text' && !orphanTotal) continue;

    let selection = line.text;
    let market: string | undefined;
    let matchup: string | undefined;
    let stat: string | undefined;
    let side: string | undefined;

    for (let j = i + 1; j < lines.length && j <= i + 4; j++) {
      const next = lines[j];
      if (next.kind === 'text' || next.kind === 'amount') break;
      if (next.kind === 'lineValue') {
        // "Kansas City Chiefs" / "-3.5", or "Josh Allen" / "Over 1.5 Passing TDs"
        if (j === i + 1 && line.kind === 'text') selection = `${selection} ${next.text}`;
        else break;
      } else if (next.kind === 'market' && !market) market = next.text;
      else if (next.kind === 'matchup' && !matchup) matchup = next.text;
      else if (next.kind === 'stat' && !stat) stat = next.text;
      else if (next.kind === 'side' && !side) side = next.text;
    }
    // A market or game printed above its pick.
    for (let j = i - 1; j >= 0 && j >= i - 2; j--) {
      const prev = lines[j];
      if (prev.kind === 'text' || prev.kind === 'amount' || prev.kind === 'lineValue') break;
      if (prev.kind === 'market' && !market) market = prev.text;
      else if (prev.kind === 'matchup' && !matchup) matchup = prev.text;
    }

    // Pick'em layouts print the player, then "250.5 Pass Yds", then "More".
    if (stat) {
      const m = STAT_RE.exec(stat)!;
      if (m[1].endsWith('+')) selection = `${selection} ${m[1]} ${m[2]}`;
      else if (side) selection = `${selection} ${side} ${m[1]} ${m[2]}`;
      else {
        pushLeg({ team: selection, betType: `${m[1]} ${titleCaseMarket(m[2])}` });
        continue;
      }
    }
    pushLeg(parseSelection(selection, market, matchup));
  }
  return legs;
}

// ===========================================================================
// The whole slip
// ===========================================================================

function near(a: number, b: number): boolean {
  return Math.abs(a - b) <= Math.max(0.05, b * 0.015);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * The profit on a win. A printed "To Win" is taken as read. A payout is tried
 * both ways — with the stake inside it (a cash bet) and without (a bonus bet,
 * whose stake never comes back) — against every set of odds on the slip, and
 * whichever lines up wins. With no odds to settle it, a bonus bet's payout is
 * all profit and anyone else's includes the stake.
 */
function resolveToWin(
  stake: number | null,
  pairs: AmountPair[],
  odds: string[],
  isFreeBet: boolean,
): { toWin: number | null; source: ToWinSource | null; odds: string | null } {
  const headline = odds[0] ?? null;

  const profit = pairs.find(p => p.kind === 'profit' && p.value > 0);
  if (profit) {
    const matched = stake ? odds.find(o => near(profit.value, calculateToWin(o, stake))) : undefined;
    return { toWin: profit.value, source: 'label', odds: matched ?? headline };
  }
  if (stake === null) return { toWin: null, source: null, odds: headline };

  const payouts = [
    ...pairs.filter(p => p.kind === 'payout' && p.value > 0),
    ...pairs.filter(p => p.kind === 'winnings' && p.value > 0),
  ];

  for (const p of payouts) {
    for (const o of odds) {
      const expected = calculateToWin(o, stake);
      if (expected <= 0) continue;
      const withStake = round2(p.value - stake);
      if (withStake > 0 && near(withStake, expected)) return { toWin: withStake, source: 'payout', odds: o };
      if (near(p.value, expected)) return { toWin: round2(p.value), source: 'payout', odds: o };
    }
  }

  const payout = payouts[0];
  if (payout) {
    const value = round2(isFreeBet && payout.kind === 'payout' ? payout.value : payout.value - stake);
    if (value > 0) return { toWin: value, source: 'payout', odds: headline };
  }

  if (headline) {
    const derived = round2(calculateToWin(headline, stake));
    if (derived > 0) return { toWin: derived, source: 'odds', odds: headline };
  }
  return { toWin: null, source: null, odds: headline };
}

/**
 * The first bet's block of figures: the lines around its stake (or, with no
 * stake printed, its first figure) that are all money and captions. A stake
 * below that block means a second bet in the same screenshot.
 */
function firstMoneyBlock(pairs: AmountPair[], amountLines: Set<number>): { start: number; end: number; multiple: boolean } | null {
  const anchor = pairs.find(p => p.kind === 'stake') ?? pairs[0];
  if (!anchor) return null;

  const pairLines = Array.from(new Set(pairs.map(p => p.line))).sort((a, b) => a - b);
  let start = anchor.line;
  let end = anchor.line;
  pairLines.forEach(l => { if (l > end && l - end <= 2) end = l; });
  [...pairLines].reverse().forEach(l => { if (l < start && start - l <= 2) start = l; });
  while (amountLines.has(end + 1)) end++;
  while (amountLines.has(start - 1)) start--;

  const multiple = pairs.some(p => p.kind === 'stake' && p.line > end);
  return { start, end, multiple };
}

export function parseSlip(rawLines: readonly string[], options: ParseOptions): ParsedSlip {
  const now = options.now ?? new Date();
  const lines = rawLines.map(cleanLine).filter(l => l.length > 0);

  const { pairs, amountLines } = readAmounts(lines);
  const block = firstMoneyBlock(pairs, amountLines);
  const betEnd = block?.multiple ? block.end + 1 : lines.length;
  const betLines = lines.slice(0, betEnd);
  const betPairs = pairs.filter(p => p.line < betEnd);

  // Prefer the "total" figure when a slip prints both a part and the whole.
  const stakePair =
    betPairs.find(p => p.kind === 'stake' && /total/.test(p.label)) ??
    betPairs.find(p => p.kind === 'stake');
  const stake = stakePair && stakePair.value > 0 ? stakePair.value : null;

  const isFreeBet = betLines.some(l => FREE_BET_RE.test(l) && !PROMO_COPY_RE.test(l));

  const odds: string[] = [];
  betLines.forEach((l, i) => {
    if (amountLines.has(i)) return;
    oddsIn(l).forEach(o => { if (!odds.includes(o)) odds.push(o); });
  });
  const resolved = resolveToWin(stake, betPairs, odds, isFreeBet);

  // Picks sit above their figures on the big books' slips; pick'em apps put
  // the entry up top and the picks below. Read above first, then below.
  const classified = betLines.map((text, i) => ({ text, kind: classify(text, amountLines.has(i), options) }));
  let legs = extractLegs(block ? classified.slice(0, block.start) : classified);
  if (legs.length === 0 && block) legs = extractLegs(classified.slice(block.end + 1));

  return {
    sportsbook: findSportsbook(lines.join('\n'), options.sportsbooks),
    legs,
    stake,
    toWin: resolved.toWin,
    toWinSource: resolved.source,
    odds: resolved.odds,
    isFreeBet,
    placedAt: findPlacedAt(lines, now),
    leagues: findLeagues(betLines, options.leagues),
    multipleBets: block?.multiple ?? false,
    lines,
  };
}

// ===========================================================================
// Matching the slip to how the user writes things
// ===========================================================================

function containsWord(haystack: string, needle: string): boolean {
  return new RegExp(`(^|[^a-z0-9])${escapeRe(needle.toLowerCase())}($|[^a-z0-9])`).test(haystack.toLowerCase());
}

/**
 * Rewrites teams and lines into the spelling the user already uses, so a
 * scanned bet reads exactly like one typed by hand — "Kansas City Chiefs" off
 * the slip becomes "Chiefs" if that's what they always write, and a moneyline
 * is called whatever they call it.
 *
 * `teams` and `betTypes` are the suggestion pools, most-used first.
 */
export function alignLegsToHistory(
  legs: ParsedLeg[],
  teams: readonly { value: string }[],
  betTypes: readonly { value: string }[],
): ParsedLeg[] {
  const moneylineWord = betTypes.find(b => /^(?:ml|money ?line)$/i.test(b.value.trim()))?.value ?? null;
  const gameSeparator = preferredSeparator(teams);

  const alignName = (name: string): string => {
    const full = name.trim().toLowerCase();
    if (full.length < 3) return name;
    // Theirs that ends the slip's name: a nickname ("Kansas City Chiefs" →
    // "Chiefs") or a surname ("Patrick Mahomes" → "Mahomes"). The pool is
    // most-used first, so the first hit is the spelling they reach for most.
    // Only the end counts — a city or school at the front ("Kansas City",
    // "New York") could be any of several teams, and guessing wrong would
    // quietly file a Royals bet under the Chiefs.
    const ending = teams.find(t => {
      const v = t.value.trim().toLowerCase();
      return v.length >= 3 && (full === v || full.endsWith(` ${v}`));
    });
    if (ending) return ending.value;
    // Or theirs contains the slip's name, if exactly one does ("Chiefs" off
    // the slip, "Kansas City Chiefs" in their history).
    const around = teams.filter(t => containsWord(t.value, name));
    return around.length === 1 ? around[0].value : name;
  };

  return legs.map(leg => {
    // A game total's "team" is both sides. Each side is matched on its own —
    // matching the whole thing would find "Chiefs" in "Bills @ Chiefs" and
    // quietly turn a total into a Chiefs bet.
    const sides = leg.team.split(' @ ');
    const team = sides.length === 2
      ? sides.map(alignName).join(gameSeparator)
      : alignName(leg.team);
    const betType = leg.betType === 'ML' && moneylineWord ? moneylineWord : leg.betType;
    return { team, betType };
  });
}

/** How the user writes a game — "Bills @ Chiefs", "Bills/Chiefs", "Bills vs Chiefs". */
function preferredSeparator(teams: readonly { value: string }[]): string {
  const counts: [string, RegExp, number][] = [
    [' @ ', /\s@\s/, 0],
    ['/', /[a-z]\s?\/\s?[a-z]/i, 0],
    [' vs ', /\svs\.?\s/i, 0],
  ];
  teams.forEach(t => counts.forEach(c => { if (c[1].test(t.value)) c[2]++; }));
  const best = counts.reduce((a, b) => (b[2] > a[2] ? b : a));
  return best[2] > 0 ? best[0] : ' @ ';
}

/**
 * Leagues for the scanned legs, from the leagues those teams were bet under
 * before — the Chiefs have always been NFL — and failing that, any league the
 * slip names outright. Only leagues the pickers offer.
 */
export function inferLeagues(
  legs: ParsedLeg[],
  bets: readonly Bet[],
  offered: readonly string[],
  namedOnSlip: readonly string[],
): string[] {
  const allowed = new Map(offered.map(l => [l.toLowerCase(), l]));
  const tally = new Map<string, Map<string, number>>();
  const note = (team: string | null | undefined, league: string | null | undefined) => {
    if (!team || !league) return;
    const t = team.trim().toLowerCase();
    // A parlay across leagues stores a comma list, so a single leg of it could
    // be any of them. Only single-league bets get a say.
    if (!t || league.includes(',')) return;
    const perTeam = tally.get(t) ?? new Map<string, number>();
    perTeam.set(league, (perTeam.get(league) ?? 0) + 1);
    tally.set(t, perTeam);
  };
  bets.forEach(b => {
    note(b.team, b.league);
    b.parlayLegs?.forEach(l => note(l.team, b.league));
  });

  const out: string[] = [];
  legs.forEach(leg => {
    const perTeam = tally.get(leg.team.trim().toLowerCase());
    if (!perTeam) return;
    const best = Array.from(perTeam.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
    const canonical = best ? allowed.get(best.toLowerCase()) : undefined;
    if (canonical && !out.includes(canonical)) out.push(canonical);
  });
  if (out.length > 0) return out;
  const named: string[] = [];
  namedOnSlip.forEach(l => {
    const canonical = allowed.get(l.toLowerCase());
    if (canonical && !named.includes(canonical)) named.push(canonical);
  });
  return named;
}
