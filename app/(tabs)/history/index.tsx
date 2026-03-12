import React, { useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import { ColorScheme } from '@/constants/colors';
import { useColors } from '@/providers/ThemeProvider';

function makeStyles(C: ColorScheme) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: C.background,
    },
  });
}

export default function HistoryPlaceholder() {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  return <View style={styles.container} />;
}
