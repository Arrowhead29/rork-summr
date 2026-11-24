import { netIn, recordText, streakText, summarize } from '@/utils/summary';
import type { Bet } from '@/types/bet';

const day = (daysAgo: number, hour = 12) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};
const bet = (id: string, fields: Partial<Bet>): Bet => ({
  id, sport: 'Football', league: 'NFL', team: 'Chiefs', player: null, betType: 'Moneyline', odds: '+100', amount: 10, toWin: 10,
  profit: 0, status: 'pending', sportsbook: 'DraftKings', isParlay: false, parlayLegs: null, note: null, isFreeBet: false,
  freeBetAmount: 0, date: day(0), createdAt: day(0), updatedAt: day(0), ...fields,
} as Bet);

const bets = [
  bet('old-loss', { status: 'loss', profit: -10, date: day(40), createdAt: day(40) }),
  bet('win1', { status: 'win', profit: 25, date: day(3), createdAt: day(3) }),
  bet('push', { status: 'push', profit: 0, date: day(2), createdAt: day(2) }),
  bet('win2', { status: 'win', profit: 8, date: day(1), createdAt: day(1) }),
  // A free bet: never at risk, so not wagered.
  bet('free-win', { status: 'win', profit: 12, isFreeBet: true, freeBetAmount: 10, date: day(0), createdAt: day(0, 9) }),
  bet('open', { amount: 20, toWin: 30 }),
];

test('a set of bets summed up for the taller cards', () => {
  const s = summarize(bets);
  expect(recordText(s)).toBe('3-1-1');
  expect(s.open).toBe(1);
  // Cash on settled bets: the old loss, two wins and the push, not the free bet.
  expect(s.wagered).toBe(40);
  expect(s.biggestWin).toBe(25);
  expect(s.biggestLoss).toBe(-10);
  // Newest first, the push skipped: three wins in a row since the loss.
  expect(streakText(s.streak)).toBe('W3');
  // The past week leaves out the loss from 40 days ago.
  expect(netIn(bets, 'week')).toBe(45);
  expect(netIn(bets, 'month')).toBe(45);
  expect(netIn(bets, 'year')).toBe(35);
});

test('nothing settled: no streak and nothing biggest', () => {
  const s = summarize([bet('open', {})]);
  expect(streakText(s.streak)).toBe('—');
  expect(s.biggestWin).toBe(0);
  expect(s.biggestLoss).toBe(0);
  expect(recordText(s)).toBe('0-0');
});
