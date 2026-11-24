/**
 * Nothing that runs forever may be driven from JavaScript. A loop on the JS
 * driver sends its view a change every frame for as long as it's up, and on
 * React Native 0.88 the chart's endless ping did that to its SVG until the
 * main thread fell far enough behind for iOS to stop the app (a watchdog kill,
 * build 73). Every loop on the main screens is built here, loops switched on,
 * and whatever moves in each must be on the native driver.
 */
import React from 'react';
import { Animated } from 'react-native';
import { render, waitFor, screen, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';

jest.mock('@/constants/motion', () => ({ ...jest.requireActual('@/constants/motion'), LOOPS_OFF: false }));
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn(), navigate: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({}),
  usePathname: () => '/',
}));

const date = new Date().toISOString();
const bet = (id: string, fields: object) => ({
  id, sport: 'Football', league: 'NFL', team: 'Chiefs', player: null, betType: 'Moneyline', odds: '+100', amount: 10, toWin: 10,
  profit: 10, status: 'win', sportsbook: 'DraftKings', isParlay: false, parlayLegs: null, note: null, isFreeBet: false,
  freeBetAmount: 0, date, createdAt: date, updatedAt: date, ...fields,
});

function Providers({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider>{children}</ThemeProvider></AppProvider>
    </QueryClientProvider>
  );
}

type Tagged = Animated.CompositeAnimation & { cfg?: { duration?: number; useNativeDriver?: boolean }; kids?: Tagged[] };
/** What each loop moves: its timings that take any time (a delay is a pause, not a move). */
const loops: { duration?: number; useNativeDriver?: boolean }[][] = [];

beforeAll(() => {
  const { timing, sequence, parallel, loop } = Animated;
  jest.spyOn(Animated, 'timing').mockImplementation((value, config) => Object.assign(timing(value, config), { cfg: config }));
  jest.spyOn(Animated, 'sequence').mockImplementation(list => Object.assign(sequence(list), { kids: list }));
  jest.spyOn(Animated, 'parallel').mockImplementation((list, config) => Object.assign(parallel(list, config), { kids: list }));
  jest.spyOn(Animated, 'loop').mockImplementation((animation, config) => {
    const moves: { duration?: number; useNativeDriver?: boolean }[] = [];
    const walk = (a: Tagged) => {
      if (a.kids) a.kids.forEach(walk);
      else if (a.cfg && (a.cfg.duration ?? 1) > 0) moves.push(a.cfg);
    };
    walk(animation as Tagged);
    loops.push(moves);
    return loop(animation, config);
  });
});

afterAll(() => jest.restoreAllMocks());

test.each([
  ['Dashboard', '@/app/(tabs)/(dashboard)/index', 'dashboard-net'],
  ['Stats', '@/app/(tabs)/stats/index', 'stats-net'],
])('%s: every endless animation runs on the native driver', async (_name, path, ready) => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  await AsyncStorage.setItem('@summr_bets', JSON.stringify([bet('a', {}), bet('b', { status: 'loss', profit: -10 })]));
  loops.length = 0;
  const Screen = require(path).default as React.ComponentType;
  const view = render(<Providers><Screen /></Providers>);
  await waitFor(() => expect(screen.getByTestId(ready)).toBeTruthy());
  // The chart's ping starts a moment after it's drawn.
  await act(async () => { await new Promise(r => setTimeout(r, 2800)); });
  expect(loops.length).toBeGreaterThan(0);
  for (const moves of loops) {
    for (const move of moves) expect(move.useNativeDriver).toBe(true);
  }
  view.unmount();
}, 30000);
