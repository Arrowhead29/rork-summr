import React, { useMemo, useRef } from 'react';
import { Animated, GestureResponderEvent, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import { pressIn, pressOut } from '@/constants/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** How far each way a press squashes: small keys a lot, wide buttons and rows a little. */
export const SQUASH = {
  key: [0.92, 0.86] as const,
  wide: [0.985, 0.94] as const,
  row: [0.99, 0.97] as const,
};

export interface PressyProps extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleProp<ViewStyle>;
  /** Squash less, for wide buttons. */
  wide?: boolean;
  /** Or say exactly how far: [across, down] when fully pressed. */
  squash?: readonly [number, number];
  children?: React.ReactNode;
}

/**
 * Anything you press: it squashes down fast and springs back, with the
 * overshoot of the animation style in use.
 */
export default function Pressy({ style, wide, squash, onPressIn, onPressOut, children, ...rest }: PressyProps) {
  const v = useRef(new Animated.Value(0)).current;
  const [sx, sy] = squash ?? (wide ? SQUASH.wide : SQUASH.key);
  const transform = useMemo(
    () => [
      { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }) },
      { scaleX: v.interpolate({ inputRange: [0, 1], outputRange: [1, sx] }) },
      { scaleY: v.interpolate({ inputRange: [0, 1], outputRange: [1, sy] }) },
    ],
    [v, sx, sy],
  );
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e: GestureResponderEvent) => {
        pressIn(v).start();
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        pressOut(v).start();
        onPressOut?.(e);
      }}
      style={[style, { transform }]}
    >
      {children}
    </AnimatedPressable>
  );
}
