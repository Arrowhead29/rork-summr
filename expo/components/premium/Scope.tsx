import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useIsDark } from '@/providers/ThemeProvider';

const ROWS = 4;
const COLS = 8;
const LINE = 'rgba(0,178,169,0.10)';

/**
 * An oscilloscope's screen for a chart to sit on: pressed into the card, with
 * a faint teal grid. In the light theme it's just the card.
 */
export default function Scope({ children }: { children: React.ReactNode }) {
  const isDark = useIsDark();
  if (!isDark) return <>{children}</>;
  return (
    <View style={styles.screen}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {Array.from({ length: ROWS }, (_, i) => (
          <View key={`r${i}`} style={[styles.row, { top: `${(i * 100) / ROWS}%` }]} />
        ))}
        {Array.from({ length: COLS }, (_, i) => (
          <View key={`c${i}`} style={[styles.col, { left: `${(i * 100) / COLS}%` }]} />
        ))}
      </View>
      {children}
    </View>
  );
}

/** How much room the screen takes round what's on it, each side. */
export const SCOPE_PAD = 6;

const styles = StyleSheet.create({
  screen: {
    borderRadius: 10,
    padding: SCOPE_PAD,
    overflow: 'hidden',
    backgroundColor: '#070B15',
    boxShadow: 'inset 0px 2px 6px rgba(0,0,0,0.8), 0px 1px 0px rgba(255,255,255,0.06)',
  },
  row: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: LINE },
  col: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: LINE },
});
