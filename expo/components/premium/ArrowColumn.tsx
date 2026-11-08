import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { ArrowDown, ArrowUp } from 'lucide-react-native';
import Key from '@/components/premium/Key';
import { motionReduced, springTo } from '@/constants/motion';
import { useColors } from '@/providers/ThemeProvider';

/** The room the keys take beside a slip while Sort is on. */
export const ARROWS_W = 44;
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
 * A slip's up and down keys while Sort is on, in the room the slip makes
 * beside itself. Each key pops out, the down key a beat behind; Sort off, they
 * shrink away. The ends of a day stay off.
 *
 * Laid over the row rather than in it, so taking the keys away never moves
 * anything, and all of it runs on the native driver.
 */
export default function ArrowColumn({ open, upOff, downOff, onUp, onDown, testIDs }: ArrowColumnProps) {
  const C = useColors();
  const [closing, setClosing] = useState(false);
  // Sort going off: the keys stay for as long as they take to shrink away,
  // from this very draw (so they never blink out and back).
  const [seen, setSeen] = useState(open);
  if (seen !== open) {
    setSeen(open);
    setClosing(!open);
  }
  const up = useRef(new Animated.Value(open ? 1 : 0)).current;
  const down = useRef(new Animated.Value(open ? 1 : 0)).current;
  const was = useRef(open);
  const anim = useRef<Animated.CompositeAnimation | null>(null);

  useLayoutEffect(() => {
    if (was.current === open) return;
    was.current = open;
    anim.current?.stop();
    if (motionReduced()) {
      up.setValue(open ? 1 : 0);
      down.setValue(open ? 1 : 0);
      setClosing(false);
      return;
    }
    if (open) {
      up.setValue(0);
      down.setValue(0);
      anim.current = Animated.parallel([
        springTo(up, 1, 'goo', { useNativeDriver: true, delay: 60 }),
        springTo(down, 1, 'goo', { useNativeDriver: true, delay: 120 }),
      ], { stopTogether: false });
    } else {
      const shrink = (v: Animated.Value) => Animated.timing(v, { toValue: 0, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true });
      anim.current = Animated.parallel([shrink(up), shrink(down)], { stopTogether: false });
    }
    const mine = anim.current;
    mine.start(({ finished }) => {
      if (finished && !open && anim.current === mine) setClosing(false);
    });
  }, [open, up, down]);

  useEffect(() => () => anim.current?.stop(), []);

  if (!open && !closing) return null;
  const pop = (v: Animated.Value, off: boolean) => ({
    opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, off ? 0.4 : 1], extrapolate: 'clamp' }),
    transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
  });
  return (
    <Animated.View style={styles.col} pointerEvents={open ? 'box-none' : 'none'}>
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
  col: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: ARROWS_W,
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 6,
    paddingBottom: 8,
  },
});
