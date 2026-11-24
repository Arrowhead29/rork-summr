import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SlidersHorizontal } from 'lucide-react-native';
import { Text } from '@/components/MonoText';
import { usePremium } from '@/components/premium/tokens';
import { FACE, FACE_LIGHT } from '@/components/premium/SwellPanel';
import { useColors } from '@/providers/ThemeProvider';

interface FilterCardProps {
  /** How many filters are on: teal, and counted in the title, when any are. */
  active: number;
  /** Clears every filter; shown while any are on. */
  onClear?: () => void;
  children: React.ReactNode;
  testID?: string;
}

/**
 * The filter panel, open for good: on the open iPhone Duo there's room for it
 * to have a pane of its own, so it's a card rather than a key that swells into
 * a panel. The same face as the panel, so it reads as the same thing.
 */
export default function FilterCard({ active, onClear, children, testID }: FilterCardProps) {
  const T = usePremium();
  const C = useColors();
  const tint = active > 0 ? C.gradientTeal : C.textSecondary;
  return (
    <View style={[styles.card, { boxShadow: T.isDark ? DROP : DROP_LIGHT }]} testID={testID}>
      <LinearGradient pointerEvents="none" colors={T.isDark ? FACE : FACE_LIGHT} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { boxShadow: T.raisedLip }]} />
      <View style={styles.header}>
        <SlidersHorizontal size={14} color={tint} />
        <Text style={[styles.title, { color: tint }]}>Filters{active > 0 ? ` (${active})` : ''}</Text>
        <View style={styles.spacer} />
        {active > 0 && onClear && (
          <Pressable onPress={onClear} hitSlop={8} accessibilityRole="button" testID={testID ? `${testID}-clear` : undefined}>
            <Text style={[styles.clear, { color: C.gradientTeal }]}>Clear all</Text>
          </Pressable>
        )}
      </View>
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const DROP = '0px 1px 0px rgba(0,0,0,0.6), 0px 10px 24px rgba(0,0,0,0.4)';
const DROP_LIGHT = '0px 1px 0px rgba(15,23,42,0.08), 0px 8px 20px rgba(15,23,42,0.12)';

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 2,
  },
  title: {
    fontSize: 13,
    fontWeight: '600' as const,
  },
  spacer: { flex: 1 },
  clear: {
    fontSize: 12,
    fontWeight: '600' as const,
  },
  body: {
    paddingHorizontal: 10,
    paddingBottom: 12,
  },
});
