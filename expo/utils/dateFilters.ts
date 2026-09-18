import { Bet } from '@/types/bet';

export type DateRange = 'all' | 'today' | 'yesterday' | 'week' | 'month' | 'year';

export const DATE_FILTERS: { label: string; value: DateRange }[] = [
  { label: 'All', value: 'all' },
  { label: 'Today', value: 'today' },
  { label: 'Yesterday', value: 'yesterday' },
  { label: 'Prev Week', value: 'week' },
  { label: 'Prev Month', value: 'month' },
  { label: 'Prev Year', value: 'year' },
];

/**
 * Shared by the Bets list and the Stats screen. It lives here rather than in
 * either of them so the two can never disagree about what "Prev Month" covers.
 */
export function isInDateRange(bet: Bet, range: DateRange): boolean {
  if (range === 'all') return true;
  const now = new Date();
  const betDate = new Date(bet.date);

  if (range === 'today') {
    return betDate.toDateString() === now.toDateString();
  }
  if (range === 'yesterday') {
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    return betDate.toDateString() === yesterday.toDateString();
  }
  // The remaining ranges are rolling windows measured in whole calendar days:
  // from midnight on the cutoff day through the end of today. The upper bound
  // keeps future-dated bets (a wager on next week's game) from falling into
  // every range; anchoring the cutoff to midnight rather than to this instant
  // keeps the oldest day in the window whole, instead of clipping it at
  // whatever time of day it happens to be now.
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  if (betDate > endOfToday) return false;

  // Offsets are one short of the window size because today counts as day one:
  // -6 spans 7 calendar days, -29 spans 30, -365 spans 366.
  const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (range === 'week') cutoff.setDate(cutoff.getDate() - 6);
  else if (range === 'month') cutoff.setDate(cutoff.getDate() - 29);
  else if (range === 'year') cutoff.setDate(cutoff.getDate() - 365);
  else return true;

  return betDate >= cutoff;
}
