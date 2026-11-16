import React from 'react';
import { render, waitFor, screen, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import PromoSheet from '@/components/PromoSheet';

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => ({}),
}));

const date = '2026-09-28T17:00:00.000Z';
const promo = (id: string, maxBet: number) => ({
  id, sportsbook: 'DraftKings', leagues: ['NFL'], percentage: 30, maxBet, details: 'Any NFL game', createdAt: date, updatedAt: date,
});

function Providers({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider>{children}</ThemeProvider></AppProvider>
    </QueryClientProvider>
  );
}

async function seed(promos: object[]) {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  await AsyncStorage.setItem('@summr_bets', JSON.stringify([]));
  await AsyncStorage.setItem('@summr_promos', JSON.stringify(promos));
}

test('a max bet with cents shows both places on the promo card; a whole one stays whole', async () => {
  await seed([promo('a', 12.8), promo('b', 25), promo('c', 1250.5)]);
  const Promos = require('@/app/(tabs)/promos/index').default as React.ComponentType;
  const view = render(<Providers><Promos /></Providers>);
  await waitFor(() => expect(screen.getByText('$12.80')).toBeTruthy());
  expect(screen.queryByText('$12.8')).toBeNull();
  expect(screen.getByText('$25')).toBeTruthy();
  expect(screen.getByText('$1,250.50')).toBeTruthy();
  await act(async () => { await new Promise(r => setTimeout(r, 300)); });
  view.unmount();
});

test('editing a promo shows its max bet with both places', async () => {
  await seed([]);
  const view = render(<Providers><PromoSheet visible editingPromo={promo('a', 12.8) as never} onClose={() => {}} /></Providers>);
  await waitFor(() => expect(screen.getByDisplayValue('12.80')).toBeTruthy());
  view.unmount();
  const whole = render(<Providers><PromoSheet visible editingPromo={promo('b', 25) as never} onClose={() => {}} /></Providers>);
  await waitFor(() => expect(screen.getByDisplayValue('25')).toBeTruthy());
  whole.unmount();
});
