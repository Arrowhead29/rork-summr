/**
 * The way a line reads when it's scanned off a slip. Only scanned bets get it:
 * what the user types or edits is kept exactly as they wrote it.
 *
 * - yardage spelled out: "Rush Yds" → "Rushing Yards", "pass yards" →
 *   "Passing Yards", "Rec Yds" → "Receiving Yards", "Rush + Rec Yds" →
 *   "Rushing + Receiving Yards", "Total Rushing Yards" → "Rushing Yards"
 * - "Strikeouts" as "Ks", and "Hits, Runs and RBIs" as "H+R+RBIs"
 * - touchdown scorers short: "Anytime Touchdown Scorer" → "TD", "First
 *   Touchdown Scorer" → "1st TD", "Last Touchdown Scorer" → "Last TD"
 * - a milestone as the over it is: "30+ Rushing Yards" → "O29.5 Rushing Yards"
 * - over and under as O and U, hard against the number: "Over 47.5" →
 *   "O47.5", "Under 250.5 Passing Yards" → "U250.5 Passing Yards". Pick'em's
 *   More/Less and Higher/Lower are the same thing, so they read the same way.
 * - over 0.5 as "1+", with the stat in the singular: "Over 0.5 Passing Yards"
 *   → "1+ Passing Yard", "1+ Receptions" → "1+ Reception"
 *
 * Running it twice changes nothing.
 */

const STAT = String.raw`(?:pass(?:ing)?|rush(?:ing)?|rec(?:eiving|v)?)\.?`;

/** A yardage stat, or several joined up: "Pass Yds", "Rush + Rec Yards". */
const YARDS_RE = new RegExp(
  String.raw`\b(?:total\s+)?${STAT}(?:\s*(?:\+|&|\/|and)\s*${STAT})*\s*(?:yards?|yds?)(?![a-z])\.?`,
  'gi',
);

const STAT_NAMES: Record<string, string> = { pass: 'Passing', rush: 'Rushing', rec: 'Receiving' };

/** "Strikeouts", "Pitcher Strikeouts", "Strike Outs". */
const STRIKEOUTS_RE = /\b(?:pitcher\s+)?strike\s?outs?\b/gi;

/** "Hits, Runs and RBIs", "Hits + Runs + RBIs", "Total Hits, Runs & RBIs". */
const HRR_RE = /\b(?:total\s+)?hits?[\s,+&]*(?:and\s+)?runs?[\s,+&]*(?:and\s+)?rbis?\b/gi;

const TOUCHDOWN = String.raw`(?:touchdown|td)(?:\s+scorers?)?\b`;

/** Touchdown scorer markets, however a book words them. */
const TD_MARKETS: [RegExp, string][] = [
  [new RegExp(String.raw`\b(?:any\s?time|anytime)\s+${TOUCHDOWN}`, 'gi'), 'TD'],
  [/\bto\s+score\s+an?\s+(?:touchdown|td)\b/gi, 'TD'],
  [/\b(?:attd|atd)\b/gi, 'TD'],
  [new RegExp(String.raw`\b(?:first|1st)\s+${TOUCHDOWN}`, 'gi'), '1st TD'],
  [/\bftd\b/gi, '1st TD'],
  [new RegExp(String.raw`\blast\s+${TOUCHDOWN}`, 'gi'), 'Last TD'],
];

/** "30+", standing on its own. */
const MILESTONE_RE = /(^|[^\w.+-])(\d+)\+(?=\s|$)/g;

/** A side and its number: "Over 47.5", "under 5.5", "o 60.5", "More .5". */
const SIDE_RE = /(^|[^\w/])(over|under|o|u|more|less|higher|lower)\s*(\d*\.\d+|\d+)/gi;

const OVER_WORDS = new Set(['over', 'o', 'more', 'higher']);

/** "1+" standing on its own; what follows it is the stat. */
const ONE_PLUS_RE = /(^|[^\w.+-])1\+(?=\s|$)/;

/** Plurals the regular rules below would get wrong, and words that only look plural. */
const SINGULAR_EXCEPTIONS: Record<string, string> = {
  birdies: 'birdie',
  ks: 'k',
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

/** One word in the singular, in the casing it came in: "Yards" → "Yard", "TDs" → "TD". */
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

export function formatLine(line: string): string {
  let out = line.replace(YARDS_RE, phrase => {
    const stats = (phrase.match(/pass|rush|rec/gi) ?? []).map(s => STAT_NAMES[s.toLowerCase()]);
    return `${stats.join(' + ')} Yards`;
  });
  out = out.replace(STRIKEOUTS_RE, 'Ks').replace(HRR_RE, 'H+R+RBIs');
  TD_MARKETS.forEach(([re, name]) => { out = out.replace(re, name); });
  out = out
    .replace(MILESTONE_RE, (whole: string, before: string, n: string) => {
      const at = parseInt(n, 10);
      // "1+" is already the form a one-and-up line takes.
      return at > 1 ? `${before}O${at - 0.5}` : whole;
    })
    .replace(SIDE_RE, (_: string, before: string, side: string, n: string) => {
      const over = OVER_WORDS.has(side.toLowerCase());
      const number = n.startsWith('.') ? `0${n}` : n;
      if (over && parseFloat(number) === 0.5) return `${before}1+`;
      return `${before}${over ? 'O' : 'U'}${number}`;
    });

  const onePlus = ONE_PLUS_RE.exec(out);
  if (onePlus) {
    const cut = onePlus.index + onePlus[0].length;
    out = out.slice(0, cut) + out.slice(cut).replace(/[A-Za-z][A-Za-z']*/g, singular);
  }
  return out.replace(/\s+/g, ' ').trim();
}
