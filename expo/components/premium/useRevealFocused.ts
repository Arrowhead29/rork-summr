import { RefObject, useCallback, useEffect, useMemo, useRef } from 'react';
import { Keyboard, Platform, TextInput } from 'react-native';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, ScrollViewInstance } from 'react-native';

/** Room left above and below a field brought into view. */
const GAP = 16;

/**
 * Keeps the field being typed in on screen, inside a sheet's scrolling form.
 *
 * The sheets sit on the keyboard, so with it up a form only has the room above
 * it. On a short screen (the iPhone Duo folded, an SE) that's too little for
 * the whole form, and a field low in it, Details on a promo, ended up out of
 * sight under the sheet's edge while you typed into it. Whenever the keyboard
 * comes up, the form's room changes, or a field that wraps grows a line, the
 * focused field is scrolled into view, its foot (where you're typing) first.
 *
 * Spread `scrollProps` on the ScrollView; call `reveal` as a multiline field
 * grows (its onContentSizeChange).
 */
export default function useRevealFocused(scrollRef: RefObject<ScrollViewInstance | null>) {
  const viewH = useRef(0);
  const offset = useRef(0);

  const reveal = useCallback(() => {
    const scroll = scrollRef.current;
    const input = TextInput.State.currentlyFocusedInput();
    const inner = scroll?.getInnerViewRef?.();
    if (!scroll || !input || !inner || viewH.current <= 0) return;
    try {
      input.measureLayout(
        inner,
        (_x, y, _w, h) => {
          const top = offset.current;
          const room = viewH.current;
          // Its foot below what shows: up until it's in, foot first, so the line
          // being typed shows even when the field's taller than the room.
          if (y + h + GAP > top + room) scroll.scrollTo({ y: Math.max(0, y + h + GAP - room), animated: true });
          // Its head above what shows: down until it's in.
          else if (y - GAP < top) scroll.scrollTo({ y: Math.max(0, y - GAP), animated: true });
        },
        () => undefined,
      );
    } catch {
      // A field that's gone (the sheet closing) has nothing to show.
    }
  }, [scrollRef]);

  // Once the keyboard's up, and each time it changes height (a suggestion bar,
  // another keyboard), the form has less room.
  useEffect(() => {
    const events = Platform.OS === 'ios' ? ['keyboardDidShow', 'keyboardDidChangeFrame'] as const : ['keyboardDidShow'] as const;
    const subs = events.map(e => Keyboard.addListener(e, () => reveal()));
    return () => subs.forEach(s => s.remove());
  }, [reveal]);

  const scrollProps = useMemo(() => ({
    onLayout: (e: LayoutChangeEvent) => {
      const h = e.nativeEvent.layout.height;
      if (h === viewH.current) return;
      viewH.current = h;
      // The form's room changed under the field being typed in (the sheet
      // settled above the keyboard).
      reveal();
    },
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = e.nativeEvent.contentOffset.y;
    },
    scrollEventThrottle: 16,
  }), [reveal]);

  return { scrollProps, reveal };
}
