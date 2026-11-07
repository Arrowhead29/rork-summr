import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Pressy, { PressyProps } from '@/components/premium/Pressy';
import KeyFace from '@/components/premium/KeyFace';
import { usePremium } from '@/components/premium/tokens';
import { fadeTo } from '@/constants/motion';

interface FaceKeyProps extends Omit<PressyProps, 'style' | 'children'> {
  /** The one that's on: its face fades and the well under it shows. */
  on: boolean;
  radius: number;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

/**
 * One of a set of picks with a sliding well under them: a raised key until
 * it's picked, then its face fades away and the well shows where it was.
 */
export default function FaceKey({ on, radius, style, children, onPressIn, onPressOut, ...rest }: FaceKeyProps) {
  const T = usePremium();
  const face = useRef(new Animated.Value(on ? 0 : 1)).current;
  const [down, setDown] = useState(false);
  useEffect(() => {
    fadeTo(face, on ? 0 : 1, 260).start();
  }, [on, face]);
  return (
    <Pressy
      {...rest}
      squash={[0.93, 0.88]}
      onPressIn={e => {
        setDown(true);
        onPressIn?.(e);
      }}
      onPressOut={e => {
        setDown(false);
        onPressOut?.(e);
      }}
      style={[{ borderRadius: radius }, style]}
    >
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { borderRadius: radius, opacity: face, boxShadow: down ? T.pressedDrop : T.raisedDrop }]}
      >
        <KeyFace radius={radius} down={down} />
      </Animated.View>
      {/* In a view of its own, so it's drawn over the face everywhere. */}
      <View style={styles.content}>{children}</View>
    </Pressy>
  );
}

const styles = StyleSheet.create({
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
});
