import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/MonoText';
import { ColorScheme } from '@/constants/colors';
import { useColors } from '@/providers/ThemeProvider';

export interface StatItem {
  label: string;
  value: string;
  color?: string;
  testID?: string;
}

interface StatGridProps {
  items: StatItem[];
  /** Across each row. */
  columns?: number;
}

/**
 * Figures in rows, each under its label, with hairlines between: the look of
 * the metrics row on the summary cards, carried on down for the taller cards
 * on the open iPhone Duo.
 */
export default function StatGrid({ items, columns = 3 }: StatGridProps) {
  const C = useColors();
  const styles = useMemo(() => makeStyles(C), [C]);
  const rows: StatItem[][] = [];
  for (let i = 0; i < items.length; i += columns) rows.push(items.slice(i, i + columns));
  return (
    <View>
      {rows.map((row, r) => (
        <View key={r}>
          {r > 0 && <View style={styles.rowDivider} />}
          <View style={styles.row}>
            {row.map((item, i) => (
              <React.Fragment key={item.label}>
                {i > 0 && <View style={styles.divider} />}
                <View style={styles.item} testID={item.testID}>
                  <Text style={styles.label} numberOfLines={1}>{item.label}</Text>
                  <Text style={[styles.value, item.color ? { color: item.color } : null]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
                    {item.value}
                  </Text>
                </View>
              </React.Fragment>
            ))}
            {/* A short last row keeps the columns lined up with those above. */}
            {Array.from({ length: columns - row.length }, (_, i) => (
              <React.Fragment key={`pad${i}`}>
                <View style={styles.dividerHidden} />
                <View style={styles.item} />
              </React.Fragment>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function makeStyles(C: ColorScheme) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    item: {
      flex: 1,
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 4,
    },
    divider: {
      width: 1,
      height: 32,
      backgroundColor: C.border,
    },
    dividerHidden: {
      width: 1,
      height: 32,
    },
    rowDivider: {
      height: 1,
      backgroundColor: C.border,
      marginVertical: 14,
    },
    label: {
      color: C.textMuted,
      fontSize: 10,
      fontWeight: '500' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 0.5,
    },
    value: {
      fontSize: 15,
      fontWeight: '700' as const,
      color: C.textPrimary,
    },
  });
}
