import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import { render, fireEvent, screen, act } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppProvider } from '@/providers/AppProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import Toggle from '@/components/premium/Toggle';

// The knob's moves run, as on the phone.
jest.mock('@/constants/motion', () => ({ ...jest.requireActual('@/constants/motion'), LOOPS_OFF: false }));

function Providers({ children }: { children: React.ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <AppProvider><ThemeProvider>{children}</ThemeProvider></AppProvider>
    </QueryClientProvider>
  );
}

function Switch() {
  const [on, setOn] = useState(false);
  return <Toggle value={on} onValueChange={setOn} testID="t" />;
}

const wait = (ms: number) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
/** The switch's own press-out, as the handler stands right now. */
const pressOutNow = () => screen.UNSAFE_root.findAll(n => n.props.testID === 't' && typeof n.props.onPressOut === 'function')[0].props.onPressOut;
const knob = () => {
  const s = StyleSheet.flatten(screen.getByTestId('t-knob').props.style) as { left: number; right: number };
  return { left: Math.round(s.left), right: Math.round(s.right) };
};

/**
 * On the phone a quick tap's press-out comes after the press itself, from the
 * handler as it was before the tap: that late press-out used to pull the
 * knob's edge back where it had been and stop the rest of the move, leaving a
 * thin knob stuck in the middle. Off to on, and back, it ends up whole and on
 * the right side, whenever the press-out lands.
 */
test('a press-out that lands after the tap leaves the knob whole, on the side it went to', async () => {
  render(<Providers><Switch /></Providers>);
  await wait(50);
  expect(knob()).toEqual({ left: 2, right: 22 });

  // Off to on, the press-out from before the tap arriving late.
  let track = screen.getByTestId('t');
  const lateOut = pressOutNow();
  await act(async () => { fireEvent(track, 'pressIn'); });
  await act(async () => { fireEvent.press(track); });
  await wait(40);
  await act(async () => { lateOut({}); });
  await wait(1500);
  expect(knob()).toEqual({ left: 22, right: 2 });

  // And back.
  track = screen.getByTestId('t');
  const lateOut2 = pressOutNow();
  await act(async () => { fireEvent(track, 'pressIn'); });
  await act(async () => { fireEvent.press(track); });
  await wait(40);
  await act(async () => { lateOut2({}); });
  await wait(1500);
  expect(knob()).toEqual({ left: 2, right: 22 });
}, 20000);
