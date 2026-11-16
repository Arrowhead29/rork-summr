import React from 'react';
import { render, fireEvent, waitFor, screen, act, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { boostPercent } from '@/utils/notes';
import { calculateBoostExtra } from '@/utils/calculations';
import type { Bet } from '@/types/bet';

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn(), navigate: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => ({}),
}));

const date = '2025-10-05T17:00:00.000Z';
const bet = (id: string, fields: object) => ({
  id, sport: 'Football', league: 'NFL', team: 'Chiefs', player: null, betType: 'Moneyline', odds: '+100', amount: 10, toWin: 10,
  profit: 0, status: 'win', sportsbook: 'DraftKings', isParlay: false, parlayLegs: null, note: null, isFreeBet: false,
  freeBetAmount: 0, date, createdAt: date, updatedAt: date, ...fields,
});
const BETS = [
  // 50% on $15 won: $5 of it the boost's.
  bet('b1', { note: '50% Boost', toWin: 15, profit: 15, sportsbook: 'FanDuel' }),
  // 30% on $26: $6 — with another note beside it.
  bet('b2', { note: 'The Conglomerate · 30% Boost', toWin: 26, profit: 26 }),
  // As older notes put it: 33% on $13.30, $3.30.
  bet('b3', { note: '33% Profit Boost', toWin: 13.3, profit: 13.3 }),
  // Lost: a boost changes nothing.
  bet('b4', { note: '25% Boost', status: 'loss', profit: -10 }),
  // A boost that doesn't say how much, and a win with none.
  bet('b5', { note: 'Boost', toWin: 10, profit: 10 }),
  bet('b6', { toWin: 20, profit: 20 }),
];

async function openStats(bets: object[]) {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_bets', JSON.stringify(bets));
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  const StatsScreen = require('@/app/(tabs)/stats/index').default as React.ComponentType;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider><StatsScreen /></ThemeProvider></AppProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByText('All-Time Net')).toBeTruthy());
  return view;
}

async function done(view: ReturnType<typeof render>) {
  await act(async () => { await new Promise(r => setTimeout(r, 800)); });
  view.unmount();
}

const texts = (id: string) => within(screen.getByTestId(id)).UNSAFE_getAllByType(require('react-native').Text)
  .map(t => ([] as unknown[]).concat(t.props.children).join(''));

test('a boost, read from the notes', () => {
  expect(['30% Boost', '33.5% Boost', '30% Profit Boost', 'SGP · 50% Boost', 'Boost', 'Boosted', '30% Off', null, '']
    .map(boostPercent)).toEqual([30, 33.5, 30, 50, null, null, null, null, null]);
});

test('what boosts added: the winnings over what they would have been, on wins only', () => {
  const { extra, wins } = calculateBoostExtra(BETS as unknown as Bet[]);
  expect(wins).toBe(3);
  expect(Math.round(extra * 100) / 100).toBe(14.3);
  expect(calculateBoostExtra([])).toEqual({ extra: 0, wins: 0 });
});

test('Stats shows what boosts added, and for whatever is filtered', async () => {
  const view = await openStats(BETS);
  expect(texts('highlight-boosts')).toEqual(['Extra from Boosts', '3 boosted wins', '+$14.30']);

  // Just FanDuel: the one boosted win there.
  await act(async () => { fireEvent.press(screen.getByTestId('stats-filters-toggle')); });
  await act(async () => { fireEvent.press(screen.getByTestId('stats-book-FanDuel')); });
  await waitFor(() => expect(texts('highlight-boosts')).toEqual(['Extra from Boosts', '1 boosted win', '+$5.00']));
  await done(view);
}, 60000);

test('no boosted wins: no boost row', async () => {
  const view = await openStats(BETS.filter(b => b.id === 'b4' || b.id === 'b5' || b.id === 'b6'));
  expect(screen.getByTestId('highlight-biggest-win')).toBeTruthy();
  expect(screen.queryByTestId('highlight-boosts')).toBeNull();
  await done(view);
}, 60000);
