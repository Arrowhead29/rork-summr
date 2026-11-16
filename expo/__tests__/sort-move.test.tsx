import React from 'react';
import { render, screen, act, fireEvent, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';

jest.mock('@/constants/motion', () => ({ ...jest.requireActual('@/constants/motion'), LOOPS_OFF: false }));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({}),
  usePathname: () => '/bets',
}));

const date = new Date().toISOString();
const base = {
  sport: 'Football', league: 'NFL', player: null, sportsbook: 'DraftKings', note: null,
  isFreeBet: false, freeBetAmount: 0, date, createdAt: date, updatedAt: date, isParlay: false, parlayLegs: null,
};
const bets = [
  { ...base, id: 'b1', team: 'Chiefs', betType: 'Moneyline', odds: '+120', amount: 25, toWin: 30, profit: 30, status: 'win' },
  { ...base, id: 'b2', team: 'Bills', betType: '-3.5', odds: '-110', amount: 11, toWin: 10, profit: 0, status: 'pending' },
  { ...base, id: 'b3', team: 'Heat', betType: '+4.5', odds: '-110', amount: 9.5, toWin: 8.64, profit: -9.5, status: 'loss' },
];

function Providers({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider>{children}</ThemeProvider></AppProvider>
    </QueryClientProvider>
  );
}

const touch = { persist: () => {}, nativeEvent: { pageX: 10, pageY: 10, locationX: 10, locationY: 10, timestamp: 0 } };
const wait = (ms: number) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const shownOrder = () => screen.queryAllByTestId(/^bet-card-b\d$/).map(n => n.props.testID.replace('bet-card-', ''));
const savedOrder = async () => (JSON.parse((await AsyncStorage.getItem('@summr_bets'))!) as { id: string }[]).map(b => b.id);

beforeEach(async () => {
  await AsyncStorage.clear();
  // Open Bets First off: this is about the order as moved by hand.
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true, openBetsFirst: false }));
  await AsyncStorage.setItem('@summr_bets', JSON.stringify(bets));
});

/**
 * A move with Sort shows at once, in the same draw as its glide, and is saved
 * a moment later, so the save's redraw of everything that reads the bets
 * can't hold the glide up. Sort's keys pop out, and go once Sort is off.
 */
test('a move shows at once, is saved a moment later, and a tap in Sort opens nothing', async () => {
  const Bets = require('@/app/(tabs)/bets/index').default as React.ComponentType;
  render(<Providers><Bets /></Providers>);
  await waitFor(() => expect(shownOrder()).toEqual(['b1', 'b2', 'b3']));

  await act(async () => { fireEvent.press(screen.getByTestId('reorder-mode-btn')); });
  await wait(50);
  // In Sort a tap on a slip opens nothing.
  const { router } = require('expo-router');
  await act(async () => { fireEvent.press(screen.getByTestId('bet-card-b1'), touch); });
  expect(router.push).not.toHaveBeenCalled();

  await act(async () => { fireEvent.press(screen.getByTestId('move-down-b1')); });
  expect(shownOrder()).toEqual(['b2', 'b1', 'b3']);
  await waitFor(async () => expect(await savedOrder()).toEqual(['b2', 'b1', 'b3']), { timeout: 3000 });
  expect(shownOrder()).toEqual(['b2', 'b1', 'b3']);

  // Two quick moves, the second while the first still glides: one save, in the order they leave.
  await act(async () => { fireEvent.press(screen.getByTestId('move-down-b2')); });
  expect(shownOrder()).toEqual(['b1', 'b2', 'b3']);
  await wait(60);
  await act(async () => { fireEvent.press(screen.getByTestId('move-down-b2')); });
  expect(shownOrder()).toEqual(['b1', 'b3', 'b2']);
  await waitFor(async () => expect(await savedOrder()).toEqual(['b1', 'b3', 'b2']), { timeout: 3000 });

  // Sort off: the keys shrink away past the list's edge.
  await act(async () => { fireEvent.press(screen.getByTestId('reorder-mode-btn')); });
  await wait(400);
  // Out of Sort, it opens the bet again.
  await act(async () => { fireEvent.press(screen.getByTestId('bet-card-b1'), touch); });
  expect(router.push).toHaveBeenCalledTimes(1);
}, 30000);
