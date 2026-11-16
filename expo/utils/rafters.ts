import { Bet } from '@/types/bet';

/**
 * The Rafters: the best slips the player has ever cashed, hung up for good.
 * Two walls of them: the longest odds that hit, and the biggest payouts.
 */
export type RaftersList = 'odds' | 'payout';

/** How many slips hang on each wall. */
export const RAFTERS_SPOTS = 5;

/**
 * What a price pays per dollar staked, as decimal odds (so +100 and -100 are
 * the same even money, and -110 is longer than -250). Null for a price that
 * can't be read.
 */
export function decimalOdds(odds: string): number | null {
  const n = parseInt(odds, 10);
  if (isNaN(n) || n === 0) return null;
  return n > 0 ? 1 + n / 100 : 1 + 100 / Math.abs(n);
}

const time = (iso: string) => {
  const t = Date.parse(iso);
  return isNaN(t) ? 0 : t;
};

/** Level on what ranks them, the later bet goes first: by its day, then by when it was logged. */
function newerFirst(a: Bet, b: Bet): number {
  return time(b.date) - time(a.date) || time(b.createdAt) - time(a.createdAt);
}

/**
 * The slips that hang on a wall, best first. Wins only. Longest odds are the
 * price on the slip, a parlay's being its own (the whole parlay's) and a
 * boosted bet's whatever it was paid at; biggest payouts are by what the bet
 * made, not what was staked, so a free bet that hit counts at what it paid.
 */
export function rafters(bets: Bet[], list: RaftersList, spots: number = RAFTERS_SPOTS): Bet[] {
  const wins = bets.filter(b => b.status === 'win');
  if (list === 'odds') {
    return wins
      .map(bet => ({ bet, pays: decimalOdds(bet.odds) }))
      .filter((x): x is { bet: Bet; pays: number } => x.pays !== null)
      .sort((x, y) => y.pays - x.pays || newerFirst(x.bet, y.bet))
      .slice(0, spots)
      .map(x => x.bet);
  }
  return wins
    .filter(b => b.profit > 0)
    .sort((x, y) => y.profit - x.profit || newerFirst(x, y))
    .slice(0, spots);
}
