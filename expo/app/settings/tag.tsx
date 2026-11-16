import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, FlatList, Pressable, ActivityIndicator, Alert } from 'react-native';
import { Text, TextInput } from '@/components/MonoText';
import { Stack } from 'expo-router';
import { Check, Plus, Undo2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Shadows, DarkShadows, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import RingKey, { ringKeyFace, useRingInk } from '@/components/premium/RingKey';
import BetCard from '@/components/BetCard';
import { applyChanges, revertChanges, betsIn } from '@/utils/reformat';
import {
  LEG_CHOICES, availableLeagues, findTagMatches, hasCriteria, parseMentions, suggestMentions, tagChanges,
  TagMatch, TagSearch,
} from '@/utils/tagging';
import {
  loadTagLog, saveTagLog, loadTagSearch, saveTagSearch, loadTagSkipped, saveTagSkipped, skipKey, TagBatch,
} from '@/utils/tagStore';
import { createBackup } from '@/utils/backups';

function makeStyles(C: ColorScheme, isDark: boolean) {
  const card = {
    backgroundColor: C.card,
    borderRadius: 16,
    ...(isDark ? { ...DarkShadows.card, ...DARK_CARD_BORDER } : Shadows.card),
  };
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: C.background },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: C.background },
    list: { padding: 16, paddingBottom: 24 },
    intro: { color: C.textMuted, fontSize: 13, lineHeight: 18, marginBottom: 4, marginLeft: 4 },
    sectionTitle: {
      color: C.textMuted, fontSize: 12, fontWeight: '600' as const, letterSpacing: 0.5,
      textTransform: 'uppercase' as const, marginTop: 18, marginBottom: 8, marginLeft: 4,
    },
    card: { ...card, padding: 14 },
    label: { color: C.textSecondary, fontSize: 13, fontWeight: '600' as const, marginBottom: 8 },
    labelGap: { marginTop: 16 },
    input: {
      color: C.inputText, fontSize: 15, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 10,
      borderWidth: 1, borderColor: C.inputBorder, backgroundColor: C.inputBg,
    },
    hint: { color: C.textMuted, fontSize: 12, lineHeight: 16, marginTop: 6 },
    modeRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
    modeBtn: {
      flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10, backgroundColor: C.cardLight,
      borderWidth: 1.5, borderColor: 'transparent',
    },
    modeBtnOn: { backgroundColor: C.chipActiveBg, borderColor: C.gradientTeal },
    modeText: { color: C.textSecondary, fontSize: 13, fontWeight: '600' as const },
    modeTextOn: { color: C.textPrimary },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    chip: {
      paddingHorizontal: 13, paddingVertical: 6, borderRadius: 10, backgroundColor: C.cardLight,
      borderWidth: 1.5, borderColor: 'transparent',
    },
    chipOn: { backgroundColor: C.chipActiveBg, borderColor: C.gradientTeal },
    chipText: { color: C.textSecondary, fontSize: 12, fontWeight: '600' as const },
    chipTextOn: { color: C.textPrimary },
    suggestLabel: { color: C.textMuted, fontSize: 12, marginTop: 12, marginBottom: 8 },
    suggestChip: {
      flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 9, paddingRight: 11, paddingVertical: 6,
      borderRadius: 10, backgroundColor: C.cardLight,
    },
    suggestCount: { color: C.textMuted, fontSize: 11, fontWeight: '600' as const },
    checkRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 18 },
    checkbox: {
      width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: C.border, backgroundColor: C.cardLight,
      alignItems: 'center', justifyContent: 'center', marginTop: 1,
    },
    checkboxOn: { backgroundColor: C.gradientTeal, borderColor: C.gradientTeal },
    checkText: { flex: 1 },
    checkTitle: { color: C.textPrimary, fontSize: 14, fontWeight: '600' as const },
    undoRow: { ...card, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, marginTop: 14 },
    undoText: { flex: 1, color: C.textSecondary, fontSize: 13 },
    undoBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, backgroundColor: C.cardLight },
    undoBtnText: { color: C.textSecondary, fontSize: 13, fontWeight: '600' as const },
    resultsHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 22, marginBottom: 10, marginHorizontal: 4 },
    resultsText: { color: C.textSecondary, fontSize: 12, fontWeight: '600' as const, letterSpacing: 0.4, textTransform: 'uppercase' as const },
    link: { color: C.gradientTeal, fontSize: 13, fontWeight: '600' as const },
    empty: { color: C.textMuted, fontSize: 14, lineHeight: 20, textAlign: 'center' as const, marginTop: 28, paddingHorizontal: 12 },
    noted: { opacity: 0.55 },
    notedText: { color: C.gradientTeal, fontSize: 11, fontWeight: '600' as const, marginTop: -4, marginBottom: 10, marginLeft: 6 },
    leftOutText: { color: C.textMuted, fontSize: 11, fontWeight: '600' as const, marginTop: -4, marginBottom: 10, marginLeft: 6 },
    footer: {
      padding: 16, paddingBottom: 28, backgroundColor: C.background,
      borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.tabBarBorder,
    },
    applyText: { fontSize: 16, fontWeight: '700' as const },
    disabled: { opacity: 0.5 },
  });
}

type Styles = ReturnType<typeof makeStyles>;

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

function shortDate(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

const toggled = <T,>(list: readonly T[], value: T): T[] => (list.includes(value) ? list.filter(v => v !== value) : [...list, value]);

function Chip({ label, on, onPress, testID, styles }: { label: string; on: boolean; onPress: () => void; testID: string; styles: Styles }) {
  return (
    <Pressable
      style={[styles.chip, on && styles.chipOn]}
      onPress={() => { void Haptics.selectionAsync(); onPress(); }}
      testID={testID}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

export default function TagScreen() {
  const Colors = useColors();
  const ink = useRingInk();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const { bets, editBets, isLoading, settings } = useApp();

  // Stored between visits: the last search, the bets left out of each tag,
  // and each tagging (to take back).
  const [search, setSearch] = useState<TagSearch | null>(null);
  const [mentionsText, setMentionsText] = useState('');
  const [log, setLog] = useState<TagBatch[] | null>(null);
  const [skipped, setSkipped] = useState<Record<string, string[]>>({});
  useEffect(() => {
    let live = true;
    void Promise.all([loadTagSearch(), loadTagLog(), loadTagSkipped()]).then(([s, l, k]) => {
      if (!live) return;
      setSearch(s);
      setMentionsText(s.mentions.join(', '));
      setLog(l);
      setSkipped(k);
    });
    return () => { live = false; };
  }, []);

  // Remembered as it's changed, and on the way out, so next time it's ready.
  const latest = useRef<TagSearch | null>(null);
  latest.current = search;
  useEffect(() => {
    if (!search) return;
    const t = setTimeout(() => { void saveTagSearch(search).catch(() => {}); }, 400);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => () => {
    if (latest.current) void saveTagSearch(latest.current).catch(() => {});
  }, []);

  const update = useCallback((patch: Partial<TagSearch>) => {
    setSearch(s => (s ? { ...s, ...patch } : s));
  }, []);

  // Found as typed, a moment behind the keys. Tagging waits for it to catch
  // up, so what's tagged is exactly what's shown.
  const found = useDeferredValue(search);
  const caughtUp = found === search;
  const active = !!found && hasCriteria(found);
  const matches = useMemo(
    () => (found && active && !isLoading ? findTagMatches(bets, found) : []),
    [found, active, isLoading, bets],
  );
  const suggestions = useMemo(() => (found ? suggestMentions(matches, found.mentions, 10) : []), [found, matches]);
  // The leagues the bets are in — and any picked last time, so none is picked out of sight.
  const pickedLeagues = search?.leagues;
  const leagues = useMemo(() => {
    const out = availableLeagues(bets);
    (pickedLeagues ?? []).forEach(l => { if (!out.includes(l)) out.push(l); });
    return out;
  }, [bets, pickedLeagues]);
  const tag = search?.tag.trim() ?? '';
  const foundTag = found?.tag.trim() ?? '';

  // Every bet found starts ticked, but for any left out of this tag before;
  // a bet ticked or unticked here stays as the user left it, shown or not.
  const leftOut = useMemo(() => new Set(skipped[skipKey(foundTag)] ?? []), [skipped, foundTag]);
  const [choices, setChoices] = useState<Map<string, boolean>>(new Map());
  const isTicked = useCallback(
    (m: TagMatch) => !m.alreadyTagged && (choices.get(m.bet.id) ?? !leftOut.has(m.bet.id)),
    [choices, leftOut],
  );
  const tickable = useMemo(() => matches.filter(m => !m.alreadyTagged), [matches]);
  const picked = useMemo(() => new Set(tickable.filter(isTicked).map(m => m.bet.id)), [tickable, isTicked]);
  const noted = matches.length - tickable.length;
  const allTicked = picked.size === tickable.length;
  const [busy, setBusy] = useState(false);
  const ready = caughtUp && active && foundTag !== '' && picked.size > 0;

  const toggleBet = useCallback((m: TagMatch) => {
    if (m.alreadyTagged) return;
    setChoices(prev => new Map(prev).set(m.bet.id, !isTicked(m)));
  }, [isTicked]);

  const toggleAll = useCallback(() => {
    void Haptics.selectionAsync();
    setChoices(prev => {
      const next = new Map(prev);
      tickable.forEach(m => next.set(m.bet.id, !allTicked));
      return next;
    });
  }, [allTicked, tickable]);

  const changeMentions = useCallback((text: string) => {
    setMentionsText(text);
    update({ mentions: parseMentions(text) });
  }, [update]);

  const addMention = useCallback((name: string) => {
    void Haptics.selectionAsync();
    const next = [...parseMentions(mentionsText), name];
    setMentionsText(next.join(', '));
    update({ mentions: next });
  }, [mentionsText, update]);

  // A backup before the first tagging of a visit, to go back to from Settings → Backups.
  const backedUp = useRef(false);

  const apply = useCallback(async () => {
    if (!found || !log || busy || !ready) return;
    // The bets shown and ticked, with the notes shown on them.
    const changes = tagChanges(matches, picked);
    if (changes.length === 0) return;
    setBusy(true);
    const logBefore = log;
    try {
      if (!backedUp.current) {
        backedUp.current = true;
        await createBackup('tag');
      }
      // Written down before any bet is touched: whatever happens next, it can be taken back.
      const { applied } = applyChanges(bets, changes);
      if (applied.length > 0) {
        const nextLog = [...log, { at: new Date().toISOString(), tag: foundTag, changes: applied }];
        await saveTagLog(nextLog);
        try {
          await editBets(current => applyChanges(current, applied).bets);
        } catch (e) {
          await saveTagLog(logBefore).catch(() => {});
          throw e;
        }
        setLog(nextLog);
      }
      void saveTagSearch(found).catch(() => {});
      // The ones shown unticked are left out of this tag, and start unticked next time.
      const key = skipKey(foundTag);
      const taggedIds = new Set(applied.map(c => c.betId));
      const unpicked = tickable.filter(m => !picked.has(m.bet.id)).map(m => m.bet.id);
      const nextSkipped = {
        ...skipped,
        [key]: Array.from(new Set([...(skipped[key] ?? []), ...unpicked])).filter(id => !taggedIds.has(id)),
      };
      setSkipped(nextSkipped);
      void saveTagSkipped(nextSkipped).catch(e => console.error('[Tag] left-out bets not saved', e));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      console.error('[Tag] apply failed', e);
      Alert.alert('Couldn’t save', 'Nothing was changed. Try again.');
    } finally {
      setBusy(false);
    }
  }, [found, log, busy, ready, matches, picked, bets, foundTag, editBets, tickable, skipped]);

  const undoLast = useCallback(async () => {
    if (!log || busy || log.length === 0) return;
    const batch = log[log.length - 1];
    const nextLog = log.slice(0, -1);
    setBusy(true);
    try {
      // Each note only where it still reads what it was changed to: an edit made since stays.
      const { reverted } = revertChanges(bets, batch.changes);
      await editBets(current => revertChanges(current, batch.changes).bets);
      // The notes are back. The log only records them: a failure to write it
      // down leaves an entry whose Undo finds nothing left to do.
      setLog(nextLog);
      await saveTagLog(nextLog).catch(e => console.error('[Tag] log not saved', e));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      const edited = betsIn(batch.changes.filter(c => !reverted.includes(c)));
      if (edited > 0) {
        Alert.alert('Some left as they are', `${plural(edited, 'bet')} had been edited since, so ${edited === 1 ? 'it was' : 'they were'} left as ${edited === 1 ? 'it is' : 'they are'}.`);
      }
    } catch (e) {
      console.error('[Tag] undo failed', e);
      Alert.alert('Couldn’t undo', 'Nothing was changed. Try again.');
    } finally {
      setBusy(false);
    }
  }, [log, busy, bets, editBets]);

  const screen = <Stack.Screen options={{ title: 'Tag Bets', headerShown: true }} />;

  if (!search || !log || isLoading) {
    return (
      <View style={styles.center}>
        {screen}
        <ActivityIndicator color={Colors.gradientTeal} />
      </View>
    );
  }

  const lastBatch = log[log.length - 1];

  const header = (
    <View>
      <Text style={styles.intro}>
        Find saved bets and add a note to the ones you pick. Nothing changes until you tap Tag, and a tagging can be undone.
      </Text>

      <Text style={styles.sectionTitle}>Note</Text>
      <View style={styles.card}>
        <TextInput
          style={styles.input}
          value={search.tag}
          onChangeText={t => update({ tag: t })}
          placeholder="The Conglomerate"
          placeholderTextColor={Colors.textMuted}
          autoCorrect={false}
          returnKeyType="done"
          testID="tag-note"
        />
        <View style={styles.modeRow}>
          {([false, true] as const).map(replace => (
            <Pressable
              key={replace ? 'replace' : 'add'}
              style={[styles.modeBtn, search.replace === replace && styles.modeBtnOn]}
              onPress={() => { void Haptics.selectionAsync(); update({ replace }); }}
              testID={replace ? 'tag-mode-replace' : 'tag-mode-add'}
            >
              <Text style={[styles.modeText, search.replace === replace && styles.modeTextOn]}>
                {replace ? 'Replace Notes' : 'Add to Notes'}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.hint}>
          {search.replace
            ? 'Becomes the bet’s only note. A bet that has it already keeps its others.'
            : 'Added as a note of its own, ahead of any notes already there.'}
        </Text>
      </View>

      <Text style={styles.sectionTitle}>Find</Text>
      <View style={styles.card}>
        <Text style={styles.label}>Legs</Text>
        <View style={styles.chips}>
          {LEG_CHOICES.map(c => (
            <Chip key={c.legs} label={c.label} on={search.legs.includes(c.legs)} styles={styles}
              onPress={() => update({ legs: toggled(search.legs, c.legs) })} testID={`tag-legs-${c.legs}`} />
          ))}
        </View>

        {leagues.length > 0 ? (
          <>
            <Text style={[styles.label, styles.labelGap]}>Leagues</Text>
            <View style={styles.chips}>
              {leagues.map(l => (
                <Chip key={l} label={l} on={search.leagues.includes(l)} styles={styles}
                  onPress={() => update({ leagues: toggled(search.leagues, l) })} testID={`tag-league-${l}`} />
              ))}
            </View>
          </>
        ) : null}

        <Text style={[styles.label, styles.labelGap]}>Teams or players</Text>
        <TextInput
          style={styles.input}
          value={mentionsText}
          onChangeText={changeMentions}
          placeholder="Chiefs, Kansas"
          placeholderTextColor={Colors.textMuted}
          autoCorrect={false}
          autoCapitalize="words"
          clearButtonMode="while-editing"
          returnKeyType="done"
          testID="tag-mentions"
        />
        <Text style={styles.hint}>Any of them, separated by commas.</Text>
        {suggestions.length > 0 ? (
          <>
            <Text style={styles.suggestLabel}>Also in these parlays — tap to look for them too</Text>
            <View style={styles.chips}>
              {suggestions.map((s, i) => (
                <Pressable key={s.name} style={styles.suggestChip} onPress={() => addMention(s.name)} testID={`tag-suggest-${i}`}>
                  <Plus size={12} color={Colors.gradientTeal} strokeWidth={2.5} />
                  <Text style={styles.chipText}>{s.name}</Text>
                  <Text style={styles.suggestCount}>{s.count}</Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}

        <Pressable
          style={styles.checkRow}
          onPress={() => { void Haptics.selectionAsync(); update({ sameGame: !search.sameGame }); }}
          testID="tag-same-game"
        >
          <View style={[styles.checkbox, search.sameGame && styles.checkboxOn]}>
            {search.sameGame ? <Check size={14} color={Colors.white} strokeWidth={3} /> : null}
          </View>
          <View style={styles.checkText}>
            <Text style={styles.checkTitle}>Same game parlays only</Text>
            <Text style={styles.hint}>Leaves out singles, and parlays naming more than two teams.</Text>
          </View>
        </Pressable>
      </View>

      {lastBatch ? (
        <View style={styles.undoRow}>
          <Text style={styles.undoText} numberOfLines={2}>
            “{lastBatch.tag}” added to {plural(betsIn(lastBatch.changes), 'bet')} · {shortDate(lastBatch.at)}
          </Text>
          <Pressable style={[styles.undoBtn, busy && styles.disabled]} disabled={busy} onPress={() => { void undoLast(); }} testID="tag-undo">
            <Undo2 size={14} color={Colors.textSecondary} />
            <Text style={styles.undoBtnText}>Undo</Text>
          </Pressable>
        </View>
      ) : null}

      {active && matches.length > 0 ? (
        <View style={styles.resultsHead}>
          <Text style={styles.resultsText} testID="tag-count">
            {plural(matches.length, 'bet')} found{noted > 0 ? ` · ${noted.toLocaleString('en-US')} already noted` : ''}
          </Text>
          {tickable.length > 0 ? (
            <Pressable onPress={toggleAll} hitSlop={8} testID="tag-toggle-all">
              <Text style={styles.link}>{allTicked ? 'Untick all' : 'Tick all'}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  const applyLabel = !tag ? 'Type a note to add'
    : !active ? 'Find bets to tag'
    : picked.size === 0 ? 'Nothing ticked'
    : `Tag ${plural(picked.size, 'Bet')}`;

  return (
    <View style={styles.container}>
      {screen}
      <FlatList
        contentContainerStyle={styles.list}
        data={matches}
        keyExtractor={m => m.bet.id}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <Text style={styles.empty} testID="tag-empty">
            {active ? 'No bets found.' : 'Pick the legs, leagues, or teams and players to look for.'}
          </Text>
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={8}
        renderItem={({ item }) => {
          const ticked = picked.has(item.bet.id);
          // Shown as it'll be: ticked, with its note tagged.
          const shown = ticked && foundTag && item.after !== (item.bet.note ?? '') ? { ...item.bet, note: item.after } : item.bet;
          return (
            <View style={item.alreadyTagged ? styles.noted : undefined}>
              <BetCard
                bet={shown}
                trackingMode={settings.trackingMode}
                unitSize={settings.unitSize}
                privacyMode={settings.privacyMode}
                selectMode
                isSelected={ticked || item.alreadyTagged}
                onPress={() => toggleBet(item)}
              />
              {item.alreadyTagged ? <Text style={styles.notedText}>Already noted</Text>
                : !ticked && leftOut.has(item.bet.id) ? <Text style={styles.leftOutText}>Left out last time</Text>
                : null}
            </View>
          );
        }}
      />
      <View style={styles.footer}>
        <RingKey
          onPress={() => { void apply(); }}
          disabled={busy || !ready}
          unavailable={!busy && !ready}
          contentStyle={ringKeyFace}
          accessibilityRole="button"
          testID="tag-apply"
        >
          {busy ? <ActivityIndicator color={ink.soft} /> : <Text style={[styles.applyText, { color: ink.ink }]} testID="tag-apply-label">{applyLabel}</Text>}
        </RingKey>
      </View>
    </View>
  );
}
