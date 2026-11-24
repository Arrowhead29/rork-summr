import { Bet } from '@/types/bet';
import { calculateROI, calculateWinRate, realStake } from '@/utils/calculations';
import { DateRange, isInDateRange } from '@/utils/dateFilters';

/**
 * A set of bets summed up, for the taller cards on the open iPhone Duo: what
 * the Dashboard's All-Time Net card and the Bets card show besides their
 * headline figures.
 */
export interface Summary {
  count: number;
  open: number;
  wins: number;
  losses: number;
  pushes: number;
  /** Won as a share of settled, pushes counted in, as the rest of the app does. */
  winRate: number;
  /** Settled net over the cash staked on settled bets. */
  roi: number;
  /** Cash staked on the settled bets (free stakes are never at risk). */
  wagered: number;
  /** Cash staked, on average, across every bet. */
  avgWager: number;
  /** The most one settled bet won, and the most one lost (as a negative); 0 if none. */
  biggestWin: number;
  biggestLoss: number;
  /** The run the latest settled bets are on, pushes skipped: three wins in a row is W3. */
  streak: { kind: 'W' | 'L'; length: number } | null;
}

export function summarize(bets: Bet[]): Summary {
  const settled = bets.filter(b => b.status !== 'pending');
  const wins = settled.filter(b => b.status === 'win').length;
  const losses = settled.filter(b => b.status === 'loss').length;
  const pushes = settled.filter(b => b.status === 'push').length;
  const wagered = settled.reduce((sum, b) => sum + realStake(b), 0);
  const staked = bets.reduce((sum, b) => sum + realStake(b), 0);
  const profits = settled.map(b => b.profit);
  return {
    count: bets.length,
    open: bets.length - settled.length,
    wins,
    losses,
    pushes,
    winRate: calculateWinRate(bets),
    roi: calculateROI(bets),
    wagered,
    avgWager: bets.length > 0 ? staked / bets.length : 0,
    biggestWin: Math.max(0, ...profits),
    biggestLoss: Math.min(0, ...profits),
    streak: streakOf(settled),
  };
}

function streakOf(settled: Bet[]): Summary['streak'] {
  const decided = settled
    .filter(b => b.status === 'win' || b.status === 'loss')
    .sort((a, b) => (b.date === a.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)));
  if (decided.length === 0) return null;
  const first = decided[0].status;
  let length = 0;
  for (const b of decided) {
    if (b.status !== first) break;
    length += 1;
  }
  return { kind: first === 'win' ? 'W' : 'L', length };
}

/** The settled net of the bets dated in a range (Prev Week and so on, as the filters mean them). */
export function netIn(bets: Bet[], range: DateRange): number {
  return bets
    .filter(b => b.status !== 'pending' && isInDateRange(b, range))
    .reduce((sum, b) => sum + b.profit, 0);
}

/** "12-7", or "12-7-1" with pushes. */
export function recordText(s: Pick<Summary, 'wins' | 'losses' | 'pushes'>, format: (n: number) => string = String): string {
  return `${format(s.wins)}-${format(s.losses)}${s.pushes > 0 ? `-${format(s.pushes)}` : ''}`;
}

/** "W3", "L2", or a dash before anything's settled. */
export function streakText(streak: Summary['streak']): string {
  return streak ? `${streak.kind}${streak.length}` : '—';
}
