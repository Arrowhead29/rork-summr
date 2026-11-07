import React, { useState } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Pressy, { PressyProps } from '@/components/premium/Pressy';
import KeyFace from '@/components/premium/KeyFace';
import { usePremium } from '@/components/premium/tokens';

interface KeyProps extends Omit<PressyProps, 'style' | 'children'> {
  /** The key's face. */
  width?: number;
  height?: number;
  radius?: number;
  /** The room you can tap, round the face (a 44-point target by default). */
  hit?: number;
  /** How far it dims while it's off. */
  dim?: number;
  /** The drop it casts, if not the usual (a tiny key casts less). */
  drop?: string;
  /** Placement of the whole thing. */
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

/**
 * A raised key: a small dark cap standing up off the surface, lit along its top
 * edge. It squashes and goes down as it's pressed, and springs back up. Off, it
 * dims and stays put.
 */
export default function Key({
  width = 32,
  height,
  radius = 9,
  hit = 44,
  dim = 0.35,
  drop,
  disabled,
  style,
  children,
  onPressIn,
  onPressOut,
  squash,
  ...rest
}: KeyProps) {
  const T = usePremium();
  const [down, setDown] = useState(false);
  const h = height ?? width;
  return (
    <Pressy
      {...rest}
      disabled={disabled}
      accessibilityRole={rest.accessibilityRole ?? 'button'}
      accessibilityState={{ disabled: !!disabled, ...rest.accessibilityState }}
      squash={disabled ? [1, 1] : squash ?? [0.88, 0.82]}
      onPressIn={e => {
        setDown(true);
        onPressIn?.(e);
      }}
      onPressOut={e => {
        setDown(false);
        onPressOut?.(e);
      }}
      style={[styles.hit, { minWidth: Math.max(hit, width), minHeight: Math.max(hit, h) }, style]}
    >
      <View
        style={[
          styles.face,
          { width, height: h, borderRadius: radius, boxShadow: down && !disabled ? T.pressedDrop : drop ?? T.raisedDrop },
          disabled && { opacity: dim },
        ]}
      >
        <KeyFace radius={radius} down={down && !disabled} />
        {/* In a view of its own, so it's drawn over the face everywhere (on the web too). */}
        <View style={styles.content} pointerEvents="none">{children}</View>
      </View>
    </Pressy>
  );
}

const styles = StyleSheet.create({
  hit: { alignItems: 'center', justifyContent: 'center' },
  face: { alignItems: 'center', justifyContent: 'center' },
  content: { alignItems: 'center', justifyContent: 'center' },
});
