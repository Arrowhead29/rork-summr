/**
 * Reformat Old Bets: every saved bet's lines, teams and boost notes put in
 * the format a scanned bet gets — "Moneyline", "O213.5 Passing Yards", "1+
 * Hit + Run + RBI", "Blue Jays", "Ohio State", "30% Boost" — as changes for
 * the user to say yes or no to before any is made.
 *
 * Changes are filed by the rule that makes them ("ML → Moneyline", "Over →
 * O"), so a history of thousands of bets is a dozen or so questions, each
 * listing every change it would make. Applying one only touches a field that
 * still reads what it did when it was proposed, and reverting one only
 * touches a field that still reads what it was changed to — so neither can
 * undo an edit made in between.
 *
 * Pure — no React, no storage — so it's unit tested.
 */

import type { Bet, ParlayLeg } from '@/types/bet';
import { formatLineTraced, FormatRule } from '@/utils/betFormat';
import { findProTeam, standardTeamNameTraced } from '@/utils/teams';
import { withoutTotalName } from '@/utils/slipParser';

/** The rules, and 'tag': a note added by Tag Bets (utils/tagging.ts), which undoes the same way. */
export type ReformatRule = FormatRule | 'total' | 'proTeam' | 'college' | 'boostNote' | 'tag';

/** One field of one bet — or of one of its parlay's legs — put in the format. */
export interface FieldChange {
  betId: string;
  /** The leg whose field it is, or null for the bet's own. */
  legId: string | null;
  field: 'betType' | 'team' | 'note';
  before: string;
  after: string;
  rule: ReformatRule;
}

/** The same text change, wherever it's made: "ML" → "Moneyline" on 812 bets. */
export interface ChangePair {
  key: string;
  field: FieldChange['field'];
  before: string;
  after: string;
  /** Bets it's on. */
  bets: number;
  changes: FieldChange[];
}

/** Every change one rule makes: one question for the user. */
export interface ChangeGroup {
  rule: ReformatRule;
  title: string;
  example: string;
  /** Bets it touches. */
  bets: number;
  /** Most bets first. */
  pairs: ChangePair[];
  changes: FieldChange[];
}

/** How each rule is put to the user: what it does, and an example of it. */
export const RULES: Record<ReformatRule, { title: string; example: string }> = {
  moneyline: { title: 'Moneyline written out', example: 'ML → Moneyline' },
  touchdown: { title: 'Touchdowns written out', example: 'Anytime TD Scorer → 1+ Touchdown' },
  strikeouts: { title: 'Strikeouts written out', example: 'Ks → Strikeouts' },
  totalBases: { title: 'Total bases written out', example: 'O1.5 TBs → O1.5 Total Bases' },
  hrr: { title: 'Hits + Runs + RBIs written out', example: 'H+R+RBIs → Hits + Runs + RBIs' },
  yards: { title: 'Yardage spelled out', example: 'Pass Yds → Passing Yards' },
  spelled: { title: 'Short forms spelled out', example: 'Pts, Reb, Ast, SOG → Points, Rebounds, Assists, Shots on Goal' },
  sentence: { title: 'Props worded as sentences', example: 'To Hit A Home Run → 1+ Home Run' },
  total: { title: 'Totals without the total’s name', example: 'Over 20.5 Total Points → O20.5' },
  milestone: { title: 'Milestones as the over they are', example: '30+ Rushing Yards → O29.5 Rushing Yards' },
  onePlus: { title: 'Over 0.5 as 1+, in the singular', example: 'Over 0.5 Receptions → 1+ Reception' },
  side: { title: 'Over and Under as O and U', example: 'Over 47.5 → O47.5' },
  spacing: { title: 'Spacing tidied', example: 'Points+Rebounds → Points + Rebounds' },
  proTeam: { title: 'Teams by nickname', example: 'Kansas City Chiefs → Chiefs' },
  college: { title: 'Colleges by school', example: 'Ohio State Buckeyes → Ohio State' },
  boostNote: { title: 'Boost notes shortened', example: '30% Profit Boost → 30% Boost' },
  tag: { title: 'Note added', example: 'The Conglomerate' },
};

/**
 * Which rule a line change is filed under when several made it: the one worth
 * naming. "Over 5.5 Ks" → "O5.5 Strikeouts" is a strikeouts change that also
 * moves the O, and its question shows the whole of it.
 */
const PRIORITY: ReformatRule[] = [
  'moneyline', 'touchdown', 'strikeouts', 'totalBases', 'hrr', 'yards', 'spelled', 'sentence', 'total',
  'milestone', 'onePlus', 'side', 'spacing',
];

/** The order questions come in: the lines first, then teams, then notes. */
const ORDER: ReformatRule[] = [...PRIORITY, 'proTeam', 'college', 'boostNote'];

/** A bet on the team itself, by its line: its moneyline, its spread, its total. */
const TEAM_LINE_RE = /^(?:moneyline|ml|money line|pk|pick'?em|spread|run line|puck line|over\/under|total|team total|game total|[+-]\d+(?:\.\d+)?|[ou]\d+(?:\.\d+)?|(?:over|under)\s*\d+(?:\.\d+)?)$/i;

/** Between a game's two sides, however they were typed: " @ ", " vs ", "/". */
const GAME_SEPARATOR_RE = /(\s+@\s+|\s+vs\.?\s+|\s+v\.?\s+|\s*\/\s*)/i;

/** A boost as the notes used to put it: "30% Profit Boost", "33% Odds Boost". */
const BOOST_NOTE_RE = /\b(\d{1,3})%\s+(?:profit|odds)\s+boost\b/gi;

/** The key a change is known by, to remember it was skipped. */
export function changeKey(c: FieldChange): string {
  return JSON.stringify([c.betId, c.legId ?? '', c.field, c.before, c.after]);
}

function pairKeyOf(c: { field: string; before: string; after: string }): string {
  return JSON.stringify([c.field, c.before, c.after]);
}

/** A team, with a game's sides each put right on their own. */
function standardTeam(team: string, teamBet: boolean, leagues: readonly string[]): { name: string; rule: 'proTeam' | 'college' | null } {
  const parts = team.split(GAME_SEPARATOR_RE);
  const isGame = parts.length === 3 && parts[0].trim() !== '' && parts[2].trim() !== '';
  if (!isGame) return standardTeamNameTraced(team, teamBet, leagues);
  const away = standardTeamNameTraced(parts[0], true, leagues);
  const home = standardTeamNameTraced(parts[2], true, leagues);
  return {
    name: `${away.name}${parts[1]}${home.name}`,
    rule: away.rule === 'proTeam' || home.rule === 'proTeam' ? 'proTeam' : away.rule ?? home.rule,
  };
}

/** A pick on a team or a game, rather than a player. */
function isTeamOrGame(team: string, leagues: readonly string[]): boolean {
  const parts = team.split(GAME_SEPARATOR_RE);
  if (parts.length === 3 && parts[0].trim() !== '' && parts[2].trim() !== '') return true;
  return findProTeam(team, leagues) !== null || findProTeam(team) !== null
    || standardTeamNameTraced(team, true, leagues).rule === 'college';
}

/**
 * The changes one pick — a bet's own, or a leg's — needs to be in the format:
 * its line, then its team.
 */
function pickChanges(betId: string, legId: string | null, team: string, betType: string, leagues: readonly string[]): FieldChange[] {
  const out: FieldChange[] = [];
  const tidied = team && betType ? withoutTotalName(team, betType, isTeamOrGame(team, leagues)) : betType;
  const traced = formatLineTraced(tidied);
  const lineRules: ReformatRule[] = tidied !== betType ? ['total', ...traced.rules] : traced.rules;
  if (betType && traced.line !== betType && traced.line !== '') {
    const rule = PRIORITY.find(r => lineRules.includes(r)) ?? 'spacing';
    out.push({ betId, legId, field: 'betType', before: betType, after: traced.line, rule });
  }
  if (team) {
    const std = standardTeam(team, TEAM_LINE_RE.test(traced.line.trim()), leagues);
    if (std.rule && std.name !== team && std.name.trim() !== '') {
      out.push({ betId, legId, field: 'team', before: team, after: std.name, rule: std.rule });
    }
  }
  return out;
}

/** Every change the saved bets need to be in the format. */
export function proposeChanges(bets: readonly Bet[]): FieldChange[] {
  const out: FieldChange[] = [];
  bets.forEach(bet => {
    const leagues = bet.league ? bet.league.split(',').map(l => l.trim()).filter(Boolean) : [];
    // A parlay's legs are its picks. Its own team and line are the first
    // leg's, copied, and put right the same way.
    bet.parlayLegs?.forEach(leg => out.push(...pickChanges(bet.id, leg.id, leg.team, leg.betType, leagues)));
    out.push(...pickChanges(bet.id, null, bet.team ?? '', bet.betType, leagues));
    if (bet.note) {
      const note = bet.note.replace(BOOST_NOTE_RE, '$1% Boost');
      if (note !== bet.note) out.push({ betId: bet.id, legId: null, field: 'note', before: bet.note, after: note, rule: 'boostNote' });
    }
  });
  return out;
}

/** The changes, as a question per rule, in the order they're asked. */
export function groupChanges(changes: readonly FieldChange[]): ChangeGroup[] {
  const byRule = new Map<ReformatRule, FieldChange[]>();
  changes.forEach(c => byRule.set(c.rule, [...(byRule.get(c.rule) ?? []), c]));
  return ORDER.filter(rule => byRule.has(rule)).map(rule => {
    const ruleChanges = byRule.get(rule)!;
    const pairs = new Map<string, ChangePair>();
    const betsOf = new Map<string, Set<string>>();
    ruleChanges.forEach(c => {
      const key = pairKeyOf(c);
      const pair = pairs.get(key) ?? { key, field: c.field, before: c.before, after: c.after, bets: 0, changes: [] };
      pair.changes.push(c);
      pairs.set(key, pair);
      betsOf.set(key, (betsOf.get(key) ?? new Set()).add(c.betId));
    });
    pairs.forEach(p => { p.bets = betsOf.get(p.key)!.size; });
    return {
      rule,
      ...RULES[rule],
      bets: new Set(ruleChanges.map(c => c.betId)).size,
      pairs: Array.from(pairs.values()).sort((a, b) => b.bets - a.bets || a.before.localeCompare(b.before)),
      changes: ruleChanges,
    };
  });
}

/** How many bets these changes are on. */
export function betsIn(changes: readonly FieldChange[]): number {
  return new Set(changes.map(c => c.betId)).size;
}

function withField(bet: Bet, c: FieldChange, from: string, to: string): Bet | null {
  if (c.legId === null) {
    const current = c.field === 'betType' ? bet.betType : c.field === 'team' ? bet.team ?? '' : bet.note ?? '';
    if (current !== from) return null;
    // A team or note put back to nothing is none, as a bet without one has it.
    return { ...bet, [c.field]: c.field !== 'betType' && to === '' ? null : to };
  }
  const legs = bet.parlayLegs;
  const at = legs ? legs.findIndex(l => l.id === c.legId) : -1;
  if (!legs || at < 0 || c.field === 'note') return null;
  const leg = legs[at];
  if (leg[c.field] !== from) return null;
  const changed: ParlayLeg = { ...leg, [c.field]: to };
  return { ...bet, parlayLegs: [...legs.slice(0, at), changed, ...legs.slice(at + 1)] };
}

function edit(bets: readonly Bet[], changes: readonly FieldChange[], backwards: boolean): { bets: Bet[]; done: FieldChange[] } {
  const byBet = new Map<string, FieldChange[]>();
  changes.forEach(c => byBet.set(c.betId, [...(byBet.get(c.betId) ?? []), c]));
  const done: FieldChange[] = [];
  const out = bets.map(bet => {
    const mine = byBet.get(bet.id);
    if (!mine) return bet;
    let next = bet;
    (backwards ? [...mine].reverse() : mine).forEach(c => {
      const changed = backwards ? withField(next, c, c.after, c.before) : withField(next, c, c.before, c.after);
      if (!changed) return;
      next = changed;
      done.push(c);
    });
    return next;
  });
  return { bets: out, done };
}

/**
 * The bets with the changes made — each only where its field still reads
 * what it did when it was proposed. `applied` is what was actually changed.
 */
export function applyChanges(bets: readonly Bet[], changes: readonly FieldChange[]): { bets: Bet[]; applied: FieldChange[] } {
  const { bets: out, done } = edit(bets, changes, false);
  return { bets: out, applied: done };
}

/**
 * The bets with changes taken back — each only where its field still reads
 * what it was changed to, so an edit made since stays.
 */
export function revertChanges(bets: readonly Bet[], changes: readonly FieldChange[]): { bets: Bet[]; reverted: FieldChange[] } {
  const { bets: out, done } = edit(bets, changes, true);
  return { bets: out, reverted: done };
}
