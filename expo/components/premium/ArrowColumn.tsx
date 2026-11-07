import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { ArrowDown, ArrowUp } from 'lucide-react-native';
import Key from '@/components/premium/Key';
import { motionReduced, springTo } from '@/constants/motion';
import { useColors } from '@/providers/ThemeProvider';

const WIDTH = 44;
const CAP = 34;

interface ArrowColumnProps {
  /** Sort is on: the keys are out. */
  open: boolean;
  upOff: boolean;
  downOff: boolean;
  onUp: () => void;
  onDown: () => void;
  testIDs: { up: string; down: string };
}

/**
 * A slip's up and down keys while Sort is on. The column slides out beside the
 * slip and each key pops out after it, the down key a beat behind; Sort off,
 * they shrink away and the slip has its room back. The ends of a day stay off.
 */
export default function ArrowColumn({ open, upOff, downOff, onUp, onDown, testIDs }: ArrowColumnProps) {
  const C = useColors();
  const [shown, setShown] = useState(open);
  const w = useRef(new Animated.Value(open ? WIDTH : 0)).current;
  const up = useRef(new Animated.Value(open ? 1 : 0)).current;
  const down = useRef(new Animated.Value(open ? 1 : 0)).current;
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      if (!open) return;
    }
    if (open) setShown(true);
    if (motionReduced()) {
      w.setValue(open ? WIDTH : 0);
      up.setValue(open ? 1 : 0);
      down.setValue(open ? 1 : 0);
      if (!open) setShown(false);
      return;
    }
    const shrink = (v: Animated.Value) => Animated.timing(v, { toValue: 0, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: false });
    const anim = open
      ? Animated.parallel([
          springTo(w, WIDTH, 'spring', { useNativeDriver: false }),
          springTo(up, 1, 'goo', { useNativeDriver: false, delay: 60 }),
          springTo(down, 1, 'goo', { useNativeDriver: false, delay: 120 }),
        ])
      : Animated.parallel([shrink(up), shrink(down), springTo(w, 0, 'spring', { useNativeDriver: false, delay: 60 })]);
    anim.start(({ finished }) => {
      if (finished && !open) setShown(false);
    });
    return () => anim.stop();
    // Plays on each change of Sort.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!shown) return null;
  const pop = (v: Animated.Value, off: boolean) => ({
    opacity: Animated.multiply(v.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }), off ? 0.4 : 1),
    transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
  });
  return (
    <Animated.View style={[styles.col, { width: w }]} pointerEvents={open ? 'box-none' : 'none'}>
      <Animated.View style={pop(up, upOff)}>
        <Key width={CAP} radius={9} hit={34} dim={1} disabled={upOff} onPress={onUp} accessibilityLabel="Move up" testID={testIDs.up}>
          <ArrowUp size={18} color={upOff ? C.textMuted : C.gradientTeal} strokeWidth={2.5} />
        </Key>
      </Animated.View>
      <Animated.View style={pop(down, downOff)}>
        <Key width={CAP} radius={9} hit={34} dim={1} disabled={downOff} onPress={onDown} accessibilityLabel="Move down" testID={testIDs.down}>
          <ArrowDown size={18} color={downOff ? C.textMuted : C.gradientTeal} strokeWidth={2.5} />
        </Key>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  col: { overflow: 'hidden', alignItems: 'flex-end', justifyContent: 'center', gap: 6, paddingBottom: 8 },
});
