/**
 * Tag Bets: find saved bets — by how many legs they have, their league, the
 * teams and players they're on, and whether they're one game — and add a note
 * to the ones picked: "The Conglomerate" on every 5- and 6-leg Chiefs or
 * Kansas same game parlay.
 *
 * A team is matched however it was written: "Chiefs" finds "Kansas City
 * Chiefs", "KC Chiefs", "Chiefs 1H" and, on a football bet, "Kansas City" and
 * "KC -3"; "Kansas" finds "Kansas Jayhawks" and "#12 Kansas" but not "Kansas
 * State" or "Kansas City". A parlay of player props names no team, so the
 * players who turn up in the parlays found are offered as more names to look
 * for.
 *
 * The notes are written as FieldChanges (utils/reformat.ts), so they're
 * applied and undone the same careful way: only where a note still reads
 * what it did.
 *
 * Pure — no React, no storage — so it's unit tested. (What it works out about
 * each bet is kept against the bet, which is never changed, only replaced.)
 */

import type { Bet } from '@/types/bet';
import type { FieldChange } from '@/utils/reformat';
import { findProTeam, standardTeamName, PRO_TEAMS, ProTeam } from '@/utils/teams';

/** What to look for, and the note to add. */
export interface TagSearch {
  /** The note: "The Conglomerate". */
  tag: string;
  /** Replace a bet's note with the tag, rather than put the tag in front of it. */
  replace: boolean;
  /** Numbers of legs; a single is 1, and MANY_LEGS means that many or more. None: any. */
  legs: number[];
  /** Leagues; none: any. */
  leagues: string[];
  /** Teams and players, any of which will do. None: any. */
  mentions: string[];
  /** Parlays on one game only: none naming more than two teams, and no singles. */
  sameGame: boolean;
}

export const EMPTY_SEARCH: TagSearch = { tag: '', replace: false, legs: [], leagues: [], mentions: [], sameGame: false };

/** A bet the search found. */
export interface TagMatch {
  bet: Bet;
  legs: number;
  /** Which of the names it's on. */
  matched: string[];
  /** Its note has the tag already, so it's left as it is. */
  alreadyTagged: boolean;
  /** Its note, tagged. */
  after: string;
}

/** The most legs told apart; this many or more are one choice. */
export const MANY_LEGS = 8;

/** The leg counts offered, as the app names them. */
export const LEG_CHOICES: { legs: number; label: string }[] = Array.from({ length: MANY_LEGS }, (_, i) => ({
  legs: i + 1,
  label: i === 0 ? 'Single' : i + 1 === MANY_LEGS ? `${MANY_LEGS}+` : String(i + 1),
}));

/** How many legs a bet has, the way the rest of the app counts them: a single is 1. */
export function legCount(bet: Bet): number {
  const n = bet.parlayLegs?.length ?? 0;
  return bet.isParlay && n > 1 ? n : 1;
}

/**
 * A bet's leagues: a parlay across leagues stores them as a list, "NFL,
 * NCAAF". One with no league goes by its sport, as the Bets tab has it.
 */
export function leaguesOf(bet: Bet): string[] {
  const listed = (bet.league ?? '').split(',').map(l => l.trim()).filter(Boolean);
  if (listed.length > 0) return listed;
  return bet.sport ? [bet.sport] : [];
}

/** Every league the bets are in, A to Z. */
export function availableLeagues(bets: readonly Bet[]): string[] {
  const seen = new Map<string, string>();
  bets.forEach(b => leaguesOf(b).forEach(l => { if (!seen.has(l.toLowerCase())) seen.set(l.toLowerCase(), l); }));
  return Array.from(seen.values()).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
}

/** Whether a search has anything to look for. */
export function hasCriteria(search: TagSearch): boolean {
  return search.legs.length > 0 || search.leagues.length > 0 || search.mentions.length > 0 || search.sameGame;
}

/** Names typed in a list: "Chiefs, Kansas, Mahomes". */
export function parseMentions(text: string): string[] {
  const seen = new Set<string>();
  return text.split(/[,\n;]+/).map(t => t.trim()).filter(t => {
    const key = t.toLowerCase();
    if (!t || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Words that make a name the start of a longer one: "Kansas State", "Kansas-State", "Kansas City". */
const LONGER_NAME_RE = /^[\s-]+(?:state|st\.?|city|tech|a&m|christian|southern|northern|eastern|western|central|baptist|wesleyan|international)\b/i;

/** Between a game's two sides: " @ ", " vs ", " at ". */
const GAME_RE = /\s+(?:@|vs\.?|v\.?|at)\s+/i;

/** A slash: between a game's sides, or two players'. */
const SLASH_RE = /\s*\/\s*/;

/** Two players on one leg: "Kelce + Rice". */
const PAIR_RE = /\s(?:\+|&|and)\s/i;

/** A part of a game a line can be on: "1H", "1st Half", "2Q", "F5". */
const PERIOD = "(?:1st|2nd|3rd|4th|first|second|third|fourth)\\s+(?:half|quarter|period)|[1-4][hqp]|f5|first\\s+5(?:\\s+innings)?";

/** A team's own line: its moneyline or spread, of the game or a part of it. */
const SIDE_LINE_RE = new RegExp(
  `^(?:(?:alt(?:ernate)?|${PERIOD})\\s+)*(?:(?:spread|point\\s+spread|run\\s+line|puck\\s+line|handicap)\\s+)?`
  + `(?:money\\s*line|ml|pk|pick'?em|[+-]\\d+(?:\\.\\d+)?)(?:\\s+(?:${PERIOD}))?$`, 'i');

/** An over/under and nothing more: a game's total, a team's — or a player's points. */
const TOTAL_LINE_RE = new RegExp(
  `^(?:(?:alt(?:ernate)?|team|game|${PERIOD})\\s+)*(?:total\\s+)?`
  + `(?:[ou]\\s?\\d+(?:\\.\\d+)?|(?:over|under)\\s*\\d+(?:\\.\\d+)?)(?:\\s+(?:total\\s+)?(?:points|runs|goals))?(?:\\s+(?:${PERIOD}))?$`, 'i');

/** Words typed in with a team's name that aren't it, as a whole word each. */
const inName = (words: string) => new RegExp(`(?:^|\\s)(?:${words})(?=\\s|$)`, 'gi');
/** A team's own line typed in with it: "KC -3", "Chiefs ML". */
const SIDE_IN_NAME_RE = inName("[+-]\\d+(?:\\.\\d+)?|money\\s*line|ml|pk|pick'?em|spread");
/** An over/under typed in with it: "Raiders/Chiefs O44.5". */
const TOTAL_IN_NAME_RE = inName('[ou]\\s?\\d+(?:\\.\\d+)?|(?:over|under)\\s*\\d+(?:\\.\\d+)?');
/** The rest: "Chiefs 1H", "Chiefs Team Total", "Alt". */
const OTHER_IN_NAME_RE = inName(`alt(?:ernate)?|team\\s+total|game\\s+total|total|${PERIOD}`);

/** A ranking in front: "#12 Kansas". */
const RANK_RE = /^#\s?\d{1,2}\s+/;

const TABLE_LEAGUES = new Set<string>(PRO_TEAMS.map(t => t.league));

/** The pro leagues a sport's bets are in, for a bet with no league of its own. */
const SPORT_LEAGUES: Record<string, string[]> = {
  football: ['NFL'], basketball: ['NBA', 'WNBA'], baseball: ['MLB'], hockey: ['NHL'],
};

const norm = (s: string) => s.toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim();

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The leagues of a bet the team table has: "nfl" is the NFL, and a football bet with no league is too. */
function knownLeagues(leagues: readonly string[]): string[] {
  const out = new Set<string>();
  leagues.forEach(l => {
    const upper = l.trim().toUpperCase();
    if (TABLE_LEAGUES.has(upper)) out.add(upper);
    else SPORT_LEAGUES[l.trim().toLowerCase()]?.forEach(x => out.add(x));
  });
  return Array.from(out);
}

/** Each city a pro team plays in, normalized, and the teams that do: "kansas city" → the Chiefs, the Royals. */
const CITY_TEAMS = new Map<string, ProTeam[]>();
PRO_TEAMS.forEach(t => t.cities.forEach(c => {
  const key = norm(c);
  CITY_TEAMS.set(key, [...(CITY_TEAMS.get(key) ?? []), t]);
}));

/** The one team in these leagues a city is, if only one: "Kansas City" in the NFL. */
function cityTeam(key: string, known: readonly string[]): ProTeam | null {
  if (known.length === 0 || !key) return null;
  const teams = (CITY_TEAMS.get(key) ?? []).filter(t => known.includes(t.league));
  return teams.length === 1 ? teams[0] : null;
}

/** A college's name as its school, to compare: "Kansas Jayhawks" and "Kansas" are "kansas", "Kansas St." is "kansas state". */
function schoolKey(name: string): string {
  return norm(standardTeamName(name, true)).replace(/ st$/, ' state');
}

/** One side of a pick: a team, a player, or one of a game's two teams. */
interface Side {
  /** Its name without a ranking, a period or a line, normalized: "#12 Kansas -3" → "kansas". */
  key: string;
  clean: string;
  pro: ProTeam | null;
  /** Its school's key, worked out when first needed. */
  school?: string;
}

function schoolOf(side: Side): string {
  if (side.school === undefined) side.school = schoolKey(side.clean);
  return side.school;
}

/** A pick — a leg, or a single bet itself — worked out once. */
interface Pick {
  team: string;
  /** Its team and line, to find a name in. */
  text: string;
  sides: Side[];
  /** A team's moneyline or spread — as its line, or typed in with its name: "KC -3". */
  sideLine: boolean;
  /** An over/under and nothing more — as its line, or typed in with its name. */
  totalLine: boolean;
  /** Two teams: at an "@", or at a slash on a team's or game's line. */
  game: boolean;
}

/** What a bet is, for finding it. */
interface Analysis {
  legs: number;
  leagues: string[];
  known: string[];
  picks: Pick[];
  /** Teams its picks name. */
  teams: number;
}

const analyses = new WeakMap<Bet, Analysis>();

/** A side's name, without a ranking, a period, or a line typed in with it. */
function sideOf(raw: string, known: readonly string[]): { side: Side; sideLine: boolean; totalLine: boolean } {
  const base = raw.replace(/\s*\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().replace(RANK_RE, '');
  const noSide = base.replace(SIDE_IN_NAME_RE, ' ');
  const noTotal = noSide.replace(TOTAL_IN_NAME_RE, ' ');
  const clean = noTotal.replace(OTHER_IN_NAME_RE, ' ').replace(/\s+/g, ' ').trim() || base;
  return {
    side: { key: norm(clean), clean, pro: findProTeam(clean, known.length > 0 ? known : undefined) },
    sideLine: noSide !== base,
    totalLine: noTotal !== noSide,
  };
}

function pickOf(team: string, betType: string, known: readonly string[]): Pick {
  const trimmed = team.trim();
  const line = betType.replace(/\s*\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  let names: string[] = [];
  let atGame = false;
  if (trimmed) {
    const game = trimmed.split(GAME_RE).map(s => s.trim());
    const slashed = trimmed.split(SLASH_RE).map(s => s.trim());
    if (game.length === 2 && game[0] && game[1]) { names = game; atGame = true; }
    else if (slashed.length === 2 && slashed[0] && slashed[1]) names = slashed;
    else names = [trimmed];
  }
  const sides = names.map(n => sideOf(n, known));
  const sideLine = SIDE_LINE_RE.test(line) || sides.some(s => s.sideLine);
  const totalLine = TOTAL_LINE_RE.test(line) || sides.some(s => s.totalLine);
  return {
    team: trimmed,
    text: `${team} ${betType}`,
    sides: sides.map(s => s.side),
    sideLine,
    totalLine,
    // Two players can be put at a slash too: it's a game only on a game's line.
    game: names.length === 2 && (atGame || sideLine || totalLine),
  };
}

/** A pick on a team or a game rather than a player — or a player's points. */
const onTeam = (p: Pick) => p.sideLine || p.totalLine || p.game;

/**
 * How many teams picks name: teams' moneylines and spreads, and the games
 * lines are on. A player names none — his team isn't known — and a name that
 * could be either counts as neither, so this only ever says too few: more
 * than two means more than one game.
 */
function countTeams(picks: readonly Pick[], known: readonly string[]): number {
  const seen = new Set<string>();
  picks.forEach(p => {
    p.sides.forEach(s => {
      // A city alone is a team on a moneyline or spread, or in a game; on an
      // over/under it could be a player: "Washington O30.5".
      const pro = s.pro ?? (p.sideLine || p.game ? cityTeam(s.key, known) : null);
      if (pro) seen.add(`${pro.league}:${pro.nickname}`);
      // A name alone on a moneyline or spread is a team's; a game's side is a
      // team — unless it's a pro league's, where a name the table doesn't know
      // is a city it can't tell apart ("LA").
      else if ((p.sides.length === 1 && p.sideLine) || (p.game && known.length === 0)) seen.add(`school:${schoolOf(s)}`);
    });
  });
  return seen.size;
}

function analyze(bet: Bet): Analysis {
  const cached = analyses.get(bet);
  if (cached) return cached;
  const leagues = leaguesOf(bet);
  const known = knownLeagues(leagues);
  const picks = bet.isParlay && bet.parlayLegs && bet.parlayLegs.length > 0
    ? bet.parlayLegs.map(l => pickOf(l.team ?? '', l.betType ?? '', known))
    : [pickOf([bet.team, bet.player].filter(Boolean).join(' '), bet.betType ?? '', known)];
  const analysis = { legs: legCount(bet), leagues, known, picks, teams: countTeams(picks, known) };
  analyses.set(bet, analysis);
  return analysis;
}

/** How many teams a bet's picks name: more than two, and it isn't one game. */
export function teamsNamed(bet: Bet): number {
  return analyze(bet).teams;
}

/** A name looked for, worked out once. */
interface Matcher {
  name: string;
  key: string;
  school: string;
  re: RegExp;
  /** The pro team it is, by the leagues of the bet it's looked for in. */
  teams: Map<string, ProTeam | null>;
}

function matcherOf(name: string): Matcher {
  const trimmed = name.trim();
  return {
    name: trimmed,
    key: norm(trimmed),
    school: trimmed ? schoolKey(trimmed) : '',
    re: new RegExp(`(^|[^A-Za-z0-9])${escapeRe(trimmed)}(?![A-Za-z0-9])`, 'gi'),
    teams: new Map(),
  };
}

function wantedTeam(m: Matcher, known: readonly string[]): ProTeam | null {
  const k = known.join('|');
  if (!m.teams.has(k)) {
    m.teams.set(k, findProTeam(m.name, known.length > 0 ? known : undefined) ?? findProTeam(m.name) ?? cityTeam(m.key, known));
  }
  return m.teams.get(k) ?? null;
}

/** Whether a pick is on a name: the same team however it's written, or the name as words. */
function isOn(pick: Pick, m: Matcher, known: readonly string[]): boolean {
  if (!m.name) return false;
  const wanted = wantedTeam(m, known);
  if (wanted) {
    // The same pro team, however it was written.
    if (pick.sides.some(s => s.pro === wanted)) return true;
    // Its city alone, on a team's line: "Kansas City -3", "KC ML".
    if (onTeam(pick) && (known.length === 0 || known.includes(wanted.league))
      && pick.sides.some(s => CITY_TEAMS.get(s.key)?.includes(wanted))) return true;
  }
  // The same college, by its school: "Kansas Jayhawks" and "#12 Kansas" are Kansas.
  if (m.school && pick.sides.some(s => s.key.startsWith(m.school.split(' ')[0]) && schoolOf(s) === m.school)) return true;
  // The name as words — but not the start of a longer one: "Kansas" isn't "Kansas State".
  m.re.lastIndex = 0;
  let hit: RegExpExecArray | null;
  while ((hit = m.re.exec(pick.text)) !== null) {
    if (!LONGER_NAME_RE.test(pick.text.slice(hit.index + hit[0].length))) return true;
  }
  return false;
}

/** Whether a note has the tag in it already. */
function hasTag(note: string, tag: string): boolean {
  const t = tag.trim().toLowerCase();
  return t !== '' && note.toLowerCase().includes(t);
}

/**
 * The note with the tag: in front of what's there, or instead of it. A note
 * with the tag in it already is left as it is — even when replacing, so what
 * was kept beside it before isn't lost now.
 */
export function taggedNote(note: string | null, tag: string, replace: boolean): string {
  const current = (note ?? '').trim();
  const t = tag.trim();
  if (hasTag(current, t)) return current;
  if (replace || !current) return t;
  return `${t} · ${current}`;
}

const timeOf = (bet: Bet) => {
  const t = new Date(bet.date).getTime();
  return Number.isFinite(t) ? t : 0;
};

/** Every bet the search finds, newest first. */
export function findTagMatches(bets: readonly Bet[], search: TagSearch): TagMatch[] {
  const tag = search.tag.trim();
  const leagueSet = new Set(search.leagues.map(l => l.toLowerCase()));
  const matchers = search.mentions.map(matcherOf).filter(m => m.name);
  const out: TagMatch[] = [];
  bets.forEach(bet => {
    const a = analyze(bet);
    if (search.legs.length > 0 && !search.legs.includes(Math.min(a.legs, MANY_LEGS))) return;
    if (leagueSet.size > 0 && !a.leagues.some(l => leagueSet.has(l.toLowerCase()))) return;
    if (search.sameGame && (a.legs < 2 || a.teams > 2)) return;
    const matched = matchers.filter(m => a.picks.some(p => isOn(p, m, a.known))).map(m => m.name);
    if (matchers.length > 0 && matched.length === 0) return;
    const note = bet.note ?? '';
    out.push({
      bet,
      legs: a.legs,
      matched,
      alreadyTagged: hasTag(note, tag),
      after: tag ? taggedNote(note, tag, search.replace) : note,
    });
  });
  return out.sort((x, y) => timeOf(y.bet) - timeOf(x.bet));
}

/**
 * More names worth looking for: the players who turn up in the parlays found
 * — the Chiefs' parlays name Mahomes and Kelce — most often first. Teams and
 * games aren't offered: another team's name would find its own parlays.
 */
export function suggestMentions(matches: readonly TagMatch[], mentions: readonly string[], limit = 12): { name: string; count: number }[] {
  const matchers = mentions.map(matcherOf).filter(m => m.name);
  if (matchers.length === 0) return [];
  const taken = new Set(matchers.map(m => m.name.toLowerCase()));
  const counts = new Map<string, { name: string; count: number }>();
  matches.forEach(({ bet }) => {
    const a = analyze(bet);
    if (a.legs < 2) return;
    const seen = new Set<string>();
    a.picks.forEach(p => {
      const name = p.team;
      const key = name.toLowerCase();
      if (!name || taken.has(key) || seen.has(key)) return;
      // A player: one name, not a pair, not on a team's moneyline or spread.
      if (p.sides.length !== 1 || PAIR_RE.test(name) || p.sideLine || p.game) return;
      const side = p.sides[0];
      // And not a team: a pro's, by name or city, or a college's with its mascot on.
      if (side.pro || findProTeam(side.clean) || CITY_TEAMS.has(side.key)) return;
      if (schoolOf(side) !== side.key.replace(/ st$/, ' state')) return;
      if (matchers.some(m => isOn(p, m, a.known))) return;
      seen.add(key);
      const entry = counts.get(key) ?? { name, count: 0 };
      entry.count++;
      counts.set(key, entry);
    });
  });
  return Array.from(counts.values())
    .filter(e => e.count >= 2)
    .sort((x, y) => y.count - x.count || x.name.localeCompare(y.name))
    .slice(0, limit);
}

/** The notes to write for the bets picked: each a change from its note to the tagged one. */
export function tagChanges(matches: readonly TagMatch[], picked: ReadonlySet<string>): FieldChange[] {
  return matches
    .filter(m => picked.has(m.bet.id) && !m.alreadyTagged && m.after !== (m.bet.note ?? ''))
    .map(m => ({ betId: m.bet.id, legId: null, field: 'note' as const, before: m.bet.note ?? '', after: m.after, rule: 'tag' as const }));
}
