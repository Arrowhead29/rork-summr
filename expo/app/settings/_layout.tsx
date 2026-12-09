import React from 'react';
import { View, useWindowDimensions } from 'react-native';
import { Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { HEADER_TYPE } from '@/constants/fonts';
import { COLUMN_MAX, EDGE, paneBox, panesFor } from '@/components/premium/usePanes';
import { SettingsPanes } from '@/components/settingsPanes';
import { SettingsMenu } from './index';

/**
 * Settings. On a phone, one page at a time. On the open Duo it's two panes, as
 * iPad's Settings and Mail are: the menu on the left, and the page picked from
 * it on the right, either side of the fold. Folded or unfolded, whatever page
 * was open stays open: the pages are the same stack either way, and only the
 * menu comes and goes beside it.
 */
export default function SettingsLayout() {
  const Colors = useColors();
  const isDark = useIsDark();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // Settings has no tabs beside it, so no rail to keep clear of.
  const panes = panesFor(width, insets.left, insets.right);
  const two = panes.two;
  const left = paneBox(panes, 'left');
  const right = paneBox(panes, 'right');
  // One column: a phone's width, in the middle of anything wider.
  const side = two ? 0 : Math.max(0, Math.floor((width - COLUMN_MAX - EDGE * 2) / 2));
  return (
    <SettingsPanes.Provider value={two}>
      <View style={{ flex: 1, flexDirection: 'row', backgroundColor: Colors.background }}>
        {two ? (
          <View style={{ width: left.left + left.width, paddingLeft: left.left }} testID="settings-menu-pane">
            <SettingsMenu pane />
          </View>
        ) : null}
        <View style={two ? { marginLeft: right.left - (left.left + left.width), width: right.width } : { flex: 1 }}>
          <Stack
            screenOptions={{
              ...HEADER_TYPE,
              // The header's glass in the app's own light or dark. Left alone, it took the
              // navigator's theme, which is always light, so on a dark app the glass behind
              // the gear went pale.
              headerUserInterfaceStyle: isDark ? 'dark' : 'light',
              headerStyle: { backgroundColor: Colors.background },
              headerTintColor: Colors.textPrimary,
              headerShadowVisible: false,
              contentStyle: { backgroundColor: Colors.background, paddingHorizontal: side },
              headerBackground: () => (
                <View style={{ flex: 1, backgroundColor: Colors.background, borderBottomWidth: 0.5, borderBottomColor: Colors.tabBarBorder }} />
              ),
            }}
          />
        </View>
      </View>
    </SettingsPanes.Provider>
  );
}
