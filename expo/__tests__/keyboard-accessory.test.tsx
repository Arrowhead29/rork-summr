import React from 'react';
import { InputAccessoryView, Keyboard, StyleSheet, TextInput as RNTextInput, ViewStyle } from 'react-native';
import { render, fireEvent, waitFor, screen, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { TextInput } from '@/components/MonoText';
import type { Bet } from '@/types/bet';

// Every field's keyboard comes up with a key on its top edge that puts it away.
// The phone joins each of those keys to the one field whose ID it carries, so
// every field needs its own.
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({}),
  usePathname: () => '/settings',
  useNavigation: () => ({ goBack: jest.fn(), setOptions: jest.fn() }),
}));
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
jest.mock('@/constants/motion', () => ({ ...jest.requireActual('@/constants/motion'), motionReduced: () => true }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => false), shareAsync: jest.fn() }));

const now = new Date();
const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12).toISOString();
const bet: Bet = {
  id: 'b1', sport: 'Football', league: 'NFL', team: 'Chiefs', player: null, betType: 'Moneyline', odds: '+100', amount: 10, toWin: 10,
  profit: 0, status: 'pending', sportsbook: 'DraftKings', isParlay: false, parlayLegs: null, note: null, isFreeBet: false,
  freeBetAmount: 0, date: today, createdAt: today, updatedAt: today,
};

function show(node: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider>{node}</ThemeProvider></AppProvider>
    </QueryClientProvider>,
  );
}

const wait = (ms: number) => act(async () => { await new Promise(r => setTimeout(r, ms)); });

/** Every field on screen has a key of its own: one accessory, carrying the field's ID, with the key in it. */
function expectEveryFieldKeyed() {
  const fields = screen.UNSAFE_getAllByType(RNTextInput);
  const accessories = screen.UNSAFE_queryAllByType(InputAccessoryView);
  const ids = fields.map(f => f.props.inputAccessoryViewID as string | undefined);
  expect(ids.every(id => typeof id === 'string' && id.length > 0)).toBe(true);
  expect(new Set(ids).size).toBe(ids.length);
  expect(accessories.map(a => a.props.nativeID).sort()).toEqual([...ids].sort());
  expect(screen.getAllByTestId('hide-keyboard')).toHaveLength(fields.length);
  return fields.length;
}

let dismiss: jest.SpyInstance;
beforeEach(async () => {
  dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_bets', JSON.stringify([bet]));
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
});
afterEach(() => dismiss.mockRestore());

test('Add Bet and Edit Bet: every field has its own key, and the key puts the keyboard away', async () => {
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
    // At least the leg's two fields and the wager.
    expect(expectEveryFieldKeyed()).toBeGreaterThanOrEqual(3);
    // On the touch, not the lift (see KeyboardAccessory).
    await act(async () => { fireEvent(screen.getAllByTestId('hide-keyboard')[0], 'pressIn', { nativeEvent: { pageX: 0, pageY: 0 } }); });
    expect(dismiss).toHaveBeenCalledTimes(1);
    await wait(400);
    view.unmount();
  }
}, 60000);

test('Settings and Bets: the fields there have their keys too', async () => {
  const screens: React.ComponentType[] = [
    require('@/app/settings/index').default,
    require('@/app/settings/sportsbooks').default,
    require('@/app/settings/leagues').default,
    require('@/app/settings/tag').default,
    require('@/app/(tabs)/bets/index').default,
  ];
  let fields = 0;
  for (const Screen of screens) {
    const view = show(<Screen />);
    await wait(600);
    if (screen.UNSAFE_queryAllByType(RNTextInput).length > 0) fields += expectEveryFieldKeyed();
    view.unmount();
  }
  expect(fields).toBeGreaterThan(0);
}, 60000);

test('The box each key leaves in the page lets taps through to its field', () => {
  // The phone shows that box again when it's laid out, the screen's width, over
  // the field; it took every tap meant for the field.
  show(<TextInput testID="plain" />);
  const host = screen.UNSAFE_root.findAll(n => (n.type as unknown) === 'RCTInputAccessoryView');
  expect(host).toHaveLength(1);
  const style = StyleSheet.flatten(host[0].props.style) as ViewStyle;
  expect(style.pointerEvents).toBe('none');
  expect(style.opacity).toBe(0);
});

test('A field that brings its own accessory keeps it, with no key added', () => {
  show(<><TextInput inputAccessoryViewID="mine" testID="own" /><TextInput testID="plain" /></>);
  expect(screen.getByTestId('own').props.inputAccessoryViewID).toBe('mine');
  expect(screen.UNSAFE_getAllByType(InputAccessoryView).map(a => a.props.nativeID)).toEqual([screen.getByTestId('plain').props.inputAccessoryViewID]);
});
