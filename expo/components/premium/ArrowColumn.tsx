import React, { useContext, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { ArrowDown, ArrowUp } from 'lucide-react-native';
import Key from '@/components/premium/Key';
import { ListMotionContext, SORT_ROOM } from '@/components/premium/listMotion';
import { useColors } from '@/providers/ThemeProvider';

/** The room the keys take beside a slip while Sort is on. */
export const ARROWS_W = SORT_ROOM;
const CAP = 34;

interface ArrowColumnProps {
  upOff: boolean;
  downOff: boolean;
  onUp: () => void;
  onDown: () => void;
  testIDs: { up: string; down: string };
  /** Room under the keys: the gap under the slip, so they sit level with it. */
  bottom?: number;
  /** Between the two keys. */
  gap?: number;
}

/**
 * A slip's up and down keys for Sort, in the room beside the slip. They're
 * always there, and Sort only moves them: each key pops out, the down key a
 * beat behind, riding the slip's edge as it narrows; Sort off, they shrink
 * away past the list's edge. So turning Sort on or off makes nothing new and
 * redraws nothing; it all runs on the native driver (ListMotion). The ends of
 * a day stay off. On a slip too short for two full keys (a promo), the keys
 * are as tall as fits, so the pair is no taller than the slip.
 */
export default React.memo(function ArrowColumn({ upOff, downOff, onUp, onDown, testIDs, bottom = 8, gap = 6 }: ArrowColumnProps) {
  const C = useColors();
  const motion = useContext(ListMotionContext);
  const [keyH, setKeyH] = useState(CAP);
  if (!motion) return null;
  const pop = (v: Animated.Value, off: boolean) => ({
    opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, off ? 0.4 : 1], extrapolate: 'clamp' }),
    transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
  });
  return (
    <Animated.View
      style={[styles.col, { gap, paddingBottom: bottom }, motion.columnStyle]}
      pointerEvents="box-none"
      onLayout={e => {
        const fits = Math.max(20, Math.min(CAP, Math.floor((e.nativeEvent.layout.height - bottom - gap) / 2)));
        setKeyH(h => (h === fits ? h : fits));
      }}
    >
      <Animated.View style={pop(motion.upKeys, upOff)}>
        <Key width={CAP} height={keyH} radius={9} hit={keyH} hitSlop={4} dim={1} disabled={upOff} onPress={onUp} accessibilityLabel="Move up" testID={testIDs.up}>
          <ArrowUp size={18} color={upOff ? C.textMuted : C.gradientTeal} strokeWidth={2.5} />
        </Key>
      </Animated.View>
      <Animated.View style={pop(motion.downKeys, downOff)}>
        <Key width={CAP} height={keyH} radius={9} hit={keyH} hitSlop={4} dim={1} disabled={downOff} onPress={onDown} accessibilityLabel="Move down" testID={testIDs.down}>
          <ArrowDown size={18} color={downOff ? C.textMuted : C.gradientTeal} strokeWidth={2.5} />
        </Key>
      </Animated.View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  col: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: ARROWS_W,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
});
