import React from 'react';
import { StyleSheet } from 'react-native';
import { render, fireEvent, waitFor, screen, act, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Eye, EyeOff } from 'lucide-react-native';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { DarkColors } from '@/constants/colors';

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => ({}),
}));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
// Moves go straight to where they end, so a test can see where that is.
jest.mock('@/constants/motion', () => ({ ...jest.requireActual('@/constants/motion'), motionReduced: () => true }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => false), shareAsync: jest.fn() }));

test('the privacy button is always the eye, and teal while privacy is on', async () => {
  await AsyncStorage.clear();
  const now = new Date().toISOString();
  await AsyncStorage.setItem('@summr_bets', JSON.stringify([{
    id: 'b1', sport: 'Football', league: 'NFL', team: 'Chiefs', player: null, betType: 'Moneyline', odds: '-150', amount: 1500,
    toWin: 1000, profit: 0, status: 'pending', sportsbook: 'DraftKings', isParlay: false, parlayLegs: null, note: null,
    isFreeBet: false, freeBetAmount: 0, date: now, createdAt: now, updatedAt: now,
  }]));
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  const BetsScreen = require('@/app/(tabs)/bets/index').default as React.ComponentType;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider><BetsScreen /></ThemeProvider></AppProvider>
    </QueryClientProvider>,
  );
  const toggle = () => within(screen.getByTestId('privacy-mode-toggle'));
  // The stake fades and its odds slide into its place, without the slip being redrawn: it's still there, unseen.
  const stakeShown = () => (StyleSheet.flatten(screen.getByTestId('bet-stake-b1').props.style) as { opacity: number }).opacity;
  const eye = () => toggle().UNSAFE_getByType(Eye).props.color as string;
  // Settings loaded (until then amounts are kept hidden).
  await waitFor(() => expect(screen.getByText('$1,500 to win $1,000')).toBeTruthy());

  // Always the eye, never the struck-through one: grey while off…
  expect(toggle().UNSAFE_queryByType(EyeOff)).toBeNull();
  expect(eye()).not.toBe(DarkColors.gradientTeal);

  // …teal while on.
  await act(async () => { fireEvent.press(screen.getByTestId('privacy-mode-toggle')); });
  await waitFor(() => expect(stakeShown()).toBe(0));
  expect(toggle().UNSAFE_queryByType(EyeOff)).toBeNull();
  expect(eye()).toBe(DarkColors.gradientTeal);

  // Off again.
  await act(async () => { fireEvent.press(screen.getByTestId('privacy-mode-toggle')); });
  await waitFor(() => expect(stakeShown()).toBe(1));
  expect(eye()).not.toBe(DarkColors.gradientTeal);

  await act(async () => { await new Promise(r => setTimeout(r, 800)); });
  view.unmount();
}, 60000);
