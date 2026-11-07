import React from 'react';
import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { usePremium } from '@/components/premium/tokens';

/**
 * A card's face: lit a touch at the top and falling away below. Laid first
 * inside the card, so everything else sits on it.
 */
export default function CardFace({ radius = 16 }: { radius?: number }) {
  const T = usePremium();
  return (
    <LinearGradient
      pointerEvents="none"
      colors={T.card}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
    />
  );
}
