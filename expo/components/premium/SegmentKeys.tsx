import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '@/components/MonoText';
import { LinearGradient } from 'expo-linear-gradient';
import { fadeTo, leadingConfig, motionReduced, pressIn, pressOut, springConfig } from '@/constants/motion';
import { usePremium } from '@/components/premium/tokens';
import { useColors } from '@/providers/ThemeProvider';

export interface SegmentOption<T extends string> {
  value: T;
  /** A word on the key, or an icon drawn in the colour it's given. */
  label?: string;
  icon?: (color: string) => React.ReactNode;
  accessibilityLabel?: string;
  testID?: string;
}

interface SegmentKeysProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Each key's width. */
  width: number;
  height?: number;
  gap?: number;
  radius?: number;
}

/**
 * A row of raised keys, the one that's on pressed in. Picking another slides
 * the pressed-in well over, its leading edge first, so it stretches on the way
 * and settles with the spring of the style in use.
 */
export default function SegmentKeys<T extends string>({
  options,
  value,
  onChange,
  width,
  height = 32,
  gap = 6,
  radius = 8,
}: SegmentKeysProps<T>) {
  const C = useColors();
  const T = usePremium();
  const at = Math.max(0, options.findIndex(o => o.value === value));
  const total = options.length * width + (options.length - 1) * gap;
  const leftOf = (i: number) => i * (width + gap);
  const L = useRef(new Animated.Value(leftOf(at))).current;
  const R = useRef(new Animated.Value(total - leftOf(at) - width)).current;
  const presses = useRef(options.map(() => new Animated.Value(0))).current;
  // Each key's raised face: it fades as the key goes in, and back as it comes out.
  const faces = useRef(options.map((_, i) => new Animated.Value(i === at ? 0 : 1))).current;
  const was = useRef(at);

  useEffect(() => {
    faces.forEach((f, i) => fadeTo(f, i === at ? 0 : 1, 220).start());
    if (was.current === at) return;
    const dir = at > was.current ? 1 : -1;
    was.current = at;
    const l = leftOf(at);
    const r = total - l - width;
    if (motionReduced()) {
      L.setValue(l);
      R.setValue(r);
      return;
    }
    const lead = { ...leadingConfig('goo'), useNativeDriver: false };
    const trail = { ...springConfig('goo'), useNativeDriver: false, delay: 40 };
    const anim = Animated.parallel([
      Animated.spring(dir > 0 ? R : L, { toValue: dir > 0 ? r : l, ...lead }),
      Animated.spring(dir > 0 ? L : R, { toValue: dir > 0 ? l : r, ...trail }),
    ]);
    anim.start();
    return () => anim.stop();
    // Positions follow from `at`; the rest is fixed for a given row.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);

  const reach = Math.max(0, Math.round((44 - height) / 2));

  return (
    <View style={{ width: total, height }}>
      {options.map((o, i) => (
        <Animated.View
          key={`cap-${o.value}`}
          pointerEvents="none"
          style={[
            styles.cap,
            {
              left: leftOf(i),
              width,
              borderRadius: radius,
              opacity: faces[i],
              boxShadow: T.raised,
              transform: squash(presses[i]),
            },
          ]}
        >
          <LinearGradient colors={T.key} style={[StyleSheet.absoluteFill, { borderRadius: radius }]} />
        </Animated.View>
      ))}
      <View pointerEvents="none" style={[styles.track, { borderRadius: radius }]}>
        <Animated.View
          style={[styles.well, { left: L, right: R, borderRadius: radius, backgroundColor: T.pressedInBg, boxShadow: T.pressedIn }]}
        />
      </View>
      {options.map((o, i) => {
        const on = i === at;
        const color = on ? C.gradientTeal : C.textMuted;
        return (
          <Pressable
            key={`key-${o.value}`}
            onPress={() => {
              if (!on) onChange(o.value);
            }}
            onPressIn={() => pressIn(presses[i]).start()}
            onPressOut={() => pressOut(presses[i]).start()}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.accessibilityLabel ?? o.label}
            testID={o.testID}
            // Short keys reach up and down to a full fingertip; side to side they meet their neighbours.
            hitSlop={{ top: reach, bottom: reach }}
            style={[styles.hit, { left: leftOf(i), width }]}
          >
            <Animated.View style={[styles.face, { transform: squash(presses[i]) }]}>
              {o.icon ? o.icon(color) : <Text style={[styles.label, { color }]}>{o.label}</Text>}
            </Animated.View>
          </Pressable>
        );
      })}
    </View>
  );
}

function squash(v: Animated.Value) {
  return [
    { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }) },
    { scaleX: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.88] }) },
    { scaleY: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.82] }) },
  ];
}

const styles = StyleSheet.create({
  cap: { position: 'absolute', top: 0, bottom: 0 },
  track: { position: 'absolute', left: 0, top: 0, right: 0, bottom: -1, overflow: 'hidden' },
  well: { position: 'absolute', top: 0, bottom: 1 },
  hit: { position: 'absolute', top: 0, bottom: 0 },
  face: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 12, fontWeight: '600' },
});
