import React from 'react';
import { render, screen, act, fireEvent, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({}),
  usePathname: () => '/bets',
}));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => false), shareAsync: jest.fn() }));

const date = new Date().toISOString();
const base = {
  sport: 'Football', player: null, sportsbook: 'DraftKings', note: null, odds: '+100', amount: 10, toWin: 10, profit: 0,
  status: 'pending', isFreeBet: false, freeBetAmount: 0, date, createdAt: date, updatedAt: date, isParlay: false, parlayLegs: null,
};
const bets = [
  { ...base, id: 'b1', league: 'NFL', team: 'Chiefs', betType: 'Moneyline' },
  { ...base, id: 'b2', league: 'NFL, NBA', team: null, betType: 'Parlay', isParlay: true,
    parlayLegs: [{ id: 'l1', team: 'Chiefs', betType: 'ML', status: 'pending' }, { id: 'l2', team: 'Lakers', betType: 'ML', status: 'pending' }] },
  { ...base, id: 'b3', league: 'NBA', sport: 'Basketball', team: 'Heat', betType: '+4.5' },
];

function Providers({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider>{children}</ThemeProvider></AppProvider>
    </QueryClientProvider>
  );
}
const shown = () => screen.queryAllByTestId(/^bet-card-b\d$/).map(n => n.props.testID.replace('bet-card-', '')).sort();

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  await AsyncStorage.setItem('@summr_bets', JSON.stringify(bets));
});

/**
 * The league chips are single leagues only; a bet across leagues has no chip
 * of its own, and shows under each of its leagues.
 */
test('league chips are single leagues, and a bet across leagues shows under each', async () => {
  const Bets = require('@/app/(tabs)/bets/index').default as React.ComponentType;
  render(<Providers><Bets /></Providers>);
  await waitFor(() => expect(shown()).toEqual(['b1', 'b2', 'b3']));
  await act(async () => { fireEvent.press(screen.getByTestId('filters-toggle')); });
  expect(screen.getByTestId('league-filter-NFL')).toBeTruthy();
  expect(screen.getByTestId('league-filter-NBA')).toBeTruthy();
  expect(screen.queryByTestId('league-filter-NFL, NBA')).toBeNull();

  await act(async () => { fireEvent.press(screen.getByTestId('league-filter-NBA')); });
  await waitFor(() => expect(shown()).toEqual(['b2', 'b3']));
  await act(async () => { fireEvent.press(screen.getByTestId('league-filter-NFL')); });
  await waitFor(() => expect(shown()).toEqual(['b1', 'b2']));
});

/** On Add Bet, the league's shortcuts wait for the sportsbook, then take its row's place. */
test('league shortcuts show only once a sportsbook is picked', async () => {
  const AddBetSheet = require('@/components/AddBetSheet').default as React.ComponentType<{ visible: boolean; onClose: () => void; draft: null }>;
  render(<Providers><AddBetSheet visible onClose={jest.fn()} draft={null} /></Providers>);
  await waitFor(() => expect(screen.getAllByTestId(/^book-shortcut-/).length).toBeGreaterThan(0));
  expect(screen.queryAllByTestId(/^league-shortcut-/)).toHaveLength(0);
  await act(async () => { fireEvent.press(screen.getAllByTestId(/^book-shortcut-/)[0]); });
  expect(screen.queryAllByTestId(/^book-shortcut-/)).toHaveLength(0);
  expect(screen.getAllByTestId(/^league-shortcut-/).length).toBeGreaterThan(0);
});
