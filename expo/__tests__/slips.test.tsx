import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { render, fireEvent, waitFor, screen, act, within } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { DarkColors } from '@/constants/colors';
import { SUNSET_COLORS } from '@/components/SunsetRing';
import Ticket, { ticketPath } from '@/components/Ticket';
import { Path } from 'react-native-svg';
import AddBetSheet from '@/components/AddBetSheet';
import PromoSheet from '@/components/PromoSheet';

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn(), navigate: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
  useLocalSearchParams: () => ({ id: 'p1' }),
}));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => false), shareAsync: jest.fn() }));

const now = new Date();
const iso = now.toISOString();
const dayLine = `${now.getMonth() + 1}/${now.getDate()}/${String(now.getFullYear()).slice(-2)}`;
const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

const PARLAY = {
  id: 'p1', sport: 'Basketball', league: 'NBA', team: null, player: null, betType: null, odds: '+507', amount: 5, toWin: 25.37,
  profit: 0, status: 'pending', sportsbook: 'DraftKings', isParlay: true, note: 'The Conglomerate', isFreeBet: false,
  freeBetAmount: 0, date: iso, createdAt: iso, updatedAt: iso,
  parlayLegs: [
    { id: 'l1', team: 'Lakers', betType: 'Moneyline', status: 'win' },
    { id: 'l2', team: 'Knicks', betType: '-3.5', status: 'pending' },
  ],
};
const PROMO = { id: 'pr1', sportsbook: 'DraftKings', leagues: ['NFL'], percentage: 30, maxBet: 25, details: 'Any NFL game', createdAt: iso, updatedAt: iso };

function Providers({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider>{children}</ThemeProvider></AppProvider>
    </QueryClientProvider>
  );
}

async function show(ui: React.ReactElement) {
  await AsyncStorage.clear();
  // Dark, as the app is mostly used.
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true, themePreference: 'dark' }));
  await AsyncStorage.setItem('@summr_bets', JSON.stringify([PARLAY]));
  await AsyncStorage.setItem('@summr_promos', JSON.stringify([PROMO]));
  return render(<Providers>{ui}</Providers>);
}

async function done(view: ReturnType<typeof render>) {
  await act(async () => { await new Promise(r => setTimeout(r, 800)); });
  view.unmount();
}

const press = async (id: string) => { await act(async () => { fireEvent.press(screen.getByTestId(id)); }); };
const texts = (id: string) => within(screen.getByTestId(id)).UNSAFE_getAllByType(Text)
  .map(t => ([] as unknown[]).concat(t.props.children).join(''));
const ring = (id: string) => {
  const colors = screen.getByTestId(id).props.colors as string[];
  if (colors.every((c, i) => c === SUNSET_COLORS[i])) return 'on';
  if (colors.every(c => c === 'transparent')) return 'off';
  return colors.join();
};
const layout = async (id: string, width: number, height: number) => {
  await act(async () => {
    fireEvent(screen.getByTestId(id), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width, height } } });
  });
};
const stored = async () => JSON.parse((await AsyncStorage.getItem('@summr_bets'))!) as typeof PARLAY[];

test('a bet in the list is a slip: all about it in the stub on top, its legs under the tear, dot first', async () => {
  const Bets = require('@/app/(tabs)/bets/index').default as React.ComponentType;
  const view = await show(<Bets />);
  await waitFor(() => expect(screen.getByTestId('bet-card-p1')).toBeTruthy());

  // Open, it carries no stamp and no word; the odds' brackets fold away with the stake when amounts are hidden.
  expect(texts('bet-ticket-p1-stub')).toEqual([`${dayLine} - DraftKings - NBA`, '$5 to win $25.37', '(', '+507', ')', 'THE CONGLOMERATE']);
  expect(screen.getByTestId('bet-ticket-p1-tear')).toBeTruthy();
  expect(texts('bet-ticket-p1-body')).toEqual(['Lakers Moneyline', 'Knicks -3.5']);

  // The result dot, on the left of its leg: filled when settled, a ring while open.
  expect(StyleSheet.flatten(screen.getByTestId('bet-leg-dot-l1').props.style))
    .toMatchObject({ width: 10, height: 10, backgroundColor: DarkColors.win });
  expect(StyleSheet.flatten(screen.getByTestId('bet-leg-dot-l2').props.style))
    .toMatchObject({ width: 10, height: 10, borderWidth: 1.5, backgroundColor: 'transparent' });
  await done(view);
}, 60000);

test('the bet details screen is the slip, bigger, to settle the bet or each leg: no profit on it', async () => {
  const BetDetail = require('@/app/bet-detail').default as React.ComponentType;
  const view = await show(<BetDetail />);
  await waitFor(() => expect(screen.getByTestId('bet-slip')).toBeTruthy());

  expect(screen.queryByText('Profit')).toBeNull();
  expect(screen.queryByText('Selections')).toBeNull();
  expect(screen.queryByText('Sportsbook')).toBeNull();
  expect(texts('bet-slip')).toEqual([
    `${dayLine} - DraftKings - NBA`, '$5 to win $25.37 ', '(+507)', 'THE CONGLOMERATE',
    'Lakers Moneyline', 'Knicks -3.5',
  ]);
  expect(screen.getByTestId('bet-slip-tear')).toBeTruthy();

  // A leg, with its dots.
  await press('leg-l2-win');
  await waitFor(async () => expect((await stored())[0].parlayLegs[1].status).toBe('win'));

  // The whole bet: the slip takes the result's word and tint.
  await press('status-win');
  await waitFor(() => expect(within(screen.getByTestId('bet-slip-stamp')).getByText('WON')).toBeTruthy());
  await layout('bet-slip', 358, 240);
  await layout('bet-slip-stub', 358, 60);
  const shape = within(screen.getByTestId('bet-slip-shape')).UNSAFE_getAllByType(Path)[0];
  expect(shape.props.fill).toBe(DarkColors.winBg);
  // Its notches are 10 round, at the perforation: 60 of stub, 12 of room, then 10 down.
  expect(shape.props.d).toBe(ticketPath(358, 240, 16, 10, 82, 0.25));
  await done(view);
}, 60000);

test('the sunset ring: the calendar view showing, and today', async () => {
  const Dashboard = require('@/app/(tabs)/(dashboard)/index').default as React.ComponentType;
  const view = await show(<Dashboard />);
  await waitFor(() => expect(screen.getByTestId('cal-view-month-ring')).toBeTruthy());
  // One ring that slides to the view showing.
  const selected = (id: string) => screen.getByTestId(id).props.accessibilityState?.selected as boolean;
  expect(selected('cal-view-month')).toBe(true);
  expect(selected('cal-view-year')).toBe(false);
  expect(ring('cal-today-ring')).toBe('on');
  expect(within(screen.getByTestId('cal-today-ring')).getByTestId(`cal-day-${todayKey}`)).toBeTruthy();

  await press('cal-view-year');
  await waitFor(() => expect(selected('cal-view-year')).toBe(true));
  expect(selected('cal-view-month')).toBe(false);
  await done(view);
}, 60000);

test('the sunset ring: the breakdown showing in Stats', async () => {
  const Stats = require('@/app/(tabs)/stats/index').default as React.ComponentType;
  const view = await show(<Stats />);
  // One ring that slides to the breakdown picked; each key says whether it's the one.
  const picked = (id: string) => screen.getByTestId(id).props.accessibilityState?.selected as boolean;
  await waitFor(() => expect(screen.getByTestId('stats-dimension-league')).toBeTruthy());
  expect(picked('stats-dimension-league')).toBe(true);
  expect(picked('stats-dimension-sport')).toBe(false);
  await press('stats-dimension-sport');
  await waitFor(() => expect(picked('stats-dimension-sport')).toBe(true));
  expect(picked('stats-dimension-league')).toBe(false);
  await done(view);
}, 60000);

test('the sunset ring: Import Bet Slip(s), the stake type picked, and Save Changes', async () => {
  const one = await show(<AddBetSheet visible onClose={() => {}} draft={null} />);
  await waitFor(() => expect(screen.getByTestId('scan-slip-btn')).toBeTruthy());
  expect(ring('scan-slip-ring')).toBe('on');
  const on = (id: string) => screen.getByTestId(id).props.accessibilityState?.checked as boolean;
  expect(on('free-bet-toggle')).toBe(false);
  expect(on('part-free-toggle')).toBe(false);
  await press('free-bet-toggle');
  expect(on('free-bet-toggle')).toBe(true);
  await press('part-free-toggle');
  expect(on('free-bet-toggle')).toBe(false);
  expect(on('part-free-toggle')).toBe(true);
  // Tapped again, back to a cash bet: the ring shrinks away.
  await press('part-free-toggle');
  expect(on('part-free-toggle')).toBe(false);
  await done(one);

  const two = await show(<PromoSheet visible editingPromo={PROMO} onClose={() => {}} />);
  await waitFor(() => expect(screen.getByTestId('promo-save')).toBeTruthy());
  expect(screen.queryByTestId('promo-bet-it')).toBeNull();
  await done(two);
}, 60000);

test('a ticket is drawn with its notches cut out, so whatever is behind it shows through them', async () => {
  // The outline, from the top left round: the right edge comes down to the
  // notch, curves in round it and on down; the left goes the same way up.
  const d = ticketPath(300, 120, 16, 8, 62);
  expect(d).toContain('V 54 A 8 8 0 0 0 300 70');
  expect(d).toContain('V 70 A 8 8 0 0 0 0 54');

  const view = render(
    <Ticket fill="#161B2E" edge="#FFFFFF" dash="#2C3358" notch={8} above={4} below={4} testID="t" stub={<Text>stub</Text>}>
      <Text>body</Text>
    </Ticket>,
  );
  // Until it knows its size, a plain card stands in.
  expect(screen.queryByTestId('t-shape')).toBeNull();
  await layout('t', 300, 120);
  await layout('t-stub', 300, 50);
  const shape = within(screen.getByTestId('t-shape')).UNSAFE_getAllByType(Path)[0];
  expect(shape.props.d).toBe(ticketPath(300, 120, 16, 8, 62, 0.25));
  expect(shape.props.fill).toBe('#161B2E');
  // Nothing else is painted in the ticket's colour: the holes are holes.
  const painted = screen.UNSAFE_root.findAll(n => typeof n.type === 'string'
    && StyleSheet.flatten(n.props.style)?.backgroundColor === '#161B2E');
  expect(painted).toHaveLength(0);
  view.unmount();
});
