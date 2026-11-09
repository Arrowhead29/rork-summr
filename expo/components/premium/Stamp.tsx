import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Text } from '@/components/MonoText';
import { motionReduced } from '@/constants/motion';
import type { BetResult } from '@/types/bet';

const WEAR = require('@/assets/images/stamp-wear.png');

function parse(c: string): [number, number, number, number] | null {
  const hex = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c.trim());
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, hex[2] ? parseInt(hex[2], 16) / 255 : 1];
  }
  const m = /^rgba?\(([^)]+)\)$/i.exec(c.trim());
  if (!m) return null;
  const p = m[1].split(',').map(s => parseFloat(s));
  return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
}

/** A colour laid over another, as one solid colour: what the paper under a stamp really looks like. */
export function blendOver(top: string, base: string): string | undefined {
  const t = parse(top);
  const b = parse(base);
  if (!t || !b) return undefined;
  const a = t[3];
  const ch = (i: number) => Math.round(t[i] * a + b[i] * (1 - a));
  return `rgb(${ch(0)}, ${ch(1)}, ${ch(2)})`;
}

export const STAMP_WORD: Record<Exclude<BetResult, 'pending'>, string> = { win: 'WON', loss: 'LOST', push: 'PUSHED' };

interface StampProps {
  label: string;
  color: string;
  /** sm on a slip in the list, md on Bet Details, lg on Share. */
  size?: 'sm' | 'md' | 'lg';
  /** Wait this long, then thunk it on. */
  delay?: number;
  /** Change it to stamp again (a new result, say). */
  playKey?: string | number;
  /** The solid colour it's stamped on: worn patches of the ink show it through. */
  paper?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const SIZES = {
  sm: { font: 11, line: 14, pad: [1, 4, 0, 6], border: 1.5, radius: 4, spacing: 2 },
  md: { font: 15, line: 20, pad: [2, 6, 1, 9], border: 2, radius: 6, spacing: 3 },
  lg: { font: 20, line: 22, pad: [3, 9, 2, 12], border: 2.5, radius: 8, spacing: 3 },
} as const;

/**
 * A rubber stamp for a settled bet: WON, LOST or PUSHED, set at a slant. It
 * comes down big, squashes a touch as it hits and settles.
 */
export default function Stamp({ label, color, size = 'md', delay = 0, playKey, paper, style, testID }: StampProps) {
  const t = useRef(new Animated.Value(motionReduced() ? 1 : 0)).current;
  useEffect(() => {
    if (motionReduced()) {
      t.setValue(1);
      return;
    }
    t.setValue(0);
    const a = Animated.timing(t, {
      toValue: 1,
      duration: 340,
      delay,
      easing: Easing.bezier(0.2, 0.8, 0.3, 1),
      useNativeDriver: true,
    });
    a.start();
    return () => a.stop();
    // Stamps again only when asked to.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playKey]);
  const s = SIZES[size];
  return (
    <Animated.View
      testID={testID}
      pointerEvents="none"
      style={[
        styles.stamp,
        {
          borderColor: color,
          borderWidth: s.border,
          borderRadius: s.radius,
          paddingTop: s.pad[0],
          paddingRight: s.pad[1],
          paddingBottom: s.pad[2],
          paddingLeft: s.pad[3],
          opacity: t.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, 0.92, 0.92] }),
          transform: [
            { rotate: '-8deg' },
            { scale: t.interpolate({ inputRange: [0, 0.55, 0.78, 1], outputRange: [1.9, 0.94, 1.03, 1] }) },
          ],
        },
        style,
      ]}
    >
      <Text style={{ color, fontSize: s.font, lineHeight: s.line, fontWeight: '800', letterSpacing: s.spacing }}>{label}</Text>
      {/* The wear, over the stamp and nothing else. The image is drawn at its
          own size, which is bigger than any stamp, so it's cut to the stamp's
          edge: left as it was, it spilled over whatever sat beside the stamp,
          a slip's note tag among them. */}
      {paper && (
        <View pointerEvents="none" style={[styles.wear, { margin: -s.border, borderRadius: s.radius }]}>
          <Image source={WEAR} style={{ tintColor: paper }} />
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stamp: { alignSelf: 'flex-start' },
  wear: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
});
