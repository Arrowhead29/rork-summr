import React, { useState, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Alert, Platform, ActivityIndicator, Animated, useWindowDimensions } from 'react-native';
import { Text, TextInput } from '@/components/MonoText';
import { Stack, useNavigation, usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SettingsPanes } from '@/components/settingsPanes';
import { DollarSign, Hash, Download, Upload, ChevronLeft, ChevronRight, X, FolderOpen, CheckCircle, Trophy, BarChart2, Trash2, LayoutDashboard, Sun, Moon, Smartphone, ListChecks, BookOpen, Tag, Tags, WandSparkles, DatabaseBackup, Waves, ListEnd } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { Shadows, DarkShadows, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { TrackingMode, DefaultTab, ThemePreference } from '@/types/bet';
import { ANIMATION_LABELS, ANIMATION_STYLES, DEFAULT_ANIMATION, fadeTo, motionReduced, setMotion, springTo } from '@/constants/motion';
import SegmentKeys from '@/components/premium/SegmentKeys';
import Toggle from '@/components/premium/Toggle';
import Pop from '@/components/premium/Pop';
import { usePremium } from '@/components/premium/tokens';
import CardFace from '@/components/premium/CardFace';
import PressRow, { RowChevron, RowIcon } from '@/components/premium/PressRow';

import { betsToCSV } from '@/utils/csvImport';
import { formatNumber } from '@/utils/calculations';
import { createBackup, exportBackup } from '@/utils/backups';
import { BackupData, backupWhen, readBackupData } from '@/utils/backupRules';
import { ModalSheet } from '@/components/SheetDrag';

/** In tab-bar order, so the picker reads the way the app looks. */
const DEFAULT_TAB_OPTIONS: { value: DefaultTab; label: string; icon: typeof LayoutDashboard }[] = [
  { value: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { value: 'bets', label: 'Bets', icon: ListChecks },
  { value: 'promos', label: 'Promos', icon: Tag },
  { value: 'stats', label: 'Stats', icon: BarChart2 },
];

function makeStyles(C: ColorScheme, isDark: boolean) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: C.background,
    },
    scrollContent: {
      padding: 16,
    },
    // Same treatment as SettingsButton: a fixed square with the icon centred
    // rather than padding on one side, so the glass container iOS 26 draws
    // around a header button has something symmetric to wrap.
    // The left pane's own header, in two panes: as the native one looks.
    paneHeader: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      gap: 4,
      paddingHorizontal: 8,
      paddingBottom: 6,
      minHeight: 44,
      borderBottomWidth: 0.5,
      borderBottomColor: C.tabBarBorder,
    },
    paneTitle: {
      color: C.textPrimary,
      fontSize: 17,
      fontFamily: 'PlexMono-SemiBold',
    },
    headerBackBtn: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sectionTitle: {
      color: C.textMuted,
      fontSize: 12,
      fontWeight: '600' as const,
      textTransform: 'uppercase' as const,
      letterSpacing: 1,
      marginBottom: 8,
      marginLeft: 4,
    },
    card: {
      backgroundColor: C.card,
      borderRadius: 16,
      marginBottom: 24,
      ...(isDark ? { ...DarkShadows.card, ...DARK_CARD_BORDER } : Shadows.card),
    },
    menuRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: 14,
      paddingHorizontal: 16,
      // Between a row's name and its keys, however narrow the phone.
      gap: 10,
    },
    menuLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      flex: 1,
    },
    menuWords: {
      flex: 1,
    },
    menuText: {
      color: C.textPrimary,
      fontSize: 15,
      fontWeight: '500' as const,
    },
    menuSub: {
      color: C.textMuted,
      fontSize: 12,
      marginTop: 1,
    },
    divider: {
      height: 1,
      backgroundColor: C.border,
      marginLeft: 16,
    },
    toggleLabelRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    toggleLabel: {
      color: C.textMuted,
      fontSize: 13,
      fontWeight: '500' as const,
    },
    iconBox: {
      width: 32,
      height: 32,
      borderRadius: 8,
      backgroundColor: C.cardLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    bottomSpacer: {
      height: 40,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.7)',
      justifyContent: 'flex-end',
    },
    modalContent: {
      backgroundColor: C.card,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      padding: 20,
      paddingBottom: 40,
      maxHeight: '90%',
    },
    // What the sheet's pulled down by, as on the other sheets.
    modalHandle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: C.textMuted,
      alignSelf: 'center',
      marginTop: -10,
      marginBottom: 12,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 16,
    },
    modalTitle: {
      color: C.textPrimary,
      fontSize: 20,
      fontWeight: '700' as const,
    },
    modalCloseBtn: {
      padding: 4,
    },
    importHint: {
      color: C.textMuted,
      fontSize: 12,
      lineHeight: 17,
      marginBottom: 10,
    },
    filePicker: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: C.cardLight,
      borderRadius: 14,
      padding: 16,
      marginBottom: 16,
    },
    filePickerTextContainer: {
      flex: 1,
    },
    filePickerLabel: {
      color: C.textSecondary,
      fontSize: 14,
      fontWeight: '500' as const,
    },
    filePickerName: {
      color: C.gradientTeal,
      fontSize: 12,
      fontWeight: '600' as const,
      marginTop: 2,
    },
    importBtn: {
      backgroundColor: C.gradientTeal,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingVertical: 16,
      borderRadius: 14,
    },
    importBtnDisabled: {
      opacity: 0.4,
    },
    importBtnText: {
      color: C.white,
      fontSize: 16,
      fontWeight: '700' as const,
    },
    unitDollarIcon: {
      width: 32,
      height: 32,
      alignItems: 'center',
      justifyContent: 'center',
    },
    unitDollarText: {
      color: C.gradientTeal,
      fontSize: 16,
      fontWeight: '700' as const,
    },
    unitSizeInputContainer: {
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      backgroundColor: C.cardLight,
      borderRadius: 8,
      paddingHorizontal: 8,
      borderWidth: 1,
      borderColor: C.border,
    },
    unitSizeDollarSign: {
      color: C.textMuted,
      fontSize: 14,
      fontWeight: '600' as const,
    },
    unitSizeInput: {
      paddingVertical: 4,
      color: C.textPrimary,
      fontSize: 14,
      fontWeight: '600' as const,
      width: 52,
      textAlign: 'center' as const,
    },
    segmentRow: {
      flexDirection: 'row' as const,
      gap: 6,
    },
    segmentBtn: {
      width: 36,
      height: 32,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      borderRadius: 8,
      backgroundColor: C.cardLight,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    segmentBtnActive: {
      backgroundColor: C.background,
    },
    segmentText: {
      color: C.textMuted,
      fontSize: 12,
      fontWeight: '600' as const,
    },
    segmentTextActive: {
      color: C.gradientTeal,
    },
    deleteText: {
      color: C.loss,
      fontSize: 15,
      fontWeight: '500' as const,
    },
    themeSegmentRow: {
      flexDirection: 'row' as const,
      gap: 6,
    },
    themeBtn: {
      width: 36,
      height: 32,
      alignItems: 'center' as const,
      justifyContent: 'center' as const,
      borderRadius: 9,
      backgroundColor: C.cardLight,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    themeBtnActive: {
      backgroundColor: C.background,
    },
    themeBtnText: {
      color: C.textMuted,
      fontSize: 12,
      fontWeight: '600' as const,
    },
    themeBtnTextActive: {
      color: C.gradientTeal,
    },
  });
}

/**
 * Settings' own route. In two panes (the open Duo) the menu is already in the
 * left pane, so here, in the right one, there's only a note to pick something.
 */
export default function SettingsScreen() {
  const inPanes = useContext(SettingsPanes);
  return inPanes ? <SettingsPick /> : <SettingsMenu />;
}

/** The right pane before anything's been picked from the menu. */
function SettingsPick() {
  const Colors = useColors();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 }} testID="settings-pick">
      <Stack.Screen options={{ headerShown: false }} />
      <ChevronLeft size={28} color={Colors.textMuted} />
      <Text style={{ color: Colors.textMuted, fontSize: 15, textAlign: 'center' }}>Pick a setting on the left</Text>
    </View>
  );
}

/**
 * The menu. On a phone it's Settings' first page, under the native header. As
 * the left pane (`pane`) it draws its own header, and its pages open in the
 * right pane: each in place of the last, rather than piling up behind it, with
 * the open one's arrow lit.
 */
export function SettingsMenu({ pane = false }: { pane?: boolean }) {
  const router = useRouter();
  // In the left pane, this is Settings' own place in the app: closing it closes Settings
  // whatever's open on the right (going back would only close that).
  const navigation = useNavigation();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const go = (page: string) => {
    const path = `/settings/${page}`;
    if (pane && pathname === path) return;
    if (pane && pathname.startsWith('/settings/')) router.replace(path as never);
    else router.push(path as never);
  };
  const close = () => (pane ? navigation.goBack() : router.back());
  const isOpen = (page: string) => pane && pathname === `/settings/${page}`;
  const { settings, updateSettings, bets, exportData, importJSON, importCSV, deleteAllBets, restoreData } = useApp();
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);

  const section1Opacity = useRef(new Animated.Value(0)).current;
  const section1TranslateY = useRef(new Animated.Value(16)).current;
  const section2Opacity = useRef(new Animated.Value(0)).current;
  const section2TranslateY = useRef(new Animated.Value(16)).current;
  const section3Opacity = useRef(new Animated.Value(0)).current;
  const section3TranslateY = useRef(new Animated.Value(16)).current;

  useEffect(() => {
    const animate = (opacity: Animated.Value, translateY: Animated.Value, delay: number) => {
      Animated.sequence([
        Animated.delay(delay),
        Animated.parallel([
          fadeTo(opacity, 1, 260, false),
          springTo(translateY, 0, 'spring', { useNativeDriver: false }),
        ]),
      ]).start();
    };
    animate(section1Opacity, section1TranslateY, 60);
    animate(section2Opacity, section2TranslateY, 140);
    animate(section3Opacity, section3TranslateY, 220);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState('');
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [isPickingFile, setIsPickingFile] = useState(false);

  const isUnits = settings.trackingMode === 'units';
  const currentAnimation = settings.animationStyle ?? DEFAULT_ANIMATION;
  // An iPhone SE: the three Animation keys draw a little narrower, to leave their name its room.
  // The Animation keys go narrower on a small phone, or with Larger Text making the words wider.
  const { width: screenW, fontScale } = useWindowDimensions();
  const narrow = screenW < 390 || fontScale > 1.05;
  const premium = usePremium();
  const unitOpen = useRef(new Animated.Value(isUnits ? 1 : 0)).current;
  const [unitRowH, setUnitRowH] = useState(66);
  useEffect(() => {
    springTo(unitOpen, isUnits ? 1 : 0, 'spring', { useNativeDriver: false }).start();
  }, [isUnits, unitOpen]);
  const [unitSizeInput, setUnitSizeInput] = useState(String(settings.unitSize ?? 25));

  useEffect(() => {
    setUnitSizeInput(String(settings.unitSize ?? 25));
  }, [settings.unitSize]);

  const handleUnitSizeBlur = useCallback(() => {
    const parsed = parseFloat(unitSizeInput);
    if (!isNaN(parsed) && parsed > 0) {
      updateSettings({ unitSize: parsed });
    } else {
      setUnitSizeInput(String(settings.unitSize ?? 25));
    }
  }, [unitSizeInput, settings.unitSize, updateSettings]);

  /**
   * Writes the export to a real file and hands that to the share sheet. Sending
   * the JSON as a share *message* is what this replaces: a long string gets
   * truncated or reflowed by plenty of share targets, which is a bad property
   * for the only copy of someone's bet history.
   */
  const shareExportFile = useCallback(async (contents: string, extension: 'json' | 'csv') => {
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const file = new File(Paths.cache, `summr-bets-${stamp}.${extension}`);
    try {
      file.create({ overwrite: true, intermediates: true });
      file.write(contents);
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('Couldn’t export', 'Sharing isn’t available on this phone.');
        return;
      }
      await Sharing.shareAsync(file.uri, {
        mimeType: extension === 'json' ? 'application/json' : 'text/csv',
        dialogTitle: 'Export Summr Bets',
        UTI: extension === 'json' ? 'public.json' : 'public.comma-separated-values-text',
      });
    } catch (err) {
      console.error('[Export] Failed:', err);
      Alert.alert('Couldn’t export', 'Try again in a moment.');
    }
  }, []);

  const handleExport = useCallback(async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    if (Platform.OS === 'web') {
      const data = exportData();
      try {
        await navigator.clipboard.writeText(data);
        Alert.alert('Copied', 'Your bets are on the clipboard.');
      } catch {
        Alert.alert('Export Data', data.slice(0, 500) + '...');
      }
      return;
    }

    Alert.alert(
      'Export Bets',
      'JSON keeps everything — bets with their legs, promos and settings — and Import brings it back, so use it for backups. CSV opens in a spreadsheet.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'CSV', onPress: () => { void shareExportFile(betsToCSV(bets), 'csv'); } },
        {
          text: 'JSON',
          onPress: () => {
            // The same file as a backup, so Import can restore all of it.
            exportBackup().then(opened => {
              if (!opened) Alert.alert('Couldn’t export', 'Sharing isn’t available on this phone.');
            }).catch(err => {
              console.error('[Export] Failed:', err);
              Alert.alert('Couldn’t export', 'Try again in a moment.');
            });
          },
        },
      ]
    );
  }, [exportData, shareExportFile, bets]);

  const closeImport = useCallback(() => {
    setShowImportModal(false);
    setImportText('');
    setSelectedFileName(null);
  }, []);

  /** A Summr backup, brought back whole: what's here now is backed up first, so it can be undone. */
  const restoreImported = useCallback(async (data: BackupData, withoutSafetyCopy = false) => {
    try {
      if (!withoutSafetyCopy && !(await createBackup('restore'))) {
        Alert.alert(
          'Couldn’t back up what you have now',
          'Restore anyway? What you have now would be replaced with no copy kept.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Restore Anyway', style: 'destructive', onPress: () => { void restoreImported(data, true); } },
          ],
        );
        return;
      }
      await restoreData(data);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      closeImport();
      Alert.alert('Restored', `${data.bets.length.toLocaleString('en-US')} bet${data.bets.length === 1 ? '' : 's'} restored from your backup.`);
    } catch (err) {
      console.error('[Import] Restore failed:', err);
      Alert.alert('Couldn’t restore', 'Nothing was changed. Try again.');
    }
  }, [restoreData, closeImport]);

  const runImport = useCallback(async (text: string) => {
    // Kept first: an import adds a lot at once, and this puts it back.
    await createBackup('import');

    // Pick the parser from the content, not the file extension — a .txt export
    // from a spreadsheet is still CSV, and a .csv that actually holds JSON
    // should still import. JSON always starts with a brace or bracket.
    const firstChar = text.trim()[0];
    const looksLikeJSON = firstChar === '{' || firstChar === '[';
    const result = looksLikeJSON ? importJSON(text) : importCSV(text);

    if (result.imported > 0) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const errorMsg = result.errors.length > 0
        ? `\n\n${formatNumber(result.errors.length)} row(s) skipped:\n${result.errors.slice(0, 3).join('\n')}`
        : '';
      Alert.alert(
        'Imported',
        `${formatNumber(result.imported)} bet${result.imported === 1 ? '' : 's'} added.${errorMsg}`
      );
      closeImport();
    } else {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Alert.alert('Couldn’t import', result.errors.join('\n'));
    }
  }, [importJSON, importCSV, closeImport]);

  const handleImport = useCallback(() => {
    if (!importText.trim()) {
      Alert.alert('Choose a file first', 'Pick the file to import, then tap Import.');
      return;
    }

    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    // A Summr backup — saved with Export, or from Backups — can come back
    // whole, or just its bets can be added to these.
    const backup = readBackupData(importText);
    if (backup) {
      const when = backup.createdAt ? backupWhen(backup.createdAt) : '';
      Alert.alert(
        'Restore this backup?',
        `It’s a Summr backup${when ? ` from ${when}` : ''} with ${backup.bets.length.toLocaleString('en-US')} bet${backup.bets.length === 1 ? '' : 's'}. `
          + 'Restore replaces your bets, promos and settings with it — what you have now is backed up first. Or just add its bets to yours.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Add Its Bets', onPress: () => { void runImport(importText); } },
          { text: 'Restore', style: 'destructive', onPress: () => { void restoreImported(backup); } },
        ],
      );
      return;
    }
    void runImport(importText);
  }, [importText, runImport, restoreImported]);

  const handlePickFile = useCallback(async () => {
    try {
      setIsPickingFile(true);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      const pickerResult = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/csv', 'text/comma-separated-values', 'text/plain', '*/*'],
        copyToCacheDirectory: true,
      });

      if (pickerResult.canceled || !pickerResult.assets?.length) return;

      const asset = pickerResult.assets[0];
      console.log('[Import] Picked file:', asset.name, asset.uri);

      const response = await fetch(asset.uri);
      const text = await response.text();

      console.log('[Import] File content length:', text.length);
      setImportText(text);
      setSelectedFileName(asset.name);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      console.error('[Import] File pick error:', err);
      Alert.alert('Couldn’t read that file', 'Try again, or choose another.');
    } finally {
      setIsPickingFile(false);
    }
  }, []);

  const openImportModal = useCallback(() => {
    setImportText('');
    setSelectedFileName(null);
    setShowImportModal(true);
  }, []);

  const enabledLeaguesCount = (settings.enabledLeagues ?? []).length;
  const enabledSportsbooksCount = (settings.enabledSportsbooks ?? []).length;

  const currentTheme = settings.themePreference ?? 'system';
  const currentDefaultTab: DefaultTab = settings.defaultTab ?? 'dashboard';

  return (
    <View style={styles.container}>
      {pane ? (
        <View style={[styles.paneHeader, { paddingTop: insets.top }]}>
          <Pressable onPress={close} hitSlop={6} style={styles.headerBackBtn} testID="close-settings">
            <ChevronLeft size={24} color={Colors.textPrimary} />
          </Pressable>
          <Text style={styles.paneTitle}>Settings</Text>
        </View>
      ) : (
      <Stack.Screen
        options={{
          headerShown: true,
          title: 'Settings',
          headerTitleAlign: 'left',
          // This screen is the root of its own stack, so no back button is
          // supplied for it — the one that matters goes back to the tab we came
          // from, which is a level up in the root stack.
          headerLeft: () => (
            <Pressable onPress={close} hitSlop={6} style={styles.headerBackBtn} testID="close-settings">
              <ChevronLeft size={24} color={Colors.textPrimary} />
            </Pressable>
          ),
        }}
      />
      )}
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

        <Animated.View style={{ opacity: section1Opacity, transform: [{ translateY: section1TranslateY }] }}>
        <Text style={styles.sectionTitle}>Preferences</Text>
        <View style={styles.card}>
          <CardFace />
          <View style={styles.menuRow}>
            <View style={styles.menuLeft}>
              <Pop trigger={currentTheme}>
                {currentTheme === 'light'
                  ? <Sun size={18} color={Colors.gradientTeal} />
                  : currentTheme === 'dark'
                  ? <Moon size={18} color={Colors.gradientTeal} />
                  : <Smartphone size={18} color={Colors.gradientTeal} />
                }
              </Pop>
              <View>
                <Text style={styles.menuText}>Theme</Text>
                <Pop trigger={currentTheme} kind="label">
                  <Text style={styles.menuSub}>
                    {currentTheme === 'light' ? 'Light' : currentTheme === 'dark' ? 'Dark' : 'Follow Device'}
                  </Text>
                </Pop>
              </View>
            </View>
            <SegmentKeys
              width={36}
              radius={9}
              value={currentTheme}
              onChange={value => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                updateSettings({ themePreference: value as ThemePreference });
              }}
              options={[
                { value: 'system', accessibilityLabel: 'Follow Device', testID: 'theme-system', icon: c => <Smartphone size={15} color={c} /> },
                { value: 'dark', accessibilityLabel: 'Dark', testID: 'theme-dark', icon: c => <Moon size={15} color={c} /> },
                { value: 'light', accessibilityLabel: 'Light', testID: 'theme-light', icon: c => <Sun size={15} color={c} /> },
              ]}
            />
          </View>

          <View style={styles.divider} />
          <View style={styles.menuRow}>
            <View style={styles.menuLeft}>
              <Pop trigger={currentAnimation} kind="boing">
                <Waves size={18} color={Colors.gradientTeal} />
              </Pop>
              {/* With Larger Text on there's little room beside the keys: it shrinks a touch rather than breaking mid-word. */}
              <Text style={styles.menuText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>Animation</Text>
            </View>
            <SegmentKeys
              width={narrow ? 56 : 62}
              value={currentAnimation}
              onChange={value => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                // The springs change at once, so the well slides over with the new one.
                setMotion(value, motionReduced());
                updateSettings({ animationStyle: value });
              }}
              options={ANIMATION_STYLES.map(value => ({ value, label: ANIMATION_LABELS[value], testID: `animation-${value}` }))}
            />
          </View>

          <View style={styles.divider} />
          <View style={styles.menuRow}>
            <View style={styles.menuLeft}>
              <Pop trigger={currentDefaultTab}>
                {(() => {
                  const Icon = DEFAULT_TAB_OPTIONS.find(o => o.value === currentDefaultTab)?.icon ?? LayoutDashboard;
                  return <Icon size={18} color={Colors.gradientTeal} />;
                })()}
              </Pop>
              <View>
                <Text style={styles.menuText}>Default Tab</Text>
                <Pop trigger={currentDefaultTab} kind="label">
                  <Text style={styles.menuSub}>
                    {DEFAULT_TAB_OPTIONS.find(o => o.value === currentDefaultTab)?.label ?? 'Dashboard'}
                  </Text>
                </Pop>
              </View>
            </View>
            <SegmentKeys
              width={36}
              value={currentDefaultTab}
              onChange={value => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                updateSettings({ defaultTab: value });
              }}
              options={DEFAULT_TAB_OPTIONS.map(({ value, label, icon: Icon }) => ({
                value,
                accessibilityLabel: label,
                testID: `default-tab-${value}`,
                icon: (c: string) => <Icon size={15} color={c} />,
              }))}
            />
          </View>

          <View style={styles.divider} />

          {/* On Bets, each day's open bets over its settled ones: a bet drops down its day as it's settled. */}
          <View style={styles.menuRow}>
            <View style={styles.menuLeft}>
              <Pop trigger={settings.openBetsFirst}>
                <ListEnd size={18} color={Colors.gradientTeal} />
              </Pop>
              <View style={styles.menuWords}>
                <Text style={styles.menuText}>Open Bets First</Text>
                <Text style={styles.menuSub}>Settled bets drop below open ones</Text>
              </View>
            </View>
            <Toggle
              value={!!settings.openBetsFirst}
              onValueChange={on => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                updateSettings({ openBetsFirst: on });
              }}
              testID="open-bets-first-toggle"
            />
          </View>

          <View style={styles.divider} />

          <View style={styles.menuRow}>
            <View style={styles.menuLeft}>
              <Pop trigger={isUnits}>
                {isUnits
                  ? <Hash size={18} color={Colors.gradientTeal} />
                  : <DollarSign size={18} color={Colors.gradientTeal} />
                }
              </Pop>
              <View>
                <Text style={styles.menuText}>Tracking Mode</Text>
                <Pop trigger={isUnits} kind="label">
                  <Text style={styles.menuSub}>{isUnits ? 'Units' : 'Dollars'}</Text>
                </Pop>
              </View>
            </View>
            <SegmentKeys
              width={36}
              value={isUnits ? 'units' : 'dollars'}
              onChange={value => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                updateSettings({ trackingMode: value as TrackingMode });
              }}
              options={[
                { value: 'dollars', accessibilityLabel: 'Dollars', testID: 'tracking-dollars', icon: c => <DollarSign size={15} color={c} /> },
                { value: 'units', accessibilityLabel: 'Units', testID: 'tracking-units', icon: c => <Hash size={15} color={c} /> },
              ]}
            />
          </View>

          {/* Units opens Unit Size under it: the card grows to fit and the row eases in. */}
          <Animated.View
            pointerEvents={isUnits ? 'auto' : 'none'}
            style={{ overflow: 'hidden', height: unitOpen.interpolate({ inputRange: [0, 1], outputRange: [0, unitRowH], extrapolateLeft: 'clamp' }) }}
          >
            <Animated.View
              onLayout={e => {
                const h = Math.round(e.nativeEvent.layout.height);
                if (h > 0 && h !== unitRowH) setUnitRowH(h);
              }}
              style={{
                opacity: unitOpen.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
                transform: [{ translateY: unitOpen.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] }) }],
              }}
            >
              <View style={styles.divider} />
              <View style={styles.menuRow}>
                <View style={styles.menuLeft}>
                  <View style={styles.unitDollarIcon}>
                    <Text style={styles.unitDollarText}>$</Text>
                  </View>
                  <View>
                    <Text style={styles.menuText}>Unit Size</Text>
                    <Text style={styles.menuSub}>Dollar value per unit</Text>
                  </View>
                </View>
                <View style={[styles.unitSizeInputContainer, { backgroundColor: premium.wellBg, borderColor: 'transparent', boxShadow: premium.well }]}>
                  <Text style={styles.unitSizeDollarSign}>$</Text>
                  <TextInput
                    style={styles.unitSizeInput}
                    value={unitSizeInput}
                    onChangeText={setUnitSizeInput}
                    onBlur={handleUnitSizeBlur}
                    keyboardType="decimal-pad"
                    returnKeyType="done"
                    onSubmitEditing={handleUnitSizeBlur}
                    testID="unit-size-input"
                  />
                </View>
              </View>
            </Animated.View>
          </Animated.View>

          <View style={styles.divider} />

          <PressRow
            style={styles.menuRow}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              go('leagues');
            }}
          >
            <View style={styles.menuLeft}>
              <RowIcon><Trophy size={18} color={Colors.gradientTeal} /></RowIcon>
              <View>
                <Text style={styles.menuText}>Leagues</Text>
                <Text style={styles.menuSub}>
                  {enabledLeaguesCount > 0 ? `${enabledLeaguesCount} selected` : 'None selected'}
                </Text>
              </View>
            </View>
            <RowChevron><ChevronRight size={18} color={isOpen('leagues') ? Colors.gradientTeal : Colors.textMuted} /></RowChevron>
          </PressRow>

          <View style={styles.divider} />

          <PressRow last
            style={styles.menuRow}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              go('sportsbooks');
            }}
          >
            <View style={styles.menuLeft}>
              <RowIcon><BarChart2 size={18} color={Colors.gradientTeal} /></RowIcon>
              <View>
                <Text style={styles.menuText}>Sportsbooks</Text>
                <Text style={styles.menuSub}>
                  {enabledSportsbooksCount > 0 ? `${enabledSportsbooksCount} selected` : 'None selected'}
                </Text>
              </View>
            </View>
            <RowChevron><ChevronRight size={18} color={isOpen('sportsbooks') ? Colors.gradientTeal : Colors.textMuted} /></RowChevron>
          </PressRow>
        </View>
        </Animated.View>

        <Animated.View style={{ opacity: section2Opacity, transform: [{ translateY: section2TranslateY }] }}>
        <Text style={styles.sectionTitle}>General</Text>
        <View style={styles.card}>
          <CardFace />
          <PressRow first last
            style={styles.menuRow}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.push({ pathname: '/onboarding', params: { bypass: '1' } } as never);
            }}
            testID="view-onboarding-btn"
          >
            <View style={styles.menuLeft}>
              <RowIcon><BookOpen size={18} color={Colors.gradientTeal} /></RowIcon>
              <View>
                <Text style={styles.menuText}>View Onboarding</Text>
                <Text style={styles.menuSub}>Revisit setup & preferences</Text>
              </View>
            </View>
            <RowChevron><ChevronRight size={18} color={Colors.textMuted} /></RowChevron>
          </PressRow>
        </View>
        </Animated.View>

        <Animated.View style={{ opacity: section3Opacity, transform: [{ translateY: section3TranslateY }] }}>
        <Text style={styles.sectionTitle}>Data</Text>
        <View style={styles.card}>
          <CardFace />
          <PressRow first style={styles.menuRow} onPress={openImportModal} testID="import-data-btn">
            <View style={styles.menuLeft}>
              <RowIcon><Download size={18} color={Colors.gradientTeal} /></RowIcon>
              <Text style={styles.menuText}>Import Bets</Text>
            </View>
            <RowChevron><ChevronRight size={16} color={Colors.textMuted} /></RowChevron>
          </PressRow>

          <View style={styles.divider} />

          <PressRow style={styles.menuRow} onPress={handleExport}>
            <View style={styles.menuLeft}>
              <RowIcon><Upload size={18} color={Colors.gradientTeal} /></RowIcon>
              <Text style={styles.menuText}>Export Bets</Text>
            </View>
            <RowChevron><ChevronRight size={16} color={Colors.textMuted} /></RowChevron>
          </PressRow>

          <View style={styles.divider} />

          <PressRow
            style={styles.menuRow}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              go('backups');
            }}
            testID="backups-btn"
          >
            <View style={styles.menuLeft}>
              <RowIcon><DatabaseBackup size={18} color={Colors.gradientTeal} /></RowIcon>
              <Text style={styles.menuText}>Backups</Text>
            </View>
            <RowChevron><ChevronRight size={16} color={isOpen('backups') ? Colors.gradientTeal : Colors.textMuted} /></RowChevron>
          </PressRow>

          <View style={styles.divider} />

          <PressRow
            style={styles.menuRow}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              go('reformat');
            }}
            testID="reformat-bets-btn"
          >
            <View style={styles.menuLeft}>
              <RowIcon><WandSparkles size={18} color={Colors.gradientTeal} /></RowIcon>
              <Text style={styles.menuText}>Reformat Bets</Text>
            </View>
            <RowChevron><ChevronRight size={16} color={isOpen('reformat') ? Colors.gradientTeal : Colors.textMuted} /></RowChevron>
          </PressRow>

          <View style={styles.divider} />

          <PressRow last
            style={styles.menuRow}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              go('tag');
            }}
            testID="tag-bets-btn"
          >
            <View style={styles.menuLeft}>
              <RowIcon><Tags size={18} color={Colors.gradientTeal} /></RowIcon>
              <Text style={styles.menuText}>Tag Bets</Text>
            </View>
            <RowChevron><ChevronRight size={16} color={isOpen('tag') ? Colors.gradientTeal : Colors.textMuted} /></RowChevron>
          </PressRow>
        </View>

        </Animated.View>

        <Animated.View style={{ opacity: section3Opacity, transform: [{ translateY: section3TranslateY }] }}>
        <Text style={styles.sectionTitle}>Danger Zone</Text>
        <View style={styles.card}>
          <CardFace />
          <PressRow first last
            style={styles.menuRow}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
              Alert.alert(
                'Delete All Bets',
                'This deletes all your bets. A backup is saved first — restore it from Settings → Backups if you change your mind.',
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete All',
                    style: 'destructive',
                    onPress: () => {
                      void (async () => {
                        const deleteNow = () => {
                          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
                          deleteAllBets();
                        };
                        if (await createBackup('deleteAll')) {
                          deleteNow();
                          return;
                        }
                        Alert.alert('Couldn’t back them up first', 'Delete all your bets anyway? They couldn’t be brought back.', [
                          { text: 'Cancel', style: 'cancel' },
                          { text: 'Delete Anyway', style: 'destructive', onPress: deleteNow },
                        ]);
                      })();
                    },
                  },
                ]
              );
            }}
            testID="delete-all-bets-btn"
          >
            <View style={styles.menuLeft}>
              <RowIcon><Trash2 size={18} color={Colors.loss} /></RowIcon>
              <Text style={styles.deleteText}>Delete All Bets</Text>
            </View>
          </PressRow>
        </View>

        </Animated.View>

        <View style={styles.bottomSpacer} />
      </ScrollView>

      <ModalSheet
        visible={showImportModal}
        onClose={() => setShowImportModal(false)}
        overlayStyle={styles.modalOverlay}
        contentStyle={styles.modalContent}
        header={(
          <>
            <View style={styles.modalHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Import Bets</Text>
              <Pressable onPress={() => setShowImportModal(false)} style={styles.modalCloseBtn} hitSlop={12}>
                <X size={20} color={Colors.textMuted} />
              </Pressable>
            </View>
          </>
        )}
      >
        <Text style={styles.importHint}>
          Select a JSON file exported from this app, or a CSV with a header row
        </Text>

        <Pressable style={styles.filePicker} onPress={handlePickFile} disabled={isPickingFile} testID="file-picker-btn">
          {isPickingFile ? (
            <ActivityIndicator size="small" color={Colors.gradientTeal} />
          ) : selectedFileName ? (
            <CheckCircle size={20} color={Colors.win} />
          ) : (
            <FolderOpen size={20} color={Colors.gradientTeal} />
          )}
          <View style={styles.filePickerTextContainer}>
            <Text style={styles.filePickerLabel}>
              {isPickingFile ? 'Opening picker...' : selectedFileName ? 'File selected' : 'Choose file from device'}
            </Text>
            {selectedFileName && (
              <Text style={styles.filePickerName} numberOfLines={1}>{selectedFileName}</Text>
            )}
          </View>
          {selectedFileName && !isPickingFile && (
            <Pressable hitSlop={12} onPress={() => { setImportText(''); setSelectedFileName(null); }}>
              <X size={16} color={Colors.textMuted} />
            </Pressable>
          )}
        </Pressable>

        <Pressable
          style={[styles.importBtn, !importText.trim() && styles.importBtnDisabled]}
          onPress={handleImport}
          disabled={!importText.trim()}
          testID="import-submit-btn"
        >
          <Upload size={18} color={Colors.white} />
          <Text style={styles.importBtnText}>Import Bets</Text>
        </Pressable>
      </ModalSheet>

    </View>
  );
}
