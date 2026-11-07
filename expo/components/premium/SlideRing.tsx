import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Sheen from '@/components/premium/Sheen';
import { SUNSET, SUNSET_END, SUNSET_START, SUNSET_STOPS, usePremium } from '@/components/premium/tokens';
import { RING } from '@/components/SunsetRing';
import { exitTo, leadingConfig, motionReduced, springConfig, springTo } from '@/constants/motion';

interface SlideRingProps<K extends string> {
  keys: readonly K[];
  /** The one that's on, or null for none: the ring shrinks away. */
  value: K | null;
  radius: number;
  gap?: number;
  /** Each option, laid in the ring's room so nothing shifts as it moves. */
  render: (key: K, on: boolean) => React.ReactNode;
  testID?: string;
}

/**
 * A row of options with one sunset ring and its pressed-in well. Picking
 * another slides the ring over, leading edge first, so it stretches on the way;
 * picking none shrinks it away.
 */
export default function SlideRing<K extends string>({ keys, value, radius, gap = 8, render, testID }: SlideRingProps<K>) {
  const T = usePremium();
  const [rowW, setRowW] = useState(0);
  const [boxes, setBoxes] = useState<Partial<Record<K, { x: number; w: number }>>>({});
  const L = useRef(new Animated.Value(0)).current;
  const R = useRef(new Animated.Value(0)).current;
  const show = useRef(new Animated.Value(value ? 1 : 0)).current;
  const at = useRef<K | null>(null);

  useEffect(() => {
    const a = value ? springTo(show, 1, 'spring', { useNativeDriver: false }) : exitTo(show, 0, 200, false);
    a.start();
    return () => a.stop();
  }, [value, show]);

  useEffect(() => {
    if (!value) return;
    const b = boxes[value];
    if (!b || !rowW) return;
    const l = b.x;
    const r = rowW - b.x - b.w;
    const from = at.current;
    at.current = value;
    if (from === null || from === value || motionReduced()) {
      L.setValue(l);
      R.setValue(r);
      return;
    }
    const right = keys.indexOf(value) > keys.indexOf(from);
    const anim = Animated.parallel([
      Animated.spring(right ? R : L, { toValue: right ? r : l, ...leadingConfig('goo'), useNativeDriver: false }),
      Animated.spring(right ? L : R, { toValue: right ? l : r, ...springConfig('goo'), delay: 40, useNativeDriver: false }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [value, boxes, rowW, keys, L, R]);

  return (
    <View style={[styles.row, { gap }]} onLayout={e => setRowW(Math.round(e.nativeEvent.layout.width))}>
      {rowW > 0 && (
        <Animated.View
          pointerEvents="none"
          testID={testID}
          style={[
            styles.ring,
            {
              left: L,
              right: R,
              borderRadius: radius,
              opacity: show.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
              transform: [{ scale: show.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }],
            },
          ]}
        >
          <LinearGradient colors={SUNSET} locations={SUNSET_STOPS} start={SUNSET_START} end={SUNSET_END} style={[StyleSheet.absoluteFill, { borderRadius: radius }]} />
          <Sheen radius={radius} delay={2100} />
          <View style={[styles.well, { borderRadius: radius - RING, backgroundColor: T.pressedInBg, boxShadow: T.pressedIn }]} />
        </Animated.View>
      )}
      {keys.map(k => (
        <View
          key={k}
          style={styles.room}
          onLayout={e => {
            const { x, width } = e.nativeEvent.layout;
            setBoxes(b => (b[k]?.x === x && b[k]?.w === width ? b : { ...b, [k]: { x, w: width } }));
          }}
        >
          {render(k, value === k)}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignSelf: 'center' },
  ring: { position: 'absolute', top: 0, bottom: 0 },
  well: { position: 'absolute', left: RING, top: RING, right: RING, bottom: RING },
  room: { padding: RING },
});
