import React, { useMemo, useRef, useState } from 'react';
import { Animated, LayoutChangeEvent, StyleSheet, View } from 'react-native';
import { Text } from '@/components/MonoText';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import type { LucideIcon } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useColors } from '@/providers/ThemeProvider';

/** How far across the row a card has to be swiped to count. */
const ACT_SHARE = 0.35;
/** Never less than this, however narrow the row. */
const MIN_ACT = 96;
/** A flick this fast (points a second) counts from half as far. */
const FLICK_VELOCITY = 900;

/** What a swipe one way does, as the colour behind the card shows it. */
export interface SwipeAction {
  /** Which one it was, for onAction — and in testIDs, `${testID}-${key}`. */
  key: string;
  label: string;
  Icon: LucideIcon;
  color: string;
}

interface SwipeActionsProps {
  children: React.ReactNode;
  /** Off: the row doesn't move. */
  enabled: boolean;
  /** A swipe to the right, shown at the left behind the card. */
  right: SwipeAction;
  /** A swipe to the left, shown at the right. */
  left: SwipeAction;
  onAction: (key: string) => void;
  /** The space under the card (its bottom margin), so the colour behind lines up with it. */
  insetBottom?: number;
  /** The card's corner radius, for the colour behind. */
  radius?: number;
  /** Read as a swipe starts: while it's set, the swipe doesn't happen (and nothing has to be redrawn to say so). */
  blocked?: { current: boolean };
  testID?: string;
}

/**
 * A card that swipes one way or the other to do something. The colour behind
 * it says what, and firms up (its label grows) once it's far enough to count;
 * let go short of that and nothing happens. Either way the card slides back.
 *
 * Gesture handler's Pan, driving plain Animated (no Reanimated), and only once
 * the finger has clearly moved sideways, so the list still scrolls and the
 * card still takes taps and presses.
 */
export default React.memo(function SwipeActions({
  children, enabled, right, left, onAction, insetBottom = 0, radius = 16, blocked, testID,
}: SwipeActionsProps) {
  const Colors = useColors();
  const x = useRef(new Animated.Value(0)).current;
  const width = useRef(0);
  const armed = useRef(false);
  const [side, setSide] = useState<'right' | 'left' | null>(null);
  const [past, setPast] = useState(false);
  const act = useRef(onAction);
  act.current = onAction;
  const keys = useRef({ right: right.key, left: left.key });
  keys.current = { right: right.key, left: left.key };

  const pan = useMemo(() => {
    const threshold = () => Math.max(MIN_ACT, width.current * ACT_SHARE);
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
      .onTouchesDown((_e, manager) => {
        if (blocked?.current) manager.fail();
      })
      .onUpdate(e => {
        if (blocked?.current) return;
        x.setValue(e.translationX);
        setSide(e.translationX > 0 ? 'right' : e.translationX < 0 ? 'left' : null);
        const over = Math.abs(e.translationX) >= threshold();
        if (over !== armed.current) {
          armed.current = over;
          setPast(over);
          if (over) void Haptics.selectionAsync();
        }
      })
      .onEnd(e => {
        if (blocked?.current) {
          slideBack();
          return;
        }
        const dx = e.translationX;
        const flick = Math.abs(e.velocityX) >= FLICK_VELOCITY && Math.sign(e.velocityX) === Math.sign(dx)
          && Math.abs(dx) >= threshold() / 2;
        if (dx !== 0 && (Math.abs(dx) >= threshold() || flick)) {
          // Done: the colour behind goes at once, so the card slides back
          // looking like itself — not tinted by what's behind it.
          setSide(null);
          act.current(dx > 0 ? keys.current.right : keys.current.left);
        }
        slideBack();
      })
      .onFinalize(slideBack);
    if (testID) gesture = gesture.withTestId(testID);
    return gesture;
  }, [enabled, x, testID, blocked]);

  const shown = side === 'right' ? right : side === 'left' ? left : null;

  return (
    <View onLayout={(e: LayoutChangeEvent) => { width.current = e.nativeEvent.layout.width; }}>
      {shown ? (
        <View
          pointerEvents="none"
          style={[
            styles.behind,
            {
              bottom: insetBottom,
              borderRadius: radius,
              backgroundColor: shown.color,
              opacity: past ? 1 : 0.5,
              justifyContent: side === 'right' ? 'flex-start' : 'flex-end',
            },
          ]}
          testID={testID ? `${testID}-${shown.key}` : undefined}
        >
          <View style={[styles.label, past && styles.labelPast]}>
            <shown.Icon size={18} color={Colors.white} strokeWidth={3} />
            <Text style={[styles.labelText, { color: Colors.white }]}>{shown.label}</Text>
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
