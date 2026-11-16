import React from 'react';
import { StyleSheet } from 'react-native';
import { render, fireEvent, waitFor, screen, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { DarkColors } from '@/constants/colors';

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => ({}),
}));

const date = '2026-09-28T17:00:00.000Z';
const promo = (id: string, book: string, fields: object = {}) => ({
  id, sportsbook: book, leagues: ['NFL'], percentage: 30, maxBet: 25, details: 'Any NFL game', createdAt: date, updatedAt: date, ...fields,
});

type Stored = { id: string; saved?: boolean; used?: boolean; live?: boolean };
const stored = async () => JSON.parse((await AsyncStorage.getItem('@summr_promos'))!) as Stored[];
const ids = async () => (await stored()).map(p => p.id);
const one = async (id: string) => (await stored()).find(p => p.id === id);

async function open(promos: object[]) {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  await AsyncStorage.setItem('@summr_bets', JSON.stringify([]));
  await AsyncStorage.setItem('@summr_promos', JSON.stringify(promos));
  const Promos = require('@/app/(tabs)/promos/index').default as React.ComponentType;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider><Promos /></ThemeProvider></AppProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByTestId('promo-reorder-btn')).toBeTruthy());
  return view;
}

/** A swipe `dx` points across, let go there. */
async function swipe(id: string, dx: number) {
  await act(async () => {
    fireGestureHandler(getByGestureTestId(`promo-swipe-${id}`), [
      { state: State.BEGAN, translationX: 0 },
      { state: State.ACTIVE, translationX: dx / 2 },
      { state: State.ACTIVE, translationX: dx },
      { state: State.END, translationX: dx, velocityX: 0 },
    ]);
  });
  await act(async () => { await new Promise(r => setTimeout(r, 50)); });
}

async function done(view: ReturnType<typeof render>) {
  await act(async () => { await new Promise(r => setTimeout(r, 800)); });
  view.unmount();
}

const header = () => screen.queryByTestId('promo-saved-header');

test('no checkbox; a LIVE tag on a live promo; a promo once marked used is saved for later', async () => {
  const view = await open([
    promo('p1', 'DraftKings', { live: true }),
    promo('p2', 'FanDuel', { percentage: 25 }),
    promo('p3', 'Caesars', { used: true }),
  ]);
  expect(screen.queryByTestId('promo-toggle-used-p1')).toBeNull();
  expect(screen.queryByText('Used')).toBeNull();
  expect(screen.getByTestId('promo-live-p1')).toBeTruthy();
  expect(screen.queryByTestId('promo-live-p2')).toBeNull();
  expect(screen.getByText('Saved for later · 1')).toBeTruthy();
  await done(view);
}, 60000);

test('swipe right saves for later, and back; left clears; each can be undone', async () => {
  const view = await open([promo('p1', 'DraftKings'), promo('p2', 'FanDuel', { percentage: 25 }), promo('p3', 'Caesars')]);
  expect(header()).toBeNull();

  // Short of far enough: nothing.
  await swipe('p2', 60);
  expect((await one('p2'))!.saved).toBeUndefined();

  // Right: saved for later.
  await swipe('p2', 240);
  await waitFor(async () => expect((await one('p2'))!.saved).toBe(true));
  expect(screen.getByText('Saved for later · 1')).toBeTruthy();
  expect(screen.getByText('Saved for later · FanDuel 25%')).toBeTruthy();
  // Undone: back on the board, as it was.
  await act(async () => { fireEvent.press(screen.getByTestId('promo-undo')); });
  await waitFor(async () => expect((await one('p2'))!.saved).toBeUndefined());
  expect(header()).toBeNull();
  expect(screen.queryByTestId('promo-undo-bar')).toBeNull();

  // Saved, then right again from Saved for Later: back with the others.
  await swipe('p2', 240);
  await waitFor(() => expect(header()).toBeTruthy());
  await swipe('p2', 240);
  await waitFor(async () => expect((await one('p2'))!.saved).toBe(false));
  expect(header()).toBeNull();
  expect(screen.getByText('Unsaved · FanDuel 25%')).toBeTruthy();

  // Left: cleared — and back in its place with Undo.
  await swipe('p1', -240);
  await waitFor(async () => expect(await ids()).toEqual(['p2', 'p3']));
  expect(screen.queryByText('DraftKings')).toBeNull();
  expect(screen.getByText('Cleared · DraftKings 30%')).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId('promo-undo')); });
  await waitFor(async () => expect(await ids()).toEqual(['p1', 'p2', 'p3']));
  expect(screen.getByText('DraftKings')).toBeTruthy();

  // The bar goes by itself.
  await swipe('p3', -240);
  await waitFor(async () => expect(await ids()).toEqual(['p1', 'p2']));
  await act(async () => { await new Promise(r => setTimeout(r, 5300)); });
  expect(screen.queryByTestId('promo-undo-bar')).toBeNull();
  await done(view);
}, 60000);

test('a promo once marked used swipes back onto the board, used no more', async () => {
  const view = await open([promo('p1', 'DraftKings'), promo('p3', 'Caesars', { used: true })]);
  expect(screen.getByText('Saved for later · 1')).toBeTruthy();
  await swipe('p3', 240);
  await waitFor(async () => expect(await one('p3')).toMatchObject({ saved: false }));
  expect((await one('p3'))!.used).toBeUndefined();
  expect(header()).toBeNull();
  await done(view);
}, 60000);

test('nothing swipes while reordering', async () => {
  const view = await open([promo('p1', 'DraftKings'), promo('p2', 'FanDuel')]);
  await act(async () => { fireEvent.press(screen.getByTestId('promo-reorder-btn')); });
  await swipe('p1', -240);
  await swipe('p2', 240);
  expect(await ids()).toEqual(['p1', 'p2']);
  expect((await one('p2'))!.saved).toBeUndefined();
  await act(async () => { fireEvent.press(screen.getByTestId('promo-reorder-btn')); });
  await swipe('p2', 240);
  await waitFor(async () => expect((await one('p2'))!.saved).toBe(true));
  await done(view);
}, 60000);

test('FREE and LIVE, set from the promo sheet: FREE in our red, LIVE in our orange', async () => {
  const view = await open([promo('p1', 'DraftKings')]);
  expect(screen.queryByTestId('promo-live-p1')).toBeNull();
  expect(screen.queryByTestId('promo-free-p1')).toBeNull();
  await act(async () => { fireEvent.press(screen.getByTestId('promo-card-p1'), { nativeEvent: { pageX: 0, pageY: 0 } }); });
  await waitFor(() => expect(screen.getByTestId('promo-live-toggle')).toBeTruthy());
  for (const id of ['promo-free-toggle', 'promo-live-toggle']) {
    expect(screen.getByTestId(id).props.accessibilityState).toMatchObject({ checked: false });
    await act(async () => { fireEvent.press(screen.getByTestId(id)); });
    expect(screen.getByTestId(id).props.accessibilityState).toMatchObject({ checked: true });
  }
  await act(async () => { fireEvent.press(screen.getByText('Save Changes')); });
  await waitFor(async () => expect(await one('p1')).toMatchObject({ free: true, live: true }));
  await waitFor(() => expect(screen.getByTestId('promo-live-p1')).toBeTruthy());
  const bg = (id: string) => StyleSheet.flatten(screen.getByTestId(id).props.style).backgroundColor;
  expect(bg('promo-free-p1')).toBe(DarkColors.gradientFuschia);
  expect(bg('promo-live-p1')).toBe(DarkColors.gradientOrange);
  await done(view);
}, 60000);

test('press and hold a promo: reorder mode on, and off again, as on Bets', async () => {
  const view = await open([promo('p1', 'DraftKings'), promo('p2', 'FanDuel')]);
  const tap = (id: string) => act(async () => { fireEvent.press(screen.getByTestId(`promo-card-${id}`), { nativeEvent: { pageX: 0, pageY: 0 } }); });
  await act(async () => { fireEvent(screen.getByTestId('promo-card-p1'), 'longPress'); });
  // While it's on, a tap doesn't open the promo.
  await tap('p2');
  await act(async () => { await new Promise(r => setTimeout(r, 300)); });
  expect(screen.queryByText('Save Changes')).toBeNull();
  // Its keys move it: drawn in the new order at once, saved a moment later.
  await act(async () => { fireEvent.press(screen.getByTestId('promo-move-down-p1')); });
  await waitFor(async () => expect(await ids()).toEqual(['p2', 'p1']));
  await act(async () => { fireEvent(screen.getByTestId('promo-card-p2'), 'longPress'); });
  // Off, a tap opens it again.
  await act(async () => { fireEvent.press(screen.getByTestId('promo-card-p2'), { nativeEvent: { pageX: 0, pageY: 0 } }); });
  await waitFor(() => expect(screen.getByText('Save Changes')).toBeTruthy());
  await done(view);
}, 60000);

test('in Sort a promo keeps its height: its details keep the lines they took, cut short', async () => {
  const view = await open([promo('p1', 'DraftKings'), promo('p2', 'FanDuel')]);
  const meta = (id: string) => screen.getByTestId(`promo-meta-${id}`);
  // Laid out wide, p1's details took one line and p2's two.
  await act(async () => {
    fireEvent(meta('p1'), 'textLayout', { nativeEvent: { lines: [{}] } });
    fireEvent(meta('p2'), 'textLayout', { nativeEvent: { lines: [{}, {}] } });
  });
  expect(meta('p1').props.numberOfLines).toBe(2);
  await act(async () => { fireEvent.press(screen.getByTestId('promo-reorder-btn')); });
  expect(meta('p1').props.numberOfLines).toBe(1);
  expect(meta('p2').props.numberOfLines).toBe(2);
  await act(async () => { fireEvent.press(screen.getByTestId('promo-reorder-btn')); });
  expect(meta('p1').props.numberOfLines).toBe(2);
  await done(view);
}, 60000);
