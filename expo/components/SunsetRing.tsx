import React from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

/** Orange into pink into teal: the edge round whatever's picked or on. */
export const SUNSET_COLORS = ['#FF8200', '#EF426F', '#00B2A9'] as const;
const CLEAR = ['transparent', 'transparent', 'transparent'] as const;
const STOPS = [0, 0.5, 1] as const;

/** How thick the ring is. What's inside sits this far in, ring or not. */
export const RING = 1.5;

interface SunsetRingProps {
  /** Off, the ring's room stays, empty, so nothing shifts as it comes and goes. */
  on?: boolean;
  /** The outside corner radius. What's inside should round to this less RING. */
  radius: number;
  /**
   * What's behind the ring. It's laid under what's inside, so a see-through
   * background there (a tint) shows this through it, not the ring's colours.
   */
  fill: string;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
  testID?: string;
}

/**
 * The sunset ring. Always the same gradient view, coloured or clear, so turning
 * it on or off never remounts what's inside it.
 */
export default function SunsetRing({ on = true, radius, fill, style, children, testID }: SunsetRingProps) {
  return (
    <LinearGradient
      colors={on ? SUNSET_COLORS : CLEAR}
      locations={STOPS}
      start={{ x: 0, y: 0.2 }}
      end={{ x: 1, y: 0.8 }}
      style={[{ padding: RING, borderRadius: radius }, style]}
      testID={testID}
    >
      <View style={{ borderRadius: radius - RING, backgroundColor: fill }}>{children}</View>
    </LinearGradient>
  );
}
