import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text } from '@/components/MonoText';
import Pressy from '@/components/premium/Pressy';
import KeyFace from '@/components/premium/KeyFace';
import { usePremium } from '@/components/premium/tokens';
import { fadeTo, leadingConfig, motionReduced, spanOf, springConfig } from '@/constants/motion';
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
 *
 * All of it runs on the native driver, from the moment the key's pressed: the
 * well is a key-wide shape moved and stretched by its two edges, and the bet
 * itself is only changed once the slide's under way, so the redraw that
 * follows can't hold it up.
 */
export default function ResultKeys({ value, onChange }: { value: BetResult; onChange: (v: BetResult) => void }) {
  const C = useColors();
  const T = usePremium();
  const isDark = useIsDark();
  // What the keys show: the press at once, the bet once it's caught up.
  const [shown, setShown] = useState(value);
  const at = Math.max(0, RESULTS.indexOf(shown));
  const leftOf = (i: number) => i * (KEY_W + GAP);
  // The well's two edges, as distances from the row's left.
  const L = useRef(new Animated.Value(leftOf(at))).current;
  const R = useRef(new Animated.Value(leftOf(at) + KEY_W)).current;
  const tints = useRef(RESULTS.map((r, i) => new Animated.Value(i === at ? 1 : 0))).current;
  const was = useRef(at);
  const moving = useRef<Animated.CompositeAnimation[]>([]);
  const later = useRef<ReturnType<typeof setTimeout> | null>(null);

  const slideTo = useCallback((i: number) => {
    if (i === was.current) return;
    const right = i > was.current;
    was.current = i;
    moving.current.forEach(a => a.stop());
    const l = leftOf(i);
    const r = l + KEY_W;
    const fades = tints.map((t, k) => fadeTo(t, k === i ? 1 : 0, 300));
    if (motionReduced()) {
      L.setValue(l);
      R.setValue(r);
      fades.forEach(f => f.start());
      return;
    }
    const lead = right ? R : L;
    const trail = right ? L : R;
    const rest = { restDisplacementThreshold: 0.2, restSpeedThreshold: 0.2, useNativeDriver: true };
    moving.current = [
      Animated.spring(lead, { toValue: right ? r : l, ...leadingConfig('goo'), ...rest }),
      Animated.spring(trail, { toValue: right ? l : r, ...springConfig('goo'), delay: 50, ...rest }),
      ...fades,
    ];
    moving.current.forEach(a => a.start());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [L, R, tints]);

  // The bet changed some other way: the well goes there too.
  useEffect(() => {
    setShown(value);
    slideTo(Math.max(0, RESULTS.indexOf(value)));
  }, [value, slideTo]);

  useEffect(() => () => {
    if (later.current) clearTimeout(later.current);
    moving.current.forEach(a => a.stop());
  }, []);

  const pick = (r: BetResult, i: number) => {
    if (r === shown) return;
    slideTo(i);
    setShown(r);
    // The slide's started natively; now the bet, and everything drawn from it.
    if (later.current) clearTimeout(later.current);
    later.current = setTimeout(() => onChange(r), 0);
  };

  // The well's shape: key-wide, moved to sit between its edges and stretched to
  // reach both; on a long slide, never pinched much narrower than a key (spanOf).
  const shape = useMemo(() => {
    const span = spanOf(L, R, KEY_W * 0.7);
    return {
      transform: [
        { translateX: Animated.add(span.centre, -KEY_W / 2) },
        { scaleX: Animated.multiply(span.width, 1 / KEY_W) },
      ],
    };
  }, [L, R]);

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
        style={[styles.well, { backgroundColor: isDark ? 'transparent' : T.wellBg }, shape]}
      >
        {RESULTS.map((r, i) => (
          <Animated.View key={r} style={[StyleSheet.absoluteFill, { borderRadius: RADIUS, backgroundColor: tint[r], opacity: tints[i] }]} />
        ))}
        <View style={[StyleSheet.absoluteFill, { borderRadius: RADIUS, boxShadow: T.pressedIn }]} />
      </Animated.View>
      {RESULTS.map((r, i) => (
        <ResultKey key={r} label={WORD[r]} on={i === at} color={color[r]} onPress={() => pick(r, i)} testID={`status-${r}`} />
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
  well: { position: 'absolute', top: 0, bottom: 0, left: 0, width: KEY_W, borderRadius: RADIUS },
  key: { width: KEY_W, paddingVertical: 8, borderRadius: RADIUS, alignItems: 'center' },
  label: { fontSize: 13, fontWeight: '800' },
});
