/**
 * The way a line reads when it's scanned off a slip. Only scanned bets get it:
 * what the user types or edits is kept exactly as they wrote it — unless they
 * run their saved bets through Reformat Old Bets and say yes, change by change.
 *
 * Markets are written out, not shortened:
 * - "ML" → "Moneyline"
 * - yardage spelled out: "Rush Yds" → "Rushing Yards", "pass yards" →
 *   "Passing Yards", "Rec Yds" → "Receiving Yards", "Rush + Rec Yds" →
 *   "Rushing + Receiving Yards", "Total Rushing Yards" → "Rushing Yards"
 * - "Ks" and "Pitcher Strikeouts" → "Strikeouts"; "TBs", and "TB" after a
 *   line ("O1.5 TB"), → "Total Bases"; "Hits, Runs and RBIs" and
 *   "H+R+RBIs" → "Hits + Runs + RBIs"; "Pts", "Reb", "Ast", "PRA", "SOG",
 *   "HR" spelled out the same way
 * - touchdowns: "Anytime Touchdown Scorer" → "1+ Touchdown", "First
 *   Touchdown Scorer" → "1st Touchdown", "Last Touchdown Scorer" → "Last
 *   Touchdown", and "TDs" → "Touchdowns"
 * - a prop worded as a sentence: "To Hit A Home Run" → "1+ Home Run",
 *   "Player To Record 2+ Hits" → "O1.5 Hits"
 *
 * And the line itself:
 * - a milestone as the over it is: "30+ Rushing Yards" → "O29.5 Rushing Yards"
 * - over and under as O and U, hard against the number: "Over 47.5" →
 *   "O47.5", "Under 250.5 Passing Yards" → "U250.5 Passing Yards". Pick'em's
 *   More/Less and Higher/Lower are the same thing, so they read the same way.
 * - over 0.5 as "1+", with the stat in the singular: "Over 0.5 Passing Yards"
 *   → "1+ Passing Yard", "1+ Hits + Runs + RBIs" → "1+ Hit + Run + RBI"
 *
 * Running it twice changes nothing.
 */

/** What each step of the format does, for saying which ones changed a line. */
export type FormatRule =
  | 'moneyline'
  | 'yards'
  | 'strikeouts'
  | 'totalBases'
  | 'hrr'
  | 'touchdown'
  | 'spelled'
  | 'sentence'
  | 'milestone'
  | 'onePlus'
  | 'side'
  | 'spacing';

const STAT = String.raw`(?:pass(?:ing)?|rush(?:ing)?|rec(?:eiving|v)?)\.?`;

/** A yardage stat, or several joined up: "Pass Yds", "Rush + Rec Yards". */
const YARDS_RE = new RegExp(
  String.raw`\b(?:total\s+)?${STAT}(?:\s*(?:\+|&|\/|and)\s*${STAT})*\s*(?:yards?|yds?)(?![a-z])\.?`,
  'gi',
);

const STAT_NAMES: Record<string, string> = { pass: 'Passing', rush: 'Rushing', rec: 'Receiving' };

/** A moneyline, however it's named: "ML", "Money Line", "1st Half ML". */
const MONEYLINE_RE = /\b(?:ml|money\s*line)\b/gi;

/** "Strikeouts", "Pitcher Strikeouts", "Strike Outs". */
const STRIKEOUTS_RE = /\b(?:pitcher\s+)?strike\s?outs?\b/gi;
/** "Ks" and "K's" — but not "KS", which is Kansas State. */
const KS_RE = /\b(?:(?:pitcher|Pitcher|PITCHER)\s+)?(?:Ks|ks|K's)\b/g;

/** "TBs", "TB's". */
const TBS_RE = /\btb'?s\b/gi;
/**
 * "TB" after a line — "O1.5 TB", "Over 1.5 tb", "2+ TB" — which is total
 * bases. Anywhere else it's Tampa Bay: "TB ML", "TB -1.5", "O8.5 TB @ NYY".
 */
const TB_AFTER_LINE_RE = /((?:^|[^\w.])(?:[ou]\s?\d*\.?\d+|(?:over|under)\s*\d*\.?\d+|\d+\+)\s+)tb\b(?!\s*(?:[@/]|vs\b|v\b|at\b))/gi;

/** "Hits, Runs and RBIs", "Hits + Runs + RBIs", "Total Hits, Runs & RBIs", "H+R+RBIs". */
const HRR_RE = /\b(?:total\s+)?(?:hits?[\s,+&]*(?:and\s+)?runs?[\s,+&]*(?:and\s+)?rbis?|h\s*\+\s*r\s*\+\s*rbis?)\b/gi;

const TOUCHDOWN = String.raw`(?:touchdown|td)(?:\s+scorers?)?\b`;

/** Touchdown scorer markets, however a book words them. */
const TD_MARKETS: [RegExp, string][] = [
  [new RegExp(String.raw`\b(?:any\s?time|anytime)\s+${TOUCHDOWN}`, 'gi'), '1+ Touchdown'],
  [/\bto\s+score\s+an?\s+(?:touchdown|td)\b/gi, '1+ Touchdown'],
  [/\b(?:attd|atd)\b/gi, '1+ Touchdown'],
  [/^(?:td|(?:touchdown|td)\s+scorers?)$/i, '1+ Touchdown'],
  [new RegExp(String.raw`\b(?:first|1st)\s+${TOUCHDOWN}`, 'gi'), '1st Touchdown'],
  [/\bftd\b/gi, '1st Touchdown'],
  [new RegExp(String.raw`\blast\s+${TOUCHDOWN}`, 'gi'), 'Last Touchdown'],
  [/\btds\b/gi, 'Touchdowns'],
  [/\btd\b/gi, 'Touchdown'],
];

/** Short forms spelled out. */
const SPELLED_OUT: [RegExp, string][] = [
  [/\bpra\b/gi, 'Points + Rebounds + Assists'],
  [/\bpts\b/gi, 'Points'],
  [/\brebs?\b/gi, 'Rebounds'],
  [/\basts?\b/gi, 'Assists'],
  [/\bsogs?\b/gi, 'Shots on Goal'],
  [/\bhrs\b/gi, 'Home Runs'],
  [/\bhr\b/gi, 'Home Run'],
  [/\brecs\b/gi, 'Receptions'],
];

/**
 * A prop worded as a sentence: "To Hit A Home Run", "Player To Record 2+
 * Hits + Runs + RBIs". What's after the verb is the market; "a" or "an" in
 * front of it is one-and-up.
 */
const PROP_SENTENCE_RE = /^(no\s+)?(?:player\s+)?to\s+(?:record|hit|get|have|score|throw|catch|steal|make|collect)\s+(?:(an?)\s+(?=\S)|(?=\d+\+))/i;

/**
 * "30+", standing on its own — not a leg count ("3+ Leg Parlay") or a margin
 * ("Win by 10+"), which aren't a stat to be over.
 */
const MILESTONE_RE = /(^|[^\w.+-])(\d+)\+(?=\s|$)(?!\s*-?\s*(?:legs?|teams?|picks?|selections?|ways?)\b)/gi;
const MARGIN_BEFORE_RE = /\bby\s*$/i;

/** A side and its number: "Over 47.5", "under 5.5", "o 60.5", "More .5". */
const SIDE_RE = /(^|[^\w/])(over|under|o|u|more|less|higher|lower)\s*(\d*\.\d+|\d+)(?![A-Za-z\d])/gi;

const OVER_WORDS = new Set(['over', 'o', 'more', 'higher']);

/** "1+" standing on its own; what follows it is the stat. */
const ONE_PLUS_RE = /(^|[^\w.+-])1\+(?=\s|$)/;

/**
 * The stats a count can be of, in the plural. After "1+" these go singular —
 * and nothing else does, so a team named after it keeps its name: "1+ Hit
 * Texas Rangers" stays "Texas Rangers".
 */
const STAT_PLURALS = new Set([
  'yards', 'receptions', 'touchdowns', 'hits', 'runs', 'strikeouts', 'points', 'rebounds', 'assists',
  'goals', 'shots', 'saves', 'blocks', 'steals', 'threes', 'bases', 'doubles', 'triples', 'singles',
  'walks', 'completions', 'attempts', 'interceptions', 'sacks', 'tackles', 'birdies', 'aces', 'kills',
  'carries', 'targets', 'turnovers', 'pointers', 'homers', 'outs', 'eagles', 'bogeys', 'wins', 'catches',
  'rushes', 'kicks', 'punts', 'conversions', 'corners', 'cards', 'fouls', 'passes', 'tries', 'wickets',
  'sixes', 'fours', 'errors', 'tds', 'rbis', 'sogs', 'sbs', 'hrs', 'ks',
]);

/** Plurals the regular rules below would get wrong, and words that only look plural. */
const SINGULAR_EXCEPTIONS: Record<string, string> = {
  birdies: 'birdie',
  series: 'series',
  species: 'species',
  status: 'status',
  yes: 'yes',
};

/** `word` in the casing of `like`: all caps, capitalized, or as it is. */
function inCaseOf(like: string, word: string): string {
  if (like.length > 1 && like === like.toUpperCase()) return word.toUpperCase();
  if (like[0] === like[0].toUpperCase()) return word[0].toUpperCase() + word.slice(1);
  return word;
}

/** One word in the singular, in the casing it came in: "Yards" → "Yard", "RBIs" → "RBI". */
function singular(word: string): string {
  const lower = word.toLowerCase();
  const exception = SINGULAR_EXCEPTIONS[lower];
  if (exception !== undefined) return inCaseOf(word, exception);
  // An abbreviation's plural: "TDs", "RBIs", "SBs".
  if (/^[A-Z0-9]+s$/.test(word)) return word.slice(0, -1);
  if (lower.length <= 2 || /(?:ss|us|is|'s)$/.test(lower)) return word;
  if (/(?:ss|sh|ch|x|z)es$/.test(lower)) return word.slice(0, -2);
  if (/[^aeiou]ies$/.test(lower)) return word.slice(0, -3) + (word === word.toUpperCase() ? 'Y' : 'y');
  if (lower.endsWith('s')) return word.slice(0, -1);
  return word;
}

const numberOf = (n: string) => (n.startsWith('.') ? `0${n}` : n);

/** The format, a step at a time, in order. */
const STEPS: [FormatRule, (line: string) => string][] = [
  ['moneyline', s => s.replace(MONEYLINE_RE, 'Moneyline')],
  ['yards', s => s.replace(YARDS_RE, phrase => {
    const stats = (phrase.match(/pass|rush|rec/gi) ?? []).map(t => STAT_NAMES[t.toLowerCase()]);
    return `${stats.join(' + ')} Yards`;
  })],
  ['strikeouts', s => s.replace(STRIKEOUTS_RE, 'Strikeouts').replace(KS_RE, 'Strikeouts')],
  ['totalBases', s => s.replace(TBS_RE, 'Total Bases').replace(TB_AFTER_LINE_RE, '$1Total Bases')],
  ['hrr', s => s.replace(HRR_RE, 'Hits + Runs + RBIs')],
  ['touchdown', s => TD_MARKETS.reduce((out, [re, name]) => out.replace(re, name), s)],
  ['spelled', s => SPELLED_OUT.reduce((out, [re, name]) => out.replace(re, name), s)],
  ['sentence', s => s.replace(PROP_SENTENCE_RE, (_: string, no: string | undefined, article: string | undefined) =>
    `${no ? 'No ' : ''}${article ? '1+ ' : ''}`)],
  // Stats joined up read with room around the join: "Points+Rebounds" → "Points + Rebounds".
  ['spacing', s => s.replace(/([A-Za-z])\s*\+\s*(?=[A-Za-z])/g, '$1 + ')],
  ['milestone', s => s.replace(MILESTONE_RE, (whole: string, before: string, n: string, offset: number, all: string) => {
    const at = parseInt(n, 10);
    // "1+" is already the form a one-and-up line takes.
    if (at <= 1 || MARGIN_BEFORE_RE.test(all.slice(0, offset + before.length))) return whole;
    return `${before}O${at - 0.5}`;
  })],
  ['onePlus', s => s.replace(SIDE_RE, (whole: string, before: string, side: string, n: string) =>
    OVER_WORDS.has(side.toLowerCase()) && parseFloat(numberOf(n)) === 0.5 ? `${before}1+` : whole)],
  ['side', s => s.replace(SIDE_RE, (_: string, before: string, side: string, n: string) =>
    `${before}${OVER_WORDS.has(side.toLowerCase()) ? 'O' : 'U'}${numberOf(n)}`)],
  ['onePlus', s => {
    const onePlus = ONE_PLUS_RE.exec(s);
    if (!onePlus) return s;
    const cut = onePlus.index + onePlus[0].length;
    return s.slice(0, cut) + s.slice(cut).replace(/[A-Za-z][A-Za-z']*/g, w => (STAT_PLURALS.has(w.toLowerCase()) ? singular(w) : w));
  }],
  ['spacing', s => s.replace(/\s+/g, ' ').trim()],
];

/** A line in the format, and which of its rules changed it. */
export function formatLineTraced(line: string): { line: string; rules: FormatRule[] } {
  const rules: FormatRule[] = [];
  let out = line;
  // Until it stops changing, so a second run changes nothing: a step can make
  // what an earlier one looks for ("Over 0.5 SOGs" → "1+ SOG" → "1+ Shot on Goal").
  for (let pass = 0; pass < 4; pass++) {
    const start = out;
    STEPS.forEach(([rule, step]) => {
      const next = step(out);
      if (next !== out && !rules.includes(rule)) rules.push(rule);
      out = next;
    });
    if (out === start) break;
  }
  return { line: out, rules };
}

export function formatLine(line: string): string {
  return formatLineTraced(line).line;
}
