import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleProp, StyleSheet, Text, TextStyle, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { motionReduced } from '@/constants/motion';

const STRIP = '01234567890123456789'.split('');
const GLINT = ['rgba(255,255,255,0)', 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0)'] as const;

interface OdometerProps {
  /** The figure as it should read, e.g. "+$486.20". */
  text: string;
  /** Font, size and colour; lineHeight sets each wheel's height. */
  style: StyleProp<TextStyle>;
  lineHeight: number;
  /** Change it to roll again. */
  playKey: number;
  /** Tap to roll again. */
  onPress?: () => void;
  testID?: string;
}

/**
 * A figure that rolls into place: each digit is a wheel that starts on 0, spins
 * up through one run and lands on its digit, left to right, with a slight
 * settle. Then a glint runs across it.
 */
export default function Odometer({ text, style, lineHeight, playKey, onPress, testID }: OdometerProps) {
  const chars = text.split('');
  const digitCount = chars.filter(c => /[0-9]/.test(c)).length;
  const wheels = useRef<Animated.Value[]>([]);
  while (wheels.current.length < digitCount) wheels.current.push(new Animated.Value(1));
  const glint = useRef(new Animated.Value(1)).current;
  const [w, setW] = useState(0);

  useEffect(() => {
    if (motionReduced() || playKey === 0) return;
    const anims = wheels.current.slice(0, digitCount).map((v, k) => {
      v.setValue(0);
      return Animated.timing(v, {
        toValue: 1,
        duration: 1300,
        delay: k * 90,
        easing: Easing.bezier(0.22, 1.18, 0.36, 1),
        useNativeDriver: true,
      });
    });
    glint.setValue(0);
    const all = Animated.parallel([
      ...anims,
      Animated.timing(glint, { toValue: 1, duration: 1000, delay: 1450, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: true }),
    ]);
    all.start();
    return () => all.stop();
    // Rolls when asked to; a changed figure just shows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playKey]);

  let k = 0;
  const flat = StyleSheet.flatten(style) as TextStyle;
  const body = (
    <View style={styles.row} onLayout={e => setW(e.nativeEvent.layout.width)}>
      {chars.map((ch, i) => {
        if (!/[0-9]/.test(ch)) {
          return <Text key={`c${i}`} style={[flat, { lineHeight }]}>{ch}</Text>;
        }
        const v = wheels.current[k];
        k += 1;
        const d = Number(ch);
        return (
          <View key={`d${i}`} style={{ height: lineHeight, overflow: 'hidden' }}>
            <Text style={[flat, { lineHeight, opacity: 0 }]}>{ch}</Text>
            <Animated.View
              style={[
                styles.strip,
                { transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -lineHeight * (10 + d)] }) }] },
              ]}
            >
              {STRIP.map((n, j) => (
                <Text key={j} style={[flat, styles.digit, { lineHeight, height: lineHeight, top: j * lineHeight }]}>{n}</Text>
              ))}
            </Animated.View>
          </View>
        );
      })}
      {w > 0 && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
          <Animated.View
            style={[
              styles.glint,
              {
                width: w * 0.35,
                opacity: glint.interpolate({ inputRange: [0, 0.05, 0.9, 1], outputRange: [0, 1, 1, 0] }),
                transform: [
                  { translateX: glint.interpolate({ inputRange: [0, 1], outputRange: [-w * 0.4, w * 1.05] }) },
                  { skewX: '-18deg' },
                ],
              },
            ]}
          >
            <LinearGradient colors={GLINT} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={{ flex: 1 }} />
          </Animated.View>
        </View>
      )}
    </View>
  );
  if (!onPress) return <View testID={testID} accessible accessibilityLabel={text}>{body}</View>;
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={`${text}. Play it again`} style={styles.press}>
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignSelf: 'flex-start' },
  strip: { position: 'absolute', left: 0, right: 0, top: 0, height: 1 },
  // Each digit placed exactly, so the wheel lands where it should whatever the font's own spacing.
  digit: { position: 'absolute', left: 0, right: 0, textAlign: 'center', includeFontPadding: false, marginBottom: 0 },
  glint: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  press: { alignSelf: 'flex-start' },
});
