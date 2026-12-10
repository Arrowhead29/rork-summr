import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { render, waitFor, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import PremiumTabBar from '@/components/premium/PremiumTabBar';
import { RAIL_KEY, RAIL_PAD, RAIL_W } from '@/components/premium/usePanes';
import { DarkColors } from '@/constants/colors';

function Providers({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider>{children}</ThemeProvider></AppProvider>
    </QueryClientProvider>
  );
}

const NAMES = ['(dashboard)', 'bets', 'history', 'promos', 'stats'];

/** The tab bar as the tabs navigator hands it over, with the tabs at `position`. */
function bar(position: 'bottom' | 'right', navigateToTab = jest.fn(), onAdd = jest.fn(), right = 0) {
  const routes = NAMES.map(name => ({ key: `${name}-key`, name }));
  const descriptors = Object.fromEntries(
    routes.map(r => [
      r.key,
      { options: { title: r.name, tabBarPosition: position, tabBarIcon: () => <Text>{r.name}</Text> } },
    ]),
  );
  const props = {
    state: { index: 1, routes, key: 'tabs', routeNames: NAMES, type: 'tab', stale: false, history: [] },
    descriptors,
    emitter: { emit: () => ({ defaultPrevented: false }) },
    navigateToTab,
    insets: { top: 20, right, bottom: 20, left: 0 },
    onAdd,
    addOpen: false,
  };
  const Bar = PremiumTabBar as unknown as React.ComponentType<typeof props>;
  return <Providers><Bar {...props} /></Providers>;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
});

test('down the side: a rail on the right-hand edge, the keys stacked and working', async () => {
  const go = jest.fn();
  const add = jest.fn();
  const view = render(bar('right', go, add));
  await waitFor(() => expect(screen.getByTestId('tab-rail')).toBeTruthy());
  expect(screen.queryByTestId('tab-bar')).toBeNull();
  const rail = StyleSheet.flatten(screen.getByTestId('tab-rail').props.style) as { width?: number; height?: number };
  expect(rail.width).toBe(RAIL_W);
  expect(rail.height).toBeUndefined();
  // The tabs are icons in a capsule no wider than the time and battery above it.
  const pill = StyleSheet.flatten(screen.getByTestId('tab-rail-pill').props.style) as { padding?: number };
  expect(pill.padding).toBe(RAIL_PAD);
  expect(RAIL_KEY + RAIL_PAD * 2).toBeLessThanOrEqual(48);
  expect(screen.queryByText('stats')).toBeTruthy(); // the test's icon stand-in, not a label
  fireEvent.press(screen.getByTestId('tab-stats'));
  expect(go).toHaveBeenCalledWith('stats-key');
  fireEvent.press(screen.getByTestId('add-fab-tab'));
  expect(add).toHaveBeenCalled();
  await act(async () => { await new Promise(r => setTimeout(r, 300)); });
  view.unmount();
});

test('on the Duo held sideways: the rail is the column iOS keeps for the time and battery', async () => {
  const view = render(bar('right', jest.fn(), jest.fn(), 84));
  await waitFor(() => expect(screen.getByTestId('tab-rail')).toBeTruthy());
  const rail = StyleSheet.flatten(screen.getByTestId('tab-rail').props.style) as { width?: number; paddingLeft?: number; paddingRight?: number };
  expect(rail.width).toBe(84);
  // Lined up under the time and battery: its middle 48pt in from the right-hand edge.
  expect((rail.paddingRight ?? 0) + (RAIL_KEY + RAIL_PAD * 2) / 2).toBe(48);
  await act(async () => { await new Promise(r => setTimeout(r, 300)); });
  view.unmount();
});

test('along the bottom, as before', async () => {
  const view = render(bar('bottom'));
  await waitFor(() => expect(screen.getByTestId('tab-bar')).toBeTruthy());
  expect(screen.queryByTestId('tab-rail')).toBeNull();
  const b = StyleSheet.flatten(screen.getByTestId('tab-bar').props.style) as { height?: number };
  expect(b.height).toBe(49 + 20);
  await act(async () => { await new Promise(r => setTimeout(r, 300)); });
  view.unmount();
});

test('in dark mode the glowing dot marks the tab along the bottom, but not down the side', async () => {
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true, themePreference: 'dark' }));

  const bottom = render(bar('bottom'));
  await waitFor(() => expect(screen.getByTestId('tab-bar')).toBeTruthy());
  // The well (and its dot) only shows once the bar knows how wide its keys are.
  const [keys] = screen.UNSAFE_root.findAll(n => typeof n.props.onLayout === 'function');
  fireEvent(keys, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 49 } } });
  await waitFor(() => expect(screen.getByTestId('tab-dot')).toBeTruthy());
  await act(async () => { await new Promise(r => setTimeout(r, 300)); });
  bottom.unmount();

  const side = render(bar('right'));
  await waitFor(() => {
    const rail = StyleSheet.flatten(screen.getByTestId('tab-rail').props.style) as { backgroundColor?: string };
    expect(rail.backgroundColor).toBe(DarkColors.background);
  });
  expect(screen.queryByTestId('tab-dot')).toBeNull();
  await act(async () => { await new Promise(r => setTimeout(r, 300)); });
  side.unmount();
});
