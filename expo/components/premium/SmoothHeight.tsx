import React, { useRef, useState } from 'react';
import { Animated, LayoutChangeEvent, StyleProp, View, ViewStyle } from 'react-native';
import { motionReduced, springTo } from '@/constants/motion';

/**
 * A box that springs to the height of what's in it: when its contents change
 * (a leg saved into a row, another added), what's below glides down or up
 * instead of jumping. It clips only while it moves.
 */
export default function SmoothHeight({ style, children, testID }: { style?: StyleProp<ViewStyle>; children: React.ReactNode; testID?: string }) {
  const shown = useRef(new Animated.Value(0)).current;
  const [h, setH] = useState<number | null>(null);
  const [moving, setMoving] = useState(false);
  const onContent = (e: LayoutChangeEvent) => {
    const next = Math.round(e.nativeEvent.layout.height);
    if (h === null || motionReduced()) {
      shown.setValue(next);
      setH(next);
      return;
    }
    if (next === h) return;
    setH(next);
    setMoving(true);
    springTo(shown, next, 'spring', { useNativeDriver: false }).start(({ finished }) => {
      if (finished) setMoving(false);
    });
  };
  return (
    <Animated.View style={[style, h !== null && { height: shown }, moving && { overflow: 'hidden' }]} testID={testID}>
      <View onLayout={onContent}>{children}</View>
    </Animated.View>
  );
}
