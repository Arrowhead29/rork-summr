import React from 'react';
import { Animated, StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { ChevronDown, ChevronRight } from 'lucide-react-native';
import { Text } from '@/components/MonoText';
import { useColors } from '@/providers/ThemeProvider';
import { useSideBars } from '@/components/premium/usePanes';

interface AddHintProps {
  /** "Tap + to add a bet" */
  text: string;
  /** 0 to 1 and back, over and over: the arrow nods towards the +. Left out, it stays still. */
  bounce?: Animated.Value;
  /** Where it sits with the tabs along the bottom: the screen's own spot, over the bar. */
  style: StyleProp<ViewStyle>;
  textStyle: StyleProp<TextStyle>;
}

/**
 * An empty screen's pointer to the +. With the tabs along the bottom it sits
 * over the bar, its arrow pointing down; with them down the side it sits by
 * the rail, halfway down, its arrow pointing across at the +.
 */
export default function AddHint({ text, bounce, style, textStyle }: AddHintProps) {
  const C = useColors();
  const side = useSideBars();
  const nod = bounce?.interpolate({ inputRange: [0, 1], outputRange: [0, 8] }) ?? 0;
  if (side) {
    return (
      <View style={styles.side} pointerEvents="none" testID="add-hint-side">
        <Text style={textStyle}>{text}</Text>
        <Animated.View style={{ transform: [{ translateX: nod }] }}>
          <ChevronRight size={20} color={C.gradientTeal} />
        </Animated.View>
      </View>
    );
  }
  return (
    <View style={style} pointerEvents="none" testID="add-hint">
      <Text style={textStyle}>{text}</Text>
      <Animated.View style={{ transform: [{ translateY: nod }] }}>
        <ChevronDown size={20} color={C.gradientTeal} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  side: {
    position: 'absolute',
    right: 12,
    top: '50%',
    marginTop: -12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
});
