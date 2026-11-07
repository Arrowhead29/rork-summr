import React, { useContext, useState } from 'react';
import { HeaderHeightContext } from '@react-navigation/elements';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useIsDark } from '@/providers/ThemeProvider';

/**
 * The warm glow that lights a screen from above the top edge, with a faint teal
 * one coming up from below. Dark theme only; it draws nothing in light.
 */
export default function LitBackground({ id = 'lit', offset = 0 }: { id?: string; /** How far below the screen's top this starts (under a header), so the glow lines up. */ offset?: number }) {
  const isDark = useIsDark();
  const [size, setSize] = useState({ w: 0, h: 0 });
  if (!isDark) return null;
  const { w, h } = size;
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={e => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
    >
      {w > 0 && (
        <Svg width={w} height={h}>
          <Defs>
            <RadialGradient id={`${id}-top`} cx={w / 2} cy={-70 - offset} rx={560} ry={400} fx={w / 2} fy={-70 - offset} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#FF8200" stopOpacity={0.2} />
              <Stop offset="0.42" stopColor="#EF426F" stopOpacity={0.12} />
              <Stop offset="0.66" stopColor="#EF426F" stopOpacity={0.04} />
              <Stop offset="0.84" stopColor="#EF426F" stopOpacity={0} />
            </RadialGradient>
            <RadialGradient id={`${id}-bottom`} cx={w / 2} cy={h + 86} rx={460} ry={240} fx={w / 2} fy={h + 86} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#00B2A9" stopOpacity={0.1} />
              <Stop offset="0.72" stopColor="#00B2A9" stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}-top)`} />
          <Rect x={0} y={0} width={w} height={h} fill={`url(#${id}-bottom)`} />
        </Svg>
      )}
    </View>
  );
}

/**
 * A header's background that carries the top of the glow, so it runs on down
 * into the screen below without a seam.
 */
export function GlowHeader({ id = 'hdr', bg, line }: { id?: string; bg: string; line: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: bg, borderBottomWidth: 0.5, borderBottomColor: line }}>
      <LitBackground id={id} />
    </View>
  );
}

/** The header's height, or 0 outside a screen with a header. */
export function useHeaderOffset(): number {
  return useContext(HeaderHeightContext) ?? 0;
}
