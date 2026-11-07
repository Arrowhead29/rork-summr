import React, { useEffect, useRef, useState } from 'react';
import { Animated, StyleProp, ViewStyle } from 'react-native';
import { motionReduced, springTo } from '@/constants/motion';

interface RiseProps {
  /** Its place in the order things land in. */
  index?: number;
  /** Wait this long before the first one lands. */
  delay?: number;
  /** Between one and the next. */
  step?: number;
  /** How far below it starts. */
  distance?: number;
  /** Off, it's simply there. */
  play?: boolean;
  /** Changed, it lands again, a shorter way (back from another tab). */
  replay?: number;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  testID?: string;
}

/**
 * Lands in its turn: it rises a little way, a little smaller, and springs into
 * place with the style's overshoot. Driven from JS, so a card that changes size
 * while it lands never sticks part way.
 */
export default function Rise({ index = 0, delay = 60, step = 50, distance = 22, play = true, replay = 0, style, children, testID }: RiseProps) {
  const v = useRef(new Animated.Value(play && !motionReduced() ? 0 : 1)).current;
  const [small, setSmall] = useState(false);
  const firstReplay = useRef(replay);
  useEffect(() => {
    if (replay === firstReplay.current || motionReduced()) return;
    setSmall(true);
    v.setValue(0);
    const a = springTo(v, 1, 'spring', { useNativeDriver: false, delay: index * 40 });
    a.start();
    return () => a.stop();
    // Only a new replay lands it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [replay]);
  useEffect(() => {
    if (!play || motionReduced()) {
      v.setValue(1);
      return;
    }
    const a = springTo(v, 1, 'spring', { useNativeDriver: false, delay: delay + index * step });
    a.start();
    return () => a.stop();
    // Lands once, when it first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Animated.View
      testID={testID}
      style={[
        style,
        {
          opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [small ? 12 : distance, 0] }) },
            { scale: v.interpolate({ inputRange: [0, 1], outputRange: [small ? 1 : 0.95, 1] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}
