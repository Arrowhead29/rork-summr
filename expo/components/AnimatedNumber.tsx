import React, { useEffect, useRef, useState } from 'react';
import { TextProps, Animated, Easing } from 'react-native';
import { Text } from '@/components/MonoText';
import { motionReduced } from '@/constants/motion';

interface AnimatedNumberProps extends TextProps {
  /** Target value to display. When it changes the text counts to it. */
  value: number;
  /** Formats the interpolated value for display on every frame. */
  format: (value: number) => string;
  /** Duration of the count in ms. */
  duration?: number;
  /** Count up from this when it first appears (0 on the Dashboard), instead of starting on the value. */
  countFrom?: number;
  /** Wait this long before that first count. */
  startDelay?: number;
}

/**
 * Text that animates between numeric values (Swift `numericText` transition
 * equivalent). Renders the target value immediately on mount, then tweens
 * whenever `value` changes.
 */
export default React.memo(function AnimatedNumber({
  value,
  format,
  duration = 650,
  countFrom,
  startDelay = 0,
  ...textProps
}: AnimatedNumberProps) {
  const from = countFrom != null && !motionReduced() ? countFrom : value;
  const [display, setDisplay] = useState(() => format(from));
  const animValue = useRef(new Animated.Value(from)).current;
  const firstRef = useRef(true);
  const formatRef = useRef(format);
  formatRef.current = format;
  const lastTextRef = useRef(format(from));

  useEffect(() => {
    const listenerId = animValue.addListener(({ value: v }) => {
      const text = formatRef.current(v);
      if (text !== lastTextRef.current) {
        lastTextRef.current = text;
        setDisplay(text);
      }
    });
    return () => animValue.removeListener(listenerId);
  }, [animValue]);

  useEffect(() => {
    const first = firstRef.current;
    firstRef.current = false;
    const counting = first && countFrom != null;
    Animated.timing(animValue, {
      toValue: value,
      duration: motionReduced() ? 0 : counting ? 900 : duration,
      delay: counting ? startDelay : 0,
      easing: counting ? Easing.out(Easing.poly(4)) : Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    // countFrom and startDelay only matter for the first count.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, animValue, duration]);

  return <Text {...textProps}>{display}</Text>;
});
