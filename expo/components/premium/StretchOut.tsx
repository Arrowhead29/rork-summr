import React, { useEffect, useRef } from 'react';
import { Animated, StyleProp, ViewStyle } from 'react-native';
import { motionReduced, springTo } from '@/constants/motion';

/**
 * Stretches out of the key it came from (at its right) into its full width,
 * with the goo spring, so a field seems to pull out of its button.
 */
export default function StretchOut({ style, children }: { style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const v = useRef(new Animated.Value(motionReduced() ? 1 : 0)).current;
  useEffect(() => {
    if (motionReduced()) return;
    const a = springTo(v, 1, 'goo');
    a.start();
    return () => a.stop();
  }, [v]);
  return (
    <Animated.View
      style={[
        style,
        {
          transformOrigin: 'right center',
          opacity: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
          transform: [{ scaleX: v.interpolate({ inputRange: [0, 1], outputRange: [0.12, 1] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
