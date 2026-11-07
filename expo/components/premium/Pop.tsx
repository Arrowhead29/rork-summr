import React, { useEffect, useRef } from 'react';
import { Animated, StyleProp, ViewStyle } from 'react-native';
import { motionReduced, springTo } from '@/constants/motion';

interface PopProps {
  /** Whenever this changes, what's inside springs in again. */
  trigger: unknown;
  /**
   * icon: pops up from small with a twist. label: slides up into place.
   * boing: stretches tall and wobbles back, showing off the springs in use.
   */
  kind?: 'icon' | 'label' | 'boing';
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

/** Something that changes in place (an icon, a label) springs in as it changes. */
export default function Pop({ trigger, kind = 'icon', style, children }: PopProps) {
  const v = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (motionReduced()) return;
    v.setValue(0);
    const a = springTo(v, 1, kind === 'boing' ? 'goo' : 'spring');
    a.start();
    return () => a.stop();
    // Only a change of trigger replays it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger]);

  let transform;
  if (kind === 'icon') {
    transform = [
      { scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) },
      { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['-30deg', '0deg'] }) },
    ];
  } else if (kind === 'boing') {
    transform = [
      { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) },
      { scaleX: v.interpolate({ inputRange: [0, 1], outputRange: [0.68, 1] }) },
      { scaleY: v.interpolate({ inputRange: [0, 1], outputRange: [1.36, 1] }) },
    ];
  } else {
    transform = [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }];
  }
  const opacity =
    kind === 'boing'
      ? 1
      : v.interpolate({ inputRange: [0, 1], outputRange: [kind === 'icon' ? 0.2 : 0, 1], extrapolate: 'clamp' });
  return <Animated.View style={[style, { opacity, transform }]}>{children}</Animated.View>;
}
