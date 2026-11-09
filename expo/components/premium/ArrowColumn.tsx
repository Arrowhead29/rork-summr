import React, { useContext } from 'react';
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
}

/**
 * A slip's up and down keys for Sort, in the room beside the slip. They're
 * always there, and Sort only moves them: each key pops out, the down key a
 * beat behind, riding the slip's edge as it narrows; Sort off, they shrink
 * away past the list's edge. So turning Sort on or off makes nothing new and
 * redraws nothing; it all runs on the native driver (ListMotion). The ends of
 * a day stay off.
 */
export default React.memo(function ArrowColumn({ upOff, downOff, onUp, onDown, testIDs }: ArrowColumnProps) {
  const C = useColors();
  const motion = useContext(ListMotionContext);
  if (!motion) return null;
  const pop = (v: Animated.Value, off: boolean) => ({
    opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0, off ? 0.4 : 1], extrapolate: 'clamp' }),
    transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
  });
  return (
    <Animated.View style={[styles.col, motion.columnStyle]} pointerEvents="box-none">
      <Animated.View style={pop(motion.upKeys, upOff)}>
        <Key width={CAP} radius={9} hit={34} dim={1} disabled={upOff} onPress={onUp} accessibilityLabel="Move up" testID={testIDs.up}>
          <ArrowUp size={18} color={upOff ? C.textMuted : C.gradientTeal} strokeWidth={2.5} />
        </Key>
      </Animated.View>
      <Animated.View style={pop(motion.downKeys, downOff)}>
        <Key width={CAP} radius={9} hit={34} dim={1} disabled={downOff} onPress={onDown} accessibilityLabel="Move down" testID={testIDs.down}>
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
    gap: 6,
    paddingBottom: 8,
  },
});
