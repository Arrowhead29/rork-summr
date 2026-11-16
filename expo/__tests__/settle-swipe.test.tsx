import React from 'react';
import { render, fireEvent, waitFor, screen, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { DarkColors } from '@/constants/colors';
import { RESULT_LOOKS, resultColor, swipeTargets } from '@/components/SettleSwipe';

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => ({}),
}));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => false), shareAsync: jest.fn() }));

const today = new Date();
const at = (h: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate(), h).toISOString();
const bet = (id: string, fields: object) => ({
  id, sport: 'Football', league: 'NFL', team: 'Chiefs', player: null, betType: 'Moneyline', odds: '+150', amount: 10, toWin: 15,
  profit: 0, status: 'pending', sportsbook: 'DraftKings', isParlay: false, parlayLegs: null, note: null, isFreeBet: false,
  freeBetAmount: 0, date: at(12), createdAt: at(12), updatedAt: at(12), ...fields,
});
const HISTORY = [
  bet('open-a', { date: at(13) }),
  bet('open-b', { date: at(12), team: 'Bills' }),
  bet('open-parlay', {
    date: at(11), isParlay: true, team: 'Chiefs', betType: 'Moneyline', odds: '+600', toWin: 60,
    parlayLegs: [
      { id: 'l1', team: 'Chiefs', betType: 'Moneyline', status: 'win' },
      { id: 'l2', team: 'Travis Kelce', betType: '1+ Touchdown', status: 'loss' },
      { id: 'l3', team: 'Patrick Mahomes', betType: 'O250.5 Passing Yards', status: 'pending' },
    ],
  }),
  bet('won', { date: at(10), status: 'win', profit: 15 }),
  bet('lost', { date: at(9), team: 'Ravens', status: 'loss', profit: -10 }),
  bet('pushed', { date: at(8), team: 'Bills', status: 'push', profit: 0 }),
];

async function stored(): Promise<Record<string, { status: string; profit: number; legs: string[] | null }>> {
  const raw = JSON.parse((await AsyncStorage.getItem('@summr_bets'))!) as
    { id: string; status: string; profit: number; parlayLegs: { status: string }[] | null }[];
  return Object.fromEntries(raw.map(b => [b.id, { status: b.status, profit: b.profit, legs: b.parlayLegs?.map(l => l.status) ?? null }]));
}

async function open() {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_bets', JSON.stringify(HISTORY));
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  const BetsScreen = require('@/app/(tabs)/bets/index').default as React.ComponentType;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider><BetsScreen /></ThemeProvider></AppProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByTestId('bet-card-open-a')).toBeTruthy());
  return view;
}

/** A swipe `dx` points across, let go there. */
async function swipe(id: string, dx: number, velocityX = 0) {
  await act(async () => {
    fireGestureHandler(getByGestureTestId(`settle-${id}`), [
      { state: State.BEGAN, translationX: 0 },
      { state: State.ACTIVE, translationX: dx / 2 },
      { state: State.ACTIVE, translationX: dx },
      { state: State.END, translationX: dx, velocityX },
    ]);
  });
  await act(async () => { await new Promise(r => setTimeout(r, 50)); });
}

async function done(view: ReturnType<typeof render>) {
  await act(async () => { await new Promise(r => setTimeout(r, 800)); });
  view.unmount();
}
test('swipe right to settle Won, left for Lost; a short swipe does nothing', async () => {
  const view = await open();
  await swipe('open-a', 60);
  expect((await stored())['open-a'].status).toBe('pending');

  await swipe('open-a', 240);
  // The colour behind goes the moment it's settled, so it doesn't tint the card sliding back.
  expect(screen.queryByTestId('settle-open-a-win')).toBeNull();
  await waitFor(async () => expect((await stored())['open-a']).toMatchObject({ status: 'win', profit: 15 }));

  await swipe('open-b', -240);
  await waitFor(async () => expect((await stored())['open-b']).toMatchObject({ status: 'loss', profit: -10 }));

  await done(view);
}, 60000);

test('a flick counts from half as far', async () => {
  const view = await open();
  await swipe('open-a', 60, 1500);
  await waitFor(async () => expect((await stored())['open-a'].status).toBe('win'));
  await done(view);
}, 60000);

test('a parlay settles as a whole, its legs left as they were', async () => {
  const view = await open();
  await swipe('open-parlay', 300);
  await waitFor(async () => expect((await stored())['open-parlay']).toMatchObject({ status: 'win', legs: ['win', 'loss', 'pending'] }));
  await done(view);
}, 60000);

test('pushed: left is Won, right is Lost; and nothing swipes while reordering or picking', async () => {
  const view = await open();
  await swipe('pushed', -240);
  await waitFor(() => expect(screen.getByText('Marked Won · Bills Moneyline')).toBeTruthy());
  expect((await stored()).pushed).toMatchObject({ status: 'win', profit: 15 });
  // Right from Won pushes it again; right from there is Lost.
  await swipe('pushed', 240);
  await waitFor(() => expect(screen.getByText('Marked Pushed · Bills Moneyline')).toBeTruthy());
  await swipe('pushed', 240);
  await waitFor(() => expect(screen.getByText('Marked Lost · Bills Moneyline')).toBeTruthy());
  expect((await stored()).pushed).toMatchObject({ status: 'loss', profit: -10 });

  // Reordering.
  await act(async () => { fireEvent.press(screen.getByTestId('reorder-mode-btn')); });
  await swipe('open-a', 240);
  await swipe('won', -240);
  expect((await stored())['open-a'].status).toBe('pending');
  expect((await stored()).won.status).toBe('win');
  await act(async () => { fireEvent.press(screen.getByTestId('reorder-mode-btn')); });

  // Picking bets to share.
  await act(async () => { fireEvent.press(screen.getByTestId('select-mode-btn')); });
  await swipe('open-a', 240);
  expect((await stored())['open-a'].status).toBe('pending');
  // Off again from the same icon.
  await act(async () => { fireEvent.press(screen.getByTestId('select-mode-btn')); });

  // And back to normal, it swipes.
  await swipe('open-a', 240);
  await waitFor(async () => expect((await stored())['open-a'].status).toBe('win'));
  await done(view);
}, 60000);

test('what a swipe each way does, from what the bet is now', () => {
  expect(swipeTargets('pending')).toEqual({ right: 'win', left: 'loss' });
  expect(swipeTargets('win')).toEqual({ right: 'push', left: 'pending' });
  expect(swipeTargets('loss')).toEqual({ right: 'pending', left: 'push' });
  expect(swipeTargets('push')).toEqual({ right: 'loss', left: 'win' });
  const results = ['win', 'loss', 'push', 'pending'] as const;
  expect(results.map(r => RESULT_LOOKS[r].label)).toEqual(['WON', 'LOST', 'PUSHED', 'OPEN']);
  expect(results.map(r => resultColor(DarkColors, r))).toEqual([DarkColors.win, DarkColors.loss, DarkColors.push, DarkColors.pending]);
});

test('settled, the other way takes a bet back to Open; the same way again pushes it', async () => {
  const view = await open();
  const bar = (text: string) => waitFor(() => expect(screen.getByText(text)).toBeTruthy());

  // Won: left, back to Open.
  await swipe('won', -240);
  await bar('Marked Open · Chiefs Moneyline');
  expect((await stored()).won).toMatchObject({ status: 'pending', profit: 0 });
  // Right, Won again; right again, a push.
  await swipe('won', 240);
  await bar('Marked Won · Chiefs Moneyline');
  expect((await stored()).won).toMatchObject({ status: 'win', profit: 15 });
  await swipe('won', 240);
  await bar('Marked Pushed · Chiefs Moneyline');
  expect((await stored()).won).toMatchObject({ status: 'push', profit: 0 });
  // Undone: Won, as it was.
  await act(async () => { fireEvent.press(screen.getByTestId('settle-undo')); });
  await waitFor(async () => expect((await stored()).won).toMatchObject({ status: 'win', profit: 15 }));

  // Lost: right, back to Open; left twice, a push.
  await swipe('lost', 240);
  await bar('Marked Open · Ravens Moneyline');
  expect((await stored()).lost).toMatchObject({ status: 'pending', profit: 0 });
  await swipe('lost', -240);
  await bar('Marked Lost · Ravens Moneyline');
  expect((await stored()).lost).toMatchObject({ status: 'loss', profit: -10 });
  await swipe('lost', -240);
  await bar('Marked Pushed · Ravens Moneyline');
  expect((await stored()).lost).toMatchObject({ status: 'push', profit: 0 });

  await done(view);
}, 60000);

test('an open bet swiped right twice is a push, and left twice', async () => {
  const view = await open();
  await swipe('open-a', 240);
  await waitFor(() => expect(screen.getByText('Marked Won · Chiefs Moneyline')).toBeTruthy());
  await swipe('open-a', 240);
  await waitFor(() => expect(screen.getByText('Marked Pushed · Chiefs Moneyline')).toBeTruthy());
  expect((await stored())['open-a']).toMatchObject({ status: 'push', profit: 0 });

  await swipe('open-b', -240);
  await waitFor(() => expect(screen.getByText('Marked Lost · Bills Moneyline')).toBeTruthy());
  await swipe('open-b', -240);
  await waitFor(() => expect(screen.getByText('Marked Pushed · Bills Moneyline')).toBeTruthy());
  expect((await stored())['open-b']).toMatchObject({ status: 'push', profit: 0 });
  await done(view);
}, 60000);

test('a swipe can be undone from the bar it leaves, which goes after a few seconds', async () => {
  const view = await open();
  const before = (JSON.parse((await AsyncStorage.getItem('@summr_bets'))!) as { id: string; updatedAt: string }[])
    .find(b => b.id === 'open-a')!.updatedAt;
  await swipe('open-a', 240);
  await waitFor(() => expect(screen.getByTestId('settle-undo-bar')).toBeTruthy());
  expect(screen.getByText('Marked Won · Chiefs Moneyline')).toBeTruthy();
  expect((await stored())['open-a'].status).toBe('win');

  await act(async () => { fireEvent.press(screen.getByTestId('settle-undo')); });
  await waitFor(async () => expect((await stored())['open-a']).toMatchObject({ status: 'pending', profit: 0 }));
  const raw = JSON.parse((await AsyncStorage.getItem('@summr_bets'))!) as { id: string; updatedAt: string }[];
  expect(raw.find(b => b.id === 'open-a')!.updatedAt).toBe(before);
  expect(screen.queryByTestId('settle-undo-bar')).toBeNull();

  // A parlay reads as one; and the bar goes by itself.
  await swipe('open-parlay', -240);
  await waitFor(() => expect(screen.getByText('Marked Lost · 3-leg parlay')).toBeTruthy());
  await act(async () => { await new Promise(r => setTimeout(r, 5300)); });
  expect(screen.queryByTestId('settle-undo-bar')).toBeNull();
  expect((await stored())['open-parlay'].status).toBe('loss');
  await done(view);
}, 60000);
