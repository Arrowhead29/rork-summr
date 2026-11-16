import React from 'react';
import { render, screen, act, fireEvent } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import ResultKeys from '@/components/premium/ResultKeys';
import LegLights from '@/components/premium/LegLights';
import { BetResult } from '@/types/bet';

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
const selected = (id: string) => screen.UNSAFE_root.findAll(n => n.props.testID === id && n.props.accessibilityState)[0].props.accessibilityState.selected;

/**
 * A result or a leg's light moves the moment it's tapped; the bet itself is
 * changed just after, once the slide's under way, and only once per change.
 */
test('the result keys show the pick at once and change the bet just after', async () => {
  const onChange = jest.fn();
  const view = render(<Providers><ResultKeys value="pending" onChange={onChange} /></Providers>);
  await wait(30);
  await act(async () => { fireEvent.press(screen.getByTestId('status-loss')); });
  expect(selected('status-loss')).toBe(true);
  await wait(20);
  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenLastCalledWith('loss');
  // The bet catches up: nothing more happens.
  view.rerender(<Providers><ResultKeys value="loss" onChange={onChange} /></Providers>);
  await act(async () => { fireEvent.press(screen.getByTestId('status-loss')); });
  await wait(20);
  expect(onChange).toHaveBeenCalledTimes(1);
  // Changed some other way, the keys follow.
  view.rerender(<Providers><ResultKeys value={'win' as BetResult} onChange={onChange} /></Providers>);
  await wait(20);
  expect(selected('status-win')).toBe(true);
  expect(onChange).toHaveBeenCalledTimes(1);
  view.unmount();
});

test('a leg\'s light shows the pick at once and changes the leg just after', async () => {
  const onPick = jest.fn();
  render(<Providers><LegLights value="pending" onPick={onPick} name="Chiefs ML" testIDPrefix="leg-x" /></Providers>);
  await wait(30);
  await act(async () => { fireEvent.press(screen.getByTestId('leg-x-push')); });
  expect(selected('leg-x-push')).toBe(true);
  await wait(20);
  expect(onPick).toHaveBeenCalledTimes(1);
  expect(onPick).toHaveBeenCalledWith('push');
});
