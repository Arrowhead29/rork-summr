import React from 'react';
import { render, fireEvent, waitFor, screen, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';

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

test('Stats filters by what a note says', async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_bets', JSON.stringify([
    bet('c1', { note: 'The Conglomerate', toWin: 50, status: 'win' }),
    bet('c2', { note: 'The Conglomerate · 30% Boost', status: 'loss' }),
    bet('b1', { note: '30% Boost', toWin: 100, status: 'win' }),
    bet('n1', { status: 'win', toWin: 7 }),
  ]));
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  const StatsScreen = require('@/app/(tabs)/stats/index').default as React.ComponentType;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider><StatsScreen /></ThemeProvider></AppProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByText('All-Time Net')).toBeTruthy());
  const net = () => String(screen.getByTestId('stats-net').props.accessibilityLabel);
  expect(net()).toContain('+$147.00');

  await act(async () => { fireEvent.press(screen.getByTestId('stats-filters-toggle')); });
  await act(async () => { fireEvent.changeText(screen.getByTestId('stats-note-input'), 'conglomerate'); });
  await waitFor(() => expect(screen.getByText('Filtered Net')).toBeTruthy());
  // Won 50, lost 10: a note with more in it counts, and case doesn't matter.
  expect(net()).toContain('+$40.00');
  expect(screen.getByText('Note: conglomerate')).toBeTruthy();
  expect(screen.getAllByText('Filters (1)').length).toBeGreaterThan(0);

  // Any part of a note.
  await act(async () => { fireEvent.changeText(screen.getByTestId('stats-note-input'), 'boost '); });
  await waitFor(() => expect(net()).toContain('+$90.00'));

  // Cleared from its chip.
  await act(async () => { fireEvent.press(screen.getByTestId('stats-clear-note')); });
  await waitFor(() => expect(screen.getByText('All-Time Net')).toBeTruthy());
  expect(screen.getByTestId('stats-note-input').props.value).toBe('');

  await act(async () => { await new Promise(r => setTimeout(r, 800)); });
  view.unmount();
}, 60000);
