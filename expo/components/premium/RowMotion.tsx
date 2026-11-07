import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleProp, ViewStyle } from 'react-native';
import { motionReduced, springTo } from '@/constants/motion';

/**
 * Springs in as it appears: up a little way, a little smaller. Off (`play`
 * false: the sheet's first draw, say) it's simply there. Driven from JS, so
 * what's in it can change size while it lands (a field's suggestions opening)
 * without it sticking part way.
 */
export function EnterSpring({ play, style, children, testID }: { play: boolean; style?: StyleProp<ViewStyle>; children: React.ReactNode; testID?: string }) {
  const v = useRef(new Animated.Value(play && !motionReduced() ? 0 : 1)).current;
  useEffect(() => {
    if (!play || motionReduced()) return;
    const a = springTo(v, 1, 'spring', { useNativeDriver: false });
    a.start();
    return () => a.stop();
    // Plays once, as it appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Animated.View
      testID={testID}
      style={[
        style,
        {
          opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) },
            { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * A row that can shake its head (each new `nope` shakes it again) and slip away
 * to the side when it's `leaving`, then call `onGone`.
 */
export function RowShell({ nope = 0, leaving = false, onGone, children }: { nope?: number; leaving?: boolean; onGone?: () => void; children: React.ReactNode }) {
  const shake = useRef(new Animated.Value(0)).current;
  const out = useRef(new Animated.Value(0)).current;
  const gone = useRef(onGone);
  gone.current = onGone;
  useEffect(() => {
    if (!nope || motionReduced()) return;
    shake.setValue(0);
    const a = Animated.timing(shake, { toValue: 1, duration: 420, easing: Easing.linear, useNativeDriver: true });
    a.start();
    return () => a.stop();
  }, [nope, shake]);
  useEffect(() => {
    if (!leaving) return;
    if (motionReduced()) {
      gone.current?.();
      return;
    }
    const a = Animated.timing(out, { toValue: 1, duration: 200, easing: Easing.bezier(0.4, 0, 1, 1), useNativeDriver: true });
    a.start(({ finished }) => {
      if (finished) gone.current?.();
    });
    return () => a.stop();
  }, [leaving, out]);
  return (
    <Animated.View
      style={{
        opacity: out.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
        transform: [
          {
            translateX: Animated.add(
              shake.interpolate({ inputRange: [0, 0.18, 0.36, 0.54, 0.72, 1], outputRange: [0, -7, 6, -4, 2, 0] }),
              out.interpolate({ inputRange: [0, 1], outputRange: [0, 18] }),
            ),
          },
          { scale: out.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}
