import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleProp, StyleSheet, TextStyle, View } from 'react-native';
import { Text } from '@/components/MonoText';
import { LinearGradient } from 'expo-linear-gradient';
import { motionReduced } from '@/constants/motion';

const STRIP = '01234567890123456789'.split('');
/**
 * The glint is light on the figure itself, not a box over it: copies of the
 * figure in white, each seen through a window that runs across it. Narrower
 * windows are brighter, so the light is softest at its edges.
 */
const GLINT_BANDS = [
  { frac: 0.3, alpha: 0.3 },
  { frac: 0.16, alpha: 0.4 },
  { frac: 0.07, alpha: 0.6 },
] as const;
/** Each wheel fades out this far from its top and bottom, so digits roll in and out of sight. */
const EDGE = 6;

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
  /** What it's on: the wheels fade into this at their top and bottom. */
  fadeColor?: string;
  testID?: string;
}

/**
 * A figure that rolls into place: each digit is a wheel that starts on 0, spins
 * up through one run and lands on its digit, left to right, with a slight
 * settle. Then a glint runs across it.
 */
/** A colour, see-through. */
function fade(c: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(c);
  if (m) return `#${m[1]}00`;
  const r = /^rgba?\(([^,]+),([^,]+),([^,)]+)/.exec(c);
  return r ? `rgba(${r[1]},${r[2]},${r[3]},0)` : 'transparent';
}

export default function Odometer({ text, style, lineHeight, playKey, onPress, fadeColor, testID }: OdometerProps) {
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
            {fadeColor && (
              <>
                <LinearGradient pointerEvents="none" colors={[fadeColor, fade(fadeColor)]} style={[styles.edge, { top: 0 }]} />
                <LinearGradient pointerEvents="none" colors={[fade(fadeColor), fadeColor]} style={[styles.edge, { bottom: 0 }]} />
              </>
            )}
          </View>
        );
      })}
      {w > 0 && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
          {GLINT_BANDS.map((b, bi) => {
            const bw = w * b.frac;
            // The window's left edge, from off the left end to off the right.
            const x = glint.interpolate({ inputRange: [0, 1], outputRange: [-w * 0.3 - bw / 2, w * 1.15 - bw / 2] });
            return (
              <Animated.View
                key={bi}
                style={[
                  styles.window,
                  {
                    width: bw,
                    opacity: glint.interpolate({ inputRange: [0, 0.001, 0.999, 1], outputRange: [0, b.alpha, b.alpha, 0] }),
                    transform: [{ translateX: x }],
                  },
                ]}
              >
                {/* The figure, held still while its window moves over it. */}
                <Animated.View style={[styles.copy, { width: w, transform: [{ translateX: Animated.multiply(x, -1) }] }]}>
                  {chars.map((ch, i) => (
                    <Text key={i} style={[flat, { lineHeight, color: '#FFFFFF' }]}>{ch}</Text>
                  ))}
                </Animated.View>
              </Animated.View>
            );
          })}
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
  window: { position: 'absolute', top: 0, bottom: 0, left: 0, overflow: 'hidden' },
  copy: { position: 'absolute', top: 0, left: 0, flexDirection: 'row' },
  edge: { position: 'absolute', left: 0, right: 0, height: EDGE },
  press: { alignSelf: 'flex-start' },
});
