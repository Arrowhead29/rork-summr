import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, StyleSheet, FlatList, Pressable, ActivityIndicator, Alert } from 'react-native';
import { Text } from '@/components/MonoText';
import { Stack } from 'expo-router';
import { ArchiveRestore, DatabaseBackup, Share2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Shadows, DarkShadows, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import { BackupEntry, KEEP_DAILY, REASON_LABELS, backupWhen } from '@/utils/backupRules';
import {
  createBackup, exportBackup, listBackups, loadReminder, readBackup, ReminderState,
} from '@/utils/backups';

function makeStyles(C: ColorScheme, isDark: boolean) {
  const card = {
    backgroundColor: C.card,
    borderRadius: 16,
    ...(isDark ? { ...DarkShadows.card, ...DARK_CARD_BORDER } : Shadows.card),
  };
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: C.background },
    list: { padding: 16, paddingBottom: 32 },
    sectionTitle: {
      color: C.textMuted, fontSize: 12, fontWeight: '600' as const, letterSpacing: 0.5,
      textTransform: 'uppercase' as const, marginTop: 18, marginBottom: 8, marginLeft: 4,
    },
    card: { ...card, padding: 16 },
    cardText: { color: C.textSecondary, fontSize: 13, lineHeight: 19 },
    cardStrong: { color: C.textPrimary, fontSize: 15, fontWeight: '600' as const, marginBottom: 4 },
    button: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 14,
      borderRadius: 12, paddingVertical: 12, backgroundColor: C.gradientTeal,
    },
    buttonText: { color: C.white, fontSize: 15, fontWeight: '700' as const },
    buttonQuiet: { backgroundColor: C.cardLight },
    buttonQuietText: { color: C.gradientTeal },
    row: { ...card, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, marginBottom: 8 },
    rowText: { flex: 1 },
    rowTitle: { color: C.textPrimary, fontSize: 15, fontWeight: '600' as const },
    rowSub: { color: C.textMuted, fontSize: 12, marginTop: 2 },
    restoreBtn: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 8, backgroundColor: C.cardLight },
    restoreText: { color: C.gradientTeal, fontSize: 13, fontWeight: '700' as const },
    iconBtn: { padding: 6 },
    empty: { color: C.textMuted, fontSize: 14, textAlign: 'center' as const, marginTop: 16 },
    disabled: { opacity: 0.5 },
  });
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

export default function BackupsScreen() {
  const Colors = useColors();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const { restoreData, isLoading } = useApp();

  const [entries, setEntries] = useState<BackupEntry[] | null>(null);
  const [reminder, setReminder] = useState<ReminderState | null>(null);
  // What's running: 'now', 'copy', or a backup's name.
  const [busy, setBusy] = useState<string | null>(null);

  const refresh = useCallback(() => setEntries(listBackups()), []);
  useEffect(() => {
    refresh();
    void loadReminder().then(setReminder);
  }, [refresh]);

  const backUpNow = useCallback(async () => {
    if (busy) return;
    setBusy('now');
    const made = await createBackup('manual');
    setBusy(null);
    refresh();
    if (made) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    else Alert.alert('Couldn’t back up', 'Try again in a moment.');
  }, [busy, refresh]);

  const saveCopy = useCallback(async (name?: string) => {
    if (busy) return;
    setBusy(name ?? 'copy');
    try {
      const opened = await exportBackup(name);
      if (opened) setReminder(await loadReminder());
      else Alert.alert('Couldn’t save a copy', 'Sharing isn’t available on this phone.');
    } catch (e) {
      console.error('[Backups] export failed', e);
      Alert.alert('Couldn’t save a copy', 'Try again in a moment.');
    } finally {
      setBusy(null);
    }
  }, [busy]);

  const restore = useCallback(async (entry: BackupEntry, withoutSafetyCopy = false) => {
    setBusy(entry.name);
    try {
      const data = await readBackup(entry.name);
      if (!data) {
        Alert.alert('Couldn’t restore', 'That backup couldn’t be read. Nothing was changed.');
        return;
      }
      // What's here now is backed up first, so a restore can itself be undone.
      if (!withoutSafetyCopy && !(await createBackup('restore'))) {
        Alert.alert(
          'Couldn’t back up what you have now',
          'Restore anyway? What you have now would be replaced with no copy kept.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Restore Anyway', style: 'destructive', onPress: () => { void restore(entry, true); } },
          ],
        );
        return;
      }
      await restoreData(data);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Restored', `${plural(data.bets.length, 'bet')} from ${backupWhen(entry.createdAt)}.`);
    } catch (e) {
      console.error('[Backups] restore failed', e);
      Alert.alert('Couldn’t restore', 'Nothing was changed. Try again.');
    } finally {
      setBusy(null);
      refresh();
    }
  }, [restoreData, refresh]);

  const confirmRestore = useCallback((entry: BackupEntry) => {
    if (busy || isLoading) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert(
      'Restore this backup?',
      `Your bets, promos and settings will be replaced with this backup from ${backupWhen(entry.createdAt).replace(/^(Today|Yesterday)/, m => m.toLowerCase())} (${plural(entry.bets, 'bet')}). What you have now is backed up first, so you can come back to it.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Restore', style: 'destructive', onPress: () => { void restore(entry); } },
      ],
    );
  }, [busy, isLoading, restore]);

  const screen = <Stack.Screen options={{ title: 'Backups', headerShown: true }} />;

  if (!entries || isLoading) {
    return (
      <View style={[styles.container, { alignItems: 'center', justifyContent: 'center' }]}>
        {screen}
        <ActivityIndicator color={Colors.gradientTeal} />
      </View>
    );
  }

  const lastCopy = reminder?.lastExport ? backupWhen(reminder.lastExport) : null;

  const header = (
    <View>
      <Text style={[styles.sectionTitle, { marginTop: 4 }]}>On this phone</Text>
      <View style={styles.card}>
        <Text style={styles.cardText}>
          Summr saves a copy of your bets, promos and settings here once a day, and before big changes like Reformat
          Bets, Tag Bets, imports and Delete All. The last {KEEP_DAILY} daily copies are kept. They’re deleted along with the app.
        </Text>
        <Pressable
          style={[styles.button, styles.buttonQuiet, !!busy && styles.disabled]}
          onPress={() => { void backUpNow(); }}
          disabled={!!busy}
          testID="backup-now"
        >
          {busy === 'now' ? <ActivityIndicator color={Colors.gradientTeal} /> : (
            <>
              <DatabaseBackup size={16} color={Colors.gradientTeal} />
              <Text style={[styles.buttonText, styles.buttonQuietText]}>Back Up Now</Text>
            </>
          )}
        </Pressable>
      </View>

      <Text style={styles.sectionTitle}>Off this phone</Text>
      <View style={styles.card}>
        <Text style={styles.cardStrong} testID="backup-last-copy">
          {lastCopy ? `Last saved: ${lastCopy}` : 'Not saved off this phone yet'}
        </Text>
        <Text style={styles.cardText}>
          Save a copy to Files or iCloud Drive so your bets are safe if the app is deleted or the phone is lost. To
          bring it back, choose it in Settings → Import Bets.
        </Text>
        <Pressable
          style={[styles.button, !!busy && styles.disabled]}
          onPress={() => { void saveCopy(); }}
          disabled={!!busy}
          testID="backup-save-copy"
        >
          {busy === 'copy' ? <ActivityIndicator color={Colors.white} /> : (
            <>
              <Share2 size={16} color={Colors.white} />
              <Text style={styles.buttonText}>Save a Copy</Text>
            </>
          )}
        </Pressable>
      </View>

      <Text style={styles.sectionTitle}>Backups</Text>
    </View>
  );

  return (
    <View style={styles.container}>
      {screen}
      <FlatList
        contentContainerStyle={styles.list}
        data={entries}
        keyExtractor={e => e.name}
        ListHeaderComponent={header}
        ListEmptyComponent={<Text style={styles.empty}>None yet — the first is saved today.</Text>}
        renderItem={({ item, index }) => (
          <View style={styles.row} testID={`backup-row-${index}`}>
            <ArchiveRestore size={18} color={Colors.textMuted} />
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{REASON_LABELS[item.reason]}</Text>
              <Text style={styles.rowSub}>{backupWhen(item.createdAt)} · {plural(item.bets, 'bet')}</Text>
            </View>
            <Pressable
              style={[styles.iconBtn, !!busy && styles.disabled]}
              onPress={() => { void saveCopy(item.name); }}
              disabled={!!busy}
              hitSlop={6}
              testID={`backup-share-${index}`}
            >
              <Share2 size={17} color={Colors.textSecondary} />
            </Pressable>
            <Pressable
              style={[styles.restoreBtn, !!busy && styles.disabled]}
              onPress={() => confirmRestore(item)}
              disabled={!!busy}
              testID={`backup-restore-${index}`}
            >
              {busy === item.name ? <ActivityIndicator color={Colors.gradientTeal} /> : <Text style={styles.restoreText}>Restore</Text>}
            </Pressable>
          </View>
        )}
      />
    </View>
  );
}
