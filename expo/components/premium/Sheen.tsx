import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { LOOPS_OFF, motionReduced } from '@/constants/motion';

const SHINE = ['rgba(255,255,255,0)', 'rgba(255,255,255,0.95)', 'rgba(255,255,255,0)'] as const;

interface SheenProps {
  /** The corner radius of what it runs round. */
  radius: number;
  /** When this one starts, so the sheens on a screen don't all run together. */
  delay?: number;
}

/**
 * A slow highlight that sweeps across a sunset ring every few seconds. Laid
 * under the ring's key, so only the ring catches it.
 */
export default function Sheen({ radius, delay = 0 }: SheenProps) {
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!w || LOOPS_OFF || motionReduced()) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(x, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.delay(2600),
        Animated.timing(x, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    const t = setTimeout(() => loop.start(), delay);
    return () => {
      clearTimeout(t);
      loop.stop();
    };
  }, [w, delay, x]);

  const band = Math.max(18, w * 0.45);
  return (
    <View
      pointerEvents="none"
      onLayout={e => setW(Math.round(e.nativeEvent.layout.width))}
      style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}
    >
      {w > 0 && (
        <Animated.View
          style={[
            styles.band,
            {
              width: band,
              transform: [
                { translateX: x.interpolate({ inputRange: [0, 1], outputRange: [-band - w * 0.25, w * 1.35] }) },
                { skewX: '-22deg' },
              ],
            },
          ]}
        >
          <LinearGradient colors={SHINE} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={styles.fill} />
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  band: { position: 'absolute', top: '-60%', bottom: '-60%', left: 0 },
  fill: { flex: 1 },
});
