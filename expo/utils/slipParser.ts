import type { Bet } from '@/types/bet';
import { calculateToWin } from '@/utils/calculations';
import { formatLine } from '@/utils/betFormat';
import { standardTeamName, leagueOfTeams, gameInText } from '@/utils/teams';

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
  /**
   * Both sides of the game line ("NY Giants @ LA Rams"), which a player prop
   * doesn't otherwise name — the best clue to its league.
   */
  gameTeams: string[];
  /** The screenshot held more than one bet; only the first was read. */
  multipleBets: boolean;
  /**
   * The promotions the bet is marked with, as the slip names them: "50%
   * Profit Boost", "No Sweat", "King of the Endzone". For its notes.
   */
  badges: string[];
  /** The cleaned lines, as read here. */
  lines: string[];
  /** What the reader handed over, untouched, for "show what was read". */
  read: string[];
  /**
   * The lines that aren't prices, lines or games: headings, captions,
   * buttons, IDs, and names, the picks' included. Most of it is how the book
   * words every slip it prints, which utils/slipLooks.ts learns books by.
   */
  chrome: string[];
  /** Whether the reader said where each line sat (see ParseOptions.rowsKnown). */
  rowsKnown: boolean;
}

export interface ParseOptions {
  /** Sportsbooks the pickers offer (built-ins switched on, plus custom). */
  sportsbooks: readonly string[];
  /** Leagues the pickers offer, likewise. */
  leagues: readonly string[];
  /** For working out the year of a date printed without one. */
  now?: Date;
  /**
   * The lines are in true reading order, with anything printed side by side
   * on one row — a struck-out figure and the boosted one — joined into one
   * line (utils/ocrLayout.ts). A figure on a line of its own is then never
   * the other half of a boosted pair, so it can't replace a figure it wasn't
   * printed beside: the balance in a tab bar under the payout, say.
   */
  rowsKnown?: boolean;
}

// ===========================================================================
// Line cleanup
// ===========================================================================

/** Every dash a slip might print a minus sign as, including U+2212 itself. */
const DASHES = /[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g;

/** Pick'em's up and down arrows, for More and Less. */
const UP_ARROW = /[\u2191\u21E7\u2B06]/g;
const DOWN_ARROW = /[\u2193\u21E9\u2B07]/g;

/**
 * Icons the reader turned into characters — a boost shield read as "\u20A9", a
 * tick, a star — and marks striking through the text. None is ever part of a
 * bet, and one left after a line ("Over 14.5 \u20A9") would pass for its stat.
 */
const ICON_CHARS = /[\u00A2-\u00A5\u00A9\u00AE\u0300-\u036F\u20A0-\u20CF\u2100-\u214F\u2190-\u23FF\u2460-\u27BF\u2B00-\u2BFF\uE000-\uF8FF]|[\uD800-\uDBFF][\uDC00-\uDFFF]/g;

export function cleanLine(raw: string): string {
  return raw
    .replace(DASHES, '-')
    .replace(/[\u00A0\u2007\u202F]/g, ' ')
    .replace(UP_ARROW, ' Over ')
    .replace(DOWN_ARROW, ' Under ')
    .replace(ICON_CHARS, ' ')
    // A multiplier's times sign, read as such: "7\u00D7"
    .replace(/\u00D7/g, 'x')
    .replace(/\s+/g, ' ')
    .trim()
    // PrizePicks' up arrow read as something else: "T 11.5", "^11.5". Read
    // as anything stranger, it's dropped and the line kept, side unknown.
    // A struck-out line can sit between the arrow and the new one.
    .replace(/^(?:T|\^|\u4E2A)\s*(?:\d+(?:\.\d+)?\s+)?(\d+\.\d+)$/, 'Over $1')
    .replace(/^[^\w\s$.+-]\s*(?:\d+(?:\.\d+)?\s+)?(\d+\.\d+)$/, '$1')
    // A line a promo lowered is printed struck out, then the new one:
    // "Over 238.5 0.5". The new one is the line.
    .replace(/^(over|under)\s+\d+(?:\.\d+)?\s+(\d+(?:\.\d+)?)$/i, '$1 $2')
    .replace(/^\d+\.\d+\s+(\d+\.\d+)$/, '$1');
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

/** Equal to the cent, give or take the rounding a book does on parlay odds. */
function near(a: number, b: number): boolean {
  return Math.abs(a - b) <= Math.max(0.05, b * 0.015);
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

/**
 * Every price on the slip, most likely first. Where two sit together — on one
 * line, or on lines one after the other — they're the struck-out price and
 * the boosted one, in whichever order the OCR happened to read them. A boost
 * only ever lengthens a price, so the longer leads.
 */
function collectOdds(lines: string[]): string[] {
  const out: string[] = [];
  let group: string[] = [];
  const flush = () => {
    [...group]
      .sort((a, b) => calculateToWin(b, 100) - calculateToWin(a, 100))
      .forEach(o => { if (!out.includes(o)) out.push(o); });
    group = [];
  };
  lines.forEach(line => {
    // A dollar figure's line is money, never a price.
    if (moneyHits(line).length > 0) {
      flush();
      return;
    }
    const multiplier = multiplierOdds(line);
    // "(Was +420)" is the price before a boost, never the bet's.
    const found = multiplier ? [multiplier] : oddsIn(line.replace(WAS_MARKER_RE, ' '));
    if (found.length === 0) {
      flush();
      return;
    }
    const oddsOnly = TRANSPARENT_RE.test(line);
    if (!oddsOnly) flush();
    group.push(...found);
    if (!oddsOnly) flush();
  });
  flush();
  return out;
}

export function oddsIn(line: string): string[] {
  const out: string[] = [];
  allMatches(ODDS_RE, line).forEach(m => {
    const n = parseInt(m[3], 10);
    if (n >= 100) out.push(`${m[2]}${n}`);
  });
  if (out.length === 0 && EVEN_RE.test(line)) out.push('+100');
  return out;
}

/** A pick'em multiplier standing alone — "7x", "3.5x" — as American odds. */
function multiplierOdds(line: string): string | null {
  const m = /^(\d{1,4}(?:\.\d{1,2})?)\s?x$/i.exec(line);
  const decimal = m ? parseFloat(m[1]) : NaN;
  if (!(decimal > 1)) return null;
  return decimal >= 2 ? `+${Math.round((decimal - 1) * 100)}` : `-${Math.round(100 / (decimal - 1))}`;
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
 * - charged:  what the account was charged, fees and all — a figure of its
 *             own, never the stake
 * - other:    a figure of the book's own in a row with the bet's — rewards
 *             cash, "FanCash $0.13" — read only so the columns pair up right
 */
type AmountKind = 'stake' | 'profit' | 'payout' | 'winnings' | 'charged' | 'other';

// Most specific first: "potential payout" must never be read as a bare
// "payout", nor "to win" as "win". A profit boost is a promotion, not a figure.
// "Bet" is a caption only standing alone ("$5.00" over "BET").
const LABELS: { kind: AmountKind; re: RegExp }[] = [
  { kind: 'charged', re: /\b(?:total\s+)?charged\b/i },
  { kind: 'profit', re: /\bto win\b|\bpotential win\b(?!n)|\bwin amount\b|\bnet (?:win|profit)\b|\bprofit\b(?!\s*boost)/i },
  { kind: 'payout', re: /\bto (?:return|pay)\b|\b(?:total|potential|possible|est(?:imated)?\.?|max(?:imum)?)\s+(?:payout|return)s?(?:\s+amount)?\b|\bpayout(?:\s+amount)?\b|\breturn(?:s|ed)?\b|\bpaid(?: out)?\b|\bpays\b/i },
  { kind: 'stake', re: /\b(?:total\s+)?(?:cash\s+)?(?:wager|stake|risk)(?:ed)?(?:\s+amount)?\b|\bbet amount\b|\bamount wagered\b|\bentry(?: fee| amount)?\b|^bet:?$/i },
  { kind: 'winnings', re: /\b(?:potential\s+|possible\s+)?winnings\b|\bwon\b/i },
  { kind: 'other', re: /\bfan\s?cash\b|^cash$/i },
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
  return rest.split(/[^A-Za-z]+/).filter(w => w.length > 0 && !/^(?:usd|of|in|incl|including|fees?)$/i.test(w)).length;
}

/**
 * Status words that also read as money labels. On a line of their own they're
 * a badge ("WON", "PAID"), not the caption of a figure, and pairing one with
 * the next amount would put the stake in the payout's place.
 */
const STATUS_ONLY_RE = /^(?:won|win|lost|loss|push|paid|paid out|returned|open|pending|settled|void|cashed out)$/i;

/**
 * Lines the money reader steps over without losing its place: prices, and the
 * boost tags and pick'em multipliers printed between a caption and its figure
 * ("To win", "PROFIT BOOST", "50%", "$33.25").
 */
const TRANSPARENT_RE = /^(?:odds:?|(?:(?:[+-]\d{3,5}|even|ev)\s*)+|\d{1,4}(?:\.\d{1,2})?\s?x|multiplier|\d{1,3}%|(?:\d{1,3}%\s*)?(?:odds|profit|parlay|sgp|super)\s+boost(?:ed)?:?(?:\s*\d{1,3}%)?|early (?:win|payout)(?:\s+\d+\s+up\s+to\s+win)?|\d+\s+up\s+to\s+win)$/i;

/** A stake the app keeps for next time, printed as a toggle: "Remember Wager: $10.00". */
const SETTING_RE = /^(?:remember|default|quick|preset|save)\s+(?:wager|stake|bet)\b/i;

interface AmountPair {
  kind: AmountKind;
  value: number;
  label: string;
  line: number;
}

/**
 * A second figure for a caption that already has one: a boosted amount and
 * the struck-out original beside it, read in whichever order the OCR happened
 * to take them. A boost only ever raises what a bet pays, so the larger
 * stands — even where the slip prints no boosted price for it to agree with,
 * as a profit boost doesn't. A stake is never boosted, so it keeps the figure
 * it was given.
 */
function restate(pair: AmountPair, value: number, line: number): void {
  if (pair.kind === 'stake' || value <= pair.value) return;
  pair.value = value;
  pair.line = line;
}

/**
 * Pairs the labels and amounts that share a line. "$10 to pay $30" names both
 * ends of the bet around one label. Otherwise a line that opens with an amount
 * ("$10.00 TOTAL WAGER") reads amount-then-label and anything else reads
 * label-then-amount ("Wager $10.00 To Win $9.09"). When one label owns several
 * amounts — a boosted payout printed beside the struck-out original — the
 * larger is the one that counts.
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
  const owned = new Map<LabelHit, AmountPair>();
  money.forEach(m => {
    const owner = amountFirst
      ? labels.find(l => l.index > m.index)
      : [...labels].reverse().find(l => l.index < m.index);
    if (!owner) return;
    const pair = owned.get(owner);
    if (pair) restate(pair, m.value, lineNo);
    else owned.set(owner, { kind: owner.kind, value: m.value, label: owner.text, line: lineNo });
  });
  return labels.filter(l => owned.has(l)).map(l => owned.get(l)!);
}

type Token =
  | { type: 'label'; label: LabelHit; line: number }
  | { type: 'money'; value: number; line: number };

/**
 * Pairs labels and amounts the OCR split onto separate lines. The OCR orders
 * text by where it sits on screen, so the same slip can come back as
 * caption-then-figure, figure-then-caption, a row of captions then a row of
 * figures — or mixed, when a bold figure sits a hair higher than its caption.
 * Three readings cover those:
 *
 * - in order, caption first: each figure goes to the oldest caption waiting
 * - in order, figure first: each caption takes the oldest figure waiting
 * - neighbours: a caption and a figure side by side belong together
 *
 * and the one that makes the most sense wins — above all, the one whose stake
 * and payout agree with the odds printed on the slip.
 *
 * In all three, a second figure straight after one already placed is the
 * other half of a boosted pair (see restate) — unless `crossLine` is off, when
 * such a pair always shares a line. A stake read before this run still counts
 * toward agreeing with the odds.
 */
function pairRun(run: Token[], odds: string[], knownStake: number | null, crossLine: boolean): AmountPair[] {
  const readings = [pairForward(run, crossLine), pairBackward(run), pairNeighbours(run, crossLine)];
  const shapeFavours = run[0]?.type === 'money' ? 1 : 0;
  let best = readings[0];
  let bestScore = -Infinity;
  readings.forEach((pairs, i) => {
    const score =
      consistency(pairs, odds, knownStake) * 100 +
      pairs.length * 10 +
      plausibility(pairs) * 5 +
      (i === shapeFavours ? 1 : 0);
    if (score > bestScore) {
      best = pairs;
      bestScore = score;
    }
  });
  return best;
}

type LabelToken = Extract<Token, { type: 'label' }>;
type MoneyToken = Extract<Token, { type: 'money' }>;

function pairOf(label: LabelToken, money: MoneyToken): AmountPair {
  return { kind: label.label.kind, value: money.value, label: label.label.text, line: money.line };
}

function pairForward(run: Token[], crossLine: boolean): AmountPair[] {
  const out: AmountPair[] = [];
  const waiting: LabelToken[] = [];
  let last: AmountPair | null = null;
  run.forEach(t => {
    if (t.type === 'label') {
      waiting.push(t);
      last = null;
      return;
    }
    const label = waiting.shift();
    if (label) {
      last = pairOf(label, t);
      out.push(last);
    } else if (last && crossLine) {
      restate(last, t.value, t.line);
    }
  });
  return out;
}

function pairBackward(run: Token[]): AmountPair[] {
  const out: AmountPair[] = [];
  const waiting: MoneyToken[] = [];
  run.forEach(t => {
    if (t.type === 'money') {
      waiting.push(t);
      return;
    }
    const money = waiting.shift();
    if (money) out.push({ kind: t.label.kind, value: money.value, label: t.label.text, line: t.line });
  });
  return out;
}

function pairNeighbours(run: Token[], crossLine: boolean): AmountPair[] {
  const out: AmountPair[] = [];
  const used = new Set<number>();
  let last: AmountPair | null = null;
  for (let i = 0; i < run.length; i++) {
    if (used.has(i)) continue;
    const t = run[i];
    const next = run[i + 1];
    if (next && !used.has(i + 1) && t.type !== next.type) {
      const label = (t.type === 'label' ? t : next) as LabelToken;
      const money = (t.type === 'money' ? t : next) as MoneyToken;
      last = pairOf(label, money);
      out.push(last);
      used.add(i);
      used.add(i + 1);
      i++;
    } else if (t.type === 'money' && last && run[i - 1]?.type === 'money') {
      if (crossLine) restate(last, t.value, t.line);
    } else {
      last = null;
    }
  }
  return out;
}

/**
 * 1 when this reading's stake and payout (or profit) agree with some odds.
 * The stake can be one already read, above this run of figures.
 */
function consistency(pairs: AmountPair[], odds: string[], knownStake: number | null): number {
  const stake = pairs.find(p => p.kind === 'stake')?.value ?? knownStake ?? undefined;
  if (stake === undefined || stake <= 0) return 0;
  const others = pairs.filter(p => p.kind !== 'stake' && p.kind !== 'charged' && p.kind !== 'other');
  for (const o of odds) {
    const expected = calculateToWin(o, stake);
    if (expected <= 0) continue;
    for (const p of others) {
      if (p.kind === 'profit' && near(p.value, expected)) return 1;
      if (p.kind !== 'profit' && (near(p.value - stake, expected) || near(p.value, expected))) return 1;
    }
  }
  return 0;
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

function readAmounts(lines: string[], odds: string[], rowsKnown: boolean): AmountReading {
  const pairs: AmountPair[] = [];
  const amountLines = new Set<number>();
  // Figures with no caption anywhere around them. Alone they say nothing; on
  // the line next to a caption that already has its figure, they're the other
  // half of a boosted pair the OCR split off ("Total Payout: $52.50", then
  // "$71.25" by itself — or the other way round). Not when rows are known:
  // then a pair like that shares a line.
  const loose: MoneyToken[] = [];
  const paySideByLine = new Map<number, AmountPair>();
  let run: Token[] = [];
  const flush = () => {
    if (run.every(t => t.type === 'money')) loose.push(...(run as MoneyToken[]));
    else pairs.push(...pairRun(run, odds, pairs.find(p => p.kind === 'stake')?.value ?? null, !rowsKnown));
    run = [];
  };

  lines.forEach((line, i) => {
    if (TRANSPARENT_RE.test(line) || STATUS_ONLY_RE.test(line)) return;
    // The app's own setting, not this bet's figure: "Remember Wager: $10.00".
    if (SETTING_RE.test(line)) {
      flush();
      return;
    }

    const labels = labelHits(line);
    const money = moneyHits(line);

    if (labels.length > 0 && money.length > 0) {
      flush();
      const found = pairWithinLine(i, labels, money);
      pairs.push(...found);
      const paySide = found.filter(p => p.kind !== 'stake' && p.kind !== 'other');
      if (paySide.length === 1) paySideByLine.set(i, paySide[0]);
      amountLines.add(i);
      return;
    }
    if (labels.length > 0 && leftoverWords(line, labels) === 0) {
      labels.forEach(l => run.push({ type: 'label', label: l, line: i }));
      amountLines.add(i);
      return;
    }
    if (money.length > 0 && leftoverWords(line, money) === 0) {
      // Two figures read as one run of text are a struck-out original and the
      // boosted amount beside it; the larger is the one that stands.
      run.push({ type: 'money', value: Math.max(...money.map(m => m.value)), line: i });
      amountLines.add(i);
      return;
    }
    flush();
  });
  flush();

  if (!rowsKnown) loose.forEach(t => {
    const above = paySideByLine.get(t.line - 1);
    const below = paySideByLine.get(t.line + 1);
    // Squeezed between two such lines it could be either's, so neither's.
    if (above && below) return;
    const pair = above ?? below;
    if (pair) restate(pair, t.value, t.line);
  });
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
  '2nd', '3rd', '4th', 'batter', 'bet', 'team', 'kicking', 'kicker', 'stolen', 'base', 'hit',
  'walk', 'walks', 'triple', 'triples', 'strikeout', 'reception', 'assist', 'rebound', 'save',
  'shot', 'block', 'steal', 'goalscorer',
]);

const MONEYLINE_MARKET_RE = /\b(?:money ?line|ml|to win|winner|match result)\b/i;

/** A prop worded as a sentence: "To Hit A Home Run", "Player To Record 2+ Hits". Group 1 is its stat. */
const PROP_MARKET_RE = /^(?:player\s+)?to\s+(?:record|hit|get|have|score|throw|catch|steal|make|collect)\s+(?:an?\s+|\d+\+\s*)?(.+)$/i;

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
  String.raw`^(?:my bets|active|all|upcoming|results|cash ?out.*|share.*|bet ?id.*|bet ?ref.*|ref(?:erence)?\b.*|ticket\b.*|id\b.*|details|view (?:details|more|less|all)|show (?:more|less|all)|hide.*|done|close|edit|remove|clear.*|reuse.*|keep picks?|bet ?slip|home|sports|casino|account|search|featured|promos?|trending|live now|a-z|track|new|follow bet.*|live alerts?|pending credits|see open bets.*|remember wager.*|rewards?(?: points)?|\d+ pts pending)$`,
  String.raw`^(?:(?:straights?|singles?|parlays?)(?:\s*\(\d+\))?|sgp|sgpx|sgp\+|parlay\+|same game (?:parlay|total|multi)\+?.*|teaser|round robin.*|power play|flex play|flex|power|pick'?em|pickem)$`,
  String.raw`\b(?:odds|profit|parlay|sgp) boost\b|\bboosted\b|\bno sweat\b|\bbonus bets? back\b|\bpromo\b|\bearly (?:win|payout)\b|\bup\s+to\s+win\b`,
  String.raw`^(?:\d{1,3}%|\d+g|lte|wi-?fi)$`,
  String.raw`^(?:placed|potential|odds:?|legs?|picks?|selections?)$`,
  String.raw`^(?:@|vs\.?|at)\s`,
  // leg counts: "3 Leg Parlay", "2-Pick Power Play"
  String.raw`^\d{1,2}\s*-?\s*(?:leg|pick|team|selection)s?\b`,
].join('|'), 'i');

/**
 * App chrome that turns up inside a longer run of text, when the OCR merges a
 * row: "SGP 2 Pick Parlay CASH OUT +250 +375".
 */
const CHROME_ANYWHERE_RE = /\bcash ?out\b|\bkeep picks\b|\bbet ?slip\b|\bbets? placed\b|\bsame game parlay\b|\b\d{1,2}\s*-?\s*(?:leg|pick)s?\s+(?:parlay|sgp|power play|flex play)\b|\b(?:parlay|odds|profit) boost\b|\bplay now\b/i;

/** A game line's time or date, after a bullet: "NY Giants @ LA Rams • Today 7:15 PM". */
const BULLET_SPLIT_RE = /\s+[\u2022\u00B7|+-]\s+/;

function gameHead(line: string): string {
  return line.split(BULLET_SPLIT_RE)[0].trim();
}

/**
 * "KC - QB", "LAL · SF", "NYG • RB • #44": a team abbreviation, a position and
 * perhaps a number — who a pick'em player is, not a pick.
 */
const TEAM_POSITION_RE = /^[A-Z]{2,4}\s*[-\u00B7\u2022|]\s*[A-Z0-9]{1,4}(?:\s*[-\u00B7\u2022|]\s*#?\d{1,3})?$/;

const MATCHUP_RE = /^(.*[a-z].*?)\s+(?:@|at|vs\.?|v\.?)\s+(.*[a-z].*)$/i;
const LINE_VALUE_RE = /^(?:[+-]\d{1,2}(?:\.5)?|\d+\+|(?:over|under|o|u|more|less|higher|lower)\s*\d+(?:\.\d+)?(?:\s+[a-z].*)?)$/i;
/** An over/under that can stand as a pick on its own — a game total. */
const OU_LEAD_RE = /^(?:over|under|o|u|more|less|higher|lower)\s*\d/i;
const STAT_RE = /^(\d+(?:\.\d+)?\+?)\s+(.+)$/;
const SIDE_RE = /^(?:more|less|higher|lower|over|under)$/i;

function isMarketText(text: string): boolean {
  // "Points + Rebounds", "Pts+Reb+Ast": the joins between stats aren't words.
  const words = text.toLowerCase().replace(/[():,.+&]/g, ' ').split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 6) return false;
  return words.every(w => MARKET_WORDS.has(w) || /^\d+(?:st|nd|rd|th)?\+?$/.test(w))
    // Figures alone ("4110 +150") aren't a market.
    && words.some(w => /[a-z]/.test(w));
}

const FREE_BET_RE = /\b(?:bonus bet|free bet|freebet|bonus wager|bonus stake|bonus cash|site credit|free play|freeplay|free entry)s?\b/i;
// Promo copy mentions bonus bets without the bet being one: "get a bonus bet
// back if…", "No Sweat: refunded in bonus bets".
const PROMO_COPY_RE = /\b(?:back|refund(?:ed)?|if|get|earn|receive|up to|no sweat)\b/i;

function classify(line: string, isAmount: boolean, options: ParseOptions): LineKind {
  if (isAmount) return 'amount';
  if (/^(?:(?:[+-]\d{3,5}|even|ev)\s*)+$/i.test(line)) return 'odds';
  if (LINE_VALUE_RE.test(line)) return 'lineValue';
  if (SIDE_RE.test(line)) return 'side';
  const stat = STAT_RE.exec(line);
  if (stat && isMarketText(stat[2])) return 'stat';
  if (options.leagues.some(l => l.toLowerCase() === line.toLowerCase())) return 'league';
  // A prop worded as a sentence, under its player: "TO HIT A HOME RUN",
  // "PLAYER TO RECORD 2+ HITS + RUNS + RBIS".
  const sentence = PROP_MARKET_RE.exec(line);
  if (sentence && isMarketText(sentence[1])) return 'market';
  // A game line often carries its kickoff time, which would read as a
  // timestamp — so the part before the bullet is checked on its own first.
  const head = gameHead(line);
  if (head !== line && MATCHUP_RE.test(head) && oddsIn(head).length === 0 && !META_RE.test(head)) return 'matchup';
  if (META_RE.test(line) || TEAM_POSITION_RE.test(line) || STATUS_ONLY_RE.test(line)) return 'meta';
  if (CHROME_ANYWHERE_RE.test(line)) return 'meta';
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

/**
 * What gives a slip's sportsbook away, and how much each counts. A bet ID in
 * the book's own format is on every receipt it prints. Its name is nearly as
 * good, though an ad could carry it. Its own wording is only a hint: it takes
 * two of those to be sure.
 */
const ID = 3;
const NAME = 2;
const WORDING = 1;
const SURE = 2;

const BOOK_TELLS: { re: RegExp; book: string; weight: number }[] = [
  // Ahead of DraftKings, which a Pick6 entry names too.
  { re: /\bpick\s?6\b/i, book: 'DraftKings P6', weight: NAME },

  { re: /\bdraft\s?kings\b/i, book: 'DraftKings', weight: NAME },
  // DraftKings never prints its name on a receipt, but its bet ID is "DK" and
  // a long run of digits: "DK639256191908802903".
  { re: /\bDK\d{10,}\b/, book: 'DraftKings', weight: ID },
  { re: /\b\d+\s+of\s+\d+\s+bets?\s+placed\b/i, book: 'DraftKings', weight: WORDING },
  { re: /\bkeep picks\b/i, book: 'DraftKings', weight: WORDING },
  { re: /\bbet with friends\b/i, book: 'DraftKings', weight: WORDING },

  { re: /\bfan\s?duel\b/i, book: 'FanDuel', weight: NAME },
  // "BET ID: us-ks:01m32xf00ne5dafb0w6rx1a13p": the country and state, then a
  // long code in lowercase.
  { re: /\b[a-z]{2}-[a-z]{2}:\s?[0-9a-z]{20,}\b/i, book: 'FanDuel', weight: ID },
  { re: /\b(?:straight|parlay|same game parlay\+?|sgp\+?|round robin)\s+bets?\s+placed\b/i, book: 'FanDuel', weight: WORDING },
  { re: /\bpts\s+pending\b/i, book: 'FanDuel', weight: WORDING },
  { re: /\btotal charged\b/i, book: 'FanDuel', weight: WORDING },
  { re: /\bpin bet\b/i, book: 'FanDuel', weight: WORDING },

  // "theScore" as one word is the brand; "the score" is just words.
  { re: /\bthescore\b|\bthe\s+score\s+bet\b|\bespn\s?bet\b/i, book: 'theScore Bet', weight: NAME },
  // "ID: QvWfP+UQv54T2VUfGVdRI5LDh3o=": a hash, in base64.
  {
    re: /\bID:\s?(?=[A-Za-z0-9+/]*[a-z])(?=[A-Za-z0-9+/]*[A-Z])(?=[A-Za-z0-9+/]*\d)[A-Za-z0-9+/]{20,}={0,2}(?![A-Za-z0-9+/=])/,
    book: 'theScore Bet',
    weight: ID,
  },
  // "Placed: Sep 21, 2026 at 4:23 PM"
  { re: /^placed:\s+[a-z]{3,9}\.?\s+\d{1,2},\s+\d{4}\s+at\s+\d{1,2}:\d{2}/im, book: 'theScore Bet', weight: WORDING },
  { re: /\bcancel wager\b/i, book: 'theScore Bet', weight: WORDING },
  { re: /\bcash out unavailable\b/i, book: 'theScore Bet', weight: WORDING },

  { re: /\bbet\s?mgm\b/i, book: 'BetMGM', weight: NAME },
  // "Bet slip ID: 20S0Y78ZJU"
  { re: /\bbet\s?slip\s+id:?\s*[A-Z0-9]{8,12}\b/i, book: 'BetMGM', weight: ID },
  { re: /\byour bets? (?:has|have) been accepted\b/i, book: 'BetMGM', weight: WORDING },
  { re: /\bkeep placed bets\b/i, book: 'BetMGM', weight: WORDING },
  // "Balance : $0.00", with a space before the colon.
  { re: /^balance\s+:/im, book: 'BetMGM', weight: WORDING },
  { re: /^straights\s*\(\d+\)$/im, book: 'BetMGM', weight: WORDING },
  { re: /\bincludes boost\b/i, book: 'BetMGM', weight: WORDING },
  { re: /\bauto cash ?out\b/i, book: 'BetMGM', weight: WORDING },

  { re: /\bbet\s?365\b/i, book: 'bet365', weight: NAME },
  // "Bet Ref TH5433887861W"
  { re: /\bbet\s+ref:?\s*[A-Z]{2}\d{8,}[A-Z]?\b/i, book: 'bet365', weight: ID },
  { re: /\bto return\b/i, book: 'bet365', weight: WORDING },
  // "incl $8.40 Boost"
  { re: /\bincl\.?\s+\$\s?[\d,]+(?:\.\d{2})?\s+boost\b/i, book: 'bet365', weight: WORDING },
  { re: /\breuse selections\b/i, book: 'bet365', weight: WORDING },

  { re: /\bprize\s?picks\b/i, book: 'PrizePicks', weight: NAME },
  { re: /\blineup submitted\b/i, book: 'PrizePicks', weight: WORDING },
  // "Power Play · Placed Mon, Sep 21 04:36 PM" — not the hockey market.
  { re: /\b(?:power|flex)\s+play\s*[-\u00B7\u2022]\s*placed\b/i, book: 'PrizePicks', weight: WORDING },
  { re: /\bguaranteed? pick\b/i, book: 'PrizePicks', weight: WORDING },

  { re: /\bcaesars\b/i, book: 'Caesars', weight: NAME },
  { re: /\bfanatics\b/i, book: 'Fanatics', weight: NAME },
  { re: /\bbet\s?rivers\b/i, book: 'BetRivers', weight: NAME },
  { re: /\bhard\s?rock\s+bet\b/i, book: 'Hard Rock Bet', weight: NAME },
  { re: /\bbally\s?bet\b/i, book: 'Bally Bet', weight: NAME },
  { re: /\bbetr\b/i, book: 'Betr', weight: NAME },
  // "Underdog" and "Sleeper" are ordinary words on a slip; only the brand counts.
  { re: /\bunderdog\s+(?:fantasy|sports|pick'?em)\b/i, book: 'Underdog', weight: NAME },
  { re: /\bsleeper\s+(?:picks|fantasy)\b/i, book: 'Sleeper', weight: NAME },
  { re: /\bfliff\b/i, book: 'Fliff', weight: NAME },
  { re: /\bbovada\b/i, book: 'Bovada', weight: NAME },
  { re: /\bbet\s?online\b/i, book: 'BetOnline', weight: NAME },
  { re: /\bcirca\s+sports\b/i, book: 'Circa', weight: NAME },
  { re: /\bwynn\s?bet\b/i, book: 'WynnBet', weight: NAME },
  { re: /\bboom\s+fantasy\b/i, book: 'Boom Fantasy', weight: NAME },
];

/**
 * The sportsbook a slip's text gives away, if one stands out: the tells found
 * for each book are added up, and the book with the most wins as long as it
 * has an ID, a name or two phrasings to its name. A tie goes to the book
 * listed first.
 *
 * Only ever returns a sportsbook the pickers offer, so a scanned bet can't
 * carry a book the user couldn't have chosen by hand. Their own custom books
 * are matched by name.
 */
export function findSportsbook(text: string, offered: readonly string[]): string | null {
  const byLower = new Map(offered.map(b => [b.toLowerCase(), b]));
  const scores = new Map<string, number>();
  const add = (book: string, weight: number) => scores.set(book, (scores.get(book) ?? 0) + weight);
  BOOK_TELLS.forEach(({ re, book, weight }) => {
    const offeredAs = byLower.get(book.toLowerCase());
    if (offeredAs && re.test(text)) add(offeredAs, weight);
  });
  const known = new Set(BOOK_TELLS.map(t => t.book.toLowerCase()));
  offered.forEach(book => {
    if (known.has(book.toLowerCase()) || book.trim().length < 3) return;
    if (containsWord(text, book)) add(book, NAME);
  });

  let best: string | null = null;
  let bestScore = SURE - 1;
  for (const [book, score] of scores) {
    if (score > bestScore) {
      best = book;
      bestScore = score;
    }
  }
  return best;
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

// ===========================================================================
// Badges
// ===========================================================================

/**
 * What a slip calls a promotion on the bet: a boost, some insurance, one of
 * a book's named promos.
 */
const BADGE_RE = new RegExp([
  String.raw`\b(?:odds|profit|parlay|sgp|same game parlay|super|flash|price|payout|win)\s+boost(?:ed)?\b`,
  String.raw`\bboosted\b`,
  String.raw`\bno sweat\b`,
  String.raw`\bslate\s?breaker\b`,
  String.raw`\bking of the end\s?zone\b`,
  String.raw`\bearly (?:win|payout)\b`,
  String.raw`\b(?:parlay|bet|sgp) (?:insurance|insured|protect(?:ion|ed)?)\b`,
  String.raw`\bmoney back\b`,
  String.raw`\bsecond chance\b`,
  String.raw`\bguaranteed? pick\b`,
  String.raw`\bbonus bets? back\b`,
].join('|'), 'i');

/** An ad about a promotion, not the bet's own: "Get a 50% profit boost!". */
const PROMO_AD_RE = /[!?]$|\b(?:tap|check out|claim|refer|invite|download|opt in|learn more|get|earn|receive|up to|share of|today's)\b/i;

const PERCENT_RE = /^\d{1,3}%$/;

/** A boost, however the book words it: "Odds Boost", "PROFIT BOOST", "Boosted". */
const BOOST_RE = /\bboost(?:ed)?\b/i;

/** The percentage in a line, "50% 4 PROFIT BOOST" and "V 30% Profit Boost" alike. */
const PERCENT_IN_RE = /(\d{1,3})\s?%/;

/** The price a boost replaced, printed beside it: "(Was +190)". */
const WAS_RE = /\bwas\b\s*:?\s*([+-]\d{3,5})(?![\d.,])/i;

/** The whole of that note, for taking it out of a pick: " (Was +420)". */
const WAS_MARKER_RE = /\s*\((?:was|prev(?:iously)?|orig(?:inally)?)\b[^)]*\)/gi;
/** Whether a line carries one. */
const HAS_WAS_RE = /\((?:was|prev(?:iously)?|orig(?:inally)?)\b[^)]*\)/i;

/** A price and nothing else: "+475", "-145 +104". */
const ODDS_ONLY_RE = /^(?:(?:[+-]\d{3,5}|even|ev)\s*)+$/i;

/** What $1 at these odds wins. */
function profitFor(odds: string): number {
  return calculateToWin(odds, 1);
}

/**
 * The boosted price and the one it replaced, printed side by side or one
 * under the other, the boosted one being the bet's own price: "+110 +150",
 * "+725" over "+964". How much bigger the payout got is the boost.
 */
function boostedPair(lines: readonly string[], odds: string): number | null {
  const now = profitFor(odds);
  if (!(now > 0)) return null;
  let above: string[] = [];
  for (const line of lines) {
    const found = oddsIn(line);
    if (found.length === 0) {
      above = [];
      continue;
    }
    const together = [...above, ...found];
    const was = together.filter(o => o !== odds).map(profitFor).filter(p => p > 0 && p < now);
    // The nearest price under this one: the most careful reading of the boost.
    if (together.includes(odds) && was.length > 0) return Math.round((now / Math.max(...was) - 1) * 100);
    above = found;
  }
  return null;
}

/**
 * How much a boost added, as a percentage, for a slip that names one without
 * saying by how much. Worked out from what it does show: the struck-out price
 * beside the boosted one, the price it says the bet "was", or the share of the
 * winnings it puts down to the boost ("incl $8.40 Boost").
 */
function boostPercent(lines: readonly string[], odds: string | null, toWin: number | null): number | null {
  const pair = odds ? boostedPair(lines, odds) : null;
  if (pair !== null && pair > 0) return pair;

  const now = odds ? profitFor(odds) : 0;
  for (const line of lines) {
    const was = WAS_RE.exec(line);
    const before = was ? profitFor(was[1]) : 0;
    if (before > 0 && now > before) return Math.round((now / before - 1) * 100);
  }

  if (toWin !== null) {
    const line = lines.find(l => /\bincl/i.test(l) && BOOST_RE.test(l));
    const added = line ? moneyHits(line)[0]?.value : undefined;
    // What it would have won without the boost is the rest of the winnings.
    if (added !== undefined && added > 0 && toWin > added) return Math.round((added / (toWin - added)) * 100);
  }
  return null;
}

/**
 * A boost the slip shows without naming it: the price it replaced, "(Was
 * +450)", or that price struck out beside the new one on its row, "-145
 * +104". How much bigger the payout got, as a percentage.
 */
function impliedBoost(lines: readonly string[], odds: string | null): number | null {
  if (!odds) return null;
  const now = profitFor(odds);
  if (!(now > 0)) return null;
  const grew = (before: number) => (before > 0 && now > before ? Math.round((now / before - 1) * 100) : null);
  for (const line of lines) {
    const was = WAS_RE.exec(line);
    const fromWas = was ? grew(profitFor(was[1])) : null;
    if (fromWas !== null) return fromWas;
    const found = oddsIn(line);
    if (ODDS_ONLY_RE.test(line) && found.length === 2 && found.includes(odds)) {
      const fromStruck = grew(profitFor(found.find(o => o !== odds) ?? odds));
      if (fromStruck !== null) return fromStruck;
    }
  }
  return null;
}

/** Without a mark the reader made a stray letter of: "V 30% Profit Boost". */
function withoutJunk(text: string): string {
  return text.replace(/^(?:[^\w%$]+|\w\s+)*/, '').trim() || text.trim();
}

/** Short words that stay small in a title. */
const SMALL_WORDS = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'vs']);
/** Short forms that stay in capitals. */
const SHOUTED = new Set(['sgp', 'nfl', 'nba', 'mlb', 'nhl', 'wnba', 'ncaaf', 'ncaab', 'ncaam', 'mls', 'ufc', 'pga', 'td', 'ml', 'mvp']);

/** A badge printed in capitals, in title case: "KING OF THE ENDZONE" → "King of the Endzone". */
function badgeCase(text: string): string {
  if (text !== text.toUpperCase()) return text;
  return text
    .toLowerCase()
    .split(' ')
    .map((word, i) => {
      if (SHOUTED.has(word)) return word.toUpperCase();
      if (i > 0 && SMALL_WORDS.has(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

/**
 * The promotions a slip marks its bet with. Every book words a boost its own
 * way and prints the percentage somewhere of its own — in the line, above it,
 * below it, or nowhere — so they are all written the one way, "50% Boost",
 * with the percentage worked out from the prices when the slip doesn't say
 * it. Any other promotion is kept as it's named, in title case if
 * it's in capitals ("KING OF THE ENDZONE"); in a line with figures, just the
 * badge's own words are.
 */
function findBadges(lines: string[], boost: number | null): string[] {
  const found: string[] = [];
  const add = (badge: string) => {
    const lower = badge.toLowerCase();
    // A shorter mention of one already found, or the longer form of one.
    const same = found.findIndex(b => b.toLowerCase().includes(lower) || lower.includes(b.toLowerCase()));
    if (same < 0) found.push(badge);
    else if (badge.length > found[same].length) found[same] = badge;
  };
  const percentOf = (line: string | undefined) => {
    const m = line !== undefined && PERCENT_RE.test(line) ? PERCENT_IN_RE.exec(line) : null;
    return m ? parseInt(m[1], 10) : null;
  };
  lines.forEach((whole, i) => {
    // A line of parts: "Odds Boost | Tampa Bay Rays at New York Yankees | SEP".
    whole.split(/\s*\|\s*/).filter(Boolean).forEach(line => {
      const hit = BADGE_RE.exec(line);
      if (!hit) return;
      // FanDuel's Early Win, with the lead that wins it beside it: "EARLY
      // WIN" and "2 UP TO WIN" are "Up 2 Early Win".
      const early = /\bearly (?:win|payout)\b/i.exec(hit[0]);
      if (early) {
        const lead = [line, lines[i + 1], lines[i - 1]]
          .map(l => (l === undefined ? null : /(?:^|\s)(\d+)\s+up\s+to\s+win$/i.exec(l)))
          .find(m => m !== null);
        if (lead) {
          add(`Up ${lead[1]} ${badgeCase(early[0])}`);
          return;
        }
      }
      if (PROMO_AD_RE.test(line) || line.split(/\s+/).length > 7) return;
      if (BOOST_RE.test(hit[0])) {
        const inLine = PERCENT_IN_RE.exec(line);
        const percent = inLine ? parseInt(inLine[1], 10)
          : percentOf(lines[i + 1]) ?? percentOf(lines[i - 1]) ?? boost;
        add(percent !== null && percent > 0 ? `${percent}% Boost` : 'Boost');
        return;
      }
      const named = moneyHits(line).length > 0 || oddsIn(line).length > 0 ? hit[0] : withoutJunk(line);
      add(badgeCase(named.replace(/\s+/g, ' ').trim()));
    });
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
  const time =
    /\b(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap])\.?m?\.?(?![a-z])/i.exec(text) ??
    /\b(\d{1,2}):(\d{2})(?::\d{2})?\b/.exec(text);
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
 * When the bet was placed — from a line that says "placed", or from a
 * timestamp down to the second, which is what a receipt stamps and a game
 * time never is ("Sep 21, 2026, 3:26:31 PM DK639…"). Anything else with a date
 * on it is left alone: a slip prints game times too, and a future's game can
 * be months from the day the bet went in.
 */
function findPlacedAt(lines: string[], now: Date): Date | null {
  for (let i = 0; i < lines.length; i++) {
    if (!/\bplaced\b/i.test(lines[i]) && !/\b\d{1,2}:\d{2}:\d{2}\b/.test(lines[i])) continue;
    // "Placed" can sit alone, with its date on the line below.
    const text = /^(?:bet |date )?placed:?$/i.test(lines[i]) ? `${lines[i]} ${lines[i + 1] ?? ''}` : lines[i];
    const date = parseDateText(text, now);
    if (date) return date;
  }
  // Failing those, a date with its year and a time: a receipt's stamp, "SEP
  // 22 2026 03:13PM". A game's time never carries its year.
  for (const line of lines) {
    if (!STAMPED_RE.test(line)) continue;
    const date = parseDateText(line, now);
    if (date) return date;
  }
  return null;
}

const STAMPED_RE = new RegExp(
  String.raw`\b${MONTH_NAME}\s+\d{1,2}(?:st|nd|rd|th)?,?\s+\d{4}\b.*?\b\d{1,2}:\d{2}|\b\d{1,2}\/\d{1,2}\/\d{4}\b.*?\b\d{1,2}:\d{2}`,
  'i',
);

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

function matchupSides(line: string | undefined): [string, string] | null {
  if (!line) return null;
  const m = MATCHUP_RE.exec(gameHead(line));
  return m ? [m[1].trim(), m[2].trim()] : null;
}

function matchupLabel(line: string | undefined): string {
  const sides = matchupSides(line);
  return sides ? `${sides[0]} @ ${sides[1]}` : '';
}

/**
 * Reads one pick into a leg. `market` and `matchup` are the lines found around
 * it, when there are any.
 */
export function parseSelection(selection: string, market?: string, matchup?: string): ParsedLeg | null {
  const s = cutTrailingGame(selection
    // The price before a boost: "(Was +420)".
    .replace(WAS_MARKER_RE, ' ')
    // Odds printed on the same line belong to the price, not the pick.
    .replace(/(?:\s+(?:[+-]\d{3,5}|even|ev))+$/i, '')
    // A league tag in front: "NFL: …"
    .replace(/^[A-Z]{2,5}:\s+/, '')
    // "Blake Corum: 30+ Rush Yards" — the name, then what's on them.
    .replace(/^([^:]*[a-z][^:]*):\s+/i, '$1 ')
    .replace(/\s+/g, ' ')
    .trim());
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
    // What follows the number is the stat only if it's words: a stray mark
    // left by an icon isn't one.
    const suffix = /[a-z]{2}/i.test(ou[4]) ? ou[4].trim() : '';
    // Pure market words in front ("Game Total Over 47.5") name the market, not
    // a player, so the pick belongs to the game.
    const prefixIsMarket = prefix !== '' && isMarketText(prefix);
    const onGame = !prefix || prefixIsMarket;
    const team = onGame ? matchupLabel(matchup) : prefix;
    // A game total's market names nothing the number doesn't. A team's and a
    // player's stay for now: whether it's a team is worked out from the whole
    // slip (scoreLine).
    const fromMarket = market && !isMoneyline ? marketText : '';
    const described = suffix || (onGame ? withoutScoreTotal(fromMarket) : fromMarket);
    return { team, betType: [`${side} ${ou[3]}`, described ? titleCaseMarket(described) : ''].filter(Boolean).join(' ') };
  }

  // "Mahomes 2+ Passing TDs"
  const milestone = /^(.*[a-z].*?)\s+(\d+\+\s*.+)$/i.exec(s);
  if (milestone) return { team: milestone[1].trim(), betType: titleCaseMarket(milestone[2].trim()) };

  // "Kyren Williams 30+", its stat on the line under it: "Rush Yds"
  const trailing = /^(.*[a-z].*?)\s+(\d+\+)$/i.exec(s);
  if (trailing) return { team: trailing[1].trim(), betType: [trailing[2], marketText].filter(Boolean).join(' ') };

  // "Chiefs ML", "Chiefs Moneyline"
  const inlineMl = /^(.*[a-z].*?)\s+(?:ml|money ?line)$/i.exec(s);
  if (inlineMl) return { team: inlineMl[1].trim(), betType: 'ML' };

  return { team: s, betType: isMoneyline ? 'ML' : marketText };
}

/**
 * A total of the score, as a market is named after its over/under: "Total
 * Points", "Team Total", "Alt Total Runs", "Total Goals O/U". The number says
 * it already. A total of anything else — "Total Receiving Yards", "Total
 * Bases" — is a stat, and stays.
 */
const SCORE_TOTAL_RE = /(?:^|\s+)(?:(?:game|team|match|alt|alternate)\s+)*totals?(?:\s+(?:points?|pts|runs?|goals?|score))?(?:\s+o\/u)?$/i;

/** `market` without a total of the score at its end: "1st Half Total Points" → "1st Half". */
function withoutScoreTotal(market: string): string {
  return market.replace(SCORE_TOTAL_RE, '').trim();
}

/**
 * A pick with its game run on after it: "Ben Rice 1+ Home Runs TB Rays at NY
 * Yankees". The game comes off where the stat ends and a name begins.
 */
function cutTrailingGame(text: string): string {
  const at = /\s(?:@|at|vs\.?)\s/i.exec(text);
  if (!at) return text;
  const before = text.slice(0, at.index).split(/\s+/);
  let k = before.length;
  // Back over the first team's name: capitalized words that aren't a stat's.
  while (k > 0 && /^[A-Z0-9]/.test(before[k - 1]) && !isMarketText(before[k - 1])) k--;
  // Something has to have been a name, and what's left has to end on a stat.
  if (k === before.length || k === 0 || !isMarketText(before[k - 1])) return text;
  return before.slice(0, k).join(' ');
}

/** The pick carries its own line: "Chiefs -3.5", "Mahomes Over 250.5", "Kelce 2+ TDs". */
function parsesAsLine(selection: string): boolean {
  const s = selection.replace(/\s+(?:[+-]\d{3,5}|even|ev)$/i, '').trim();
  return /\s(?:[+-]\d{1,2}(?:\.5)?|pk|pick'?em)$/i.test(s)
    || /(?:^|\s)(?:over|under|o|u|more|less|higher|lower)\s*\d/i.test(s)
    || /\s\d+\+/.test(s);
}

interface ClassifiedLine {
  text: string;
  kind: LineKind;
}

/** A proposition's answer, standing where a pick would. */
const YES_NO_RE = /^(?:yes|no)$/i;

/** The rest of a proposition naming several players: "Each 2+ Total Bases on 9/23". */
const EACH_RE = /^(?:each|both|all)\s+(?:to\s+\w|\d+\+|over\s|under\s)/i;

/**
 * What's left of a struck-out price once it's been read: a line through
 * "+110" makes "HO", "+HIO" or "H0". The reader can hand it over on its own,
 * or together with the price that replaced it, printed right beside it:
 * "HO +150". Group 1 is what's left; group 2 the price, if it came with it.
 * Never anyone's pick — though a team's abbreviation looks the same, so
 * where it sits says which it is (extractLegs).
 */
const STRUCK_RE = /^([+\-]?[A-Za-z0-9|]{1,4})(?:\s*([+\-]?\d{3,5}))?$/;

function struckPrice(text: string): { priced: boolean } | null {
  const m = STRUCK_RE.exec(text);
  // Two small letters in a row make it a word: "Jets", "Ian".
  if (!m || /[a-z]{2}/.test(m[1])) return null;
  return { priced: m[2] !== undefined };
}

/** Words that could describe a proposition: not a price, a time or the app's own. */
function isDescription(line: ClassifiedLine): boolean {
  if (line.kind === 'text') return true;
  return line.kind === 'meta' && /[a-z]{2}/i.test(line.text) &&
    !META_RE.test(line.text) && !CHROME_ANYWHERE_RE.test(line.text) && !FREE_BET_RE.test(line.text);
}

/** The players a proposition names: "Jaxson Dart & Matthew Stafford", "A, B and C". */
const PLAYER_SPLIT_RE = /\s*,\s*(?:and\s+|&\s+)?|\s+(?:&|and|\+)\s+/i;

/**
 * A yes/no proposition, from the description under its answer. Players each
 * to do something are a leg apiece — "NFL: Jaxson Dart & Matthew Stafford
 * Each To Record 225+ Passing Yards (Was +190)" is Dart on 225+ Passing Yards
 * and Stafford on the same. Players combined for one number are one leg,
 * "Jaxson Dart + Matthew Stafford" on "450+ Passing Yards".
 */
function parseProposition(description: string, answer: string): ParsedLeg[] {
  const text = description
    .replace(/^[A-Z]{2,5}:\s+/, '')
    // The price before a boost: "(Was +190)"
    .replace(WAS_MARKER_RE, ' ')
    // The day it's for: "Each 2+ Total Bases on 9/23"
    .replace(/\s+on\s+(?:\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2})\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Two propositions in one, each with its own verb — "Kyle Schwarber To Hit
  // A Home Run & PHI Phillies To Win" — are a leg apiece.
  const parts = text.split(/\s+&\s+/);
  const hasVerb = (part: string) => /\bto\s+(?:record|have|get|throw|catch|hit|score|steal|make|win)\b/i.test(part);
  if (parts.length > 1 && parts.every(hasVerb)) return parts.flatMap(part => parseProposition(part, answer));

  // A team to win is its moneyline: "PHI Phillies To Win".
  const toWin = /^(.+?)\s+to\s+win(?:\s+(?:the\s+)?(?:game|match))?$/i.exec(text);
  if (toWin) return [{ team: toWin[1].trim(), betType: /^no$/i.test(answer) ? 'No ML' : 'ML' }];

  const combined = /\b(?:combined|combo)\b/i.test(text);
  const m =
    /^(.+?)\s+(?:(?:each|both|all|combined)\s+)?to\s+(record|have|get|throw|catch|hit|score|steal|make)\s+(?:a\s+combined\s+|combined\s+)?(.+)$/i.exec(text) ??
    /^(.+?)\s+(?:(?:each|both|all|combined)\s+)?(\d+\+\s*.+|(?:over|under)\s+\d.*)$/i.exec(text);
  if (!m) return [{ team: text, betType: /^no$/i.test(answer) ? 'No' : '' }];

  const verbForm = m.length > 3 && m[3] !== undefined;
  const what = verbForm ? m[3].trim() : m[2].trim();
  // The verb stays with its stat for the line's format to read: "To Hit A
  // Home Run" is one-and-up, "To Record 225+ Passing Yards" an over.
  const verb = verbForm ? m[2].charAt(0).toUpperCase() + m[2].slice(1).toLowerCase() : '';
  let betType = verbForm ? `To ${verb} ${what}` : what;
  betType = betType.replace(/\bcombined\s+/i, '');
  if (/^no$/i.test(answer)) betType = `No ${betType}`;

  const players = m[1].split(PLAYER_SPLIT_RE).map(p => p.trim()).filter(Boolean);
  if (players.length < 2) return [{ team: m[1].trim(), betType }];
  if (combined) return [{ team: players.join(' + '), betType }];
  return players.map(team => ({ team, betType }));
}

/**
 * Who a line is on and its stat, run together: "Isaiah Likely Total
 * Receiving Yards" is "Isaiah Likely" and "Total Receiving Yards".
 */
function subjectAndMarket(text: string): { subject: string; market: string } | null {
  const words = text.split(/\s+/);
  let cut = words.length;
  while (cut > 0 && isMarketText(words[cut - 1])) cut--;
  if (cut === 0 || cut === words.length) return null;
  const market = words.slice(cut).join(' ');
  if (/^total$/i.test(market)) return null;
  // "Mookie Betts - Total Bases": the dash between them is neither.
  const subject = words.slice(0, cut).join(' ').replace(/\s*[-:|]+$/, '').trim();
  if (!subject) return null;
  return { subject, market };
}

/**
 * A subtitle naming the pick again, then its market — "KONATA MUMPFIELD -
 * RECEIVING YDS" under "Konata Mumpfield Over 14.5". The market, or null.
 */
function marketAfterName(line: string, selection: string): string | null {
  const m = /^(.+?)\s+[-\u2013\u2014]\s+(.+)$/.exec(line);
  if (!m || !isMarketText(m[2])) return null;
  return selection.toLowerCase().startsWith(m[1].trim().toLowerCase()) ? m[2] : null;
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

  const used = new Set<number>();
  for (let i = 0; i < lines.length; i++) {
    if (used.has(i)) continue;
    const line = lines[i];

    // "Yes" or "No" on a proposition: the pick is the description under it,
    // however long — a description can run past what a pick's line would.
    if (line.kind === 'text' && YES_NO_RE.test(line.text)) {
      for (let j = i + 1; j < lines.length && j <= i + 3; j++) {
        if (lines[j].kind === 'amount') break;
        if (!isDescription(lines[j])) continue;
        used.add(j);
        let description = lines[j].text;
        // A description the slip wrapped, ending on the line under it with
        // the price before a boost: "... & PHI", "Phillies To Win (Was +450)".
        const rest = lines[j + 1];
        if (rest && isDescription(rest) && HAS_WAS_RE.test(rest.text) && !HAS_WAS_RE.test(description)) {
          description = `${description} ${rest.text}`;
          used.add(j + 1);
        }
        parseProposition(description, line.text).forEach(pushLeg);
        break;
      }
      continue;
    }

    // The line first, then who and what it's on: "40+" over "Isaiah Likely
    // Total Receiving Yards", "Over 20.5" over "NY Giants Total Points".
    if (line.kind === 'lineValue' && lines[i + 1]?.kind === 'text') {
      const split = subjectAndMarket(lines[i + 1].text);
      if (split) {
        used.add(i + 1);
        pushLeg(parseSelection(`${split.subject} ${line.text} ${split.market}`));
        continue;
      }
    }

    const orphanTotal = line.kind === 'lineValue' && OU_LEAD_RE.test(line.text) && lines[i - 1]?.kind !== 'text';
    if (line.kind !== 'text' && !orphanTotal) continue;
    // A struck price on a line of its own: too short to be anyone's pick.
    if (struckPrice(line.text)?.priced === false) continue;

    let selection = line.text;
    let market: string | undefined;
    let matchup: string | undefined;
    let stat: string | undefined;
    let side: string | undefined;
    // A pick'em line whose arrow didn't read: "11.5", with no More or Less.
    let bareLine: string | undefined;
    // Where the rest of a proposition on several players is: "Each 2+ ...".
    let each: number | undefined;
    let lined = false;
    // Whether anything marks this as a bet rather than stray text: a line, a
    // market, a stat, or a price right under it. An icon read as "QZ", half a
    // word, an ad's headline — none of those come with any of that.
    let attached = orphanTotal || oddsIn(line.text).length > 0 || /\s(?:ml|money ?line)$/i.test(line.text);

    for (let j = i + 1; j < lines.length && j <= i + 4; j++) {
      const next = lines[j];
      if (next.kind === 'text') {
        // The rest of a proposition naming several players: "Junior Caminero
        // & Cody Bellinger", then "Each 2+ Total Bases on 9/23".
        if (EACH_RE.test(next.text) && PLAYER_SPLIT_RE.test(selection)) {
          each = j;
          break;
        }
        const named = market ? null : marketAfterName(next.text, selection);
        const struck = named ? null : struckPrice(next.text);
        if (struck && !struck.priced) continue;
        // The rest of this pick's own row: its price, with the one it
        // replaced struck out and read as letters, "HO +150". Only for a
        // pick without a price of its own — after one that has, "KC +150" is
        // the next pick.
        if (struck && oddsIn(selection).length === 0) {
          used.add(j);
          attached = true;
          continue;
        }
        if (!named) break;
        market = named;
        used.add(j);
        continue;
      }
      if (next.kind === 'amount') break;
      if (next.kind === 'odds' && j === i + 1) attached = true;
      // Only who the player is ("NYG • RB • #44") may come between them and their line.
      const straightAfter = lines.slice(i + 1, j).every(l => l.kind === 'meta');
      if (next.kind === 'meta' && straightAfter && !bareLine && /^\d+\.\d+$/.test(next.text)) bareLine = next.text;
      if (next.kind === 'lineValue') {
        // "Kansas City Chiefs" / "-3.5", or "Josh Allen" / "Over 1.5 Passing TDs"
        if (line.kind === 'text' && straightAfter && !lined) {
          selection = `${selection} ${next.text}`;
          attached = true;
          lined = true;
        } else break;
      } else if (next.kind === 'market' && !market) market = next.text;
      else if (next.kind === 'matchup' && !matchup) matchup = next.text;
      else if (next.kind === 'stat' && !stat) stat = next.text;
      else if (next.kind === 'side' && !side) side = next.text;
    }
    // Only what follows the pick counts toward it being one: a market above
    // could just as well belong to the pick before.
    if (each !== undefined) {
      used.add(each);
      const players = selection.replace(/(?:\s+(?:[+-]\d{3,5}|even|ev))+$/i, '');
      parseProposition(`${players} ${lines[each].text}`, 'Yes').forEach(pushLeg);
      continue;
    }
    if (market || stat || side) attached = true;
    if (!attached && !parsesAsLine(selection)) continue;

    // A market or game printed above its pick.
    for (let j = i - 1; j >= 0 && j >= i - 2; j--) {
      const prev = lines[j];
      if (prev.kind === 'text' || prev.kind === 'amount' || prev.kind === 'lineValue') break;
      if (prev.kind === 'market' && !market) market = prev.text;
      else if (prev.kind === 'matchup' && !matchup) matchup = prev.text;
    }

    // A line with no side of its own: the side if one was printed apart
    // ("More"), or else the line and the stat for the user to finish.
    if (bareLine && market && !stat && !MONEYLINE_MARKET_RE.test(market)) {
      pushLeg({ team: selection, betType: [side, bareLine, titleCaseMarket(market)].filter(Boolean).join(' ') });
      continue;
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

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * The profit on a win. A printed "To Win" is taken as read. A payout is tried
 * both ways — with the stake inside it (a cash bet) and without (a bonus bet,
 * whose stake never comes back) — against every set of odds on the slip, and
 * whichever lines up wins, the bet's own kind first. Should a struck-out
 * payout survive as a figure of its own, it lines up with the struck-out
 * price, so of the payouts that line up the largest counts: a boost only ever
 * raises one. With no odds to settle it, a bonus bet's payout is all profit
 * and anyone else's includes the stake.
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
    // Pick'em apps caption the whole payout "To win": $5 at 7x, "$35 To win".
    const asPayout = stake && !matched ? odds.find(o => near(profit.value - stake, calculateToWin(o, stake))) : undefined;
    if (stake && asPayout) return { toWin: round2(profit.value - stake), source: 'payout', odds: asPayout };
    return { toWin: profit.value, source: 'label', odds: matched ?? headline };
  }
  if (stake === null) return { toWin: null, source: null, odds: headline };

  const payouts = [
    ...pairs.filter(p => p.kind === 'payout' && p.value > 0),
    ...pairs.filter(p => p.kind === 'winnings' && p.value > 0),
  ];

  let asCash: { toWin: number; odds: string } | null = null;
  let asBonus: { toWin: number; odds: string } | null = null;
  for (const figure of payouts.map(p => p.value)) {
    for (const o of odds) {
      const expected = calculateToWin(o, stake);
      if (expected <= 0) continue;
      const withStake = round2(figure - stake);
      if (withStake > 0 && near(withStake, expected) && (!asCash || withStake > asCash.toWin)) {
        asCash = { toWin: withStake, odds: o };
      }
      if (near(figure, expected) && (!asBonus || figure > asBonus.toWin)) {
        asBonus = { toWin: round2(figure), odds: o };
      }
    }
  }
  const agreed = isFreeBet ? asBonus ?? asCash : asCash ?? asBonus;
  if (agreed) return { toWin: agreed.toWin, source: 'payout', odds: agreed.odds };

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

function gameTeamsIn(lines: ClassifiedLine[]): string[] {
  const out: string[] = [];
  const add = (team: string) => {
    if (!out.some(t => t.toLowerCase() === team.toLowerCase())) out.push(team);
  };
  lines.forEach(l => {
    if (l.kind === 'matchup') matchupSides(l.text)?.forEach(add);
    // A game inside a longer line: "Odds Boost | Tampa Bay Rays at New York
    // Yankees | SEP", "Ben Rice 1+ Home Runs TB Rays at NY Yankees".
    else gameInText(l.text)?.forEach(add);
  });
  gameCardTeams(lines).forEach(add);
  return out;
}

/** A time or a day: "Today at 7:15 PM", "Mon Sep 21", "7:15 PM". */
const WHEN_RE = /\b\d{1,2}:\d{2}\b|\b(?:today|tomorrow|tonight|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;

/** A word that's part of a date, not a name. */
const DATE_WORD_RE = /^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun|today|tomorrow|tonight)\.?,?$/i;

/** A team's name on a line of its own: a few capitalized words, and no market. */
function isTeamName(line: ClassifiedLine | undefined): boolean {
  if (!line || line.kind !== 'text') return false;
  const words = line.text.split(/\s+/);
  return words.length <= 4
    && words.every(w => /^[A-Z0-9][A-Za-z0-9.'&]*$/.test(w) && /[A-Za-z]/.test(w) && !DATE_WORD_RE.test(w))
    && !isMarketText(line.text)
    && subjectAndMarket(line.text) === null;
}

/**
 * The teams of a game printed one above the other, the way a game card lists
 * them, with the kickoff under them or beside each: "NY Giants" / "LA Rams" /
 * "Today at 7:15 PM", or read across the card, "NY Giants" / "Mon Sep 21" /
 * "LA Rams" / "7:15 PM".
 */
function gameCardTeams(lines: ClassifiedLine[]): string[] {
  const out: string[] = [];
  const when = (l: ClassifiedLine | undefined) => !!l && WHEN_RE.test(l.text);
  for (let i = 0; i + 2 < lines.length; i++) {
    const [a, b, c, d] = [lines[i], lines[i + 1], lines[i + 2], lines[i + 3]];
    if (isTeamName(a) && isTeamName(b) && when(c)) out.push(a.text, b.text);
    else if (isTeamName(a) && when(b) && isTeamName(c) && when(d)) out.push(a.text, c.text);
  }
  return out;
}

/** A pick on the game itself, or on one of its teams. */
function onTeamOrGame(team: string, teams: readonly string[]): boolean {
  if (MATCHUP_RE.test(team)) return true;
  const name = team.trim().toLowerCase();
  return name !== '' && teams.some(t => t.toLowerCase() === name);
}

/**
 * A saved bet's line without the name of its total, the way a scanned one
 * reads: "Over 20.5 Total Points" on the Giants is "Over 20.5", and on a
 * basketball player too. `isTeam` says the pick is on a team or a game.
 */
export function withoutTotalName(team: string, betType: string, isTeam: boolean): string {
  return scoreLine({ team, betType }, isTeam ? [team] : []).betType;
}

/** A bet on a team itself: its moneyline, its spread, its total. */
const TEAM_BET_RE = /^(?:moneyline|ml|pk|[+-]\d+(?:\.\d+)?|[ou]\d+(?:\.\d+)?)$/i;

/**
 * A pick's team the way the app names teams: a pro team by its nickname, a
 * college team by its school, each side of a game on its own.
 */
function standardTeam(team: string, betType: string, leagues: readonly string[]): string {
  const sides = team.split(' @ ');
  const teamBet = sides.length > 1 || TEAM_BET_RE.test(betType.trim());
  return sides.map(side => standardTeamName(side, teamBet, leagues)).join(' @ ');
}

/** A market that's points and nothing else: "Points", "Player Points", "Total Points", "Pts". */
const POINTS_ONLY_RE = /^(?:(?:player|total|alt|alternate)\s+)*(?:points?|pts)(?:\s+o\/u)?$/i;

/**
 * An over/under that says no more than it needs to:
 * - a team's or a game's, without the name of the total: "Over 20.5 Total
 *   Points" on the Giants is "Over 20.5". A "Team Total" or "Game Total" says
 *   which it is itself.
 * - a player's points, the same: "Over 23.5 Total Points" on LeBron James is
 *   "Over 23.5". Not a line under 2, though — a hockey player's 0.5 or 1.5
 *   points is one of several small counts, and keeps its name. Points and
 *   something else ("Points + Rebounds") or a kind of points ("Kicking
 *   Points") keep theirs too.
 */
function scoreLine(leg: ParsedLeg, teams: readonly string[]): ParsedLeg {
  const m = /^((?:over|under|o|u|more|less|higher|lower)\s*(\d+(?:\.\d+)?)|(\d+)\+)\s+(.+)$/i.exec(leg.betType);
  if (!m) return leg;
  const [, side, number, milestone, market] = m;
  const named = /\b(?:team|game|match)\s+totals?\b/i.test(market);
  if (named || onTeamOrGame(leg.team, teams)) {
    const rest = withoutScoreTotal(market);
    return { team: leg.team, betType: rest ? `${side} ${rest}` : side };
  }
  const line = number !== undefined ? parseFloat(number) : parseInt(milestone, 10) - 0.5;
  if (POINTS_ONLY_RE.test(market) && line >= 2) return { team: leg.team, betType: side };
  return leg;
}

/**
 * The first bet's block of figures: the lines around its stake (or, with no
 * stake printed, its first figure) that are all money and captions. A stake
 * below that block means a second bet in the same screenshot.
 */
function firstMoneyBlock(
  pairs: AmountPair[],
  amountLines: Set<number>,
  lines: readonly string[],
): { start: number; end: number; multiple: boolean } | null {
  let anchor = pairs.find(p => p.kind === 'stake') ?? pairs[0];
  if (!anchor) return null;

  const pairLines = Array.from(new Set(pairs.map(p => p.line))).sort((a, b) => a - b);
  const blockAt = (at: AmountPair) => {
    let start = at.line;
    let end = at.line;
    pairLines.forEach(l => { if (l > end && l - end <= 2) end = l; });
    [...pairLines].reverse().forEach(l => { if (l < start && start - l <= 2) start = l; });
    while (amountLines.has(end + 1)) end++;
    while (amountLines.has(start - 1)) start--;
    return { start, end };
  };
  let block = blockAt(anchor);

  // A receipt that totals up its bets first — "Total Cash Wagered $10.00,
  // Total Payout $88.00", straight under its heading — then prints the bet
  // with the same figures. The bet's own figures are the ones that count, and
  // it's one bet, not two.
  const next = anchor.kind === 'stake' ? pairs.find(p => p.kind === 'stake' && p.line > block.end) : undefined;
  if (next && near(next.value, anchor.value)) {
    const inBlock = pairs.filter(p => p.line >= block.start && p.line <= block.end);
    let head = -1;
    for (let i = 0; i < block.start; i++) if (RECEIPT_HEAD_RE.test(lines[i])) head = i;
    const underHeading = head >= 0 && lines.slice(head + 1, block.start).every((_, k) => amountLines.has(head + 1 + k));
    const totalled = inBlock.some(p => /\btotal\b/.test(p.label));
    const paid = (ps: AmountPair[], stake: number) => ps.flatMap(p =>
      p.kind === 'payout' || p.kind === 'winnings' ? [p.value] : p.kind === 'profit' ? [p.value + stake] : []);
    const after = pairs.find(p => p.kind === 'stake' && p.line > next.line);
    const betsOwn = pairs.filter(p => p.line >= next.line && (!after || p.line < after.line));
    const own = paid(betsOwn, next.value);
    if (underHeading && totalled && paid(inBlock, anchor.value).some(t => own.some(o => near(o, t)))) {
      anchor = next;
      block = blockAt(next);
    }
  }

  const multiple = pairs.some(p => p.kind === 'stake' && p.line > block.end);
  return { ...block, multiple };
}

/** A line a slip wrapped ends on a word that can't end a phrase: "… Each To". */
const DANGLING_END_RE = /(?:^|\s)(?:and|&|or|to|of|the|a|an|each|for|at|vs\.?|@|with|by)$|[a-z],$/i;
/** …or its next line carries straight on: "and RBIs". */
const CARRIES_ON_RE = /^(?:and|or|&)\s+\S/;

/**
 * Puts back together a line the slip wrapped — "George Springer: 1+ Hits,
 * Runs" / "and RBIs", "New York Giants @" / "Los Angeles Rams" — and a game
 * read in pieces ("TOR Blue Jays", "@", "BAL Orioles"). Figures are never
 * joined.
 */
function joinWrapped(lines: string[]): string[] {
  const ordered = [...lines];
  // A price printed level with a wrapped pick's first line reads between its
  // halves: "Ben Rice 1+ Home Runs TB Rays at", "+475", "NY Yankees (Was
  // +420)". The price goes after them, so the pick goes back together.
  for (let i = 0; i + 2 < ordered.length; i++) {
    const [first, price, rest] = [ordered[i], ordered[i + 1], ordered[i + 2]];
    if (DANGLING_END_RE.test(first) && ODDS_ONLY_RE.test(price) && !ODDS_ONLY_RE.test(rest) &&
        !MONEY_RE.test(rest) && /[a-z]{2}/i.test(rest)) {
      ordered[i + 1] = rest;
      ordered[i + 2] = price;
    }
  }
  const out: string[] = [];
  ordered.forEach(line => {
    const prev = out[out.length - 1];
    const joins = prev !== undefined && !MONEY_RE.test(prev) && !MONEY_RE.test(line) && !ODDS_ONLY_RE.test(line) &&
      (DANGLING_END_RE.test(prev) || CARRIES_ON_RE.test(line) || /^(?:@|vs\.?|at)$/i.test(line));
    if (joins) out[out.length - 1] = `${prev} ${line}`;
    else out.push(line);
  });
  return out;
}

/** A receipt's heading. Above it is the app behind: a market list, an event page. */
const RECEIPT_HEAD_RE = /\b(?:bets?|wagers?|parlays?|straight(?:\s+bet)?|lineup|entry|picks?)\s+(?:placed|accepted|submitted|confirmed)\b|\bbet has been (?:placed|accepted)\b|^receipt$/i;

/**
 * A pick'em arrow read as a piece of its own, before its line: "T", then
 * "11.5". Put together as the line it is.
 */
function mendArrows(lines: string[]): string[] {
  const out: string[] = [];
  lines.forEach(line => {
    const prev = out[out.length - 1];
    if (prev !== undefined && /^\d+\.\d+$/.test(line) && /^(?:T|\^|\u4E2A)$/.test(prev)) out[out.length - 1] = `Over ${line}`;
    else if (prev !== undefined && /^\d+\.\d+$/.test(line) && /^(?:over|under)$/i.test(prev)) out[out.length - 1] = `${prev} ${line}`;
    else if (prev !== undefined && /^\d+\.\d+$/.test(line) && /^[^\w\s$]$/.test(prev)) out[out.length - 1] = line;
    else out.push(line);
  });
  return out;
}

export function parseSlip(rawLines: readonly string[], options: ParseOptions): ParsedSlip {
  const now = options.now ?? new Date();
  const lines = joinWrapped(mendArrows(rawLines.map(cleanLine).filter(l => l.length > 0)));

  const odds = collectOdds(lines);
  const { pairs, amountLines } = readAmounts(lines, odds, options.rowsKnown === true);
  const block = firstMoneyBlock(pairs, amountLines, lines);
  const betEnd = block?.multiple ? block.end + 1 : lines.length;
  const betLines = lines.slice(0, betEnd);
  const betPairs = pairs.filter(p => p.line < betEnd);
  // The bet itself ends a line or two past its figures — the timestamp and ID
  // — and what comes after is the app's own: buttons, and ads like "Reveal
  // daily for a share of $25K bonus bets!", which is not this bet being free.
  // Pick'em apps are the exception, printing the picks under the entry, so
  // picks still get read from below when there are none above.
  const spanEnd = block ? Math.min(betEnd, block.end + 2) : betEnd;
  const spanLines = lines.slice(0, spanEnd);

  // Prefer the "total" figure when a slip prints both a part and the whole.
  const stakePair =
    betPairs.find(p => p.kind === 'stake' && /total/.test(p.label)) ??
    betPairs.find(p => p.kind === 'stake');
  const stake = stakePair && stakePair.value > 0 ? stakePair.value : null;

  // A bonus bet is marked with a short tag ("Bonus Bet") or on the wager line
  // itself; a sentence mentioning bonus bets is marketing.
  const isFreeBet = spanLines.some(l =>
    FREE_BET_RE.test(l) && !PROMO_COPY_RE.test(l) &&
    (l.split(/\s+/).length <= 5 || labelHits(l).some(h => h.kind === 'stake'))
  );

  // A receipt shown over the app starts at its heading; the prices and picks
  // above it are the app's.
  let head = -1;
  for (let i = 0; i < (block ? block.start : betEnd); i++) if (RECEIPT_HEAD_RE.test(lines[i])) head = i;

  const betOdds = collectOdds(betLines.slice(head + 1));
  const resolved = resolveToWin(stake, betPairs, betOdds, isFreeBet);

  // Picks sit above their figures on the big books' slips; pick'em apps put
  // the entry up top and the picks below. Read above first, then below.
  const kinds = lines.map((text, i) => classify(text, amountLines.has(i), options));
  const classified = betLines.map((text, i) => ({ text, kind: kinds[i] }));
  const aboveEnd = block ? block.start : classified.length;
  let legs = extractLegs(classified.slice(head + 1, aboveEnd));
  if (legs.length === 0 && head >= 0) legs = extractLegs(classified.slice(0, aboveEnd));
  // Where the picks are, so are their league and game.
  let pickLines = classified.slice(0, spanEnd);
  if (legs.length === 0 && block) {
    const below = classified.slice(block.end + 1);
    legs = extractLegs(below);
    if (legs.length > 0) pickLines = [...pickLines, ...below];
  }

  const gameTeams = gameTeamsIn(pickLines);

  // A slip that doesn't name its league still names its teams: the White Sox
  // at the Royals is MLB.
  const named = findLeagues(pickLines.map(l => l.text), options.leagues);
  const byTeams = named.length === 0 ? leagueOfTeams([...gameTeams, ...legs.map(l => l.team)]) : null;
  const offeredAs = byTeams ? options.leagues.find(l => l.toLowerCase() === byTeams.toLowerCase()) : undefined;
  const leagues = named.length > 0 ? named : offeredAs ? [offeredAs] : [];

  // In the app's one format: "O250.5 Passing Yards", a team by its nickname.
  const formatted = legs.map(l => scoreLine(l, gameTeams)).map(l => {
    const betType = formatLine(l.betType);
    return { team: standardTeam(l.team, betType, leagues), betType };
  });

  const badges = findBadges(betLines, boostPercent(betLines, resolved.odds, resolved.toWin));
  // A boost the slip shows without naming, "(Was +450)", still goes down.
  if (!badges.some(b => /\bboost$/i.test(b))) {
    const implied = impliedBoost(betLines.slice(head + 1), resolved.odds);
    if (implied !== null) badges.push(`${implied}% Boost`);
  }

  return {
    sportsbook: findSportsbook(lines.join('\n'), options.sportsbooks),
    // In the app's one format for a line: "O250.5 Passing Yards", "O29.5 …".
    legs: formatted,
    stake,
    toWin: resolved.toWin,
    toWinSource: resolved.source,
    odds: resolved.odds,
    isFreeBet,
    // The timestamp can sit a way under the figures, past the buttons.
    placedAt: findPlacedAt(betLines, now),
    leagues,
    gameTeams,
    multipleBets: block?.multiple ?? false,
    badges,
    lines,
    read: [...rawLines],
    rowsKnown: options.rowsKnown === true,
    chrome: lines.filter((_, i) => CHROME_KINDS.has(kinds[i])),
  };
}

/** What a book's own wording is read as: see ParsedSlip.chrome. */
const CHROME_KINDS = new Set<LineKind>(['meta', 'amount', 'text']);

// ===========================================================================
// Matching the slip to how the user writes things
// ===========================================================================

function containsWord(haystack: string, needle: string): boolean {
  return new RegExp(`(^|[^a-z0-9])${escapeRe(needle.toLowerCase())}($|[^a-z0-9])`).test(haystack.toLowerCase());
}

/**
 * Rewrites teams and lines into the spelling the user already uses, so a
 * scanned bet reads exactly like one typed by hand — "Kansas City Chiefs" off
 * the slip becomes "Chiefs" if that's what they always write. A team the slip
 * names the app's way ("Blue Jays", "Ohio State") is never written back out
 * in full from their history, though.
 *
 * `teams` and `betTypes` are the suggestion pools, most-used first.
 */
export function alignLegsToHistory(
  legs: ParsedLeg[],
  teams: readonly { value: string }[],
  betTypes: readonly { value: string }[],
): ParsedLeg[] {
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
    // A first name cut short, either way round: "Cam Skattebo" off the slip,
    // "Cameron Skattebo" in their history.
    const shortened = teams.filter(t => sameButShortFirstName(t.value, name));
    if (shortened.length === 1) return shortened[0].value;
    // Or theirs contains the slip's name, if exactly one does ("Mahomes" off
    // the slip, "Patrick Mahomes" in their history) — though never a team's
    // full name for the nickname the app uses ("Toronto Blue Jays" for "Blue
    // Jays").
    const around = teams.filter(t => containsWord(t.value, name) && standardTeamName(t.value, true) !== name);
    return around.length === 1 ? around[0].value : name;
  };

  return legs.map(leg => {
    // A game total's "team" is both sides, and a proposition's can be two
    // players ("Jaxson Dart & Matthew Stafford"). Each is matched on its own —
    // matching the whole thing would find "Chiefs" in "Bills @ Chiefs" and
    // quietly turn a total into a Chiefs bet.
    const sides = leg.team.split(' @ ');
    const together = leg.team.split(' + ');
    const pair = leg.team.split(' & ');
    const team = sides.length === 2
      ? sides.map(alignName).join(gameSeparator)
      : together.length > 1 ? together.map(alignName).join(' + ')
      : pair.length > 1 ? pair.map(alignName).join(' & ') : alignName(leg.team);
    let betType = leg.betType;
    // The same market as one they've logged before, in their casing.
    const same = betTypes.find(b => b.value.trim().toLowerCase() === betType.trim().toLowerCase());
    if (same) betType = same.value;
    return { team, betType };
  });
}

/** The same name with the first one cut short: "Cam Skattebo", "Cameron Skattebo". */
function sameButShortFirstName(a: string, b: string): boolean {
  const wa = a.trim().toLowerCase().replace(/\./g, '').split(/\s+/);
  const wb = b.trim().toLowerCase().replace(/\./g, '').split(/\s+/);
  if (wa.length < 2 || wa.length !== wb.length || wa[0] === wb[0]) return false;
  if (wa.slice(1).join(' ') !== wb.slice(1).join(' ')) return false;
  const [shorter, longer] = wa[0].length <= wb[0].length ? [wa[0], wb[0]] : [wb[0], wa[0]];
  return shorter.length >= 3 && longer.startsWith(shorter);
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
 * before — the Chiefs have always been NFL. A player prop names a player, not
 * a team, so the teams in the game line get a say as well. Failing all that,
 * any league the slip names outright. Only leagues the pickers offer.
 */
export function inferLeagues(
  legs: ParsedLeg[],
  bets: readonly Bet[],
  offered: readonly string[],
  namedOnSlip: readonly string[],
  gameTeams: readonly string[] = [],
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
  [...legs.map(l => l.team), ...gameTeams].forEach(name => {
    const perTeam = tally.get(name.trim().toLowerCase());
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
