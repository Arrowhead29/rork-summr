import React from 'react';
import { StyleSheet } from 'react-native';
import { render, waitFor, screen, act, fireEvent } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import AddBetSheet from '@/components/AddBetSheet';
import PromoSheet from '@/components/PromoSheet';

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'b1' }),
}));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => false), shareAsync: jest.fn() }));

const date = '2026-09-28T17:00:00.000Z';
const promo = {
  id: 'p1', sportsbook: 'DraftKings', leagues: ['NFL'], percentage: 30, maxBet: 25, details: 'Any NFL game', createdAt: date, updatedAt: date,
};
const bet = {
  id: 'b1', sport: 'Football', league: 'NFL', team: 'Chiefs', player: null, betType: 'Moneyline', odds: '+120', amount: 25,
  toWin: 30, profit: 0, status: 'pending', sportsbook: 'DraftKings', isParlay: false, parlayLegs: null, note: null,
  isFreeBet: false, freeBetAmount: 0, date, createdAt: date, updatedAt: date,
};

function Providers({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider>{children}</ThemeProvider></AppProvider>
    </QueryClientProvider>
  );
}

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  await AsyncStorage.setItem('@summr_bets', JSON.stringify([bet]));
  await AsyncStorage.setItem('@summr_promos', JSON.stringify([promo]));
});

const style = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style) as Record<string, unknown>;

/**
 * On iOS a view that changes size mid-slide is put back where its last render
 * had it, so what slides must never change size: the whole screen slides, and
 * the sheet in it — which the keyboard resizes — doesn't move by itself.
 */
function expectSlidByScreen(slide: string, sheet: string) {
  const s = style(slide);
  expect(s).toMatchObject({ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 });
  expect(s.transform).toEqual([{ translateY: expect.any(Number) }]);
  expect(screen.getByTestId(slide).props.pointerEvents).toBe('box-none');
  expect(style(sheet).transform).toBeUndefined();
}

test('Edit Promo slides as a whole screen, so the keyboard coming up mid-slide cannot lose it', async () => {
  const view = render(<Providers><PromoSheet visible editingPromo={promo} onClose={() => {}} /></Providers>);
  await waitFor(() => expect(screen.getByText('Save Changes')).toBeTruthy());
  expectSlidByScreen('promo-sheet-slide', 'promo-sheet');
  await act(async () => { await new Promise(r => setTimeout(r, 800)); });
  view.unmount();
}, 60000);

test('Add Bet and Edit Bet slide the same way', async () => {
  const one = render(<Providers><AddBetSheet visible onClose={() => {}} draft={null} /></Providers>);
  await waitFor(() => expect(screen.getByTestId('save-bet')).toBeTruthy());
  expectSlidByScreen('add-bet-slide', 'add-bet-sheet');
  one.unmount();

  const BetDetail = require('@/app/bet-detail').default as React.ComponentType;
  const two = render(<Providers><BetDetail /></Providers>);
  await waitFor(() => expect(screen.getByTestId('edit-bet-icon')).toBeTruthy());
  await act(async () => { fireEvent.press(screen.getByTestId('edit-bet-icon')); });
  await waitFor(() => expect(screen.getByTestId('save-edit-bet')).toBeTruthy());
  expectSlidByScreen('edit-bet-slide', 'edit-bet-sheet');
  await act(async () => { await new Promise(r => setTimeout(r, 800)); });
  two.unmount();
}, 60000);
