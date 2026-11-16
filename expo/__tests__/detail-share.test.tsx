import React from 'react';
import { StyleSheet } from 'react-native';
import { render, fireEvent, waitFor, screen, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'b1' }),
}));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => false), shareAsync: jest.fn() }));

const date = '2026-09-28T17:00:00.000Z';

test('a bet can be shared from its own screen', async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_bets', JSON.stringify([{
    id: 'b1', sport: 'Football', league: 'NFL', team: 'Chiefs', player: null, betType: 'Moneyline', odds: '+150', amount: 10,
    toWin: 15, profit: 15, status: 'win', sportsbook: 'DraftKings', isParlay: false, parlayLegs: null, note: 'The Conglomerate',
    isFreeBet: false, freeBetAmount: 0, date, createdAt: date, updatedAt: date,
  }]));
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  const BetDetail = require('@/app/bet-detail').default as React.ComponentType;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider><BetDetail /></ThemeProvider></AppProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByTestId('share-bet')).toBeTruthy());
  expect(screen.queryByText('Share Bet')).toBeNull();
  await act(async () => { fireEvent.press(screen.getByTestId('share-bet')); });
  // One bet: said in the singular.
  expect(screen.getByText('Share Bet')).toBeTruthy();
  expect(screen.getByTestId('export-btn')).toBeTruthy();
  // A handle at the top, as the other sheets have.
  const handle = StyleSheet.flatten(screen.getByTestId('share-sheet-handle').props.style);
  expect(handle).toMatchObject({ width: 40, height: 4, borderRadius: 2, alignSelf: 'center' });
  await act(async () => { fireEvent.press(screen.getByTestId('share-sheet-close')); });
  expect(screen.queryByText('Share Bet')).toBeNull();
  await act(async () => { await new Promise(r => setTimeout(r, 800)); });
  view.unmount();
}, 60000);
