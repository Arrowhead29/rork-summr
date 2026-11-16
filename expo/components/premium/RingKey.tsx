import React, { useState } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Pressy, { PressyProps } from '@/components/premium/Pressy';
import Sheen from '@/components/premium/Sheen';
import { SUNSET, SUNSET_END, SUNSET_START, SUNSET_STOPS, usePremium } from '@/components/premium/tokens';

/** How thick a ringed key's sunset edge is. */
export const RING_KEY = 2;

interface RingKeyProps extends Omit<PressyProps, 'style' | 'children'> {
  /** The outside corner radius. */
  radius?: number;
  /** Size and placement of the whole key, ring included. */
  style?: StyleProp<ViewStyle>;
  /** Padding and layout inside the dark key. */
  contentStyle?: StyleProp<ViewStyle>;
  /** The highlight running round the ring. */
  sheen?: boolean;
  sheenDelay?: number;
  /** No drop under it (inside a sheet that's already lifted, say). */
  flat?: boolean;
  /** How thick the ring is. */
  ring?: number;
  /** The drop it casts, if not the usual. */
  drop?: string;
  /** On the ring itself. */
  ringTestID?: string;
  /** Nothing for it to do yet (no note typed, nothing ticked): dimmed, and its sheen stays off. Busy is not this. */
  unavailable?: boolean;
  children?: React.ReactNode;
}

/**
 * The app's big actions: a key inside the sunset ring, with a sheen that runs
 * round the ring now and then. The key is dark in dark mode and light in light
 * mode; what's on it reads in useRingInk(). The + is one; so are Save Bet,
 * Share as Image and Save Promo.
 */
export default function RingKey({
  radius = 16,
  style,
  contentStyle,
  sheen = true,
  sheenDelay = 0,
  flat = false,
  ring = RING_KEY,
  drop,
  ringTestID,
  unavailable = false,
  children,
  onPressIn,
  onPressOut,
  wide = true,
  ...rest
}: RingKeyProps) {
  const T = usePremium();
  const [down, setDown] = useState(false);
  const inner = radius - ring;
  return (
    <Pressy
      {...rest}
      wide={wide}
      onPressIn={e => {
        setDown(true);
        onPressIn?.(e);
      }}
      onPressOut={e => {
        setDown(false);
        onPressOut?.(e);
      }}
      style={[{ borderRadius: radius, padding: ring }, !flat && { boxShadow: drop ?? T.ringShadow }, unavailable && styles.unavailable, style]}
    >
      <LinearGradient
        colors={SUNSET}
        locations={SUNSET_STOPS}
        start={SUNSET_START}
        end={SUNSET_END}
        style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
        testID={ringTestID}
      />
      {sheen && !unavailable && <Sheen radius={radius} delay={sheenDelay} />}
      <LinearGradient
        colors={T.ringKey}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={[styles.key, { borderRadius: inner }, contentStyle]}
      >
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { borderRadius: inner, boxShadow: down ? T.ringKeyPressed : T.ringKeyInset },
          ]}
        />
        {children}
      </LinearGradient>
    </Pressy>
  );
}

const styles = StyleSheet.create({
  unavailable: { opacity: 0.45 },
  key: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    overflow: 'hidden',
  },
});

/** What's written on a ringed key, words and icons: light on the dark key, dark on the light one. */
export function useRingInk(): { ink: string; soft: string } {
  const T = usePremium();
  return { ink: T.onKey, soft: T.onKeySoft };
}

/** The face of a full-width ringed action (Save Bet, Save Changes): as tall as the gradient buttons were. */
export const ringKeyFace = { paddingVertical: 14 } as const;
