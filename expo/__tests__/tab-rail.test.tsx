import React from 'react';
import { StyleSheet, Text } from 'react-native';
import { render, waitFor, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import PremiumTabBar from '@/components/premium/PremiumTabBar';
import { RAIL_W } from '@/components/premium/usePanes';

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
function bar(position: 'bottom' | 'right', navigateToTab = jest.fn(), onAdd = jest.fn()) {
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
    insets: { top: 20, right: 0, bottom: 20, left: 0 },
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
  fireEvent.press(screen.getByTestId('tab-stats'));
  expect(go).toHaveBeenCalledWith('stats-key');
  fireEvent.press(screen.getByTestId('add-fab-tab'));
  expect(add).toHaveBeenCalled();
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
