import { Animated } from 'react-native';
import { spanOf } from '@/constants/motion';

const at = (l: number, r: number, min: number) => {
  const s = spanOf(new Animated.Value(l), new Animated.Value(r), min);
  const v = (n: unknown) => Math.round((n as { __getValue: () => number }).__getValue() * 1000) / 1000;
  return { left: v(s.left), width: v(s.width), centre: v(s.centre) };
};

test('a span is its edges, but never narrower than its least', () => {
  expect(at(0, 16, 16)).toEqual({ left: 0, width: 16, centre: 8 });
  expect(at(0, 50, 16)).toEqual({ left: 0, width: 50, centre: 25 });
  // Pinched: holds the least, centred between the edges.
  expect(at(10, 12, 16)).toEqual({ left: 3, width: 16, centre: 11 });
  // Edges crossed: still the least, never inside out.
  expect(at(20, 5, 16)).toEqual({ left: 4.5, width: 16, centre: 12.5 });
});
