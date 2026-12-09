/**
 * The same crawl as native-driver.test, but with the phone's rules for the
 * native driver rather than the test's: outside tests, Animated throws if a
 * view it's driving can't be found ("Unable to locate attached view in the
 * native tree"), and a class component that has gone throws when it's looked
 * for. Tests normally paper over both. Here a view's handle is found the way
 * the phone finds it.
 */
jest.mock('react-native/Libraries/ReactNative/RendererProxy', () => {
  const actual = jest.requireActual('react-native/Libraries/ReactNative/RendererProxy');
  const tags = new WeakMap<object, number>();
  let next = 1001;
  const tagOf = (o: object) => { let t = tags.get(o); if (!t) { t = (next += 2); tags.set(o, t); } return t; };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mounted = (fiber: any) => { let f = fiber; while (f.return) f = f.return; return f.tag === 3; };
  return {
    ...actual,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    findNodeHandle: (inst: any) => {
      const stack = new Error().stack ?? '';
      // Only Animated's own lookups follow the phone's rules here.
      if (!/AnimatedProps/.test(stack)) return actual.findNodeHandle(inst);
      if (inst == null) throw new Error('Unable to locate attached view in the native tree (no instance)');
      (globalThis as any).__strictLookups = ((globalThis as any).__strictLookups ?? 0) + 1;
      if (typeof inst === 'number') return inst;
      // A host view (View, Text…): mocked here as a class, a real view on the phone, which always has its tag.
      const host = typeof inst.measure === 'function' && jest.isMockFunction(inst.measure);
      const fiber = inst._reactInternals;
      if (fiber && !host) {
        if (!mounted(fiber)) {
          // eslint-disable-next-line no-console
          console.log('UNMOUNTED LOOKUP', inst.constructor?.name, Object.keys(inst.props ?? {}).join(','), '\n', stack.split('\n').slice(1, 40).join('\n'));
          throw new Error('Unable to find node on an unmounted component.');
        }
        let f = fiber.child;
        while (f && typeof f.type !== 'string') f = f.child;
        if (!f) throw new Error('Unable to locate attached view in the native tree (' + inst.constructor?.name + ')');
      }
      return tagOf(inst);
    },
  };
});

import React from 'react';
import { render, waitFor, screen, act, fireEvent } from '@testing-library/react-native';
import type { ReactTestInstance } from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import MotionSync from '@/providers/MotionSync';

/**
 * The phone runs presses on the native driver and some layout moves (widths,
 * edges) on the JS driver. Mixed on one view, or one value used by both, the
 * app throws: that was the crash on Save Bet. Tests normally skip the loops and
 * the save animation; here everything runs, every screen is pressed all over,
 * and anything the native driver complains about fails it.
 */
jest.mock('@/constants/motion', () => ({ ...jest.requireActual('@/constants/motion'), LOOPS_OFF: false }));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'b2' }),
  usePathname: () => '/',
  useNavigation: () => ({ goBack: jest.fn() }),
}));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn(async () => 'file:///tmp/x.png') }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => false), shareAsync: jest.fn() }));

const date = new Date().toISOString();
const base = {
  sport: 'Football', league: 'NFL', player: null, sportsbook: 'DraftKings', note: null,
  isFreeBet: false, freeBetAmount: 0, date, createdAt: date, updatedAt: date,
};
const bets = [
  { ...base, id: 'b1', team: 'Chiefs', betType: 'Moneyline', odds: '+120', amount: 25, toWin: 30, profit: 30, status: 'win', isParlay: false, parlayLegs: null },
  { ...base, id: 'b2', team: null, betType: 'Parlay', odds: '+640', amount: 5, toWin: 32, profit: 0, status: 'pending', isParlay: true,
    parlayLegs: [
      { id: 'l1', team: 'Chiefs', betType: 'Moneyline', status: 'win' },
      { id: 'l2', team: 'Travis Kelce', betType: '1+ Touchdown', status: 'pending' },
      { id: 'l3', team: 'Bills', betType: '-3.5', status: 'loss' },
    ] },
  { ...base, id: 'b3', team: 'Heat', betType: '+4.5', odds: '-110', amount: 9.5, toWin: 8.64, profit: -9.5, status: 'loss', isParlay: false, parlayLegs: null },
];

function Providers({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider><MotionSync />{children}</ThemeProvider></AppProvider>
    </QueryClientProvider>
  );
}

const wait = (ms: number) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const touch = { persist: () => {}, nativeEvent: { pageX: 10, pageY: 10, locationX: 10, locationY: 10, timestamp: 0 } };

let errors: string[] = [];
let spy: jest.SpyInstance;
beforeEach(async () => {
  // A scroll view that Animated listens to (the Rafters' rail) is asked which view its scrolling
  // comes from. The phone's answers with its own tag; the test's stand-in answers nothing at all.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require('react-native').ScrollView.prototype.getScrollableNode as jest.Mock).mockReturnValue(9001);
  errors = [];
  spy = jest.spyOn(console, 'error').mockImplementation((...a: unknown[]) => { errors.push(a.map(String).join(' ')); });
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  await AsyncStorage.setItem('@summr_bets', JSON.stringify(bets));
});
afterEach(() => {
  // eslint-disable-next-line no-console
  console.log('strict lookups so far', (globalThis as any).__strictLookups);
  spy.mockRestore();
  expect(errors.filter(e => /native animated|moved to "native"|not supported by native|Unable to locate|unmounted component/i.test(e))).toEqual([]);
});

/** Everything measured gets a size, so whatever waits for one starts. */
async function lay() {
  const nodes = screen.UNSAFE_root.findAll(n => typeof n.props.onLayout === 'function');
  for (const n of nodes) {
    await act(async () => {
      try { n.props.onLayout({ persist: () => {}, nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 48 } } }); } catch { /* gone */ }
    });
  }
}

/** Press in and let go of everything that can be pressed: every squash runs. */
async function squashAll() {
  const nodes = screen.UNSAFE_root.findAll(n => typeof n.props.onPressIn === 'function' && typeof n.type !== 'string');
  for (const n of nodes) {
    await act(async () => { try { n.props.onPressIn(touch); } catch (e) { if (/native/i.test(String(e))) throw e; } });
    await act(async () => { try { n.props.onPressOut?.(touch); } catch (e) { if (/native/i.test(String(e))) throw e; } });
  }
}

/** Tap these, one after another, with each one's press first, as a finger does. */
async function tap(ids: string[]) {
  for (const id of ids) {
    const all = screen.queryAllByTestId(id);
    const n: ReactTestInstance | undefined = all[0];
    if (!n) continue;
    await act(async () => { try { fireEvent(n, 'pressIn', touch); } catch (e) { if (/native/i.test(String(e))) throw e; } });
    await act(async () => { try { fireEvent(n, 'pressOut', touch); } catch (e) { if (/native/i.test(String(e))) throw e; } });
    await act(async () => { fireEvent.press(n, touch); });
    await wait(120);
    await lay();
  }
}

test('Bet Details: press everything, settle it and its legs, share it', async () => {
  const BetDetail = require('@/app/bet-detail').default as React.ComponentType;
  const view = render(<Providers><BetDetail /></Providers>);
  await waitFor(() => expect(screen.getByTestId('share-bet')).toBeTruthy());
  await lay();
  await wait(300);
  await squashAll();
  await tap(['status-win', 'status-loss', 'status-push', 'status-pending', 'leg-l2-win', 'leg-l2-loss', 'leg-l1-push']);
  await tap(['share-bet']);
  await wait(200);
  await lay();
  await squashAll();
  await tap(['share-privacy-toggle', 'share-privacy-toggle', 'export-btn']);
  await wait(900);
  view.unmount();
}, 60000);

test('Bets: press everything, sort, search, filter, hide amounts', async () => {
  const Bets = require('@/app/(tabs)/bets/index').default as React.ComponentType;
  const view = render(<Providers><Bets /></Providers>);
  await waitFor(() => expect(screen.getByTestId('reorder-mode-btn')).toBeTruthy());
  await lay();
  await wait(400);
  await squashAll();
  await tap(['reorder-mode-btn', 'move-down-b1', 'move-up-b1', 'move-down-b1', 'reorder-mode-btn', 'search-toggle', 'clear-search', 'search-toggle', 'search-toggle']);
  await tap(['filters-toggle', 'filters-panel-outside', 'filters-toggle', 'filters-close', 'privacy-mode-toggle']);
  await wait(400);
  await tap(['privacy-mode-toggle', 'select-mode-btn', 'select-mode-btn']);
  await wait(900);
  view.unmount();
}, 60000);

test('Dashboard: press everything, switch Month and Year, replay the net', async () => {
  const Dash = require('@/app/(tabs)/(dashboard)/index').default as React.ComponentType;
  const view = render(<Providers><Dash /></Providers>);
  await waitFor(() => expect(screen.getByTestId('dashboard-net')).toBeTruthy());
  await lay();
  await wait(600);
  await squashAll();
  await tap(['cal-view-year', 'cal-view-month', 'dashboard-net', 'cal-prev', 'cal-next']);
  await wait(900);
  view.unmount();
}, 60000);

test('Settings: press everything and change every pick', async () => {
  const Settings = require('@/app/settings/index').default as React.ComponentType;
  const view = render(<Providers><Settings /></Providers>);
  await waitFor(() => expect(screen.getByText('Animation')).toBeTruthy());
  await lay();
  await wait(300);
  await squashAll();
  await tap(['animation-gentle', 'animation-bouncy', 'animation-jelly', 'theme-dark', 'tracking-units', 'tracking-dollars', 'default-tab-bets', 'default-tab-dashboard']);
  await wait(900);
  view.unmount();
}, 60000);

test('Add Bet: press everything, work the legs and the stake, save a bet', async () => {
  const AddBetSheet = require('@/components/AddBetSheet').default as React.ComponentType<{ visible: boolean; onClose: () => void; draft: null }>;
  const onClose = jest.fn();
  const view = render(<Providers><AddBetSheet visible onClose={onClose} draft={null} /></Providers>);
  await waitFor(() => expect(screen.getByTestId('save-bet')).toBeTruthy());
  await lay();
  await wait(400);
  await squashAll();
  await tap(['free-bet-toggle', 'part-free-toggle', 'part-free-toggle']);
  // One leg, saved; another added, saved; moved; removed.
  await act(async () => { fireEvent.changeText(screen.getByTestId('leg-team-0'), 'Chiefs'); });
  await act(async () => { fireEvent.changeText(screen.getByTestId('leg-bettype-0'), 'Moneyline'); });
  await tap(['save-leg-0', 'add-leg', 'save-leg-1']);
  await act(async () => { fireEvent.changeText(screen.getByTestId('leg-team-1'), 'Bills'); });
  await act(async () => { fireEvent.changeText(screen.getByTestId('leg-bettype-1'), '-3.5'); });
  await tap(['save-leg-1']);
  await lay();
  await squashAll();
  const up = screen.queryAllByTestId(/^leg-up-/);
  if (up[1]) await tap([up[1].props.testID]);
  await wait(300);
  const remove = screen.queryAllByTestId(/^leg-remove-/);
  if (remove[1]) await tap([remove[1].props.testID]);
  await wait(400);
  // The rest of the bet, and Save.
  // A book first: the league's shortcuts wait for it.
  await act(async () => { fireEvent.press(screen.getAllByTestId(/^book-shortcut-/)[0]); });
  await act(async () => { fireEvent.press(screen.getAllByText('NFL')[0]); });
  await act(async () => { fireEvent.changeText(screen.getByTestId('stake-input'), '10'); });
  await act(async () => { fireEvent.changeText(screen.getByTestId('towin-input'), '9.09'); });
  await lay();
  await tap(['save-bet']);
  // Saved, the key pulls in, turns into a check, then the sheet goes.
  await waitFor(async () => {
    const saved = JSON.parse((await AsyncStorage.getItem('@summr_bets'))!);
    expect(saved).toHaveLength(4);
  });
  expect(onClose).not.toHaveBeenCalled();
  await waitFor(() => expect(onClose).toHaveBeenCalled(), { timeout: 3000 });
  view.unmount();
}, 60000);

test('Stats, Promos and Edit Bet: press everything', async () => {
  const screens: [string, React.ComponentType][] = [
    ['stats', require('@/app/(tabs)/stats/index').default],
    ['promos', require('@/app/(tabs)/promos/index').default],
  ];
  for (const [, Screen] of screens) {
    const view = render(<Providers><Screen /></Providers>);
    await wait(600);
    await lay();
    await squashAll();
    await wait(300);
    view.unmount();
  }
  const EditBetSheet = require('@/components/EditBetSheet').default as React.ComponentType<{ betId: string | null; onClose: () => void }>;
  const sheet = render(<Providers><EditBetSheet betId="b2" onClose={jest.fn()} /></Providers>);
  await wait(800);
  await lay();
  await squashAll();
  await wait(400);
  sheet.unmount();
  // The promo sheet, as Add Promo and as Edit Promo.
  const PromoSheet = require('@/components/PromoSheet').default as React.ComponentType<{ visible: boolean; editingPromo: unknown; onClose: () => void }>;
  for (const editingPromo of [null, { id: 'p1', sportsbook: 'FanDuel', leagues: ['NBA'], percentage: 50, maxBet: 10, details: 'Any prop', createdAt: date, updatedAt: date }]) {
    const promo = render(<Providers><PromoSheet visible editingPromo={editingPromo} onClose={jest.fn()} /></Providers>);
    await wait(700);
    await lay();
    await squashAll();
    await wait(300);
    promo.unmount();
  }
}, 120000);

test('Stats: press everything, filter, change the breakdown and the charts', async () => {
  const Stats = require('@/app/(tabs)/stats/index').default as React.ComponentType;
  const view = render(<Providers><Stats /></Providers>);
  await waitFor(() => expect(screen.getByTestId('stats-filters-toggle')).toBeTruthy());
  await lay();
  await wait(600);
  await squashAll();
  await tap(['stats-filters-toggle', 'stats-filters-close', 'stats-filters-toggle', 'stats-date-month', 'stats-filters-panel-outside']);
  await tap(['stats-dimension-sport', 'stats-dimension-sportsbook', 'stats-dimension-league', 'stats-net']);
  await tap(['chart-range-1M', 'chart-range-ALL', 'bar-metric-roi', 'bar-sort', 'bar-NFL', 'bar-metric-profit', 'donut-metric-wagered', 'donut-legend-NFL']);
  await wait(900);
  view.unmount();
}, 60000);

test('The Rafters: press everything, change walls, swipe along the rail, share', async () => {
  const Rafters = require('@/app/rafters').default as React.ComponentType;
  const view = render(<Providers><Rafters /></Providers>);
  await waitFor(() => expect(screen.getByTestId('bet-card-b1')).toBeTruthy());
  await lay();
  await wait(500);
  await squashAll();
  await tap(['rafters-list-payout', 'rafters-list-odds']);
  // Let go mid-swipe on the way to the next place (an open one), then back to the slip.
  const rail = screen.getByTestId('rafters-rail');
  await act(async () => { fireEvent(rail, 'scrollEndDrag', { nativeEvent: { contentOffset: { x: 100, y: 0 }, targetContentOffset: { x: 372, y: 0 } } }); });
  await wait(200);
  await act(async () => { fireEvent(rail, 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: 0, y: 0 } } }); });
  await wait(300);
  await tap(['rafters-share']);
  await wait(300);
  await lay();
  await squashAll();
  await wait(900);
  view.unmount();
}, 60000);

test('Save Bet with the Dashboard and Bets behind it, as in the app', async () => {
  const Dash = require('@/app/(tabs)/(dashboard)/index').default as React.ComponentType;
  const Bets = require('@/app/(tabs)/bets/index').default as React.ComponentType;
  const AddBetSheet = require('@/components/AddBetSheet').default as React.ComponentType<{ visible: boolean; onClose: () => void; draft: null }>;
  function Host() {
    const [open, setOpen] = React.useState(true);
    return (
      <>
        <Dash />
        <Bets />
        <AddBetSheet visible={open} onClose={() => setOpen(false)} draft={null} />
      </>
    );
  }
  const view = render(<Providers><Host /></Providers>);
  await waitFor(() => expect(screen.getByTestId('save-bet')).toBeTruthy());
  await lay();
  await wait(600);
  await act(async () => { fireEvent.changeText(screen.getByTestId('leg-team-0'), 'Chiefs'); });
  await act(async () => { fireEvent.changeText(screen.getByTestId('leg-bettype-0'), 'Moneyline'); });
  await tap(['save-leg-0']);
  // A book first: the league's shortcuts wait for it.
  await act(async () => { fireEvent.press(screen.getAllByTestId(/^book-shortcut-/)[0]); });
  await act(async () => { fireEvent.press(screen.getAllByText('NFL')[0]); });
  await act(async () => { fireEvent.changeText(screen.getByTestId('stake-input'), '10'); });
  await act(async () => { fireEvent.changeText(screen.getByTestId('towin-input'), '9.09'); });
  await lay();
  await tap(['save-bet']);
  await wait(400);
  await lay();
  await wait(1400);
  await waitFor(() => expect(screen.queryByTestId('save-bet')).toBeNull(), { timeout: 3000 });
  await lay();
  await wait(2500);
  view.unmount();
}, 60000);

test('Save Bet as the phone lays it out: everything in the key re-measured every frame as it pulls in', async () => {
  const SaveKey = require('@/components/premium/SaveKey').default;
  const ref = React.createRef<{ saved: (done: () => void) => void }>();
  const done = jest.fn();
  render(<Providers><SaveKey ref={ref} label="Save Bet" onPress={() => ref.current?.saved(done)} testID="save-bet" /></Providers>);
  await wait(50);
  const layAt = async (w: number) => {
    const nodes = screen.UNSAFE_root.findAll(n => typeof n.props.onLayout === 'function');
    for (const n of nodes) {
      await act(async () => {
        try { n.props.onLayout({ persist: () => {}, nativeEvent: { layout: { x: 0, y: 0, width: w, height: 54 } } }); } catch { /* gone */ }
      });
    }
  };
  await layAt(350);
  // The sheen's loop is going by the time a bet's filled in.
  await wait(1500);
  await tap(['save-bet']);
  for (let w = 350; w >= 54; w -= 18) {
    await layAt(w);
    await wait(16);
  }
  await wait(1600);
  expect(done).toHaveBeenCalledTimes(1);
}, 30000);
