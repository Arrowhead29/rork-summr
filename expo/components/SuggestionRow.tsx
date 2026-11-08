import React, { useMemo } from 'react';
import { View, StyleSheet, ScrollView, Pressable } from 'react-native';
import { Text } from '@/components/MonoText';
import * as Haptics from 'expo-haptics';
import { ColorScheme } from '@/constants/colors';
import { useColors } from '@/providers/ThemeProvider';

interface SuggestionRowProps {
  values: string[];
  onPick: (value: string) => void;
  testIDPrefix?: string;
}

/**
 * A scrollable strip of one-tap shortcuts under a field, filled from what the
 * user has entered before. Renders nothing when there is nothing to offer, so
 * it can sit under a field unconditionally without leaving a gap.
 */
export default function SuggestionRow({ values, onPick, testIDPrefix = 'suggestion' }: SuggestionRowProps) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);

  if (values.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      // Without this a tap here would only dismiss the keyboard, and the chip
      // would need pressing a second time.
      keyboardShouldPersistTaps="always"
      contentContainerStyle={styles.row}
    >
      {values.map(value => (
        <Pressable
          key={value}
          style={styles.chip}
          onPress={() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            onPick(value);
          }}
          testID={`${testIDPrefix}-${value}`}
        >
          <Text style={styles.chipText} numberOfLines={1}>{value}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function makeStyles(C: ColorScheme) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      gap: 6,
      paddingVertical: 6,
      paddingHorizontal: 2,
    },
    chip: {
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 9,
      backgroundColor: C.cardLight,
      maxWidth: 180,
    },
    chipText: {
      color: C.textSecondary,
      fontSize: 12,
      fontWeight: '600' as const,
    },
  });
}
