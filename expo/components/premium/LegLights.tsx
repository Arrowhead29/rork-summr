import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Pressy from '@/components/premium/Pressy';
import { fadeTo, leadingConfig, motionReduced, springConfig } from '@/constants/motion';
import { useIsDark } from '@/providers/ThemeProvider';
import { BetResult } from '@/types/bet';

const RESULTS: BetResult[] = ['win', 'loss', 'push', 'pending'];
const LABEL: Record<BetResult, string> = { win: 'won', loss: 'lost', push: 'pushed', pending: 'open' };
const SLOT = 24;
const DOT = 16;
const ROW = SLOT * RESULTS.length;

/** The lights: lit, a little hotter at the centre, and dark in their own colour. */
const LED = { win: '#00B2A9', loss: '#EF426F', push: '#FBBF24' } as const;
const HOT = { win: '#2EE6D9', loss: '#FF6A8E', push: '#FFD45C' } as const;
const OFF = { win: '#0E2A2E', loss: '#2E1422', push: '#33280E' } as const;
const OFF_LIGHT = { win: '#CDEBE9', loss: '#F5D3DC', push: '#F7E7BF' } as const;
const SHINE = 'radial-gradient(7px 6px at 50% 34%, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0.35) 45%, rgba(255,255,255,0) 100%)';

/**
 * A leg's four results, as lights in a row: won, lost, pushed and open. The one
 * it's on is lit; tap another and the light slides over to it, stretching on
 * the way, and takes that result's colour.
 *
 * The light runs on the native driver from the moment it's tapped: a dot-sized
 * light moved and stretched by its two edges. The leg itself is only changed
 * once the slide's under way, so the redraw that follows can't hold it up.
 */
export default function LegLights({ value, onPick, name, testIDPrefix }: { value: BetResult; onPick: (v: BetResult) => void; name: string; testIDPrefix: string }) {
  const isDark = useIsDark();
  const [shown, setShown] = useState(value);
  const at = Math.max(0, RESULTS.indexOf(shown));
  const leftOf = (i: number) => i * SLOT + (SLOT - DOT) / 2;
  // The light's two edges, as distances from the row's left.
  const L = useRef(new Animated.Value(leftOf(at))).current;
  const R = useRef(new Animated.Value(leftOf(at) + DOT)).current;
  const lit = useRef(RESULTS.map((r, i) => new Animated.Value(i === at ? 1 : 0))).current;
  const was = useRef(at);
  const moving = useRef<Animated.CompositeAnimation[]>([]);
  const later = useRef<ReturnType<typeof setTimeout> | null>(null);

  const slideTo = useCallback((i: number) => {
    if (i === was.current) return;
    const right = i > was.current;
    was.current = i;
    moving.current.forEach(a => a.stop());
    const l = leftOf(i);
    const r = l + DOT;
    const fades = lit.map((v, k) => fadeTo(v, k === i ? 1 : 0, 260));
    if (motionReduced()) {
      L.setValue(l);
      R.setValue(r);
      fades.forEach(f => f.start());
      return;
    }
    const lead = right ? R : L;
    const trail = right ? L : R;
    const rest = { restDisplacementThreshold: 0.1, restSpeedThreshold: 0.1, useNativeDriver: true };
    moving.current = [
      Animated.spring(lead, { toValue: right ? r : l, ...leadingConfig('goo'), ...rest }),
      Animated.spring(trail, { toValue: right ? l : r, ...springConfig('goo'), delay: 50, ...rest }),
      ...fades,
    ];
    moving.current.forEach(a => a.start());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [L, R, lit]);

  // The leg changed some other way: the light goes there too.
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
    if (later.current) clearTimeout(later.current);
    later.current = setTimeout(() => onPick(r), 0);
  };

  // The light's shape: dot-sized, moved to sit between its edges and stretched to reach both.
  const shape = useMemo(() => ({
    transform: [
      { translateX: Animated.add(Animated.multiply(Animated.add(L, R), 0.5), -DOT / 2) },
      { scaleX: Animated.multiply(Animated.subtract(R, L), 1 / DOT) },
    ],
  }), [L, R]);

  return (
    <View style={styles.row}>
      {RESULTS.map((r, i) => (
        <Pressy
          key={r}
          onPress={() => pick(r, i)}
          squash={[0.78, 0.78]}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityState={{ selected: r === shown }}
          accessibilityLabel={`${name} ${LABEL[r]}`}
          testID={`${testIDPrefix}-${r}`}
          style={styles.slot}
        >
          <View style={[styles.dot, socket(r, isDark)]} />
        </Pressy>
      ))}
      {/* The light itself, a drop that slides between the sockets. */}
      <Animated.View pointerEvents="none" style={[styles.light, shape]} testID={`${testIDPrefix}-light`}>
        {RESULTS.map((r, i) => (
          <Animated.View key={r} style={[StyleSheet.absoluteFill, styles.lightFace, lightOf(r, isDark), { opacity: lit[i] }]} />
        ))}
      </Animated.View>
    </View>
  );
}

function socket(r: BetResult, isDark: boolean) {
  if (r === 'pending') {
    return isDark
      ? { borderWidth: 1.5, borderColor: '#2B3350', boxShadow: 'inset 0px 1px 2px rgba(0,0,0,0.6)' }
      : { borderWidth: 1.5, borderColor: '#CBD5E1' };
  }
  const k = r as keyof typeof OFF;
  return isDark
    ? { backgroundColor: OFF[k], experimental_backgroundImage: `radial-gradient(circle at 35% 30%, rgba(255,255,255,0.08) 0%, ${OFF[k]} 55%)`, boxShadow: 'inset 0px 1px 2px rgba(0,0,0,0.7)' }
    : { backgroundColor: OFF_LIGHT[k] };
}

function lightOf(r: BetResult, isDark: boolean) {
  if (r === 'pending') {
    return { borderWidth: 1.5, borderColor: isDark ? '#CBD5E1' : '#64748B', boxShadow: isDark ? '0px 0px 6px rgba(203,213,225,0.45)' : undefined };
  }
  const k = r as keyof typeof LED;
  return {
    backgroundColor: LED[k],
    experimental_backgroundImage: SHINE,
    boxShadow: isDark ? `0px 0px 8px ${LED[k]}, 0px 0px 2px ${HOT[k]}` : `0px 0px 4px ${LED[k]}`,
  };
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', width: ROW, marginRight: -4 },
  slot: { width: SLOT, height: SLOT, alignItems: 'center', justifyContent: 'center' },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  light: { position: 'absolute', top: (SLOT - DOT) / 2, left: 0, width: DOT, height: DOT, borderRadius: DOT / 2 },
  lightFace: { borderRadius: DOT / 2 },
});
