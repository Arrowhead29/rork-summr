import React from 'react';
import { Alert } from 'react-native';
import { render, fireEvent, waitFor, screen, act, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import type { Bet } from '@/types/bet';

// The polish round: no paywall, forms that say what's missing on the form itself,
// Open Bets First, slips in units, and the Scan Slip quick action.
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

async function seed(bets: Bet[], settings: Record<string, unknown> = {}) {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_bets', JSON.stringify(bets));
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true, ...settings }));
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
const wait = (ms: number) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const savedBets = async () => JSON.parse((await AsyncStorage.getItem('@summr_bets')) ?? '[]') as Bet[];

let alert: jest.SpyInstance;
beforeEach(() => { alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {}); });
afterEach(() => alert.mockRestore());

test('Add Bet: Save with nothing filled in names what is missing on the form, with no alert; then it saves, past 50 bets', async () => {
  // Sixty bets already: there's no free limit any more.
  await seed(Array.from({ length: 60 }, (_, i) => bet(`old${i}`, { status: 'win', profit: 10 })));
  const AddBetSheet = require('@/components/AddBetSheet').default as React.ComponentType<{ visible: boolean; onClose: () => void }>;
  const onClose = jest.fn();
  const view = show(<AddBetSheet visible onClose={onClose} />);
  await waitFor(() => expect(screen.getByTestId('save-bet')).toBeTruthy());

  await press('save-bet');
  expect(alert).not.toHaveBeenCalled();
  expect(screen.getByTestId('add-bet-needed').props.children).toBe('Still needed: a league, the line, the wager, what it wins.');

  // Filled in one at a time, each drops off the list.
  // A book first: the league shortcuts wait for it.
  await act(async () => { fireEvent.press(screen.getAllByTestId(/^book-shortcut/)[0]); });
  await act(async () => { fireEvent.press(screen.getAllByTestId(/^league-shortcut/)[0]); });
  await act(async () => { fireEvent.changeText(screen.getByTestId('leg-team-0'), 'Chiefs'); });
  await act(async () => { fireEvent.changeText(screen.getByTestId('leg-bettype-0'), 'Moneyline'); });
  expect(screen.getByTestId('add-bet-needed').props.children).toBe('Still needed: the wager, what it wins.');
  await act(async () => { fireEvent.changeText(screen.getByTestId('stake-input'), '10'); });
  // A filled-in amount keeps its name over it.
  expect(screen.getByText('Wager ($)')).toBeTruthy();
  await act(async () => { fireEvent.changeText(screen.getByTestId('towin-input'), '9.09'); });
  expect(screen.queryByTestId('add-bet-needed')).toBeNull();

  await press('save-bet');
  await waitFor(async () => expect((await savedBets()).length).toBe(61));
  expect(alert).not.toHaveBeenCalled();
  expect(screen.queryByText('Upgrade to Pro')).toBeNull();
  await wait(600);
  view.unmount();
}, 60000);

test('Edit Bet: an emptied wager is marked, and Save Changes waits for it', async () => {
  await seed([bet('b1', { amount: 25, toWin: 20, odds: '-125' })]);
  const EditBetSheet = require('@/components/EditBetSheet').default as React.ComponentType<{ betId: string | null; onClose: () => void }>;
  const onClose = jest.fn();
  const view = show(<EditBetSheet betId="b1" onClose={onClose} />);
  await waitFor(() => expect(screen.getByTestId('stake-input').props.value).toBe('25'));
  await act(async () => { fireEvent.changeText(screen.getByTestId('stake-input'), ''); });
  await press('save-edit-bet');
  expect(alert).not.toHaveBeenCalled();
  expect(screen.getByTestId('edit-bet-needed').props.children).toBe('Still needed: the wager.');
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => { fireEvent.changeText(screen.getByTestId('stake-input'), '30'); });
  await press('save-edit-bet');
  await waitFor(async () => expect((await savedBets())[0].amount).toBe(30));
  await wait(600);
  view.unmount();
}, 60000);

test('Add Promo: saved with no sportsbook says so on the form', async () => {
  await seed([]);
  const PromoSheet = require('@/components/PromoSheet').default as React.ComponentType<{ visible: boolean; editingPromo: null; onClose: () => void }>;
  const view = show(<PromoSheet visible editingPromo={null} onClose={jest.fn()} />);
  await waitFor(() => expect(screen.getByTestId('promo-save')).toBeTruthy());
  await press('promo-save');
  expect(alert).not.toHaveBeenCalled();
  expect(screen.getByTestId('promo-needed')).toBeTruthy();
  await wait(400);
  view.unmount();
}, 60000);

test('Open Bets First: in each day, open bets sit above the settled ones; off, the order is as saved', async () => {
  const order = [
    bet('won1', { status: 'win', profit: 10 }),
    bet('open1'),
    bet('lost1', { status: 'loss', profit: -10 }),
    bet('open2'),
  ];
  const BetsScreen = require('@/app/(tabs)/bets/index').default as React.ComponentType;
  const cards = () => screen.getAllByTestId(/^bet-card-/).map(c => c.props.testID as string);

  await seed(order, { openBetsFirst: true });
  let view = show(<BetsScreen />);
  await waitFor(() => expect(screen.getByTestId('bet-card-open2')).toBeTruthy());
  expect(cards()).toEqual(['bet-card-open1', 'bet-card-open2', 'bet-card-won1', 'bet-card-lost1']);
  await wait(400);
  view.unmount();

  await seed(order, { openBetsFirst: false });
  view = show(<BetsScreen />);
  await waitFor(() => expect(screen.getByTestId('bet-card-open2')).toBeTruthy());
  expect(cards()).toEqual(['bet-card-won1', 'bet-card-open1', 'bet-card-lost1', 'bet-card-open2']);
  await wait(400);
  view.unmount();
}, 60000);

test('the Bets card names its scope and follows the filter', async () => {
  await seed([bet('o1', { amount: 20, toWin: 25 }), bet('w1', { status: 'win', profit: 15 })]);
  const BetsScreen = require('@/app/(tabs)/bets/index').default as React.ComponentType;
  const view = show(<BetsScreen />);
  await waitFor(() => expect(screen.getByTestId('bet-card-o1')).toBeTruthy());
  expect(screen.getByTestId('bets-summary-scope').props.children).toMatch(/today/i);
  await wait(400);
  view.unmount();
}, 60000);

test('in units, a slip reads in units too', async () => {
  await seed([bet('u1', { amount: 50, toWin: 45.45, odds: '-110' })], { trackingMode: 'units', unitSize: 25 });
  const BetsScreen = require('@/app/(tabs)/bets/index').default as React.ComponentType;
  const view = show(<BetsScreen />);
  await waitFor(() => expect(within(screen.getByTestId('bet-card-u1')).getByText('2u to win 1.82u')).toBeTruthy());
  expect(within(screen.getByTestId('bet-card-u1')).queryByText(/\$/)).toBeNull();
  await wait(400);
  view.unmount();
}, 60000);

test('Scan Slip from the home screen: Add Bet opens straight onto the screenshots', async () => {
  await seed([]);
  const picker = ImagePicker.launchImageLibraryAsync as jest.Mock;
  picker.mockClear();
  picker.mockImplementationOnce(async () => ({ canceled: true, assets: null }));
  const AddBetSheet = require('@/components/AddBetSheet').default as React.ComponentType<{ visible: boolean; onClose: () => void; draft: object }>;
  const view = show(<AddBetSheet visible onClose={jest.fn()} draft={{ scan: true }} />);
  await waitFor(() => expect(picker).toHaveBeenCalledTimes(1));
  // Once only, for the one time it was asked.
  await wait(800);
  expect(picker).toHaveBeenCalledTimes(1);
  view.unmount();
}, 60000);

test('Open Bets First is on for a fresh install', async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  const { DEFAULT_SETTINGS } = require('@/types/bet');
  expect(DEFAULT_SETTINGS.openBetsFirst).toBe(true);
});

test('Add Bet: closed and opened again, nothing is marked missing', async () => {
  await seed([]);
  const AddBetSheet = require('@/components/AddBetSheet').default as React.ComponentType<{ visible: boolean; onClose: () => void }>;
  const view = show(<AddBetSheet visible onClose={jest.fn()} />);
  await waitFor(() => expect(screen.getByTestId('save-bet')).toBeTruthy());
  await press('save-bet');
  expect(screen.getByTestId('add-bet-needed')).toBeTruthy();
  view.rerender(
    <QueryClientProvider client={new QueryClient()}>
      <AppProvider><ThemeProvider><AddBetSheet visible={false} onClose={jest.fn()} /></ThemeProvider></AppProvider>
    </QueryClientProvider>,
  );
  view.unmount();
  const again = show(<AddBetSheet visible onClose={jest.fn()} />);
  await waitFor(() => expect(screen.getByTestId('save-bet')).toBeTruthy());
  expect(screen.queryByTestId('add-bet-needed')).toBeNull();
  await wait(400);
  again.unmount();
}, 60000);

test('the forms hide their save key while the keyboard is up, and bring it back after', async () => {
  const { Keyboard } = require('react-native');
  const listeners: Record<string, (() => void)[]> = {};
  const spy = jest.spyOn(Keyboard, 'addListener').mockImplementation((...args: unknown[]) => {
    const [name, fn] = args as [string, () => void];
    (listeners[name] ??= []).push(fn);
    return { remove: () => {} } as never;
  });
  await seed([]);
  const AddBetSheet = require('@/components/AddBetSheet').default as React.ComponentType<{ visible: boolean; onClose: () => void }>;
  const view = show(<AddBetSheet visible onClose={jest.fn()} />);
  await waitFor(() => expect(screen.getByTestId('save-bet')).toBeTruthy());
  // Hidden (display: none) things aren't found: the key's there only while the keyboard's down.
  const dockShown = () => screen.queryByTestId('save-bet') !== null;
  expect(dockShown()).toBe(true);
  await act(async () => { (listeners.keyboardWillShow ?? []).forEach(f => f()); });
  expect(dockShown()).toBe(false);
  await act(async () => { (listeners.keyboardWillHide ?? []).forEach(f => f()); });
  expect(dockShown()).toBe(true);
  spy.mockRestore();
  await wait(400);
  view.unmount();
}, 60000);

test('the Rafters: its own back key goes back, and its eye turns Privacy Mode on and off', async () => {
  const { router } = require('expo-router');
  await seed([bet('w1', { status: 'win', profit: 50, odds: '+400', amount: 12.5, toWin: 50 })]);
  // The screen's header keys, drawn as the header would draw them.
  const Stack = require('expo-router').Stack;
  const keys: React.ReactNode[] = [];
  Stack.Screen = ({ options }: { options: { headerLeft?: () => React.ReactNode; headerRight?: () => React.ReactNode } }) => {
    keys.length = 0;
    if (options.headerLeft) keys.push(<React.Fragment key="l">{options.headerLeft()}</React.Fragment>);
    if (options.headerRight) keys.push(<React.Fragment key="r">{options.headerRight()}</React.Fragment>);
    return <>{keys}</>;
  };
  const Rafters = require('@/app/rafters').default as React.ComponentType;
  const view = show(<Rafters />);
  await waitFor(() => expect(screen.getByTestId('bet-card-w1')).toBeTruthy());
  await press('rafters-back');
  expect(router.back).toHaveBeenCalled();
  expect(within(screen.getByTestId('rafters-plaque-1')).getByText(/won \$50/)).toBeTruthy();
  await press('rafters-privacy');
  await waitFor(() => expect(screen.getByTestId('rafters-privacy').props.accessibilityState).toMatchObject({ checked: true }));
  expect(within(screen.getByTestId('rafters-plaque-1')).queryByText(/\$/)).toBeNull();
  await press('rafters-privacy');
  await waitFor(() => expect(screen.getByTestId('rafters-privacy').props.accessibilityState).toMatchObject({ checked: false }));
  await wait(400);
  view.unmount();
}, 60000);

test('opening the app after onboarding never passes through it, even for a moment', async () => {
  const { router } = require('expo-router');
  (router.replace as jest.Mock).mockClear();
  await seed([bet('b1')]);
  const Dashboard = require('@/app/(tabs)/(dashboard)/index').default as React.ComponentType;
  const view = show(<Dashboard />);
  await waitFor(() => expect(screen.getByTestId('dashboard-net')).toBeTruthy());
  await wait(600);
  expect(router.replace).not.toHaveBeenCalledWith('/onboarding');
  view.unmount();

  // A fresh install still goes there.
  await AsyncStorage.clear();
  const fresh = show(<Dashboard />);
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/onboarding'));
  await wait(300);
  fresh.unmount();
}, 60000);
