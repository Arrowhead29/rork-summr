import React, { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { AnimatedText, Text } from '@/components/MonoText';
import RingKey from '@/components/premium/RingKey';
import Spinner from '@/components/premium/Spinner';
import { SUNSET, SUNSET_END, SUNSET_START, SUNSET_STOPS, usePremium } from '@/components/premium/tokens';
import { LOOPS_OFF, fadeTo, motionReduced, springTo } from '@/constants/motion';

const ROUND = 54;
const RING = 2;
const RADIUS = 16;

/** The check, as two strokes in the 26-wide box it's drawn in: where each starts and ends. */
const CHECK = 26;
const K = CHECK / 24;
const THICK = 2.8 * K;
const STROKES = [
  { from: [5 * K, 12.5 * K], to: [9.5 * K, 17 * K] },
  { from: [9.5 * K, 17 * K], to: [19 * K, 7.5 * K] },
] as const;

export interface SaveKeyHandle {
  /** Saved: pull into a spinner, turn into a check, then call `done` (close the sheet). */
  saved: (done: () => void) => void;
}

interface SaveKeyProps {
  label: string;
  onPress: () => void;
  testID?: string;
}

/** One save's worth of motion: made fresh each time, so nothing carries over. */
interface Run {
  /** JS-driven: the width and corners of the shape that pulls in, and nothing else. */
  shrink: Animated.Value;
  /** Native-driven, each on a view of its own that never changes size. */
  label: Animated.Value;
  spin: Animated.Value;
  stroke1: Animated.Value;
  stroke2: Animated.Value;
  bounce: Animated.Value;
}

/**
 * Save Bet: a dark key in the sunset ring. Once the bet's saved it pulls in to
 * a circle with a spinner, the spinner turns into a check as the key gives a
 * little bounce, and then the sheet goes.
 *
 * The key you press never changes size. Saved, it's swapped in the same frame
 * for a plain copy of its shape (no press, no sheen, no text), and only that
 * copy's width moves, on the JS driver. Everything else — the label fading,
 * the spinner, the check drawing itself, the bounce — runs on the native
 * driver, each on a view of its own whose size never changes.
 */
export default forwardRef<SaveKeyHandle, SaveKeyProps>(function SaveKey({ label, onPress, testID }, ref) {
  const T = usePremium();
  const [fullW, setFullW] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'busy' | 'done'>('idle');
  const [run, setRun] = useState<Run | null>(null);
  const doneRef = useRef<(() => void) | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const anims = useRef<Animated.CompositeAnimation[]>([]);

  useImperativeHandle(ref, () => ({
    saved: (done: () => void) => {
      if (LOOPS_OFF || motionReduced() || !fullW || phase !== 'idle') {
        done();
        return;
      }
      doneRef.current = done;
      setRun({
        shrink: new Animated.Value(0),
        label: new Animated.Value(1),
        spin: new Animated.Value(0),
        stroke1: new Animated.Value(0),
        stroke2: new Animated.Value(0),
        bounce: new Animated.Value(0),
      });
      setPhase('busy');
    },
  }), [fullW, phase]);

  // Each step starts as soon as what it moves is on screen.
  useLayoutEffect(() => {
    if (!run) return;
    const go = (a: Animated.CompositeAnimation) => {
      anims.current.push(a);
      a.start();
    };
    if (phase === 'busy') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      go(springTo(run.shrink, 1, 'spring', { useNativeDriver: false }));
      go(fadeTo(run.label, 0, 120));
      go(fadeTo(run.spin, 1, 160));
      timers.current.push(setTimeout(() => setPhase('done'), 560));
    } else if (phase === 'done') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      go(fadeTo(run.spin, 0, 160));
      go(Animated.sequence([
        Animated.delay(60),
        Animated.timing(run.stroke1, { toValue: 1, duration: 110, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.timing(run.stroke2, { toValue: 1, duration: 190, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      ]));
      go(Animated.sequence([
        Animated.timing(run.bounce, { toValue: 1, duration: 150, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        springTo(run.bounce, 0, 'spring'),
      ]));
      timers.current.push(setTimeout(() => {
        const done = doneRef.current;
        doneRef.current = null;
        done?.();
      }, 440));
    }
  }, [phase, run]);

  useEffect(() => () => {
    timers.current.forEach(clearTimeout);
    anims.current.forEach(a => a.stop());
  }, []);

  const busy = phase !== 'idle' && run !== null;
  const outer = run?.shrink.interpolate({ inputRange: [0, 1], outputRange: [RADIUS, ROUND / 2], extrapolate: 'clamp' });
  const inner = run?.shrink.interpolate({ inputRange: [0, 1], outputRange: [RADIUS - RING, ROUND / 2 - RING], extrapolate: 'clamp' });
  return (
    <View style={styles.room} testID="save-key-room" onLayout={e => setFullW(Math.round(e.nativeEvent.layout.width))}>
      {/* The key itself. Hidden, not moved, once it's done its job. */}
      <View style={[styles.keyWrap, busy && styles.gone]} pointerEvents={busy ? 'none' : 'auto'}>
        <RingKey
          onPress={busy ? undefined : onPress}
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ busy }}
          radius={RADIUS}
          style={styles.key}
          contentStyle={styles.face}
          sheenDelay={1200}
        >
          <Text numberOfLines={1} style={styles.label}>{label}</Text>
        </RingKey>
      </View>

      {busy && run && (
        <Animated.View
          pointerEvents="none"
          style={[styles.stage, { transform: [{ scale: run.bounce.interpolate({ inputRange: [0, 1], outputRange: [1, 1.16] }) }] }]}
        >
          {/* The shape pulling in: ring, face and the face's edge, and nothing that moves on its own. */}
          <Animated.View
            style={[
              styles.shape,
              {
                width: run.shrink.interpolate({ inputRange: [0, 1], outputRange: [fullW, ROUND], extrapolate: 'clamp' }),
                borderRadius: outer,
                boxShadow: T.ringShadow,
              },
            ]}
            testID="save-key-shape"
          >
            <LinearGradient colors={SUNSET} locations={SUNSET_STOPS} start={SUNSET_START} end={SUNSET_END} style={StyleSheet.absoluteFill} />
            <Animated.View style={[styles.shapeFace, { borderRadius: inner }]}>
              <LinearGradient colors={T.ringKey} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
              <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: inner, boxShadow: T.ringKeyInset }]} />
            </Animated.View>
          </Animated.View>
          <AnimatedText numberOfLines={1} style={[styles.label, styles.overLabel, { opacity: run.label }]}>{label}</AnimatedText>
          <Animated.View style={[styles.mark, { opacity: run.spin }]} testID={phase === 'busy' ? 'save-key-spinner' : undefined}>
            <Spinner />
          </Animated.View>
          {phase === 'done' && <Check a={run.stroke1} b={run.stroke2} />}
        </Animated.View>
      )}
    </View>
  );
});

/**
 * The check drawing itself: each stroke a round-ended bar sliding out of a
 * box cut to the stroke's own length, so its leading end runs along the line.
 * The short stroke, then the long one.
 */
function Check({ a, b }: { a: Animated.Value; b: Animated.Value }) {
  return (
    <View style={styles.mark} testID="save-key-check">
      <View style={styles.checkBox}>
        {STROKES.map((s, i) => {
          const dx = s.to[0] - s.from[0];
          const dy = s.to[1] - s.from[1];
          const len = Math.hypot(dx, dy);
          const w = len + THICK;
          const angle = `${(Math.atan2(dy, dx) * 180) / Math.PI}deg`;
          const v = i === 0 ? a : b;
          return (
            <View
              key={i}
              style={{
                position: 'absolute',
                left: s.from[0] - THICK / 2,
                top: s.from[1] - THICK / 2,
                width: w,
                height: THICK,
                overflow: 'hidden',
                borderRadius: THICK / 2,
                // Turned about the start of the stroke.
                transform: [{ translateX: THICK / 2 - w / 2 }, { rotate: angle }, { translateX: w / 2 - THICK / 2 }],
              }}
            >
              <Animated.View
                style={{
                  width: w,
                  height: THICK,
                  borderRadius: THICK / 2,
                  backgroundColor: '#2EE6D9',
                  transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [-w, 0] }) }],
                }}
              />
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  room: { height: ROUND },
  keyWrap: { height: ROUND },
  gone: { opacity: 0 },
  key: { flex: 1 },
  face: { paddingHorizontal: 0 },
  label: { color: '#F1F5F9', fontSize: 17, fontWeight: '700' },
  stage: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  shape: { height: ROUND, overflow: 'hidden' },
  shapeFace: { position: 'absolute', top: RING, left: RING, right: RING, bottom: RING, overflow: 'hidden' },
  overLabel: { position: 'absolute' },
  mark: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  checkBox: { width: CHECK, height: CHECK },
});
