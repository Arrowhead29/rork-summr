import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { leadingConfig, motionReduced, springConfig } from '@/constants/motion';
import { usePremium } from '@/components/premium/tokens';
import { useColors } from '@/providers/ThemeProvider';

const W = 51;
const H = 31;
const PAD = 2;
const KNOB = H - PAD * 2;

/**
 * An on/off switch whose knob stretches as it moves: its leading edge gets
 * there first and the back catches up with a wobble. The track is pressed in,
 * and turns teal while it's on.
 */
export default function Toggle({ value, onValueChange, testID }: { value: boolean; onValueChange: (v: boolean) => void; testID?: string }) {
  const C = useColors();
  const T = usePremium();
  const offL = PAD;
  const offR = W - PAD - KNOB;
  const L = useRef(new Animated.Value(value ? offR : offL)).current;
  const R = useRef(new Animated.Value(value ? PAD : offR)).current;
  const lit = useRef(new Animated.Value(value ? 1 : 0)).current;
  const first = useRef(true);
  useEffect(() => {
    const l = value ? offR : offL;
    const r = value ? PAD : W - PAD - KNOB;
    if (first.current || motionReduced()) {
      first.current = false;
      L.setValue(l);
      R.setValue(r);
      lit.setValue(value ? 1 : 0);
      return;
    }
    const anim = Animated.parallel([
      Animated.spring(value ? R : L, { toValue: value ? r : l, ...leadingConfig('goo'), useNativeDriver: false }),
      Animated.spring(value ? L : R, { toValue: value ? l : r, ...springConfig('goo'), delay: 40, useNativeDriver: false }),
      Animated.timing(lit, { toValue: value ? 1 : 0, duration: 220, useNativeDriver: false }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [value, L, R, lit, offL, offR]);
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      testID={testID}
      hitSlop={6}
      style={[styles.track, { backgroundColor: T.wellBg, boxShadow: T.well }]}
    >
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { borderRadius: H / 2, backgroundColor: C.gradientTeal, opacity: lit.interpolate({ inputRange: [0, 1], outputRange: [0, 0.35] }) }]}
      />
      <Animated.View pointerEvents="none" style={[styles.knob, { left: L, right: R, boxShadow: T.raised }]}>
        <LinearGradient
          colors={T.key}
          style={[StyleSheet.absoluteFill, { borderRadius: KNOB / 2 }]}
        />
        <Animated.View
          style={[StyleSheet.absoluteFill, { borderRadius: KNOB / 2, backgroundColor: C.gradientTeal, opacity: lit }]}
        />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { width: W, height: H, borderRadius: H / 2 },
  knob: { position: 'absolute', top: PAD, bottom: PAD, borderRadius: KNOB / 2, overflow: 'hidden' },
});
