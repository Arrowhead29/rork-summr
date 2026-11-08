import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet } from 'react-native';
import { leadingConfig, motionReduced, pressIn, pressOut, springConfig } from '@/constants/motion';
import { useColors, useIsDark } from '@/providers/ThemeProvider';

const W = 51;
const H = 31;
const PAD = 2;
const KNOB = H - PAD * 2;
/** How far the knob travels, side to side. */
const TRAVEL = W - PAD * 2 - KNOB;
/** Held down, the knob reaches this much further toward where it'll go. */
const REACH = 6;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * An on/off switch whose knob stretches as it moves: its leading edge gets
 * there first and the back catches up with a wobble. Held down, the knob
 * already reaches toward the other side. The track is pressed in and turns
 * teal while it's on; the knob stands up off it.
 *
 * Each edge's place is where the switch is (0 off, 1 on, sprung per edge),
 * plus how far a held finger has it reaching: two moves that add up rather
 * than fight, so a press that lets go late can't pull an edge back.
 */
export default function Toggle({ value, onValueChange, testID }: { value: boolean; onValueChange: (v: boolean) => void; testID?: string }) {
  const C = useColors();
  const isDark = useIsDark();
  // Where each edge is, 0 off to 1 on.
  const left = useRef(new Animated.Value(value ? 1 : 0)).current;
  const right = useRef(new Animated.Value(value ? 1 : 0)).current;
  // How far a held finger has the knob reaching: rightward while off, leftward while on.
  const reachR = useRef(new Animated.Value(0)).current;
  const reachL = useRef(new Animated.Value(0)).current;
  const lit = useRef(new Animated.Value(value ? 1 : 0)).current;
  const squash = useRef(new Animated.Value(0)).current;
  const on = useRef(value);
  const first = useRef(true);

  useEffect(() => {
    on.current = value;
    const to = value ? 1 : 0;
    if (first.current || motionReduced()) {
      first.current = false;
      left.setValue(to);
      right.setValue(to);
      lit.setValue(to);
      return;
    }
    // Turning on, the right edge leads; turning off, the left.
    const lead = value ? right : left;
    const trail = value ? left : right;
    const springs = [
      Animated.spring(lead, { toValue: to, ...leadingConfig('goo'), useNativeDriver: false }),
      Animated.spring(trail, { toValue: to, ...springConfig('goo'), delay: 40, useNativeDriver: false }),
      Animated.timing(lit, { toValue: to, duration: 260, useNativeDriver: false }),
    ];
    springs.forEach(s => s.start());
    return () => springs.forEach(s => s.stop());
  }, [value, left, right, lit]);

  const reach = (down: boolean) => {
    if (motionReduced()) return;
    const ease = { duration: 150, easing: Easing.out(Easing.quad), useNativeDriver: false };
    if (down) {
      Animated.timing(on.current ? reachL : reachR, { toValue: 1, ...ease }).start();
    } else {
      Animated.timing(reachL, { toValue: 0, ...ease }).start();
      Animated.timing(reachR, { toValue: 0, ...ease }).start();
    }
  };

  // The knob's edges, as distances in from the track's left and right.
  const edges = useMemo(() => ({
    left: Animated.subtract(Animated.add(PAD, Animated.multiply(left, TRAVEL)), Animated.multiply(reachL, REACH)),
    right: Animated.subtract(Animated.add(PAD, Animated.multiply(Animated.subtract(1, right), TRAVEL)), Animated.multiply(reachR, REACH)),
  }), [left, right, reachL, reachR]);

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
        testID={testID ? `${testID}-knob` : undefined}
        style={[
          styles.knob,
          {
            left: edges.left,
            right: edges.right,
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
