import React from 'react';
import { render, fireEvent, waitFor, screen, act, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';

let mockParams: Record<string, string> = {};
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: (...a: unknown[]) => mockPush(...a), navigate: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => false), shareAsync: jest.fn() }));

const date = '2025-10-05T17:00:00.000Z';
const bet = (id: string, fields: object) => ({
  id, sport: 'Football', league: 'NFL', team: 'Chiefs', player: null, betType: 'Moneyline', odds: '+100', amount: 10, toWin: 10,
  profit: 0, status: 'win', sportsbook: 'DraftKings', isParlay: false, parlayLegs: null, note: null, isFreeBet: false,
  freeBetAmount: 0, date, createdAt: date, updatedAt: date, ...fields,
});
const BETS = [
  bet('c1', { note: 'The Conglomerate', toWin: 50, profit: 50 }),
  bet('c2', { note: 'the conglomerate · 30% Boost', status: 'loss', profit: -10 }),
  bet('b1', { note: '30% Boost', toWin: 100, profit: 100 }),
  bet('n1', { toWin: 7, profit: 7 }),
  // Free: $10 free that won $8, $20 free that lost, $10 of $25 free that won $25.
  bet('f1', { isFreeBet: true, freeBetAmount: 10, toWin: 8, profit: 8 }),
  bet('f2', { amount: 20, isFreeBet: true, freeBetAmount: 20, status: 'loss', profit: 0 }),
  bet('p1', { amount: 25, freeBetAmount: 10, toWin: 25, profit: 25 }),
];

const press = async (id: string) => { await act(async () => { fireEvent.press(screen.getByTestId(id)); }); };
const text = (id: string) => ([] as unknown[]).concat(screen.getByTestId(id).props.children).join('');
/** The hero's net: its wheels say it as one figure to a screen reader. */
const net = () => String(screen.getByTestId('stats-net').props.accessibilityLabel);

async function render_(screenPath: string, bets: object[] = BETS) {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_bets', JSON.stringify(bets));
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  const Screen = require(screenPath).default as React.ComponentType;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider><Screen /></ThemeProvider></AppProvider>
    </QueryClientProvider>,
  );
}

async function done(view: ReturnType<typeof render>) {
  await act(async () => { await new Promise(r => setTimeout(r, 800)); });
  view.unmount();
}

beforeEach(() => {
  mockParams = {};
  mockPush.mockClear();
});

test('Notes as a breakdown: a bar each, a bet under each of its notes, as most write them', async () => {
  const view = await render_('@/app/(tabs)/stats/index');
  await waitFor(() => expect(screen.getByText('All-Time Net')).toBeTruthy());
  await press('stats-dimension-note');
  expect(screen.getByText('Profit by Note')).toBeTruthy();
  expect(screen.getByText('Note Distribution')).toBeTruthy();
  expect(screen.getByTestId('bar-30% Boost')).toBeTruthy();
  expect(screen.getByTestId('bar-The Conglomerate')).toBeTruthy();
  expect(screen.queryByTestId('bar-the conglomerate')).toBeNull();
  // Won 100, lost 10; won 50, lost 10.
  expect(screen.getAllByText('+$90.00').length).toBeGreaterThan(0);
  expect(screen.getAllByText('+$40.00').length).toBeGreaterThan(0);

  // Tapped through to the bets with that note.
  await press('bar-30% Boost');
  await press('bar-tooltip');
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/bets', params: expect.objectContaining({ note: '30% Boost' }) });
  await done(view);
}, 60000);

test('no notes on any bet: no Notes to pick', async () => {
  const view = await render_('@/app/(tabs)/stats/index', BETS.map(b => ({ ...b, note: null })));
  await waitFor(() => expect(screen.getByText('All-Time Net')).toBeTruthy());
  expect(screen.getByTestId('stats-dimension-sportsbook')).toBeTruthy();
  expect(screen.queryByTestId('stats-dimension-note')).toBeNull();
  await done(view);
}, 60000);

test('free bets on their own: what they made, and how much of the free money that kept', async () => {
  const view = await render_('@/app/(tabs)/stats/index');
  await waitFor(() => expect(screen.getByText('All-Time Net')).toBeTruthy());
  expect(net()).toContain('+$180.00');
  expect(screen.queryByTestId('stats-kept')).toBeNull();
  expect(screen.getByText('Avg Wager')).toBeTruthy();

  await press('stats-filters-toggle');
  await press('stats-stake-Free');
  await waitFor(() => expect(screen.getByText('Filtered Net')).toBeTruthy());
  // 8 + 0 + 25 on $40 free: 82.5% kept.
  expect(net()).toContain('+$33.00');
  expect(text('stats-record')).toContain('Record 2-1');
  expect(text('stats-kept')).toBe('82.5%');
  expect(screen.getByText('Free Used')).toBeTruthy();
  expect(screen.queryByText('Avg Wager')).toBeNull();
  // What was used is an amount, not a gain: no sign.
  expect(text('stats-stake-metric')).toBe('$40');
  expect(screen.getByText('Free Bets')).toBeTruthy();
  expect(screen.getAllByText('Filters (1)').length).toBeGreaterThan(0);
  // By category too: the bars' rate is what was kept, not an ROI.
  expect(within(screen.getByTestId('bar-metric-roi')).getByText('Kept')).toBeTruthy();
  expect(screen.queryByText('ROI')).toBeNull();
  await press('bar-metric-roi');
  expect(screen.getAllByText('+82.5%').length).toBeGreaterThan(0);
  await press('bar-metric-profit');

  // Tapped through, the Bets tab gets the free bets too.
  await press('bar-NFL');
  await press('bar-tooltip');
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/bets', params: expect.objectContaining({ league: 'NFL', stake: 'free' }) });

  // Cash only: the player's own money, ROI back.
  await press('stats-stake-Cash');
  await waitFor(() => expect(net()).toContain('+$147.00'));
  expect(screen.queryByTestId('stats-kept')).toBeNull();
  expect(screen.queryByText('Kept')).toBeNull();
  expect(within(screen.getByTestId('bar-metric-roi')).getByText('ROI')).toBeTruthy();
  expect(screen.getByText('Avg Wager')).toBeTruthy();
  expect(screen.getByText('Cash Bets')).toBeTruthy();

  // Cleared from its chip.
  await press('stats-clear-stake');
  await waitFor(() => expect(screen.getByText('All-Time Net')).toBeTruthy());
  await done(view);
}, 60000);

test('no free bets at all: no Stake filter to pick', async () => {
  const view = await render_('@/app/(tabs)/stats/index', BETS.filter(b => !b.freeBetAmount));
  await waitFor(() => expect(screen.getByText('All-Time Net')).toBeTruthy());
  await press('stats-filters-toggle');
  expect(screen.getByTestId('stats-date-all')).toBeTruthy();
  expect(screen.queryByTestId('stats-stake-Free')).toBeNull();
  await done(view);
}, 60000);

test('Bets, sent a note: the bets with it, whatever its case, until cleared', async () => {
  mockParams = { note: '30% boost', n: '1' };
  const view = await render_('@/app/(tabs)/bets/index');
  await waitFor(() => expect(screen.getByTestId('bet-card-b1')).toBeTruthy());
  expect(screen.getByTestId('bet-card-c2')).toBeTruthy();
  expect(screen.queryByTestId('bet-card-c1')).toBeNull();
  expect(screen.queryByTestId('bet-card-f1')).toBeNull();
  expect(screen.getByTestId('clear-note-filter')).toBeTruthy();
  expect(screen.getByText('30% boost')).toBeTruthy();
  await press('clear-note-filter');
  await waitFor(() => expect(screen.getByTestId('bet-card-c1')).toBeTruthy());
  expect(screen.queryByTestId('clear-note-filter')).toBeNull();
  await done(view);
}, 60000);

test('Bets, sent free bets: any with a free stake', async () => {
  mockParams = { stake: 'free', n: '2' };
  const view = await render_('@/app/(tabs)/bets/index');
  await waitFor(() => expect(screen.getByTestId('bet-card-f1')).toBeTruthy());
  expect(screen.getByTestId('bet-card-f2')).toBeTruthy();
  expect(screen.getByTestId('bet-card-p1')).toBeTruthy();
  expect(screen.queryByTestId('bet-card-c1')).toBeNull();
  expect(screen.getByText('Free Bets')).toBeTruthy();
  await press('clear-stake-filter');
  await waitFor(() => expect(screen.getByTestId('bet-card-c1')).toBeTruthy());
  await done(view);
}, 60000);
