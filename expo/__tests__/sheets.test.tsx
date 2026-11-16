import React from 'react';
import { ScrollView, Text } from 'react-native';
import { render, fireEvent, waitFor, screen, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { Gift } from 'lucide-react-native';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { ModalSheet } from '@/components/SheetDrag';
import AddBetSheet from '@/components/AddBetSheet';
import PromoSheet from '@/components/PromoSheet';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: () => mockBack(), push: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'b1' }),
}));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => false), shareAsync: jest.fn() }));

const date = '2026-09-28T17:00:00.000Z';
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

const stored = async () => (JSON.parse((await AsyncStorage.getItem('@summr_bets'))!) as typeof bet[])[0];
const press = async (id: string) => { await act(async () => { fireEvent.press(screen.getByTestId(id)); }); };
const checked = (id: string) => screen.getByTestId(id).props.accessibilityState?.checked as boolean;
const wait = (ms: number) => act(async () => { await new Promise(r => setTimeout(r, ms)); });

/** A pull down by a sheet's top, `dy` points, let go there. */
async function pull(id: string, dy: number, velocityY = 0) {
  await act(async () => {
    fireGestureHandler(getByGestureTestId(id), [
      { state: State.BEGAN, translationY: 0 },
      { state: State.ACTIVE, translationY: dy / 2 },
      { state: State.ACTIVE, translationY: dy },
      { state: State.END, translationY: dy, velocityY },
    ]);
  });
}

beforeEach(async () => {
  mockBack.mockClear();
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  await AsyncStorage.setItem('@summr_bets', JSON.stringify([bet]));
});

async function openEdit() {
  const BetDetail = require('@/app/bet-detail').default as React.ComponentType;
  const view = render(<Providers><BetDetail /></Providers>);
  await waitFor(() => expect(screen.getByTestId('edit-bet-icon')).toBeTruthy());
  await press('edit-bet-icon');
  await waitFor(() => expect(screen.getByTestId('save-edit-bet')).toBeTruthy());
  return view;
}

test('a stake: cash, a free bet, or part free — one tap each, part free asking only for the free part', async () => {
  const view = await openEdit();
  // No gift icon; neither picked for a cash bet.
  expect(screen.UNSAFE_queryByType(Gift)).toBeNull();
  expect([checked('free-bet-toggle'), checked('part-free-toggle')]).toEqual([false, false]);
  expect(screen.queryByTestId('free-amount-input')).toBeNull();

  // Part free: the free part, under Risk, and what's left yours.
  await press('part-free-toggle');
  expect([checked('free-bet-toggle'), checked('part-free-toggle')]).toEqual([false, true]);
  await act(async () => { fireEvent.changeText(screen.getByTestId('free-amount-input'), '10'); });
  expect(screen.getByTestId('free-amount-hint').props.children).toBe('$15.00 of your own');
  await press('save-edit-bet');
  await waitFor(async () => expect(await stored()).toMatchObject({ freeBetAmount: 10, isFreeBet: false }));
  await wait(400);

  // Back in, it reads as it was saved.
  await press('edit-bet-icon');
  await waitFor(() => expect(checked('part-free-toggle')).toBe(true));
  expect(screen.getByTestId('free-amount-input').props.value).toBe('10');

  // A free bet: nothing more to fill in.
  await press('free-bet-toggle');
  expect([checked('free-bet-toggle'), checked('part-free-toggle')]).toEqual([true, false]);
  expect(screen.queryByTestId('free-amount-input')).toBeNull();
  await press('save-edit-bet');
  await waitFor(async () => expect(await stored()).toMatchObject({ freeBetAmount: 25, isFreeBet: true }));
  await wait(400);

  // Tapped again, back to cash.
  await press('edit-bet-icon');
  await waitFor(() => expect(checked('free-bet-toggle')).toBe(true));
  await press('free-bet-toggle');
  expect(checked('free-bet-toggle')).toBe(false);
  await press('save-edit-bet');
  await waitFor(async () => expect(await stored()).toMatchObject({ freeBetAmount: 0, isFreeBet: false }));
  await wait(800);
  view.unmount();
}, 60000);

test('pulled down by its top, the Edit Bet sheet closes; not far enough, it stays', async () => {
  const view = await openEdit();
  await pull('edit-bet-drag', 40);
  await wait(400);
  expect(screen.getByTestId('save-edit-bet')).toBeTruthy();
  await pull('edit-bet-drag', 220);
  await wait(600);
  expect(screen.queryByTestId('save-edit-bet')).toBeNull();
  // A quick flick does it from nearer the top.
  await press('edit-bet-icon');
  await waitFor(() => expect(screen.getByTestId('save-edit-bet')).toBeTruthy());
  await pull('edit-bet-drag', 60, 1500);
  await wait(600);
  expect(screen.queryByTestId('save-edit-bet')).toBeNull();
  await wait(800);
  view.unmount();
}, 60000);

test('the bet screen pulls down to close too', async () => {
  const BetDetail = require('@/app/bet-detail').default as React.ComponentType;
  const view = render(<Providers><BetDetail /></Providers>);
  await waitFor(() => expect(screen.getByTestId('edit-bet-icon')).toBeTruthy());
  await pull('detail-drag', 220);
  await waitFor(() => expect(mockBack).toHaveBeenCalled());
  await wait(400);
  view.unmount();
}, 60000);

test('Add Bet and Add Promo pull down to close', async () => {
  const closeBet = jest.fn();
  const one = render(<Providers><AddBetSheet visible onClose={closeBet} draft={null} /></Providers>);
  await waitFor(() => expect(screen.getByTestId('save-bet')).toBeTruthy());
  await pull('add-bet-drag', 30);
  await wait(400);
  expect(closeBet).not.toHaveBeenCalled();
  await pull('add-bet-drag', 220);
  await waitFor(() => expect(closeBet).toHaveBeenCalled());
  one.unmount();

  const closePromo = jest.fn();
  const two = render(<Providers><PromoSheet visible editingPromo={null} onClose={closePromo} /></Providers>);
  await waitFor(() => expect(screen.getByText('Save Promo')).toBeTruthy());
  await pull('promo-sheet-drag', 220);
  await waitFor(() => expect(closePromo).toHaveBeenCalled());
  two.unmount();
}, 60000);

test('a picker sheet pulls down to close; a short pull springs back', async () => {
  const onClose = jest.fn();
  const view = render(
    <Providers>
      <ModalSheet visible onClose={onClose} overlayStyle={{ flex: 1 }} contentStyle={{}} header={<Text>Leagues</Text>} testID="picker">
        <Text>NFL</Text>
      </ModalSheet>
    </Providers>,
  );
  expect(screen.getByText('NFL')).toBeTruthy();
  await pull('picker-drag', 50);
  expect(onClose).not.toHaveBeenCalled();
  await pull('picker-drag', 200);
  expect(onClose).toHaveBeenCalledTimes(1);
  // An upward drag isn't one.
  await pull('picker-drag', -200);
  expect(onClose).toHaveBeenCalledTimes(1);
  view.unmount();
}, 60000);

test('pulled down past the top of what is in it, a sheet closes too', async () => {
  const closePromo = jest.fn();
  const view = render(<Providers><PromoSheet visible editingPromo={null} onClose={closePromo} /></Providers>);
  await waitFor(() => expect(screen.getByText('Save Promo')).toBeTruthy());
  const content = screen.UNSAFE_getAllByType(ScrollView)[0];
  // Scrolling about, or a little stretch at the top: it stays.
  await act(async () => { fireEvent(content, 'scrollEndDrag', { nativeEvent: { contentOffset: { x: 0, y: 120 } } }); });
  await act(async () => { fireEvent(content, 'scrollEndDrag', { nativeEvent: { contentOffset: { x: 0, y: -30 } } }); });
  await wait(400);
  expect(closePromo).not.toHaveBeenCalled();
  // Pulled well past the top and let go: it closes.
  await act(async () => { fireEvent(content, 'scrollEndDrag', { nativeEvent: { contentOffset: { x: 0, y: -100 } } }); });
  await wait(400);
  expect(closePromo).toHaveBeenCalled();
  view.unmount();
}, 60000);
