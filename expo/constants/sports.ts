export const SPORTS = [
  'Football',
  'Basketball',
  'Baseball',
  'Hockey',
  'Soccer',
  'Tennis',
  'Golf',
  'MMA',
  'Boxing',
  'Softball',
  'Cricket',
  'Rugby',
  'Other',
] as const;

export const BET_TYPES = [
  'Moneyline',
  'Spread',
  'Over/Under',
  'Prop',
  'Futures',
  'Parlay',
  'Teaser',
  'Live Bet',
  'Other',
] as const;

export const LEAGUES = [
  'NFL',
  'NBA',
  'MLB',
  'NHL',
  'NCAAF',
  'NCAAM',
  'NCAAW',
  'NCAAB',
  'NCAAH',
  'MLS',
  'Premier League',
  'La Liga',
  'Serie A',
  'Bundesliga',
  'Ligue 1',
  'Champions League',
  'World Cup',
  'UFC',
  'PGA Tour',
  'LIV',
  'TGL',
  'ATP',
  'WTA',
  'WNBA',
  'CFL',
  'UFL',
  'WBC',
  'NCAA Softball',
  'Olympic Basketball',
  'Olympic Hockey',
  'Other',
] as const;

export const LEAGUE_TO_SPORT: Record<string, string> = {
  'NFL': 'Football',
  'NCAAF': 'Football',
  'CFL': 'Football',
  'UFL': 'Football',
  'NBA': 'Basketball',
  'NCAAM': 'Basketball',
  'NCAAW': 'Basketball',
  'WNBA': 'Basketball',
  'Olympic Basketball': 'Basketball',
  'MLB': 'Baseball',
  'NCAAB': 'Baseball',
  'WBC': 'Baseball',
  'NHL': 'Hockey',
  'NCAAH': 'Hockey',
  'Olympic Hockey': 'Hockey',
  'MLS': 'Soccer',
  'Premier League': 'Soccer',
  'La Liga': 'Soccer',
  'Serie A': 'Soccer',
  'Bundesliga': 'Soccer',
  'Ligue 1': 'Soccer',
  'Champions League': 'Soccer',
  'World Cup': 'Soccer',
  'UFC': 'MMA',
  'PGA Tour': 'Golf',
  'LIV': 'Golf',
  'TGL': 'Golf',
  'ATP': 'Tennis',
  'WTA': 'Tennis',
  'NCAA Softball': 'Softball',
  'Other': 'Other',
};

/**
 * A league the user typed in, and the sport it belongs to. A custom *sport* has
 * no record of its own: it exists exactly as long as at least one custom league
 * names it, which is what keeps "every sport has a league in it" true by
 * construction rather than by validation.
 */
export interface CustomLeague {
  name: string;
  sport: string;
}

/**
 * The sports the app actually knows about: those with at least one built-in
 * league, alphabetical. SPORTS also names a few (Boxing, Cricket, Rugby) that
 * ship with no leagues at all, and offering an empty sport would break the same
 * rule custom sports are held to.
 */
export const BUILT_IN_SPORTS: string[] = (() => {
  const withLeagues = new Set<string>();
  (LEAGUES as readonly string[]).forEach(l => {
    if (l === 'Other') return;
    const sport = LEAGUE_TO_SPORT[l];
    if (sport && sport !== 'Other') withLeagues.add(sport);
  });
  return Array.from(withLeagues).sort((a, b) => a.localeCompare(b));
})();

/** The built-in leagues filed under a sport. */
export function builtInLeaguesForSport(sport: string): string[] {
  return (LEAGUES as readonly string[]).filter(l => l !== 'Other' && LEAGUE_TO_SPORT[l] === sport);
}

/**
 * Accepts either shape this setting has had: the original list of plain league
 * names, where a custom league stood in as its own sport, or the current
 * {name, sport} records. Anything unrecognisable is dropped rather than trusted.
 */
export function normalizeCustomLeagues(raw: unknown): CustomLeague[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomLeague[] = [];
  raw.forEach(entry => {
    if (typeof entry === 'string') {
      const name = entry.trim();
      if (name) out.push({ name, sport: name });
      return;
    }
    if (entry && typeof entry === 'object') {
      const e = entry as Record<string, unknown>;
      const name = typeof e.name === 'string' ? e.name.trim() : '';
      if (!name) return;
      const sport = typeof e.sport === 'string' && e.sport.trim() ? e.sport.trim() : name;
      out.push({ name, sport });
    }
  });
  return out;
}

/** Sports that exist only because a custom league names them. */
export function customSportsOf(custom: readonly CustomLeague[]): string[] {
  const builtIn = new Set(BUILT_IN_SPORTS.map(s => s.toLowerCase()));
  const seen = new Map<string, string>();
  custom.forEach(c => {
    const key = c.sport.toLowerCase();
    if (!builtIn.has(key) && !seen.has(key)) seen.set(key, c.sport);
  });
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}

/** Every sport a league can be filed under, built-in plus the user's own, alphabetical. */
export function allSportOptions(custom: readonly CustomLeague[]): string[] {
  return [...BUILT_IN_SPORTS, ...customSportsOf(custom)].sort((a, b) => a.localeCompare(b));
}

/**
 * The league options every picker shows: the built-ins the user has switched on
 * plus any they typed in themselves, flat and alphabetical. There is no generic
 * "Other" entry — a league the list doesn't cover is added by name in Settings.
 */
export function buildLeagueOptions(enabled: readonly string[], custom: readonly CustomLeague[]): string[] {
  const builtIn = LEAGUES.filter(l => l !== 'Other' && enabled.includes(l)) as string[];
  const typed = custom
    .map(c => c.name.trim())
    .filter(name => name.length > 0 && enabled.includes(name));
  return Array.from(new Set([...builtIn, ...typed])).sort((a, b) => a.localeCompare(b));
}

/**
 * The sport a league belongs to. Built-ins come from the static map; a custom
 * league carries its own assignment, and falls back to its own name only if that
 * assignment somehow went missing.
 */
export function sportForLeague(league: string, custom: readonly CustomLeague[] = []): string {
  const match = custom.find(c => c.name === league);
  if (match) return match.sport || league;
  return LEAGUE_TO_SPORT[league] ?? league;
}

/**
 * The built-in league matching this name, ignoring case. "Other" is excluded on
 * purpose: it is no longer offered anywhere, so matching it would switch on a
 * league that never appears in a picker.
 */
export function findBuiltInLeague(name: string): string | undefined {
  const needle = name.trim().toLowerCase();
  return (LEAGUES as readonly string[]).find(l => l !== 'Other' && l.toLowerCase() === needle);
}

/** The built-in sport matching this name, ignoring case, so casing stays canonical. */
export function findBuiltInSport(name: string): string | undefined {
  const needle = name.trim().toLowerCase();
  return BUILT_IN_SPORTS.find(s => s.toLowerCase() === needle);
}

export const SPORTSBOOKS = [
  'Bally Bet',
  'Betr',
  'bet365',
  'BetMGM',
  'BetOnline',
  'BetRivers',
  'Boom Fantasy',
  'Bovada',
  'Caesars',
  'Circa',
  'DraftKings',
  'DraftKings P6',
  'FanDuel',
  'Fanatics',
  'Fliff',
  'Hard Rock Bet',
  'PrizePicks',
  'Sleeper',
  'theScore Bet',
  'Underdog',
  'WynnBet',
  'Other',
] as const;

export const SPORT_EMOJIS: Record<string, string> = {
  Football: '🏈',
  Basketball: '🏀',
  Baseball: '⚾',
  Hockey: '🏒',
  Soccer: '⚽',
  Tennis: '🎾',
  Golf: '⛳',
  MMA: '🥊',
  Boxing: '🥊',
  Softball: '🥎',
  Cricket: '🏏',
  Rugby: '🏉',
  Other: '🎯',
};

/**
 * The sportsbook options every picker shows: the built-ins the user has switched
 * on plus their own, alphabetical. As with leagues there is no generic "Other".
 */
export function buildSportsbookOptions(enabled: readonly string[], custom: readonly string[]): string[] {
  const builtIn = SPORTSBOOKS.filter(s => s !== 'Other' && enabled.includes(s)) as string[];
  const typed = custom
    .map(c => c.trim())
    .filter(name => name.length > 0 && enabled.includes(name));
  return Array.from(new Set([...builtIn, ...typed])).sort((a, b) => a.localeCompare(b));
}

/** The built-in sportsbook matching this name, ignoring case. */
export function findBuiltInSportsbook(name: string): string | undefined {
  const needle = name.trim().toLowerCase();
  return (SPORTSBOOKS as readonly string[]).find(s => s !== 'Other' && s.toLowerCase() === needle);
}
