import React, { useMemo, useRef, useState } from 'react';
import { Animated, LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Check, X } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/providers/ThemeProvider';

export type SwipeResult = 'win' | 'loss';

/** How far across the row a bet has to be swiped to settle it. */
const SETTLE_SHARE = 0.35;
/** Never less than this, however narrow the row. */
const MIN_SETTLE = 96;
/** A flick this fast (points a second) settles from half as far. */
const FLICK_VELOCITY = 900;

interface SettleSwipeProps {
  children: React.ReactNode;
  /** Off: the row doesn't move — a settled bet, or while reordering or picking. */
  enabled: boolean;
  onSettle: (result: SwipeResult) => void;
  /** The space under the card (its bottom margin), so the colour behind lines up with it. */
  insetBottom?: number;
  testID?: string;
}

/**
 * Swipe a bet to settle it: right for Won, left for Lost. The colour behind
 * the card says which, and firms up (with a tick) once it's far enough to
 * count; let go short of that and nothing happens. Either way the card slides
 * back — settled, it stays in the list, tinted like any other.
 *
 * Gesture handler's Pan, driving plain Animated (no Reanimated), and only once
 * the finger has clearly moved sideways, so the list still scrolls and the
 * card still takes taps and presses.
 */
export default React.memo(function SettleSwipe({ children, enabled, onSettle, insetBottom = 8, testID }: SettleSwipeProps) {
  const Colors = useColors();
  const x = useRef(new Animated.Value(0)).current;
  const width = useRef(0);
  const armed = useRef(false);
  const [side, setSide] = useState<SwipeResult | null>(null);
  const [past, setPast] = useState(false);
  const settle = useRef(onSettle);
  settle.current = onSettle;

  const pan = useMemo(() => {
    const threshold = () => Math.max(MIN_SETTLE, width.current * SETTLE_SHARE);
    const slideBack = () => {
      armed.current = false;
      setPast(false);
      Animated.spring(x, { toValue: 0, useNativeDriver: true, tension: 140, friction: 16 })
        .start(({ finished }) => { if (finished) setSide(null); });
    };
    let gesture = Gesture.Pan()
      .enabled(enabled)
      .runOnJS(true)
      .activeOffsetX([-14, 14])
      .failOffsetY([-10, 10])
      .onUpdate(e => {
        x.setValue(e.translationX);
        setSide(e.translationX > 0 ? 'win' : e.translationX < 0 ? 'loss' : null);
        const over = Math.abs(e.translationX) >= threshold();
        if (over !== armed.current) {
          armed.current = over;
          setPast(over);
          if (over) void Haptics.selectionAsync();
        }
      })
      .onEnd(e => {
        const dx = e.translationX;
        const flick = Math.abs(e.velocityX) >= FLICK_VELOCITY && Math.sign(e.velocityX) === Math.sign(dx)
          && Math.abs(dx) >= threshold() / 2;
        if (dx !== 0 && (Math.abs(dx) >= threshold() || flick)) settle.current(dx > 0 ? 'win' : 'loss');
        slideBack();
      })
      .onFinalize(slideBack);
    if (testID) gesture = gesture.withTestId(testID);
    return gesture;
  }, [enabled, x, testID]);

  return (
    <View onLayout={(e: LayoutChangeEvent) => { width.current = e.nativeEvent.layout.width; }}>
      {side ? (
        <View
          pointerEvents="none"
          style={[
            styles.behind,
            {
              bottom: insetBottom,
              backgroundColor: side === 'win' ? Colors.win : Colors.loss,
              opacity: past ? 1 : 0.5,
              justifyContent: side === 'win' ? 'flex-start' : 'flex-end',
            },
          ]}
          testID={testID ? `${testID}-${side}` : undefined}
        >
          <View style={[styles.label, past && styles.labelPast]}>
            {side === 'win'
              ? <Check size={18} color={Colors.white} strokeWidth={3} />
              : <X size={18} color={Colors.white} strokeWidth={3} />}
            <Text style={[styles.labelText, { color: Colors.white }]}>{side === 'win' ? 'WON' : 'LOST'}</Text>
          </View>
        </View>
      ) : null}
      <GestureDetector gesture={pan}>
        <Animated.View style={{ transform: [{ translateX: x }] }}>{children}</Animated.View>
      </GestureDetector>
    </View>
  );
});

const styles = StyleSheet.create({
  behind: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  label: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  labelPast: {
    transform: [{ scale: 1.15 }],
  },
  labelText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
});
