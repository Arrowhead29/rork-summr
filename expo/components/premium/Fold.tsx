import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, LayoutChangeEvent, View } from 'react-native';
import { motionReduced } from '@/constants/motion';

type Mode = 'plain' | 'measure' | 'moving' | 'gone';

/**
 * Something on a line that folds away sideways and comes back: a stake folding
 * into its odds when amounts are hidden, or the brackets round the odds. As it
 * folds, what's after it slides over into its place. Once it's folded it's
 * gone, room and all.
 *
 * At rest it's just its contents (a list of slips draws a lot of these), and
 * only while it's moving is it a box that clips.
 */
export default function Fold({ folded, children, testID }: { folded: boolean; children: React.ReactNode; testID?: string }) {
  const open = useRef(new Animated.Value(folded ? 0 : 1)).current;
  const size = useRef<{ w: number; h: number } | null>(null);
  const [mode, setMode] = useState<Mode>(folded ? 'gone' : 'plain');
  const anim = useRef<Animated.CompositeAnimation | null>(null);
  const first = useRef(true);

  const run = (toOpen: boolean) => {
    anim.current?.stop();
    setMode('moving');
    // Smooth both ways: a width that wobbles reads as a glitch, not a spring.
    const a = toOpen
      ? Animated.timing(open, { toValue: 1, duration: 280, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: false })
      : Animated.timing(open, { toValue: 0, duration: 220, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: false });
    anim.current = a;
    a.start(({ finished }) => {
      if (!finished) return;
      anim.current = null;
      setMode(toOpen ? 'plain' : 'gone');
    });
  };

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (motionReduced()) {
      anim.current?.stop();
      open.setValue(folded ? 0 : 1);
      setMode(folded ? 'gone' : 'plain');
      return;
    }
    if (folded) {
      if (!size.current) {
        open.setValue(0);
        setMode('gone');
        return;
      }
      run(false);
    } else if (size.current) {
      run(true);
    } else {
      // Never shown yet: laid out out of sight first, to know how far to open.
      open.setValue(0);
      setMode('measure');
    }
    // Only a change of `folded` moves it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folded]);

  useEffect(() => () => anim.current?.stop(), []);

  const measure = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    size.current = { w: width, h: height };
  };

  if (mode === 'gone') return null;
  if (mode === 'plain') return <View onLayout={measure} testID={testID}>{children}</View>;
  if (mode === 'measure') {
    return (
      <View
        style={{ position: 'absolute', opacity: 0 }}
        pointerEvents="none"
        onLayout={e => {
          measure(e);
          run(true);
        }}
      >
        {children}
      </View>
    );
  }
  const s = size.current ?? { w: 0, h: 0 };
  return (
    <Animated.View
      testID={testID}
      style={{
        flexShrink: 0,
        width: open.interpolate({ inputRange: [0, 1], outputRange: [0, s.w], extrapolateLeft: 'clamp' }),
        height: s.h,
        overflow: 'hidden',
        opacity: open.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
      }}
    >
      <View style={{ position: 'absolute', left: 0, top: 0 }}>{children}</View>
    </Animated.View>
  );
}
