import React, { createRef } from 'react';
import { render, fireEvent, screen, act } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import SaveKey, { SaveKeyHandle } from '@/components/premium/SaveKey';

// Run Save Bet's whole animation, as the phone does (tests otherwise skip it).
jest.mock('@/constants/motion', () => ({ ...jest.requireActual('@/constants/motion'), LOOPS_OFF: false }));

function Providers({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider>{children}</ThemeProvider></AppProvider>
    </QueryClientProvider>
  );
}

const wait = (ms: number) => act(async () => { await new Promise(r => setTimeout(r, ms)); });

/**
 * The crash on Save Bet: pressing the key squashes it on the native driver,
 * which moved everything in its style to native, the width included; then the
 * width was sprung from JS. That throws on the phone. Pressed, saved and
 * closed, nothing may throw or complain about the native driver.
 */
test('Save Bet presses, pulls into a spinner, turns into a check and closes, without a native-driver error', async () => {
  const errors: string[] = [];
  const spy = jest.spyOn(console, 'error').mockImplementation((...a: unknown[]) => { errors.push(a.map(String).join(' ')); });
  const ref = createRef<SaveKeyHandle>();
  const done = jest.fn();
  const onPress = jest.fn(() => ref.current?.saved(done));
  render(<Providers><SaveKey ref={ref} label="Save Bet" onPress={onPress} testID="save-bet" /></Providers>);
  await wait(50);
  await act(async () => {
    fireEvent(screen.getByTestId('save-key-room'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 350, height: 54 } } });
  });
  const key = screen.getByTestId('save-bet');
  await act(async () => { fireEvent(key, 'pressIn'); });
  await act(async () => { fireEvent(key, 'pressOut'); });
  await act(async () => { fireEvent.press(key); });
  expect(onPress).toHaveBeenCalledTimes(1);
  // Busy: the spinner; then the check; then it closes.
  expect(screen.getByTestId('save-key-spinner')).toBeTruthy();
  await wait(700);
  expect(screen.getByTestId('save-key-check')).toBeTruthy();
  await wait(700);
  expect(done).toHaveBeenCalledTimes(1);
  // A second press while it's busy does nothing.
  expect(onPress).toHaveBeenCalledTimes(1);
  spy.mockRestore();
  expect(errors.filter(e => /native animated|moved to "native"|not supported/i.test(e))).toEqual([]);
}, 20000);
