import React from 'react';
import { render, waitFor, screen, act, fireEvent } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { SettingsPanes } from '@/components/settingsPanes';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockGoBack = jest.fn();
let mockPath = '/settings';
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: mockBack, push: mockPush, replace: mockReplace }),
  useLocalSearchParams: () => ({}),
  usePathname: () => mockPath,
  useNavigation: () => ({ goBack: mockGoBack }),
}));

function Providers({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider>{children}</ThemeProvider></AppProvider>
    </QueryClientProvider>
  );
}

beforeEach(async () => {
  jest.clearAllMocks();
  mockPath = '/settings';
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
});

const settle = () => act(async () => { await new Promise(r => setTimeout(r, 300)); });

test('in two panes, Settings’ own page is only a note: the menu is in the left pane', async () => {
  const Settings = require('@/app/settings/index').default as React.ComponentType;
  const view = render(<Providers><SettingsPanes.Provider value><Settings /></SettingsPanes.Provider></Providers>);
  await waitFor(() => expect(screen.getByTestId('settings-pick')).toBeTruthy());
  expect(screen.queryByTestId('backups-btn')).toBeNull();
  await settle();
  view.unmount();
});

test('the menu as the left pane: the first page opens on the right; another takes its place; closing closes Settings', async () => {
  const { SettingsMenu } = require('@/app/settings/index') as typeof import('@/app/settings/index');
  const view = render(<Providers><SettingsMenu pane /></Providers>);
  await waitFor(() => expect(screen.getByTestId('backups-btn')).toBeTruthy());
  await act(async () => { fireEvent.press(screen.getByTestId('backups-btn')); });
  expect(mockPush).toHaveBeenCalledWith('/settings/backups');
  view.unmount();

  // With Backups open on the right, Tag Bets replaces it rather than piling on.
  mockPath = '/settings/backups';
  const again = render(<Providers><SettingsMenu pane /></Providers>);
  await waitFor(() => expect(screen.getByTestId('tag-bets-btn')).toBeTruthy());
  await act(async () => { fireEvent.press(screen.getByTestId('tag-bets-btn')); });
  expect(mockReplace).toHaveBeenCalledWith('/settings/tag');
  // The one already open: nothing.
  await act(async () => { fireEvent.press(screen.getByTestId('backups-btn')); });
  expect(mockPush).toHaveBeenCalledTimes(1);
  expect(mockReplace).toHaveBeenCalledTimes(1);
  // Close shuts Settings, not just the page on the right.
  await act(async () => { fireEvent.press(screen.getByTestId('close-settings')); });
  expect(mockGoBack).toHaveBeenCalled();
  expect(mockBack).not.toHaveBeenCalled();
  await settle();
  again.unmount();
});

test('on a phone: the menu as Settings’ first page, as before', async () => {
  const Settings = require('@/app/settings/index').default as React.ComponentType;
  const view = render(<Providers><Settings /></Providers>);
  await waitFor(() => expect(screen.getByTestId('backups-btn')).toBeTruthy());
  expect(screen.queryByTestId('settings-pick')).toBeNull();
  await act(async () => { fireEvent.press(screen.getByTestId('backups-btn')); });
  expect(mockPush).toHaveBeenCalledWith('/settings/backups');
  await settle();
  view.unmount();
});
