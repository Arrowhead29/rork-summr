import React, { useEffect, useRef, useState } from 'react';
import { Text, TextProps, Animated, Easing } from 'react-native';

interface AnimatedNumberProps extends TextProps {
  /** Target value to display. When it changes the text counts to it. */
  value: number;
  /** Formats the interpolated value for display on every frame. */
  format: (value: number) => string;
  /** Duration of the count in ms. */
  duration?: number;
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
  ...textProps
}: AnimatedNumberProps) {
  const [display, setDisplay] = useState(() => format(value));
  const animValue = useRef(new Animated.Value(value)).current;
  const formatRef = useRef(format);
  formatRef.current = format;
  const lastTextRef = useRef(format(value));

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
    Animated.timing(animValue, {
      toValue: value,
      duration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [value, animValue, duration]);

  return <Text {...textProps}>{display}</Text>;
});
