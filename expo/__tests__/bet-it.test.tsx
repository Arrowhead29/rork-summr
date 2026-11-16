import React from 'react';
import { render, fireEvent, waitFor, screen, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import PromoSheet from '@/components/PromoSheet';

// Bet It is gone from a promo's sheet; Save Changes, a ringed key now, still saves what was changed.
jest.mock('expo-router', () => {
  const Tabs = () => null;
  Tabs.Screen = () => null;
  return {
    Tabs,
    Stack: { Screen: () => null },
    router: { replace: jest.fn(), back: jest.fn(), push: jest.fn(), canGoBack: () => false },
    useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
    usePathname: () => '/promos',
    useLocalSearchParams: () => ({}),
  };
});

const date = '2026-09-28T17:00:00.000Z';
const promo = (id: string, book: string, fields: object = {}) => ({
  id, sportsbook: book, leagues: ['NFL'], percentage: 30, maxBet: 25, details: 'Any NFL game', createdAt: date, updatedAt: date, ...fields,
});
const press = async (id: string) => { await act(async () => { fireEvent.press(screen.getByTestId(id)); }); };
const wait = (ms: number) => act(async () => { await new Promise(r => setTimeout(r, ms)); });

test('an existing promo has no Bet It, and Save Changes saves a change', async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  await AsyncStorage.setItem('@summr_bets', JSON.stringify([]));
  await AsyncStorage.setItem('@summr_promos', JSON.stringify([promo('p2', 'FanDuel', { percentage: 25 })]));
  const TabLayout = require('@/app/(tabs)/_layout').default as React.ComponentType;
  const Promos = require('@/app/(tabs)/promos/index').default as React.ComponentType;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider><TabLayout /><Promos /></ThemeProvider></AppProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByTestId('promo-reorder-btn')).toBeTruthy());
  await act(async () => { fireEvent.press(screen.getByTestId('promo-card-p2'), { nativeEvent: { pageX: 0, pageY: 0 } }); });
  await waitFor(() => expect(screen.getByTestId('promo-live-toggle')).toBeTruthy());
  expect(screen.queryByTestId('promo-bet-it')).toBeNull();
  expect(screen.queryByText('Bet It')).toBeNull();
  await press('promo-live-toggle');
  await act(async () => { fireEvent.press(screen.getByText('Save Changes')); });
  await waitFor(async () => {
    const saved = JSON.parse((await AsyncStorage.getItem('@summr_promos'))!) as { id: string; live?: boolean }[];
    expect(saved[0]).toMatchObject({ id: 'p2', live: true });
  });
  await wait(800);
  view.unmount();
}, 60000);

test('a new promo has nothing to bet either', async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider><PromoSheet visible editingPromo={null} onClose={() => {}} /></ThemeProvider></AppProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByText('Save Promo')).toBeTruthy());
  expect(screen.queryByTestId('promo-bet-it')).toBeNull();
  await wait(400);
  view.unmount();
}, 60000);
