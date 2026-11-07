import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import Pressy from '@/components/premium/Pressy';
import KeyFace from '@/components/premium/KeyFace';
import { usePremium } from '@/components/premium/tokens';
import { fadeTo, leadingConfig, motionReduced, springConfig } from '@/constants/motion';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { BetResult } from '@/types/bet';

const RESULTS: BetResult[] = ['win', 'loss', 'push', 'pending'];
const WORD: Record<BetResult, string> = { win: 'WON', loss: 'LOST', push: 'PUSHED', pending: 'OPEN' };
const KEY_W = 76;
const GAP = 8;
const TOTAL = RESULTS.length * KEY_W + (RESULTS.length - 1) * GAP;
const RADIUS = 10;

/**
 * WON, LOST, PUSHED and OPEN: raised keys, the result that's on sitting in a
 * pressed-in well tinted its colour. Picking another slides the well over, its
 * leading edge first, so it stretches on the way, and its tint follows.
 */
export default function ResultKeys({ value, onChange }: { value: BetResult; onChange: (v: BetResult) => void }) {
  const C = useColors();
  const T = usePremium();
  const isDark = useIsDark();
  const at = Math.max(0, RESULTS.indexOf(value));
  const leftOf = (i: number) => i * (KEY_W + GAP);
  const L = useRef(new Animated.Value(leftOf(at))).current;
  const R = useRef(new Animated.Value(TOTAL - leftOf(at) - KEY_W)).current;
  const tints = useRef(RESULTS.map((r, i) => new Animated.Value(i === at ? 1 : 0))).current;
  const was = useRef(at);

  useEffect(() => {
    tints.forEach((t, i) => fadeTo(t, i === at ? 1 : 0, 300).start());
    if (was.current === at) return;
    const right = at > was.current;
    was.current = at;
    const l = leftOf(at);
    const r = TOTAL - l - KEY_W;
    if (motionReduced()) {
      L.setValue(l);
      R.setValue(r);
      return;
    }
    const anim = Animated.parallel([
      Animated.spring(right ? R : L, { toValue: right ? r : l, ...leadingConfig('goo'), useNativeDriver: false }),
      Animated.spring(right ? L : R, { toValue: right ? l : r, ...springConfig('goo'), delay: 50, useNativeDriver: false }),
    ]);
    anim.start();
    return () => anim.stop();
    // Positions follow from `at`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  const color: Record<BetResult, string> = { win: C.win, loss: C.loss, push: C.push, pending: C.textMuted };
  const tint: Record<BetResult, string> = isDark
    ? { win: 'rgba(0,178,169,0.12)', loss: 'rgba(239,66,111,0.12)', push: 'rgba(255,130,0,0.12)', pending: 'rgba(100,116,139,0.12)' }
    : { win: C.winBg, loss: C.lossBg, push: C.pushBg, pending: C.pendingBg };
  return (
    <View style={styles.row} testID="result-keys">
      {/* The well, under the keys: tinted the result's colour, sliding to it. */}
      <Animated.View
        pointerEvents="none"
        testID="result-well"
        style={[styles.well, { left: L, right: R, backgroundColor: isDark ? 'transparent' : T.wellBg }]}
      >
        {RESULTS.map((r, i) => (
          <Animated.View key={r} style={[StyleSheet.absoluteFill, { borderRadius: RADIUS, backgroundColor: tint[r], opacity: tints[i] }]} />
        ))}
        <View style={[StyleSheet.absoluteFill, { borderRadius: RADIUS, boxShadow: T.pressedIn }]} />
      </Animated.View>
      {RESULTS.map((r, i) => (
        <ResultKey key={r} label={WORD[r]} on={i === at} color={color[r]} onPress={() => { if (i !== at) onChange(r); }} testID={`status-${r}`} />
      ))}
    </View>
  );
}

/** A result's key: raised, until it's the one that's on; then its face fades and the well shows. */
function ResultKey({ label, on, color, onPress, testID }: { label: string; on: boolean; color: string; onPress: () => void; testID: string }) {
  const C = useColors();
  const T = usePremium();
  const face = useRef(new Animated.Value(on ? 0 : 1)).current;
  const [down, setDown] = useState(false);
  useEffect(() => {
    fadeTo(face, on ? 0 : 1, 240).start();
  }, [on, face]);
  return (
    <Pressy
      onPress={onPress}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      squash={[0.92, 0.86]}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      testID={testID}
      style={styles.key}
    >
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: RADIUS, opacity: face, boxShadow: down ? T.pressedDrop : T.raisedDrop }]}>
        <KeyFace radius={RADIUS} down={down} />
      </Animated.View>
      <Text style={[styles.label, { color: on ? color : C.textMuted }]}>{label}</Text>
    </Pressy>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: GAP, width: TOTAL, alignSelf: 'center' },
  well: { position: 'absolute', top: 0, bottom: 0, borderRadius: RADIUS },
  key: { width: KEY_W, paddingVertical: 8, borderRadius: RADIUS, alignItems: 'center' },
  label: { fontSize: 13, fontWeight: '800' },
});
