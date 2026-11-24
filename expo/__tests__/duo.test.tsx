import React from 'react';
import { StyleSheet } from 'react-native';
import { render, waitFor, screen, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { COLUMN_MAX, FOLD_GAP, panesFor, sheetFrame } from '@/components/premium/usePanes';

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn(), navigate: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => ({}),
}));

// The window each screen test lays out in: a phone unless a test opens the Duo.
let mockWindowW = 393;
jest.mock('@/components/premium/usePanes', () => {
  const actual = jest.requireActual('@/components/premium/usePanes');
  return { ...actual, usePanes: () => actual.panesFor(mockWindowW) };
});

const PHONE = 393;
/** The iPhone Duo's inner screen, open, held as a book. */
const DUO_OPEN = 951;
/** The same, turned on its side: the fold runs across. */
const DUO_TURNED = 669;
/** The Duo's cover screen. */
const DUO_FOLDED = 466;

describe('where content goes', () => {
  test('a phone: one column, 16pt in from each edge, as before', () => {
    expect(panesFor(PHONE)).toEqual({ two: false, colW: 361, leftX: 16, rightX: 16, width: PHONE });
    expect(sheetFrame(panesFor(PHONE))).toEqual({ left: 0, width: PHONE });
  });

  test('the Duo folded is a phone', () => {
    const p = panesFor(DUO_FOLDED);
    expect(p.two).toBe(false);
    expect(p.leftX).toBe(16);
    expect(p.colW).toBe(DUO_FOLDED - 32);
  });

  test('the Duo open: two panes, nothing across the fold', () => {
    const p = panesFor(DUO_OPEN);
    const fold = DUO_OPEN / 2;
    expect(p.two).toBe(true);
    expect(p.colW).toBeGreaterThanOrEqual(340);
    // The left pane ends, and the right one starts, clear of the fold's 40pt.
    expect(p.leftX + p.colW).toBeLessThanOrEqual(fold - 20);
    expect(p.rightX).toBeGreaterThanOrEqual(fold + 20);
    expect(p.rightX - (p.leftX + p.colW)).toBeLessThanOrEqual(FOLD_GAP + 1);
    // And both fit, 16pt in from the edges.
    expect(p.leftX).toBeGreaterThanOrEqual(16);
    expect(p.rightX + p.colW).toBeLessThanOrEqual(DUO_OPEN - 16);
    // A sheet comes up over the right pane.
    const sheet = sheetFrame(p);
    expect(sheet.left).toBeGreaterThan(fold);
    expect(sheet.left + sheet.width).toBeLessThanOrEqual(DUO_OPEN);
  });

  test('the Duo turned: one column, no wider than a phone and a bit, in the middle', () => {
    const p = panesFor(DUO_TURNED);
    expect(p.two).toBe(false);
    expect(p.colW).toBe(COLUMN_MAX);
    expect(Math.abs(p.leftX * 2 + p.colW - DUO_TURNED)).toBeLessThanOrEqual(1);
  });

  test('a phone on its side: two panes, clear of the notch on either side', () => {
    const p = panesFor(932, 59, 59);
    expect(p.two).toBe(true);
    expect(p.leftX).toBeGreaterThanOrEqual(59 + 16);
    expect(p.rightX + p.colW).toBeLessThanOrEqual(932 - 59 - 16);
  });
});

const date = '2026-09-28T17:00:00.000Z';
const bet = (id: string, fields: object) => ({
  id, sport: 'Football', league: 'NFL', team: 'Chiefs', player: null, betType: 'Moneyline', odds: '+100', amount: 10, toWin: 10,
  profit: 10, status: 'win', sportsbook: 'DraftKings', isParlay: false, parlayLegs: null, note: null, isFreeBet: false,
  freeBetAmount: 0, date, createdAt: date, updatedAt: date, ...fields,
});
const promo = (id: string, fields: object = {}) => ({
  id, sportsbook: 'DraftKings', leagues: ['NFL'], percentage: 30, maxBet: 25, details: `Promo ${id}`, createdAt: date, updatedAt: date, ...fields,
});

function Providers({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider>{children}</ThemeProvider></AppProvider>
    </QueryClientProvider>
  );
}

async function seed(bets: object[], promos: object[] = []) {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  await AsyncStorage.setItem('@summr_bets', JSON.stringify(bets));
  await AsyncStorage.setItem('@summr_promos', JSON.stringify(promos));
}

/** Where on the window an element's laid out, from the left: its own `left` and its ancestors'. */
function leftOf(el: { props: { style?: unknown }; parent: unknown }): number {
  let x = 0;
  let node: { props: { style?: unknown }; parent: unknown } | null = el;
  while (node) {
    const s = StyleSheet.flatten(node.props.style as never) as { left?: unknown; marginLeft?: unknown; paddingLeft?: unknown } | undefined;
    if (s && typeof s.left === 'number') x += s.left;
    if (s && typeof s.marginLeft === 'number') x += s.marginLeft;
    node = node.parent as typeof node;
  }
  return x;
}

afterEach(() => {
  mockWindowW = PHONE;
});

test('Dashboard on the open Duo: the card, grown tall, on the left; the calendar and chart on the right', async () => {
  mockWindowW = DUO_OPEN;
  await seed([bet('a', {})]);
  const Dashboard = require('@/app/(tabs)/(dashboard)/index').default as React.ComponentType;
  const view = render(<Providers><Dashboard /></Providers>);
  await waitFor(() => expect(screen.getByTestId('cal-month-carousel')).toBeTruthy());
  expect(leftOf(screen.getByTestId('dashboard-net') as never)).toBeLessThan(DUO_OPEN / 2);
  expect(leftOf(screen.getByTestId('cal-month-carousel') as never)).toBeGreaterThan(DUO_OPEN / 2);
  expect(screen.getByTestId('dashboard-record')).toHaveTextContent(/1-0/);
  await act(async () => { await new Promise(r => setTimeout(r, 300)); });
  view.unmount();
});

test('Dashboard on a phone: one column, the calendar under the card', async () => {
  await seed([bet('a', {})]);
  const Dashboard = require('@/app/(tabs)/(dashboard)/index').default as React.ComponentType;
  const view = render(<Providers><Dashboard /></Providers>);
  await waitFor(() => expect(screen.getByTestId('cal-month-carousel')).toBeTruthy());
  expect(leftOf(screen.getByTestId('cal-month-carousel') as never)).toBeLessThan(PHONE / 2);
  await act(async () => { await new Promise(r => setTimeout(r, 300)); });
  view.unmount();
});

test('Promos on the open Duo: the filters on the left, every promo on the right', async () => {
  mockWindowW = DUO_OPEN;
  await seed([], [promo('live'), promo('kept', { saved: true })]);
  const Promos = require('@/app/(tabs)/promos/index').default as React.ComponentType;
  const view = render(<Providers><Promos /></Providers>);
  await waitFor(() => expect(screen.getByTestId('promo-card-live')).toBeTruthy());
  expect(leftOf(screen.getByTestId('promo-filter-card') as never)).toBeLessThan(DUO_OPEN / 2);
  expect(leftOf(screen.getByTestId('promo-card-live') as never)).toBeGreaterThan(DUO_OPEN / 2);
  expect(leftOf(screen.getByTestId('promo-card-kept') as never)).toBeGreaterThan(DUO_OPEN / 2);
  // The filters are out for good, so there's no key for them in the toolbar.
  expect(screen.queryByTestId('promo-filters-toggle')).toBeNull();
  await act(async () => { await new Promise(r => setTimeout(r, 300)); });
  view.unmount();
});

test('Promos on a phone: the Filters key, as before', async () => {
  await seed([], [promo('live')]);
  const Promos = require('@/app/(tabs)/promos/index').default as React.ComponentType;
  const view = render(<Providers><Promos /></Providers>);
  await waitFor(() => expect(screen.getByTestId('promo-card-live')).toBeTruthy());
  expect(screen.getByTestId('promo-filters-toggle')).toBeTruthy();
  expect(screen.queryByTestId('promo-filter-card')).toBeNull();
  await act(async () => { await new Promise(r => setTimeout(r, 300)); });
  view.unmount();
});

test('Bets on the open Duo: the card, grown tall, on the left; the slips on the right', async () => {
  mockWindowW = DUO_OPEN;
  // Dated today: Bets opens on today's.
  const now = new Date().toISOString();
  await seed([bet('a', { date: now }), bet('b', { status: 'loss', profit: -10, date: now })]);
  const Bets = require('@/app/(tabs)/bets/index').default as React.ComponentType;
  const view = render(<Providers><Bets /></Providers>);
  await waitFor(() => expect(screen.getByTestId('bet-card-a')).toBeTruthy());
  expect(leftOf(screen.getByTestId('bets-summary-net') as never)).toBeLessThan(DUO_OPEN / 2);
  expect(leftOf(screen.getByTestId('bet-card-a') as never)).toBeGreaterThan(DUO_OPEN / 2);
  // The taller card's extra figures: a win and a loss make a 1-1 record.
  expect(screen.getByTestId('bets-summary-record')).toHaveTextContent(/1-1/);
  await act(async () => { await new Promise(r => setTimeout(r, 300)); });
  view.unmount();
});

test('Stats on the open Duo: the summary on the left, the breakdowns on the right', async () => {
  mockWindowW = DUO_OPEN;
  await seed([bet('a', {}), bet('b', { status: 'loss', profit: -10, league: 'NBA', sport: 'Basketball' })]);
  const Stats = require('@/app/(tabs)/stats/index').default as React.ComponentType;
  const view = render(<Providers><Stats /></Providers>);
  await waitFor(() => expect(screen.getByTestId('stats-net')).toBeTruthy());
  // The panes are side by side in one row: the net in the first, the breakdowns in the second.
  const colW = panesFor(DUO_OPEN).colW;
  type Node = { parent: Node | null; props: { style?: unknown }; children: unknown[] };
  // The outermost of an element's ancestors that's one pane wide.
  const pane = (el: Node) => {
    let found: Node | null = null;
    for (let node: Node | null = el; node; node = node.parent) {
      const s = StyleSheet.flatten(node.props.style as never) as { width?: unknown } | undefined;
      if (s?.width === colW) found = node;
    }
    return found;
  };
  const left = pane(screen.getByTestId('stats-net') as never);
  // The filters, out for good, sit under the net in the left pane.
  expect(pane(screen.getByTestId('stats-filter-card') as never)).toBe(left);
  expect(screen.queryByTestId('stats-filters-toggle')).toBeNull();
  const right = pane(screen.getAllByTestId(/^stats-dimension-/)[0] as never);
  expect(left).toBeTruthy();
  expect(right).toBeTruthy();
  // Two panes, side by side under the same row.
  expect(left).not.toBe(right);
  expect(left!.parent).toBe(right!.parent);
  const kids = left!.parent!.children;
  expect(kids.indexOf(left)).toBeLessThan(kids.indexOf(right));
  await act(async () => { await new Promise(r => setTimeout(r, 300)); });
  view.unmount();
});
