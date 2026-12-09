import React from 'react';
import { render, fireEvent, waitFor, screen, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import MotionSync from '@/providers/MotionSync';
import { motionStyle } from '@/constants/motion';

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: { replace: jest.fn(), back: jest.fn(), push: jest.fn(), canGoBack: () => false },
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => ({}),
  usePathname: () => '/settings',
  useNavigation: () => ({ goBack: jest.fn() }),
}));

test('Settings > Animation: Jelly to start; a pick is saved and every spring follows it', async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('@summr_settings', JSON.stringify({ onboardingComplete: true }));
  const Settings = require('@/app/settings/index').default as React.ComponentType;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider><MotionSync /><Settings /></ThemeProvider></AppProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(screen.getByText('Animation')).toBeTruthy());
  expect(screen.getByTestId('animation-jelly').props.accessibilityState.selected).toBe(true);
  expect(motionStyle()).toBe('jelly');
  await act(async () => { fireEvent.press(screen.getByTestId('animation-bouncy')); });
  await waitFor(() => expect(screen.getByTestId('animation-bouncy').props.accessibilityState.selected).toBe(true));
  expect(motionStyle()).toBe('bouncy');
  await waitFor(async () => {
    const saved = JSON.parse((await AsyncStorage.getItem('@summr_settings'))!);
    expect(saved.animationStyle).toBe('bouncy');
  });
  await act(async () => { await new Promise(r => setTimeout(r, 600)); });
  view.unmount();
}, 60000);
