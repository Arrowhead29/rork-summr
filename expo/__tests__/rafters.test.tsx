import React from 'react';
import { StyleSheet } from 'react-native';
import { render, fireEvent, waitFor, screen, act, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { decimalOdds, rafters } from '@/utils/rafters';
import type { Bet } from '@/types/bet';

let mockParams: Record<string, string> = {};
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: (...a: unknown[]) => mockPush(...a), navigate: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
// A phone 390 across: each slip a step of 334 along the rail.
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }),
}));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => false), shareAsync: jest.fn() }));

const day = (d: number) => `2026-10-${String(d).padStart(2, '0')}T17:00:00.000Z`;
const bet = (id: string, fields: Partial<Bet>): Bet => ({
  id, sport: 'Football', league: 'NFL', team: id.toUpperCase(), player: null, betType: 'Moneyline', odds: '+100', amount: 10, toWin: 10,
  profit: 10, status: 'win', sportsbook: 'DraftKings', isParlay: false, parlayLegs: null, note: null, isFreeBet: false,
  freeBetAmount: 0, date: day(1), createdAt: day(1), updatedAt: day(1), ...fields,
});

// Seven wins and some that don't count.
const BETS: Bet[] = [
  bet('long', { odds: '+1850', amount: 5, toWin: 92.5, profit: 92.5, date: day(3), isParlay: true,
    parlayLegs: [{ id: 'l1', team: 'Chiefs', betType: 'Moneyline', status: 'win' }, { id: 'l2', team: 'Bills', betType: '-3.5', status: 'win' }] }),
  bet('big', { odds: '-110', amount: 1100, toWin: 1000, profit: 1000, date: day(5) }),
  bet('six-old', { odds: '+600', profit: 60, toWin: 60, date: day(2) }),
  bet('six-new', { odds: '+600', profit: 60, toWin: 60, date: day(9) }),
  bet('free', { odds: '+300', amount: 50, toWin: 150, profit: 150, isFreeBet: true, freeBetAmount: 50, date: day(6) }),
  bet('even', { odds: '+100', profit: 10, date: day(7) }),
  bet('chalk', { odds: '-250', amount: 250, toWin: 100, profit: 100, date: day(8) }),
  // None of these hang: lost, still open, pushed.
  bet('lost', { odds: '+5000', status: 'loss', profit: -10, date: day(10) }),
  bet('open', { odds: '+9000', status: 'pending', profit: 0, date: day(11) }),
  bet('push', { odds: '+7000', status: 'push', profit: 0, date: day(12) }),
];

const ids = (list: Bet[]) => list.map(b => b.id);
const press = async (id: string) => { await act(async () => { fireEvent.press(screen.getByTestId(id), { nativeEvent: { pageX: 0, pageY: 0 } }); }); };
const texts = (id: string) => within(screen.getByTestId(id)).UNSAFE_getAllByType(require('react-native').Text)
  .map(t => ([] as unknown[]).concat(t.props.children).join(''));

async function show(screenPath: string, bets: Bet[] = BETS, settings: Record<string, unknown> = {}) {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_bets', JSON.stringify(bets));
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true, themePreference: 'dark', ...settings }));
  const Screen = require(screenPath).default as React.ComponentType;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider><Screen /></ThemeProvider></AppProvider>
    </QueryClientProvider>,
  );
}

async function done(view: ReturnType<typeof render>) {
  await act(async () => { await new Promise(r => setTimeout(r, 900)); });
  view.unmount();
}

beforeEach(() => {
  mockParams = {};
  mockPush.mockClear();
});

test('what hangs in the Rafters: wins only, the longest odds and the biggest payouts, the newer of two level ones first', () => {
  // A price is what it pays: even money either way, and -110 longer than -250.
  expect(decimalOdds('+100')).toBe(2);
  expect(decimalOdds('-100')).toBe(2);
  expect(decimalOdds('-110')!).toBeGreaterThan(decimalOdds('-250')!);
  expect(decimalOdds('')).toBeNull();
  expect(decimalOdds('0')).toBeNull();

  // The parlay at its own price; the two at +600 newest first; nothing lost, open or pushed.
  expect(ids(rafters(BETS, 'odds'))).toEqual(['long', 'six-new', 'six-old', 'free', 'even']);
  // By what it made, not what was staked: the free bet counts at what it paid.
  expect(ids(rafters(BETS, 'payout'))).toEqual(['big', 'free', 'chalk', 'long', 'six-new']);
  // The first of each, as Stats shows it.
  expect(ids(rafters(BETS, 'odds', 1))).toEqual(['long']);
  expect(ids(rafters(BETS, 'payout', 1))).toEqual(['big']);
  // A price that can't be read hangs on the payout wall only.
  const odd = [bet('unread', { odds: 'n/a', profit: 5 })];
  expect(rafters(odd, 'odds')).toEqual([]);
  expect(ids(rafters(odd, 'payout'))).toEqual(['unread']);
});

test('the Rafters: five slips hung by their odds, each with its plate; the other wall by what they paid', async () => {
  const view = await show('@/app/rafters');
  await waitFor(() => expect(screen.getByTestId('bet-card-long')).toBeTruthy());
  // Longest odds first: its place, the price that earned it, what it won and when.
  expect(texts('rafters-plaque-1')).toEqual(['#1', '+1850', 'won $92.50 · Oct 3, 2026']);
  expect(texts('rafters-plaque-2')[1]).toBe('+600');
  expect(within(screen.getByTestId('rafters-spot-2')).getByTestId('bet-card-six-new')).toBeTruthy();
  expect(within(screen.getByTestId('rafters-spot-5')).getByTestId('bet-card-even')).toBeTruthy();
  expect(screen.queryByTestId('bet-card-lost')).toBeNull();
  expect(screen.queryByTestId('rafters-open-5')).toBeNull();
  expect(screen.getByText('The longest shots you’ve ever hit.')).toBeTruthy();

  // The other wall.
  await press('rafters-list-payout');
  await waitFor(() => expect(within(screen.getByTestId('rafters-spot-1')).getByTestId('bet-card-big')).toBeTruthy());
  expect(texts('rafters-plaque-1')).toEqual(['#1', '+$1,000.00', 'at -110 · Oct 5, 2026']);
  expect(within(screen.getByTestId('rafters-spot-2')).getByTestId('bet-card-free')).toBeTruthy();
  expect(screen.getByText('The biggest wins you’ve ever cashed.')).toBeTruthy();
  expect(screen.getByTestId('rafters-list-payout').props.accessibilityState).toMatchObject({ selected: true });

  // A tap on a slip opens the bet.
  await press('bet-card-free');
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/bet-detail', params: { id: 'free' } });
  await done(view);
}, 60000);

test('the Rafters: swiped along to another slip, that is the one shared', async () => {
  const view = await show('@/app/rafters');
  await waitFor(() => expect(screen.getByTestId('bet-card-long')).toBeTruthy());
  const rail = screen.getByTestId('rafters-rail');
  expect(screen.getByLabelText('Slip 1 of 5')).toBeTruthy();
  // With Privacy Mode off the stake shows.
  expect((StyleSheet.flatten(screen.getByTestId('bet-stake-long').props.style) as { opacity: number }).opacity).toBe(1);
  await act(async () => {
    fireEvent(rail, 'scrollEndDrag', { nativeEvent: { contentOffset: { x: 250, y: 0 }, targetContentOffset: { x: 668, y: 0 } } });
  });
  await act(async () => { fireEvent(rail, 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 668, y: 0 } } }); });
  expect(screen.getByLabelText('Slip 3 of 5')).toBeTruthy();
  expect(screen.queryByText('Share Bet')).toBeNull();
  await press('rafters-share');
  // The sheet for one bet, with the slip in front: the third.
  expect(screen.getByText('Share Bet')).toBeTruthy();
  expect(within(screen.getByTestId('share-slip')).getByText(/SIX-OLD/)).toBeTruthy();
  await done(view);
}, 60000);

test('the Rafters: fewer than five wins leaves bare hooks, and nothing to share at one', async () => {
  const view = await show('@/app/rafters', [BETS[0], BETS[1], bet('lost', { status: 'loss', profit: -10 })]);
  await waitFor(() => expect(screen.getByTestId('bet-card-long')).toBeTruthy());
  expect(within(screen.getByTestId('rafters-spot-2')).getByTestId('bet-card-big')).toBeTruthy();
  for (const rank of [3, 4, 5]) {
    expect(within(screen.getByTestId(`rafters-open-${rank}`)).getByText(/Your next big hit/)).toBeTruthy();
  }
  expect(screen.getByTestId('rafters-share')).toBeTruthy();
  // Along to an open spot: no slip in front, so no Share.
  await act(async () => {
    fireEvent(screen.getByTestId('rafters-rail'), 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 334 * 3, y: 0 } } });
  });
  expect(screen.queryByTestId('rafters-share')).toBeNull();
  await done(view);

  // No wins at all: five bare hooks.
  const none = await show('@/app/rafters', [bet('lost', { status: 'loss', profit: -10 })]);
  await waitFor(() => expect(screen.getByTestId('rafters-open-1')).toBeTruthy());
  expect(screen.getByTestId('rafters-open-5')).toBeTruthy();
  expect(screen.queryByTestId('rafters-share')).toBeNull();
  await done(none);
}, 60000);

test('the Rafters in Privacy Mode: no amounts, on the slips or their plates, and the share sheet opens with it on', async () => {
  const view = await show('@/app/rafters', BETS, { privacyMode: true });
  await waitFor(() => expect(screen.getByTestId('bet-card-long')).toBeTruthy());
  // The longest odds: the price, and just the day.
  expect(texts('rafters-plaque-1')).toEqual(['#1', '+1850', 'Oct 3, 2026']);
  // And each slip's stake is hidden, as it is on Bets.
  for (const id of ['long', 'six-new', 'six-old', 'free', 'even']) {
    expect((StyleSheet.flatten(screen.getByTestId(`bet-stake-${id}`).props.style) as { opacity: number }).opacity).toBe(0);
  }
  // The biggest payouts are still in that order, but the price stands in for what each paid.
  await press('rafters-list-payout');
  await waitFor(() => expect(within(screen.getByTestId('rafters-spot-1')).getByTestId('bet-card-big')).toBeTruthy());
  expect(texts('rafters-plaque-1')).toEqual(['#1', '-110', 'Oct 5, 2026']);
  expect(texts('rafters-plaque-2')).toEqual(['#2', '+300', 'Oct 6, 2026']);
  for (const rank of [1, 2, 3, 4, 5]) expect(texts(`rafters-plaque-${rank}`).join(' ')).not.toMatch(/\$/);
  // Shared from here, the sheet starts in Privacy Mode too.
  await press('rafters-share');
  expect(screen.getByTestId('share-privacy-toggle').props.accessibilityState).toMatchObject({ checked: true });
  await done(view);
}, 60000);

test('the Rafters, opened from a slip: its wall, and the rafter starts on it', async () => {
  mockParams = { list: 'payout', id: 'chalk' };
  const view = await show('@/app/rafters');
  // (The bets are read in after the first draw here: it goes to the slip once they are.)
  await waitFor(() => expect(screen.getByTestId('bet-card-chalk')).toBeTruthy());
  expect(screen.getByTestId('rafters-list-payout').props.accessibilityState).toMatchObject({ selected: true });
  expect(within(screen.getByTestId('rafters-spot-3')).getByTestId('bet-card-chalk')).toBeTruthy();
  await waitFor(() => expect(screen.getByLabelText('Slip 3 of 5')).toBeTruthy());
  // The other wall starts from its first again.
  await press('rafters-list-odds');
  await waitFor(() => expect(screen.getByLabelText('Slip 1 of 5')).toBeTruthy());
  await done(view);
}, 60000);

test('Stats: a highlight that hangs in the Rafters opens it there; one that doesn’t opens the bet', async () => {
  const view = await show('@/app/(tabs)/stats/index');
  await waitFor(() => expect(screen.getByTestId('highlight-biggest-win')).toBeTruthy());
  await press('highlight-biggest-win');
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/rafters', params: { list: 'payout', id: 'big' } });
  await press('highlight-longest-odds');
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/rafters', params: { list: 'odds', id: 'long' } });
  // The way up from the card's title, to whichever wall.
  await press('stats-rafters');
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/rafters', params: {} });

  // Filtered to the chalk: the best of those few isn't one of the five longest, so it's the bet that opens.
  await press('stats-filters-toggle');
  await press('stats-odds--250 & shorter');
  await waitFor(() => expect(screen.getByText('Filtered Net')).toBeTruthy());
  await press('highlight-longest-odds');
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/bet-detail', params: { id: 'chalk' } });
  // But it is one of the five biggest payouts.
  await press('highlight-biggest-win');
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: '/rafters', params: { list: 'payout', id: 'chalk' } });
  await done(view);
}, 60000);
