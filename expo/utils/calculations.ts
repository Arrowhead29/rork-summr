import { Bet, TrackingMode } from '@/types/bet';
import { boostPercent } from '@/utils/notes';

export function calculateToWin(odds: string, stake: number): number {
  const numOdds = parseInt(odds, 10);
  // parseInt('0') is 0, not NaN, so zero needs rejecting on its own: the
  // negative branch would divide by it and persist Infinity onto the bet, which
  // then poisons all-time profit and ROI permanently.
  if (isNaN(numOdds) || numOdds === 0) return 0;

  if (numOdds > 0) {
    return (stake * numOdds) / 100;
  } else {
    return (stake * 100) / Math.abs(numOdds);
  }
}

/**
 * The part of a stake that is the user's own money. A free or bonus portion is
 * not at risk, so it never counts as staked and is never lost — which is what
 * every profit, ROI and exposure figure in the app is really asking about.
 * Falls back to the old boolean for bets saved before stakes could be mixed.
 */
export function realStake(bet: Partial<Bet>): number {
  const amount = bet.amount ?? 0;
  const free = typeof bet.freeBetAmount === 'number'
    ? bet.freeBetAmount
    : (bet.isFreeBet ? amount : 0);
  return Math.max(0, amount - Math.max(0, Math.min(free, amount)));
}

/** The free part of a bet's stake — a free or bonus bet — never more than the stake. */
export function freeStake(bet: Partial<Bet>): number {
  return Math.max(0, (bet.amount ?? 0) - realStake(bet));
}

/** Whether any of a bet's stake was free. */
export function hasFreeStake(bet: Partial<Bet>): boolean {
  return freeStake(bet) > 0;
}

export function calculateProfit(bet: Partial<Bet>): number {
  const { status = 'pending', toWin = 0 } = bet;

  switch (status) {
    case 'win':
      // Winnings only; a returned cash stake nets out of profit either way.
      return toWin;
    case 'loss':
      return -realStake(bet);
    case 'push':
      return 0;
    case 'pending':
    default:
      return 0;
  }
}

export function calculateTotalProfit(bets: Bet[]): number {
  return bets.reduce((sum, bet) => sum + bet.profit, 0);
}

export function calculateROI(bets: Bet[]): number {
  const settledBets = bets.filter(b => b.status !== 'pending');
  const totalRealStake = settledBets.reduce((sum, b) => sum + realStake(b), 0);

  if (totalRealStake === 0) return 0;

  const totalProfit = settledBets.reduce((sum, b) => sum + b.profit, 0);
  return (totalProfit / totalRealStake) * 100;
}

/**
 * What free bets were turned into: the settled net as a share of the free money
 * staked. A $10 free bet that won $8 kept 80%; one that lost kept nothing.
 */
export function calculateKept(bets: Bet[]): number {
  const settled = bets.filter(b => b.status !== 'pending');
  const free = settled.reduce((sum, b) => sum + freeStake(b), 0);
  if (free === 0) return 0;
  return (settled.reduce((sum, b) => sum + b.profit, 0) / free) * 100;
}

/**
 * What profit boosts added to these bets' wins: on each boosted win, what it
 * won over what it would have unboosted. A 50% boost made $10 of winnings
 * $15, so it added $5. Wins only — a boost changes nothing about a loss — and
 * only boosts that say how much ("30% Boost").
 */
export function calculateBoostExtra(bets: Bet[]): { extra: number; wins: number } {
  let extra = 0;
  let wins = 0;
  bets.forEach(b => {
    if (b.status !== 'win' || !(b.profit > 0)) return;
    const percent = boostPercent(b.note);
    if (percent === null) return;
    extra += (b.profit * percent) / (100 + percent);
    wins += 1;
  });
  return { extra, wins };
}

export function calculateWinRate(bets: Bet[]): number {
  const settled = bets.filter(b => b.status !== 'pending');
  if (settled.length === 0) return 0;
  const wins = settled.filter(b => b.status === 'win').length;
  return (wins / settled.length) * 100;
}

export function getProfitBySport(bets: Bet[]): { sport: string; profit: number }[] {
  const map = new Map<string, number>();
  bets
    .filter(b => b.status !== 'pending')
    .forEach(b => {
      map.set(b.sport, (map.get(b.sport) ?? 0) + b.profit);
    });
  return Array.from(map.entries())
    .map(([sport, profit]) => ({ sport, profit }))
    .sort((a, b) => b.profit - a.profit);
}

export function getProfitBySportsbook(bets: Bet[]): { sportsbook: string; profit: number }[] {
  const map = new Map<string, number>();
  bets
    .filter(b => b.status !== 'pending' && b.sportsbook)
    .forEach(b => {
      map.set(b.sportsbook!, (map.get(b.sportsbook!) ?? 0) + b.profit);
    });
  return Array.from(map.entries())
    .map(([sportsbook, profit]) => ({ sportsbook, profit }))
    .sort((a, b) => b.profit - a.profit);
}

export function getBetTypeDistribution(bets: Bet[]): { label: string; count: number }[] {
  const map = new Map<string, number>();
  bets
    .filter(b => b.status !== 'pending')
    .forEach(b => {
      map.set(b.betType, (map.get(b.betType) ?? 0) + 1);
    });
  return Array.from(map.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

export function getSportDistribution(bets: Bet[]): { label: string; count: number }[] {
  const map = new Map<string, number>();
  bets.forEach(b => {
    const sport = b.sport || 'Other';
    map.set(sport, (map.get(sport) ?? 0) + 1);
  });
  return Array.from(map.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

export function getSportsbookDistribution(bets: Bet[]): { label: string; count: number }[] {
  const map = new Map<string, number>();
  bets.forEach(b => {
    const sb = b.sportsbook || 'Other';
    map.set(sb, (map.get(sb) ?? 0) + 1);
  });
  return Array.from(map.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

export function getLeagueDistribution(bets: Bet[]): { label: string; count: number }[] {
  const map = new Map<string, number>();
  bets
    .forEach(b => {
      const league = b.league || b.sport || 'Other';
      map.set(league, (map.get(league) ?? 0) + 1);
    });
  return Array.from(map.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

/**
 * The app's canonical "which calendar day is this bet on" key, in the user's own
 * timezone. Bets are stored as ISO strings, so slicing the string instead would
 * give the UTC day — west of Greenwich an evening bet would file under tomorrow.
 */
export function toLocalDayKey(dateStr: string): string {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) {
    const part = dateStr.split('T')[0];
    return part.includes(' ') ? part.split(' ')[0] : part;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Inverse of toLocalDayKey. Built from the parts rather than `new Date(key)`,
 * because that parses a bare YYYY-MM-DD as UTC midnight and renders as the
 * previous day anywhere with a negative offset.
 */
export function parseLocalDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function getProfitOverTime(bets: Bet[]): { date: string; cumProfit: number }[] {
  const sorted = bets
    .filter(b => b.status !== 'pending')
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  if (sorted.length === 0) return [];

  const dayMap = new Map<string, number>();
  let cumProfit = 0;
  sorted.forEach(b => {
    cumProfit += b.profit;
    dayMap.set(toLocalDayKey(b.date), cumProfit);
  });

  return Array.from(dayMap.entries()).map(([date, profit]) => ({ date, cumProfit: profit }));
}

export interface DistributionSlice {
  label: string;
  count: number;
  staked: number;
  profit: number;
}

/**
 * A bet's category for a breakdown: one, or several — a bet with two notes is
 * in both — or none, and it's left out.
 */
export type CategoryPick = (b: Bet) => string | readonly string[];

function categoriesOf(pick: CategoryPick, b: Bet): readonly string[] {
  const picked = pick(b);
  return typeof picked === 'string' ? [picked || 'Other'] : picked;
}

/**
 * Per-category activity for the distribution donuts. Unlike getBreakdown this
 * counts pending bets too — the question is where the action goes, not how it
 * settled — so `staked` is money currently at risk and `profit` only reflects
 * the bets that have actually resolved.
 */
export function getDistribution(bets: Bet[], pick: CategoryPick, stakeOf: (b: Bet) => number = realStake): DistributionSlice[] {
  const map = new Map<string, DistributionSlice>();
  bets.forEach(b => {
    categoriesOf(pick, b).forEach(label => {
      let slice = map.get(label);
      if (!slice) {
        slice = { label, count: 0, staked: 0, profit: 0 };
        map.set(label, slice);
      }
      slice.count += 1;
      slice.staked += stakeOf(b);
      if (b.status !== 'pending') slice.profit += b.profit;
    });
  });
  return Array.from(map.values()).sort((a, b) => b.count - a.count);
}

export interface BreakdownStat {
  key: string;
  profit: number;
  wins: number;
  losses: number;
  pushes: number;
  settled: number;
  staked: number;
}

/**
 * Per-category totals for the breakdown charts: profit plus the record, count
 * and stake behind it, so a bar can explain itself when tapped. Staked counts
 * only money actually at risk, so a free or bonus portion never inflates it —
 * unless it's free bets being added up, and the free money is what's counted.
 */
export function getBreakdown(bets: Bet[], pick: CategoryPick, stakeOf: (b: Bet) => number = realStake): BreakdownStat[] {
  const map = new Map<string, BreakdownStat>();
  bets
    .filter(b => b.status !== 'pending')
    .forEach(b => {
      categoriesOf(pick, b).forEach(key => {
        let stat = map.get(key);
        if (!stat) {
          stat = { key, profit: 0, wins: 0, losses: 0, pushes: 0, settled: 0, staked: 0 };
          map.set(key, stat);
        }
        stat.profit += b.profit;
        stat.settled += 1;
        stat.staked += stakeOf(b);
        if (b.status === 'win') stat.wins += 1;
        else if (b.status === 'loss') stat.losses += 1;
        else stat.pushes += 1;
      });
    });
  return Array.from(map.values()).sort((a, b) => b.profit - a.profit);
}

/**
 * Price bands, shortest to longest. Leg count is a poor way to group bets —
 * it can't tell a teaser from a hail mary, or a -110 single from a longshot —
 * but the price can, so the breakdowns bucket by what the bet actually paid.
 */
export const ODDS_BUCKETS = [
  '-250 & shorter',
  '-249 to -150',
  '-149 to +100',
  '+101 to +300',
  '+301 to +800',
  '+801 & longer',
] as const;

export function oddsBucketLabel(odds: string): string {
  const n = parseInt(odds, 10);
  if (isNaN(n) || n === 0) return 'Unknown';
  if (n <= -250) return ODDS_BUCKETS[0];
  if (n <= -150) return ODDS_BUCKETS[1];
  if (n <= 100) return ODDS_BUCKETS[2];
  if (n <= 300) return ODDS_BUCKETS[3];
  if (n <= 800) return ODDS_BUCKETS[4];
  return ODDS_BUCKETS[5];
}

/**
 * How a bet is built, as a label. Useful next to the odds bands rather than
 * instead of them: filter to one price range, then split by leg count to
 * compare like with like.
 */
export function legCountLabel(bet: Partial<Bet>): string {
  const n = bet.parlayLegs?.length ?? 0;
  if (!bet.isParlay || n <= 1) return 'Single';
  if (n >= 5) return '5+ legs';
  return `${n} legs`;
}

export const LEG_COUNT_ORDER = ['Single', '2 legs', '3 legs', '4 legs', '5+ legs'] as const;

export function getProfitByLeague(bets: Bet[]): { league: string; profit: number }[] {
  const map = new Map<string, number>();
  bets
    .filter(b => b.status !== 'pending')
    .forEach(b => {
      const league = b.league || b.sport || 'Other';
      map.set(league, (map.get(league) ?? 0) + b.profit);
    });
  return Array.from(map.entries())
    .map(([league, profit]) => ({ league, profit }))
    .sort((a, b) => b.profit - a.profit);
}

export function getTodayProfit(bets: Bet[]): number {
  const todayStr = new Date().toDateString();
  return bets
    .filter(b => b.status !== 'pending' && new Date(b.date).toDateString() === todayStr)
    .reduce((sum, b) => sum + b.profit, 0);
}

export function getOpenWagers(bets: Bet[]): number {
  return bets
    .filter(b => b.status === 'pending')
    .reduce((sum, b) => sum + realStake(b), 0);
}

export function getPotentialPayout(bets: Bet[]): number {
  return bets
    .filter(b => b.status === 'pending')
    .reduce((sum, b) => sum + b.toWin, 0);
}

/**
 * The American odds a stake and its To Win come to. Worked in whole cents, so
 * a price that lands on a half is exactly a half — $40.30 on $20.00 is +201.5,
 * which floating point makes 201.4999… — and a half always rounds up: +202,
 * as $35.10 on $20.00 is +176.
 */
export function calculateOddsFromStakeAndToWin(stake: number, toWin: number): string {
  const s = Math.round(stake * 100);
  const w = Math.round(toWin * 100);
  if (!(s > 0) || !(w > 0)) return '';
  // num / den to the nearest whole number, a half going up.
  const halfUp = (num: number, den: number) => Math.floor((2 * num + den) / (2 * den));
  return w >= s ? `+${halfUp(w * 100, s)}` : `-${halfUp(s * 100, w)}`;
}

/** A bet in a few words, for an Undo: its pick, or how many legs. */
export function betLabel(bet: Pick<Bet, 'team' | 'sport' | 'betType' | 'isParlay' | 'parlayLegs'>): string {
  const legs = bet.parlayLegs?.length ?? 0;
  if (bet.isParlay && legs > 1) return `${legs}-leg parlay`;
  return [bet.team ?? bet.sport, bet.betType].filter(Boolean).join(' ');
}

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9);
}

/**
 * A figure with a comma every three digits, the way every number in the app
 * reads: 1234.5 to two places is "1,234.50". No sign on a positive one.
 */
export function formatNumber(n: number, decimals = 0): string {
  if (!Number.isFinite(n)) return (0).toFixed(decimals);
  const fixed = Math.abs(n).toFixed(decimals);
  const dot = fixed.indexOf('.');
  const whole = dot < 0 ? fixed : fixed.slice(0, dot);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  // A tiny negative rounds to "0.00", not "-0.00".
  const minus = n < 0 && /[1-9]/.test(fixed) ? '-' : '';
  return minus + grouped + (dot < 0 ? '' : fixed.slice(dot));
}

/** A figure to as many places as it has, up to `maxDecimals`: 33.5 → "33.5", 1000 → "1,000". */
export function formatFigure(n: number, maxDecimals = 2): string {
  const s = formatNumber(n, maxDecimals);
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

export function formatCurrency(amount: number): string {
  if (amount === 0) {
    return '$0.00';
  }
  const sign = amount > 0 ? '+' : '-';
  const formatted = Math.abs(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return sign + '$' + formatted;
}

/**
 * An amount as a slip writes it, with no sign (a stake, or what it would win):
 * "$25" and "$9.09" in dollars, "1u" and "0.36u" in units. Whole amounts go
 * bare; anything else shows both places.
 */
export function formatSlipAmount(amount: number | null | undefined, trackingMode: TrackingMode = 'dollars', unitSize: number = 25): string {
  const n = amount == null || isNaN(amount) ? 0 : Math.abs(amount);
  const written = (v: number) => v.toLocaleString('en-US', Number.isInteger(v)
    ? { maximumFractionDigits: 0 }
    : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (trackingMode === 'units') {
    // To the hundredth of a unit.
    const units = unitSize > 0 ? Math.round((n / unitSize) * 100) / 100 : 0;
    return `${written(units)}u`;
  }
  return `$${written(n)}`;
}

/**
 * An amount for a small space (a day on the calendar, the top of a bar), with
 * its sign: cents while it's small, whole once it's in the hundreds or
 * thousands (`wholeFrom`), and from ten thousand shortened, "+$12.3K",
 * "-$1.2M". In units the same, "+12.3Ku".
 */
export function formatTightAmount(amount: number, trackingMode: TrackingMode = 'dollars', unitSize: number = 25, wholeFrom: number = 1000): string {
  const units = trackingMode === 'units';
  const value = units ? (unitSize > 0 ? amount / unitSize : 0) : amount;
  const abs = Math.abs(value);
  const sign = value > 0 ? '+' : value < 0 ? '-' : '';
  const short = (v: number) => {
    const s = v.toFixed(1);
    return s.endsWith('.0') ? s.slice(0, -2) : s;
  };
  let number: string;
  if (abs >= 999_950) number = `${short(abs / 1_000_000)}M`;
  else if (abs >= 10_000) number = `${short(abs / 1_000)}K`;
  else number = formatNumber(abs, abs >= wholeFrom ? 0 : 2);
  return units ? `${sign}${number}u` : `${sign}$${number}`;
}

export function formatCurrencyAbs(amount: number): string {
  const abs = Math.abs(amount);
  const isWhole = abs % 1 === 0;
  const formatted = isWhole
    ? abs.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })
    : abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return '$' + formatted;
}

export function formatUnits(amount: number, unitSize: number): string {
  if (unitSize === 0) return '0u';
  const units = amount / unitSize;
  if (units === 0) return '0.00u';
  const sign = units > 0 ? '+' : '';
  return sign + formatNumber(units, 2) + 'u';
}

export function formatOdds(odds: string): string {
  const num = parseInt(odds, 10);
  if (isNaN(num)) return odds;
  // Odds read the way the books write them: "+1500", no comma.
  return num > 0 ? '+' + num : '' + num;
}
