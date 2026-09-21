import { Bet } from '@/types/bet';

/**
 * Suggestions for the free-text fields on the bet sheets, built from the bets
 * already logged. Everything here is derived from the user's own history —
 * nothing is looked up, shipped as a list, or fetched.
 */
export interface Suggestion {
  /** The value as it was most recently typed, so the casing stays theirs. */
  value: string;
  /** How many bets it appears on. */
  count: number;
  /** Epoch ms of the most recent bet it appears on. */
  lastUsed: number;
}

interface Entry {
  value: string | null | undefined;
  at: number;
}

/**
 * Counts values case-insensitively, keeping the spelling from the most recent
 * use — so "chiefs" typed today wins over "Chiefs" typed last season, and the
 * two never show up as two separate suggestions.
 */
function tally(entries: Entry[]): Suggestion[] {
  const byKey = new Map<string, Suggestion>();
  for (const { value, at } of entries) {
    const trimmed = (value ?? '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    const found = byKey.get(key);
    if (!found) {
      byKey.set(key, { value: trimmed, count: 1, lastUsed: at });
      continue;
    }
    found.count += 1;
    if (at > found.lastUsed) {
      found.lastUsed = at;
      found.value = trimmed;
    }
  }
  // Most-used first, and the more recent one breaks a tie.
  return Array.from(byKey.values()).sort((a, b) =>
    b.count !== a.count ? b.count - a.count : b.lastUsed - a.lastUsed
  );
}

function betTime(bet: Bet): number {
  const t = new Date(bet.date).getTime();
  return isNaN(t) ? 0 : t;
}

/** Teams and players, from single bets and from every parlay leg. */
export function teamSuggestions(bets: Bet[]): Suggestion[] {
  const entries: Entry[] = [];
  for (const bet of bets) {
    const at = betTime(bet);
    entries.push({ value: bet.team, at });
    entries.push({ value: bet.player, at });
    for (const leg of bet.parlayLegs ?? []) entries.push({ value: leg.team, at });
  }
  return tally(entries);
}

/** Lines — "ML", "-3.5", "Over 2.5 goals" — from bets and legs alike. */
export function betTypeSuggestions(bets: Bet[]): Suggestion[] {
  const entries: Entry[] = [];
  for (const bet of bets) {
    const at = betTime(bet);
    // 'Other' is the fallback the importer writes when a row had no bet type.
    // It is not something anyone means to pick, so it never gets suggested.
    if (bet.betType && bet.betType !== 'Other') entries.push({ value: bet.betType, at });
    for (const leg of bet.parlayLegs ?? []) entries.push({ value: leg.betType, at });
  }
  return tally(entries);
}

export function sportsbookSuggestions(bets: Bet[]): Suggestion[] {
  return tally(bets.map(bet => ({ value: bet.sportsbook, at: betTime(bet) })));
}

export function leagueSuggestions(bets: Bet[]): Suggestion[] {
  return tally(bets.map(bet => ({ value: bet.league, at: betTime(bet) })));
}

/**
 * Narrows a pool to what is worth offering for what has been typed so far.
 *
 * A prefix match ranks above a match in the middle, so typing "chi" puts
 * Chiefs ahead of Michigan without hiding Michigan. An exact match is dropped:
 * once the value is fully typed there is nothing left to suggest.
 */
export function filterSuggestions(pool: Suggestion[], query: string, limit = 6): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return pool.slice(0, limit).map(s => s.value);

  const startsWith: Suggestion[] = [];
  const contains: Suggestion[] = [];
  for (const s of pool) {
    const v = s.value.toLowerCase();
    if (v === q) continue;
    if (v.startsWith(q)) startsWith.push(s);
    else if (v.includes(q)) contains.push(s);
  }
  return [...startsWith, ...contains].slice(0, limit).map(s => s.value);
}

/**
 * The same, for the pickers: only values that are still switched on in
 * Settings, so a sportsbook or league that has since been turned off can't be
 * offered as a shortcut back in.
 */
export function filterEnabled(pool: Suggestion[], enabled: readonly string[], limit = 4): string[] {
  const allowed = new Set(enabled.map(e => e.toLowerCase()));
  const out: string[] = [];
  for (const s of pool) {
    if (!allowed.has(s.value.toLowerCase())) continue;
    out.push(s.value);
    if (out.length >= limit) break;
  }
  return out;
}
