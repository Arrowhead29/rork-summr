import React from 'react';
import { Alert, AlertButton } from 'react-native';
import { render, fireEvent, waitFor, screen, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: () => mockBack(), push: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'b2' }),
}));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => false), shareAsync: jest.fn() }));

const date = '2026-09-28T17:00:00.000Z';
const bet = (id: string, team: string) => ({
  id, sport: 'Football', league: 'NFL', team, player: null, betType: 'Moneyline', odds: '+150', amount: 10, toWin: 15,
  profit: 0, status: 'pending', sportsbook: 'DraftKings', isParlay: false, parlayLegs: null, note: null, isFreeBet: false,
  freeBetAmount: 0, date, createdAt: date, updatedAt: date,
});

const ids = async () => (JSON.parse((await AsyncStorage.getItem('@summr_bets'))!) as { id: string }[]).map(b => b.id);
const wait = (ms: number) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const press = async (id: string) => { await act(async () => { fireEvent.press(screen.getByTestId(id)); }); };

async function open() {
  mockBack.mockClear();
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  await AsyncStorage.setItem('@summr_bets', JSON.stringify([bet('b1', 'Bills'), bet('b2', 'Chiefs'), bet('b3', 'Ravens')]));
  const BetDetail = require('@/app/bet-detail').default as React.ComponentType;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider><BetDetail /></ThemeProvider></AppProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByTestId('delete-bet')).toBeTruthy());
  return view;
}

test('deleting a bet asks first: Cancel keeps it, Delete closes the sheet and then it goes', async () => {
  let buttons: AlertButton[] = [];
  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, b) => { buttons = b ?? []; });
  const view = await open();

  await press('delete-bet');
  expect(alert).toHaveBeenCalledWith('Delete this bet?', 'It can’t be brought back.', expect.any(Array));
  expect(buttons.map(b => [b.text, b.style])).toEqual([['Cancel', 'cancel'], ['Delete', 'destructive']]);

  // Cancel: nothing changes, and the sheet stays.
  await act(async () => { buttons[0].onPress?.(); });
  await wait(400);
  expect(await ids()).toEqual(['b1', 'b2', 'b3']);
  expect(mockBack).not.toHaveBeenCalled();

  // Delete: the sheet slides away, then the bet goes, once. Checked by what
  // had happened when the bets were saved without it, rather than by reading
  // them back in time, which a busy machine can be too slow for.
  let closedBeforeSave: boolean | null = null;
  // The storage mock's own setItem, kept to put back and to pass each save on to.
  const save = AsyncStorage.setItem as jest.Mock;
  const setItem = save.getMockImplementation()!;
  save.mockImplementation((key: string, value: string) => {
    if (key === '@summr_bets' && closedBeforeSave === null) closedBeforeSave = mockBack.mock.calls.length > 0;
    return setItem(key, value);
  });
  await press('delete-bet');
  await act(async () => { buttons[1].onPress?.(); });
  await waitFor(async () => expect(await ids()).toEqual(['b1', 'b3']));
  expect(closedBeforeSave).toBe(true);
  expect(mockBack).toHaveBeenCalledTimes(1);
  save.mockImplementation(setItem);
  expect(screen.queryByTestId('delete-undo-bar')).toBeNull();

  alert.mockRestore();
  await wait(800);
  view.unmount();
}, 60000);

test('the sheet closes once, however many times its X is tapped', async () => {
  const view = await open();
  await press('close-detail');
  await press('close-detail');
  await wait(600);
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(await ids()).toEqual(['b1', 'b2', 'b3']);
  await wait(400);
  view.unmount();
}, 60000);
