import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Trash2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import UndoToast from '@/components/UndoToast';
import { useApp } from '@/providers/AppProvider';
import { useColors } from '@/providers/ThemeProvider';
import { betLabel } from '@/utils/calculations';

/** How long the Undo stays up after a bet's deleted. */
const UNDO_MS = 5000;
/** The tab bar's height over the bottom inset, as the tabs draw it. */
const TAB_BAR_HEIGHT = 49;

/**
 * "Deleted · Chiefs Moneyline   Undo" over whichever tab the bet was deleted
 * from, just above the tab bar, for a few seconds: the same bar as a swipe's.
 */
export default function DeleteUndo() {
  const { lastDeleted, undoDelete, dismissDeleted } = useApp();
  const Colors = useColors();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!lastDeleted) return;
    const t = setTimeout(dismissDeleted, UNDO_MS);
    return () => clearTimeout(t);
  }, [lastDeleted, dismissDeleted]);

  if (!lastDeleted) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { bottom: TAB_BAR_HEIGHT + insets.bottom }]} pointerEvents="box-none">
      <UndoToast
        key={lastDeleted.at}
        icon={<Trash2 size={16} color={Colors.loss} strokeWidth={2.5} />}
        text={`Deleted · ${betLabel(lastDeleted.bet)}`}
        onUndo={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          undoDelete();
        }}
        testID="delete-undo-bar"
        undoTestID="delete-undo"
      />
    </View>
  );
}
