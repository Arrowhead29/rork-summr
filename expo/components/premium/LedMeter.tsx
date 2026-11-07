import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { motionReduced, springTo } from '@/constants/motion';
import { useIsDark } from '@/providers/ThemeProvider';

const TEAL = '#2EE6D9';
const PINK = '#FF5C86';
const TEAL_DARK = '#14292F';
const PINK_DARK = '#2A1626';

export interface Segment {
  lit: boolean;
  /** Which zone it's in: lit or not, it keeps that zone's tint. */
  tone: 'teal' | 'pink';
}

/** Win %: a segment for every 10%. */
export function winSegments(rate: number): Segment[] {
  const n = Math.max(0, Math.min(10, Math.round(rate / 10)));
  return Array.from({ length: 10 }, (_, i) => ({ lit: i < n, tone: 'teal' as const }));
}

/** ROI: break-even in the middle; losses light leftward in pink, profit rightward in teal, 5% a segment. */
export function roiSegments(roi: number): Segment[] {
  const n = Math.min(5, Math.ceil(Math.abs(roi) / 5));
  return Array.from({ length: 10 }, (_, i) => {
    if (i < 5) return { lit: roi < 0 && i >= 5 - n, tone: 'pink' as const };
    return { lit: roi > 0 && i < 5 + n, tone: 'teal' as const };
  });
}

/** The record: wins in teal from the left, losses in pink from the right. */
export function recordSegments(wins: number, losses: number): Segment[] {
  const settled = wins + losses;
  if (settled <= 0) return Array.from({ length: 10 }, () => ({ lit: false, tone: 'teal' as const }));
  const teal = Math.max(0, Math.min(10, Math.round((10 * wins) / settled)));
  return Array.from({ length: 10 }, (_, i) => ({ lit: true, tone: i < teal ? ('teal' as const) : ('pink' as const) }));
}

/**
 * A row of LED segments under a figure. Lit ones glow and light up one after
 * another once the card has landed.
 */
export default function LedMeter({ segments, delay = 650, playKey = 0 }: { segments: Segment[]; delay?: number; /** Changed, it lights up again. */ playKey?: number }) {
  const isDark = useIsDark();
  const vals = useRef(segments.map(() => new Animated.Value(motionReduced() ? 1 : 0))).current;
  const firstPlay = useRef(true);
  useEffect(() => {
    if (motionReduced()) return;
    if (!firstPlay.current) vals.forEach(v => v.setValue(0));
    firstPlay.current = false;
    let j = 0;
    const anims = segments.map((s, i) => {
      if (!s.lit) {
        vals[i].setValue(1);
        return null;
      }
      const a = springTo(vals[i], 1, 'spring', { useNativeDriver: true, delay: delay + j * 45 });
      j += 1;
      return a;
    });
    const all = Animated.parallel(anims.filter((a): a is Animated.CompositeAnimation => !!a));
    all.start();
    return () => all.stop();
    // Lights up when the card lands, and again when asked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playKey]);
  return (
    <View style={styles.row} pointerEvents="none">
      {segments.map((s, i) => {
        const on = s.tone === 'teal' ? TEAL : PINK;
        const off = isDark ? (s.tone === 'teal' ? TEAL_DARK : PINK_DARK) : '#E2E8F0';
        return (
          <Animated.View
            key={i}
            style={[
              styles.seg,
              s.lit
                ? {
                    backgroundColor: on,
                    boxShadow: `0px 0px 4px ${on}`,
                    opacity: vals[i].interpolate({ inputRange: [0, 1], outputRange: [0.1, 1], extrapolate: 'clamp' }),
                    transform: [{ scale: vals[i].interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
                  }
                : { backgroundColor: off, boxShadow: isDark ? 'inset 0px 1px 1px rgba(0,0,0,0.6)' : undefined },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 2, marginTop: 3 },
  seg: { width: 6, height: 4, borderRadius: 1 },
});
