import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleProp, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LOOPS_OFF, motionReduced } from '@/constants/motion';

/** A quarter of a ring, turning: the app's spinner, as on Save Bet. */
export default function Spinner({ size = 26, color = '#F1F5F9', style, testID }: { size?: number; color?: string; style?: StyleProp<ViewStyle>; testID?: string }) {
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (LOOPS_OFF || motionReduced()) return;
    const loop = Animated.loop(Animated.timing(turn, { toValue: 1, duration: 700, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [turn]);
  return (
    <Animated.View
      testID={testID}
      style={[{ width: size, height: size, transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }, style]}
    >
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path d="M12 3a9 9 0 0 1 9 9" stroke={color} strokeWidth={2.6} strokeLinecap="round" />
      </Svg>
    </Animated.View>
  );
}
