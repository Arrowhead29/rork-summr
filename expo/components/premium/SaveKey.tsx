import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { AnimatedText } from '@/components/MonoText';
import Svg, { Path } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import RingKey, { useRingInk } from '@/components/premium/RingKey';
import { useIsDark } from '@/providers/ThemeProvider';
import Spinner from '@/components/premium/Spinner';
import { LOOPS_OFF, fadeTo, motionReduced, springTo } from '@/constants/motion';

const ROUND = 54;
/** The check's stroke, end to end, in the 24-wide box it's drawn in. */
const CHECK_LEN = 19.8;
const AnimatedPath = Animated.createAnimatedComponent(Path);

export interface SaveKeyHandle {
  /** Saved: pull into a spinner, turn into a check, then call `done` (close the sheet). */
  saved: (done: () => void) => void;
}

interface SaveKeyProps {
  label: string;
  onPress: () => void;
  testID?: string;
}

/**
 * Save Bet: a dark key in the sunset ring. Once the bet's saved it pulls in to
 * a circle with a spinner, the spinner turns into a check as the key gives a
 * little bounce, and then the sheet goes.
 *
 * The key squashes on the native driver as it's pressed, so nothing the JS
 * driver moves may sit in its style: the width and the bounce are on a wrapper
 * of their own, and the label, spinner and check each have their own values.
 */
export default forwardRef<SaveKeyHandle, SaveKeyProps>(function SaveKey({ label, onPress, testID }, ref) {
  const ink = useRingInk();
  // The check's teal: bright on the dark key, deeper on the light one.
  const checkInk = useIsDark() ? '#2EE6D9' : '#00948C';
  const [fullW, setFullW] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'busy' | 'done'>('idle');
  // JS-driven: the width (a layout prop) and the bounce on the same wrapper.
  const shrink = useRef(new Animated.Value(0)).current;
  const bounce = useRef(new Animated.Value(0)).current;
  const draw = useRef(new Animated.Value(0)).current;
  // Native-driven, each on a view of its own.
  const labelOn = useRef(new Animated.Value(1)).current;
  const spinOn = useRef(new Animated.Value(0)).current;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useImperativeHandle(ref, () => ({
    saved: (done: () => void) => {
      if (LOOPS_OFF || motionReduced() || !fullW) {
        done();
        return;
      }
      setPhase('busy');
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      springTo(shrink, 1, 'spring', { useNativeDriver: false }).start();
      fadeTo(labelOn, 0, 120).start();
      fadeTo(spinOn, 1, 160).start();
      timers.current.push(setTimeout(() => {
        setPhase('done');
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        fadeTo(spinOn, 0, 160).start();
        draw.setValue(0);
        Animated.timing(draw, { toValue: 1, duration: 300, delay: 60, easing: Easing.bezier(0.3, 0.7, 0.3, 1), useNativeDriver: false }).start();
        bounce.setValue(0);
        Animated.sequence([
          Animated.timing(bounce, { toValue: 1, duration: 150, easing: Easing.out(Easing.quad), useNativeDriver: false }),
          springTo(bounce, 0, 'spring', { useNativeDriver: false }),
        ]).start();
        timers.current.push(setTimeout(done, 440));
      }, 560));
    },
  }), [fullW, shrink, bounce, draw, labelOn, spinOn]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const busy = phase !== 'idle';
  const width = fullW
    // Never narrower than the circle it pulls into, however far the spring swings.
    ? shrink.interpolate({ inputRange: [0, 1], outputRange: [fullW, ROUND], extrapolate: 'clamp' })
    : undefined;
  return (
    <View style={styles.room} testID="save-key-room" onLayout={e => setFullW(Math.round(e.nativeEvent.layout.width))}>
      <Animated.View
        style={[
          styles.wrap,
          width ? { width } : styles.full,
          { transform: [{ scale: bounce.interpolate({ inputRange: [0, 1], outputRange: [1, 1.16] }) }] },
        ]}
      >
        <RingKey
          onPress={busy ? undefined : onPress}
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ busy }}
          // A circle while it's busy; the corners round off as it pulls in.
          radius={busy ? ROUND / 2 : 16}
          style={styles.key}
          contentStyle={styles.face}
          sheenDelay={1200}
        >
          <AnimatedText numberOfLines={1} style={[styles.label, { color: ink.ink, opacity: labelOn }]}>
            {label}
          </AnimatedText>
          {busy && (
            <Animated.View style={[styles.center, { opacity: spinOn }]} pointerEvents="none" testID={phase === 'busy' ? 'save-key-spinner' : undefined}>
              <Spinner color={ink.ink} />
            </Animated.View>
          )}
          {phase === 'done' && (
            <View style={styles.center} pointerEvents="none" testID="save-key-check">
              <Svg width={26} height={26} viewBox="0 0 24 24" fill="none">
                <AnimatedPath
                  d="M5 12.5l4.5 4.5L19 7.5"
                  stroke={checkInk}
                  strokeWidth={2.8}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray={`${CHECK_LEN} ${CHECK_LEN}`}
                  strokeDashoffset={draw.interpolate({ inputRange: [0, 1], outputRange: [CHECK_LEN, 0] })}
                />
              </Svg>
            </View>
          )}
        </RingKey>
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  room: { alignItems: 'center' },
  wrap: { height: ROUND },
  full: { alignSelf: 'stretch' },
  key: { flex: 1 },
  face: { paddingHorizontal: 0 },
  label: { fontSize: 17, fontWeight: '700' },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
});
