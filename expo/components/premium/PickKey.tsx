import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { Text } from '@/components/MonoText';
import Pressy from '@/components/premium/Pressy';
import KeyFace from '@/components/premium/KeyFace';
import { usePremium } from '@/components/premium/tokens';
import { fadeTo } from '@/constants/motion';
import { useColors } from '@/providers/ThemeProvider';

const RADIUS = 10;

interface PickKeyProps {
  label: string;
  on: boolean;
  onPress: () => void;
  testID?: string;
  /** Its width or padding, as the row needs. */
  style?: StyleProp<ViewStyle>;
  /** A switch (on or off by itself) or one of a set (a button that's selected). */
  role?: 'switch' | 'button';
}

/**
 * A key in a sunset ring's row (SlideRing): raised until it's picked; then its
 * face fades away and the ring's pressed-in well shows where it was. Free Bet
 * and Part Free are these, Free and Live on a promo, and the breakdowns on Stats.
 */
export default function PickKey({ label, on, onPress, testID, style, role = 'switch' }: PickKeyProps) {
  const C = useColors();
  const T = usePremium();
  const face = useRef(new Animated.Value(on ? 0 : 1)).current;
  const [down, setDown] = useState(false);
  useEffect(() => {
    fadeTo(face, on ? 0 : 1, 240).start();
  }, [on, face]);
  return (
    <Pressy
      style={[styles.key, style]}
      onPress={onPress}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      squash={[0.93, 0.88]}
      accessibilityRole={role}
      accessibilityState={role === 'switch' ? { checked: on } : { selected: on }}
      testID={testID}
    >
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { borderRadius: RADIUS, opacity: face, boxShadow: down ? T.pressedDrop : T.raisedDrop }]}
      >
        <KeyFace radius={RADIUS} down={down} />
      </Animated.View>
      <Text style={[styles.label, { color: on ? C.textPrimary : C.textMuted }]} numberOfLines={1}>{label}</Text>
    </Pressy>
  );
}

const styles = StyleSheet.create({
  key: { paddingVertical: 8.5, borderRadius: RADIUS, alignItems: 'center' },
  label: { fontSize: 14, lineHeight: 19, fontWeight: '600' },
});
