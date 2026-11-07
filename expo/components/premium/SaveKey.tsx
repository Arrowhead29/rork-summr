import React, { forwardRef, useImperativeHandle, useRef, useState } from 'react';
import { ActivityIndicator, Animated, StyleSheet, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import RingKey from '@/components/premium/RingKey';
import { LOOPS_OFF, motionReduced, springTo } from '@/constants/motion';

const ROUND = 54;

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
 * Save Bet: a dark key in the sunset ring. Once the bet's saved it pulls in
 * to a circle with a spinner, turns into a check, and then the sheet goes.
 */
export default forwardRef<SaveKeyHandle, SaveKeyProps>(function SaveKey({ label, onPress, testID }, ref) {
  const [fullW, setFullW] = useState(0);
  const [phase, setPhase] = useState<'idle' | 'busy' | 'done'>('idle');
  const shrink = useRef(new Animated.Value(0)).current;
  const tick = useRef(new Animated.Value(0)).current;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useImperativeHandle(ref, () => ({
    saved: (done: () => void) => {
      if (LOOPS_OFF || motionReduced() || !fullW) {
        done();
        return;
      }
      setPhase('busy');
      springTo(shrink, 1, 'sheet', { useNativeDriver: false }).start();
      timers.current.push(setTimeout(() => {
        setPhase('done');
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        tick.setValue(0);
        springTo(tick, 1, 'goo').start();
        timers.current.push(setTimeout(() => {
          done();
          // Back to the key for the next time the sheet opens.
          timers.current.push(setTimeout(() => {
            setPhase('idle');
            shrink.setValue(0);
          }, 400));
        }, 440));
      }, 560));
    },
  }), [fullW, shrink, tick]);

  React.useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const width = fullW
    ? shrink.interpolate({ inputRange: [0, 1], outputRange: [fullW, ROUND], extrapolate: 'clamp' })
    : undefined;
  return (
    <View style={styles.wrap} onLayout={e => setFullW(Math.round(e.nativeEvent.layout.width))}>
      <RingKey
        onPress={phase === 'idle' ? onPress : undefined}
        testID={testID}
        radius={phase === 'idle' ? 16 : ROUND / 2}
        style={[styles.key, width ? { width } : styles.full]}
        contentStyle={styles.face}
        sheenDelay={1200}
      >
        <Animated.Text
          numberOfLines={1}
          style={[styles.label, { opacity: shrink.interpolate({ inputRange: [0, 0.25], outputRange: [1, 0], extrapolate: 'clamp' }) }]}
        >
          {label}
        </Animated.Text>
        {phase === 'busy' && (
          <View style={styles.center} pointerEvents="none">
            <ActivityIndicator color="#F1F5F9" size="small" />
          </View>
        )}
        {phase === 'done' && (
          <Animated.View
            style={[styles.center, {
              opacity: tick.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }),
              transform: [{ scale: tick.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }],
            }]}
            pointerEvents="none"
          >
            <Check size={26} color="#2EE6D9" strokeWidth={2.8} />
          </Animated.View>
        )}
      </RingKey>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { alignItems: 'center' },
  key: { height: ROUND },
  full: { alignSelf: 'stretch' },
  face: { paddingHorizontal: 0 },
  label: { color: '#F1F5F9', fontSize: 17, fontWeight: '700' },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
});
