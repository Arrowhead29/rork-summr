import React from 'react';
import { Alert, Keyboard } from 'react-native';
import { render, fireEvent, waitFor, screen, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import type { Bet } from '@/types/bet';

// On Add Bet and Edit Bet: a saved leg can be duplicated, and the keyboard put
// away from the sheet's header.
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => ({}),
  usePathname: () => '/bets',
}));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
jest.mock('@/constants/motion', () => ({ ...jest.requireActual('@/constants/motion'), motionReduced: () => true }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => false), shareAsync: jest.fn() }));

const now = new Date();
const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12).toISOString();
const bet = (id: string, fields: Partial<Bet> = {}): Bet => ({
  id, sport: 'Football', league: 'NFL', team: id.toUpperCase(), player: null, betType: 'Moneyline', odds: '+100', amount: 10, toWin: 10,
  profit: 0, status: 'pending', sportsbook: 'DraftKings', isParlay: false, parlayLegs: null, note: null, isFreeBet: false,
  freeBetAmount: 0, date: today, createdAt: today, updatedAt: today, ...fields,
});

async function seed(bets: Bet[]) {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_bets', JSON.stringify(bets));
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
}

function show(node: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider>{node}</ThemeProvider></AppProvider>
    </QueryClientProvider>,
  );
}

const press = async (id: string) => { await act(async () => { fireEvent.press(screen.getByTestId(id), { nativeEvent: { pageX: 0, pageY: 0 } }); }); };
const type = async (id: string, text: string) => { await act(async () => { fireEvent.changeText(screen.getByTestId(id), text); }); };
const wait = (ms: number) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const savedBets = async () => JSON.parse((await AsyncStorage.getItem('@summr_bets')) ?? '[]') as Bet[];
const duplicateKeys = () => screen.queryAllByTestId(/^leg-duplicate-/).map(k => k.props.testID as string);

let alert: jest.SpyInstance;
beforeEach(() => { alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {}); });
afterEach(() => alert.mockRestore());

test('Add Bet: a duplicated leg comes in under its own, open to change; Cancel throws it away, Save Leg keeps it', async () => {
  await seed([bet('old1', { status: 'win', profit: 10 })]);
  const AddBetSheet = require('@/components/AddBetSheet').default as React.ComponentType<{ visible: boolean; onClose: () => void }>;
  const view = show(<AddBetSheet visible onClose={jest.fn()} />);
  await waitFor(() => expect(screen.getByTestId('save-bet')).toBeTruthy());

  // Two legs, saved.
  await type('leg-team-0', 'Patrick Mahomes');
  await type('leg-bettype-0', 'Over 250.5 Pass Yds');
  await press('save-leg-0');
  await press('add-leg');
  await type('leg-team-1', 'Travis Kelce');
  await type('leg-bettype-1', 'Over 60.5 Rec Yds');
  await press('save-leg-1');
  expect(duplicateKeys()).toHaveLength(2);

  // The first one duplicated: the copy's under it, ahead of the second, with the same player and line.
  await press(duplicateKeys()[0]);
  expect(screen.getByTestId('leg-team-1').props.value).toBe('Patrick Mahomes');
  expect(screen.getByTestId('leg-bettype-1').props.value).toBe('Over 250.5 Pass Yds');
  // While it's open, there's no Add Leg.
  expect(screen.queryByTestId('add-leg')).toBeNull();

  // Cancel: the copy's gone and the two are as they were.
  await press('cancel-leg-1');
  expect(screen.queryByTestId('leg-team-1')).toBeNull();
  expect(screen.getAllByTestId(/^leg-row-/)).toHaveLength(2);

  // Again, with the line changed, and saved.
  await press(duplicateKeys()[0]);
  await type('leg-bettype-1', 'Over 1.5 Pass TD');
  await press('save-leg-1');
  expect(screen.getAllByTestId(/^leg-row-/)).toHaveLength(3);

  // The rest of the bet, and Save: three legs, the copy second.
  await act(async () => { fireEvent.press(screen.getAllByTestId(/^book-shortcut/)[0]); });
  await act(async () => { fireEvent.press(screen.getAllByTestId(/^league-shortcut/)[0]); });
  await type('stake-input', '10');
  await type('towin-input', '90');
  await press('save-bet');
  await waitFor(async () => expect((await savedBets()).length).toBe(2));
  const added = (await savedBets()).find(b => b.id !== 'old1')!;
  expect(added.isParlay).toBe(true);
  expect(added.parlayLegs!.map(l => [l.team, l.betType])).toEqual([
    ['Patrick Mahomes', 'Over 250.5 Pass Yds'],
    ['Patrick Mahomes', 'Over 1.5 Pass TD'],
    ['Travis Kelce', 'Over 60.5 Rec Yds'],
  ]);
  // Each its own leg.
  expect(new Set(added.parlayLegs!.map(l => l.id)).size).toBe(3);
  await wait(600);
  view.unmount();
}, 60000);

test('Edit Bet: a duplicated leg comes in under its own and starts pending, whatever the one it came from did', async () => {
  await seed([bet('p1', {
    team: null, betType: 'Parlay', odds: '+260', isParlay: true,
    parlayLegs: [
      { id: 'l1', team: 'Chiefs', betType: 'Moneyline', status: 'win' },
      { id: 'l2', team: 'Bills', betType: '-3.5', status: 'pending' },
    ],
  })]);
  const EditBetSheet = require('@/components/EditBetSheet').default as React.ComponentType<{ betId: string | null; onClose: () => void }>;
  const view = show(<EditBetSheet betId="p1" onClose={jest.fn()} />);
  await waitFor(() => expect(screen.getByTestId('leg-duplicate-l1')).toBeTruthy());

  await press('leg-duplicate-l1');
  expect(screen.getByTestId('leg-team-1').props.value).toBe('Chiefs');
  expect(screen.getByTestId('leg-bettype-1').props.value).toBe('Moneyline');
  await type('leg-bettype-1', '-2.5');
  await press('save-leg-1');

  await press('save-edit-bet');
  await waitFor(async () => expect((await savedBets())[0].parlayLegs).toHaveLength(3));
  const legs = (await savedBets())[0].parlayLegs!;
  expect(legs.map(l => [l.team, l.betType, l.status])).toEqual([
    ['Chiefs', 'Moneyline', 'win'],
    ['Chiefs', '-2.5', 'pending'],
    ['Bills', '-3.5', 'pending'],
  ]);
  expect(legs[1].id).not.toBe('l1');
  await wait(600);
  view.unmount();
}, 60000);

test('Add Bet and Edit Bet: while the keyboard is up, a key in the header puts it away', async () => {
  const listeners: Record<string, (() => void)[]> = {};
  const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation((...args: unknown[]) => {
    const [name, fn] = args as [string, () => void];
    (listeners[name] ??= []).push(fn);
    return { remove: () => {} } as never;
  });
  const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  const keyboard = async (event: 'keyboardWillShow' | 'keyboardWillHide') => {
    await act(async () => { (listeners[event] ?? []).forEach(f => f()); });
  };

  await seed([bet('b1')]);
  const AddBetSheet = require('@/components/AddBetSheet').default as React.ComponentType<{ visible: boolean; onClose: () => void }>;
  const EditBetSheet = require('@/components/EditBetSheet').default as React.ComponentType<{ betId: string | null; onClose: () => void }>;
  const sheets: [React.ReactElement, string][] = [
    [<AddBetSheet key="add" visible onClose={jest.fn()} />, 'save-bet'],
    [<EditBetSheet key="edit" betId="b1" onClose={jest.fn()} />, 'save-edit-bet'],
  ];
  for (const [sheet, ready] of sheets) {
    dismiss.mockClear();
    const view = show(sheet);
    await waitFor(() => expect(screen.getByTestId(ready)).toBeTruthy());
    expect(screen.queryByTestId('hide-keyboard')).toBeNull();
    await keyboard('keyboardWillShow');
    expect(screen.getByTestId('hide-keyboard')).toBeTruthy();
    await press('hide-keyboard');
    expect(dismiss).toHaveBeenCalledTimes(1);
    await keyboard('keyboardWillHide');
    expect(screen.queryByTestId('hide-keyboard')).toBeNull();
    await wait(400);
    view.unmount();
  }
  dismiss.mockRestore();
  spy.mockRestore();
}, 60000);
