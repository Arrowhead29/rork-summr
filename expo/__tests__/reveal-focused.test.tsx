/**
 * On a short screen (the iPhone Duo folded) the keyboard leaves a sheet's form
 * too little room, and a field low in it, a promo's Details, was typed into
 * out of sight. The field being typed in is scrolled into view, its foot first.
 */
import { TextInput } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import useRevealFocused from '@/components/premium/useRevealFocused';

function setup(field: { y: number; h: number } | null) {
  const scrollTo = jest.fn();
  const inner = {};
  const scrollRef = { current: { scrollTo, getInnerViewRef: () => inner } as never };
  jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue(
    field
      ? ({ measureLayout: (_to: unknown, ok: (x: number, y: number, w: number, h: number) => void) => ok(0, field.y, 300, field.h) } as never)
      : undefined,
  );
  const { result } = renderHook(() => useRevealFocused(scrollRef));
  // The form has 200pt to show itself in, above the keyboard.
  act(() => result.current.scrollProps.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 200 } } } as never));
  return { result, scrollTo };
}

afterEach(() => jest.restoreAllMocks());

test('a field below what shows is brought up, its foot in sight', () => {
  // Details: 320pt down the form, 90 tall.
  const { scrollTo } = setup({ y: 320, h: 90 });
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 320 + 90 + 16 - 200, animated: true });
});

test('a field taller than the room shows its foot, where the typing is', () => {
  const { result, scrollTo } = setup({ y: 100, h: 260 });
  act(() => result.current.reveal());
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 100 + 260 + 16 - 200, animated: true });
});

test('a field already in sight stays put', () => {
  const { scrollTo } = setup({ y: 40, h: 50 });
  expect(scrollTo).not.toHaveBeenCalled();
});

test('a field scrolled up past the top is brought back down', () => {
  const { result, scrollTo } = setup({ y: 30, h: 50 });
  act(() => result.current.scrollProps.onScroll({ nativeEvent: { contentOffset: { x: 0, y: 120 } } } as never));
  act(() => result.current.reveal());
  expect(scrollTo).toHaveBeenLastCalledWith({ y: 14, animated: true });
});

test('nothing focused: nothing moves', () => {
  const { result, scrollTo } = setup(null);
  act(() => result.current.reveal());
  expect(scrollTo).not.toHaveBeenCalled();
});
