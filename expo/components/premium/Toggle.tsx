import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet } from 'react-native';
import { leadingConfig, motionReduced, pressIn, pressOut, springConfig } from '@/constants/motion';
import { useColors, useIsDark } from '@/providers/ThemeProvider';

const W = 51;
const H = 31;
const PAD = 2;
const KNOB = H - PAD * 2;
/** Held down, the knob reaches this much further toward where it'll go. */
const REACH = 6;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * An on/off switch whose knob stretches as it moves: its leading edge gets
 * there first and the back catches up with a wobble. Held down, the knob
 * already reaches toward the other side. The track is pressed in and turns
 * teal while it's on; the knob stands up off it.
 */
export default function Toggle({ value, onValueChange, testID }: { value: boolean; onValueChange: (v: boolean) => void; testID?: string }) {
  const C = useColors();
  const isDark = useIsDark();
  const offL = PAD;
  const onL = W - PAD - KNOB;
  // The knob's two edges, as distances from the track's left and right.
  const L = useRef(new Animated.Value(value ? onL : offL)).current;
  const R = useRef(new Animated.Value(value ? PAD : W - PAD - KNOB)).current;
  const lit = useRef(new Animated.Value(value ? 1 : 0)).current;
  const squash = useRef(new Animated.Value(0)).current;
  const first = useRef(true);

  useEffect(() => {
    const l = value ? onL : offL;
    const r = value ? PAD : W - PAD - KNOB;
    if (first.current || motionReduced()) {
      first.current = false;
      L.setValue(l);
      R.setValue(r);
      lit.setValue(value ? 1 : 0);
      return;
    }
    // Leading edge quicker, the back a beat behind.
    const anim = Animated.parallel([
      Animated.spring(value ? R : L, { toValue: value ? r : l, ...leadingConfig('goo'), useNativeDriver: false }),
      Animated.spring(value ? L : R, { toValue: value ? l : r, ...springConfig('goo'), delay: 40, useNativeDriver: false }),
      Animated.timing(lit, { toValue: value ? 1 : 0, duration: 260, useNativeDriver: false }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [value, L, R, lit, offL, onL]);

  // Held down, the edge it'll lead with reaches ahead.
  const reach = (down: boolean) => {
    if (motionReduced()) return;
    const edge = value ? L : R;
    const rest = value ? onL : W - PAD - KNOB;
    Animated.timing(edge, { toValue: down ? rest - REACH : rest, duration: 150, easing: Easing.out(Easing.quad), useNativeDriver: false }).start();
  };

  const trackOff = isDark ? '#232847' : '#E2E8F0';
  const thumbOff = isDark ? '#8291A7' : '#64748B';
  return (
    <AnimatedPressable
      onPress={() => onValueChange(!value)}
      onPressIn={() => {
        pressIn(squash).start();
        reach(true);
      }}
      onPressOut={() => {
        pressOut(squash).start();
        reach(false);
      }}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      testID={testID}
      hitSlop={6}
      style={[
        styles.track,
        {
          backgroundColor: trackOff,
          boxShadow: isDark ? TRACK_DARK : TRACK_LIGHT,
          transform: [{ scale: squash.interpolate({ inputRange: [0, 1], outputRange: [1, 0.95] }) }],
        },
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { borderRadius: H / 2, backgroundColor: 'rgba(0,178,169,0.33)', opacity: lit }]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          styles.knob,
          {
            left: L,
            right: R,
            backgroundColor: lit.interpolate({ inputRange: [0, 1], outputRange: [thumbOff, C.gradientTeal] }),
            boxShadow: isDark ? KNOB_DARK : KNOB_LIGHT,
          },
        ]}
      />
    </AnimatedPressable>
  );
}

// The track pressed in; the knob standing up, lit along its top.
const TRACK_DARK = 'inset 0px 2px 5px rgba(0,0,0,0.7), inset 0px 0px 0px 0.5px rgba(0,0,0,0.5), 0px 1px 0px rgba(255,255,255,0.07)';
const TRACK_LIGHT = 'inset 0px 2px 4px rgba(15,23,42,0.22), inset 0px 0px 0px 0.5px rgba(15,23,42,0.08), 0px 1px 0px #FFFFFF';
const KNOB_DARK = 'inset 0px 1px 0px rgba(255,255,255,0.35), 0px 2px 4px rgba(0,0,0,0.45)';
const KNOB_LIGHT = 'inset 0px 1px 0px rgba(255,255,255,0.6), 0px 2px 4px rgba(15,23,42,0.25)';

const styles = StyleSheet.create({
  track: { width: W, height: H, borderRadius: H / 2 },
  knob: { position: 'absolute', top: PAD, bottom: PAD, borderRadius: KNOB / 2 },
});
