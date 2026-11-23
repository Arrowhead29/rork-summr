import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, FlatList, Pressable, ActivityIndicator, Alert } from 'react-native';
import { Text, TextInput } from '@/components/MonoText';
import { Stack } from 'expo-router';
import { ArrowRight, Check, Pencil, Undo2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Shadows, DarkShadows, DARK_CARD_BORDER, ColorScheme } from '@/constants/colors';
import { useColors, useIsDark } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import RingKey, { ringKeyFace, useRingInk } from '@/components/premium/RingKey';
import {
  proposeChanges, groupChanges, applyChanges, revertChanges, changeKey, betsIn,
  ChangePair, FieldChange, ReformatRule,
} from '@/utils/reformat';
import { loadLog, saveLog, loadSkipped, saveSkipped, ReformatBatch } from '@/utils/reformatStore';
import { createBackup } from '@/utils/backups';
import { formatNumber } from '@/utils/calculations';

const FIELD_NAMES: Record<FieldChange['field'], string> = { betType: 'Line', team: 'Team', note: 'Note' };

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
    intro: { color: C.textMuted, fontSize: 13, lineHeight: 18, marginBottom: 14, marginLeft: 4 },
    progressRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, marginHorizontal: 4 },
    progress: { color: C.textSecondary, fontSize: 12, fontWeight: '600' as const, letterSpacing: 0.4, textTransform: 'uppercase' as const },
    undoLink: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    undoLinkText: { color: C.gradientTeal, fontSize: 13, fontWeight: '600' as const },
    card: { ...card, padding: 16, marginBottom: 12 },
    title: { color: C.textPrimary, fontSize: 18, fontWeight: '700' as const },
    example: { color: C.textMuted, fontSize: 13, marginTop: 4 },
    counts: { color: C.textSecondary, fontSize: 13, marginTop: 10 },
    pairRow: {
      ...card, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 12,
      paddingVertical: 10, paddingHorizontal: 12, marginBottom: 6,
    },
    pairText: { flex: 1 },
    field: { color: C.textMuted, fontSize: 11, fontWeight: '600' as const, letterSpacing: 0.3, textTransform: 'uppercase' as const },
    before: { color: C.textMuted, fontSize: 14, textDecorationLine: 'line-through' as const, marginTop: 2 },
    afterRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
    after: { color: C.textPrimary, fontSize: 15, fontWeight: '600' as const, flexShrink: 1 },
    afterEdited: { color: C.gradientTeal },
    afterInput: {
      flex: 1, color: C.inputText, fontSize: 15, fontWeight: '600' as const, paddingVertical: 4, paddingHorizontal: 8,
      borderRadius: 8, borderWidth: 1, borderColor: C.gradientTeal, backgroundColor: C.inputBg,
    },
    betsCount: { color: C.textSecondary, fontSize: 13, fontWeight: '600' as const, minWidth: 44, textAlign: 'right' as const },
    checkbox: {
      width: 24, height: 24, borderRadius: 7, borderWidth: 1.5, borderColor: C.border, backgroundColor: C.cardLight,
      alignItems: 'center', justifyContent: 'center',
    },
    checkboxOn: { backgroundColor: C.gradientTeal, borderColor: C.gradientTeal },
    unticked: { opacity: 0.45 },
    footer: {
      flexDirection: 'row', gap: 10, padding: 16, paddingBottom: 28, backgroundColor: C.background,
      borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: C.tabBarBorder,
    },
    skipBtn: { flex: 1, borderRadius: 12, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.cardLight },
    skipText: { color: C.textSecondary, fontSize: 15, fontWeight: '600' as const },
    applyKey: { flex: 2 },
    applyText: { fontSize: 16, fontWeight: '700' as const },
    disabled: { opacity: 0.5 },
    doneHead: { alignItems: 'center', paddingTop: 24 },
    doneTitle: { color: C.textPrimary, fontSize: 20, fontWeight: '700' as const, textAlign: 'center' as const },
    doneText: { color: C.textSecondary, fontSize: 14, lineHeight: 20, textAlign: 'center' as const, marginTop: 8 },
    doneBtn: { marginTop: 18, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 20, backgroundColor: C.cardLight },
    doneBtnText: { color: C.gradientTeal, fontSize: 15, fontWeight: '600' as const },
    sectionTitle: {
      alignSelf: 'flex-start', color: C.textMuted, fontSize: 12, fontWeight: '600' as const, letterSpacing: 0.5,
      textTransform: 'uppercase' as const, marginTop: 28, marginBottom: 8, marginLeft: 4,
    },
    logRow: { ...card, flexDirection: 'row', alignItems: 'center', padding: 14, marginBottom: 8 },
    logText: { flex: 1 },
    logTitle: { color: C.textPrimary, fontSize: 15, fontWeight: '600' as const },
    logSub: { color: C.textMuted, fontSize: 12, marginTop: 2 },
    undoBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, backgroundColor: C.cardLight },
    undoBtnText: { color: C.textSecondary, fontSize: 13, fontWeight: '600' as const },
    undoAll: { alignSelf: 'center', marginTop: 8, paddingVertical: 10 },
    undoAllText: { color: C.loss, fontSize: 14, fontWeight: '600' as const },
  });
}

type Styles = ReturnType<typeof makeStyles>;

function shortDate(iso: string): string {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** The same field of the same bet or leg. */
const sameField = (a: FieldChange, b: FieldChange) => a.betId === b.betId && a.legId === b.legId && a.field === b.field;

/** One change on a question: the text before, what it becomes, and how many bets it's on. */
function PairRow({ pair, index, ticked, edited, editing, onToggle, onEdit, onDraft, onDone, styles, Colors }: {
  pair: ChangePair;
  index: number;
  ticked: boolean;
  edited: string | undefined;
  editing: boolean;
  onToggle: () => void;
  onEdit: () => void;
  onDraft: (text: string) => void;
  onDone: () => void;
  styles: Styles;
  Colors: ColorScheme;
}) {
  const shown = edited ?? pair.after;
  return (
    <View style={styles.pairRow} testID={`reformat-pair-${index}`}>
      <Pressable onPress={onToggle} hitSlop={8} testID={`reformat-tick-${index}`}
        style={[styles.checkbox, ticked && styles.checkboxOn]}>
        {ticked ? <Check size={15} color={Colors.white} strokeWidth={3} /> : null}
      </Pressable>
      <View style={[styles.pairText, !ticked && styles.unticked]}>
        <Text style={styles.field}>{FIELD_NAMES[pair.field]}</Text>
        <Text style={styles.before} numberOfLines={2}>{pair.before}</Text>
        <View style={styles.afterRow}>
          <ArrowRight size={13} color={Colors.gradientTeal} />
          {editing ? (
            // Kept as it's typed, so Apply takes it even with the box still open.
            <TextInput
              style={styles.afterInput}
              value={shown}
              onChangeText={onDraft}
              onSubmitEditing={onDone}
              onBlur={onDone}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              testID={`reformat-edit-input-${index}`}
            />
          ) : (
            <>
              <Text style={[styles.after, edited !== undefined && styles.afterEdited]} numberOfLines={2}>{shown}</Text>
              <Pressable onPress={onEdit} hitSlop={8} testID={`reformat-edit-${index}`}>
                <Pencil size={13} color={Colors.textMuted} />
              </Pressable>
            </>
          )}
        </View>
      </View>
      <Text style={styles.betsCount}>{pair.bets === 1 ? '1 bet' : `×${pair.bets.toLocaleString('en-US')}`}</Text>
    </View>
  );
}

export default function ReformatScreen() {
  const Colors = useColors();
  const ink = useRingInk();
  const isDark = useIsDark();
  const styles = useMemo(() => makeStyles(Colors, isDark), [Colors, isDark]);
  const { bets, editBets, isLoading } = useApp();

  // Stored between visits: what was changed (to take back), what was skipped.
  const [log, setLog] = useState<ReformatBatch[] | null>(null);
  const [skipped, setSkipped] = useState<Set<string> | null>(null);
  // Worked out a frame after the screen opens, so it slides in smoothly.
  const [started, setStarted] = useState(false);
  useEffect(() => {
    let live = true;
    void Promise.all([loadLog(), loadSkipped()]).then(([l, s]) => {
      if (!live) return;
      setLog(l);
      setSkipped(s);
    });
    const t = setTimeout(() => setStarted(true), 0);
    return () => { live = false; clearTimeout(t); };
  }, []);

  // Going back over the skipped ones, and the questions passed by this visit.
  const [reviewSkipped, setReviewSkipped] = useState(false);
  const [passed, setPassed] = useState<Set<ReformatRule>>(new Set());
  const [answered, setAnswered] = useState(0);
  const [changedBets, setChangedBets] = useState(0);
  const [busy, setBusy] = useState(false);

  // Not until the bets are in: an empty list read too early would say there's nothing to do.
  const proposals = useMemo(() => (started && !isLoading ? proposeChanges(bets) : null), [started, isLoading, bets]);
  const groups = useMemo(() => {
    if (!proposals || !skipped) return null;
    const pending = proposals.filter(c => skipped.has(changeKey(c)) === reviewSkipped);
    return groupChanges(pending).filter(g => !passed.has(g.rule));
  }, [proposals, skipped, reviewSkipped, passed]);
  const skippedCount = useMemo(
    () => (proposals && skipped ? betsIn(proposals.filter(c => skipped.has(changeKey(c)))) : 0),
    [proposals, skipped],
  );
  const group = groups?.[0] ?? null;

  // What the user does to the question in front of them: untick a change, reword one.
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  useEffect(() => {
    setExcluded(new Set());
    setEdits({});
    setEditing(null);
  }, [group?.rule, reviewSkipped]);

  /** Each ticked change, with the wording the user gave it if they reworded it. */
  const chosen = useMemo(() => {
    if (!group) return [] as FieldChange[];
    return group.pairs
      .filter(p => !excluded.has(p.key))
      .flatMap(p => {
        const worded = edits[p.key]?.trim();
        return p.changes.map(c => ({ ...c, after: worded ? worded : c.after }));
      })
      .filter(c => c.after !== c.before);
  }, [group, excluded, edits]);
  const chosenBets = useMemo(() => betsIn(chosen), [chosen]);

  const toggle = useCallback((key: string) => {
    void Haptics.selectionAsync();
    setExcluded(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const draft = useCallback((pair: ChangePair, text: string) => {
    setEdits(prev => ({ ...prev, [pair.key]: text }));
  }, []);

  const doneEditing = useCallback((pair: ChangePair) => {
    setEdits(prev => {
      const value = prev[pair.key]?.trim();
      if (value && value !== pair.after) return prev;
      const next = { ...prev };
      delete next[pair.key];
      return next;
    });
    setEditing(null);
  }, []);

  const rememberSkipped = useCallback(async (add: FieldChange[], remove: FieldChange[]) => {
    if (!skipped) return;
    const next = new Set(skipped);
    add.forEach(c => next.add(changeKey(c)));
    remove.forEach(c => next.delete(changeKey(c)));
    setSkipped(next);
    // Forgetting a skip only means being asked again: not worth stopping for.
    await saveSkipped(next).catch(e => console.error('[Reformat] skipped not saved', e));
  }, [skipped]);

  // A backup before the first change of a visit: everything as it was before
  // any of it, to go back to from Settings → Backups.
  const backedUp = useRef(false);

  const apply = useCallback(async () => {
    if (!group || !log || busy) return;
    setBusy(true);
    const logBefore = log;
    try {
      if (!backedUp.current) {
        backedUp.current = true;
        await createBackup('reformat');
      }
      // What will change, worked out first and written down before any bet
      // is touched: whatever happens next, it can be taken back.
      const { bets: after, applied } = applyChanges(bets, chosen);
      if (applied.length > 0) {
        const nextLog = [...log, { at: new Date().toISOString(), rule: group.rule, title: group.title, changes: applied }];
        await saveLog(nextLog);
        try {
          await editBets(current => applyChanges(current, applied).bets);
        } catch (e) {
          await saveLog(logBefore).catch(() => {});
          throw e;
        }
        setLog(nextLog);
      }
      // Unticked ones aren't asked again; skipped ones said yes to now are no
      // longer skipped. And a change worded the user's own way is how they
      // want it: nothing's asked about it again, not even to put their
      // wording in the format.
      const left = group.pairs.filter(p => excluded.has(p.key)).flatMap(p => p.changes);
      const taken = group.pairs.filter(p => !excluded.has(p.key)).flatMap(p => p.changes);
      const reworded = applied.filter(c => group.pairs.some(p => !!edits[p.key]?.trim() && p.changes.some(o => sameField(o, c))));
      const touched = new Set(reworded.map(c => c.betId));
      const settled = proposeChanges(after.filter(b => touched.has(b.id)))
        .filter(c => reworded.some(r => sameField(r, c) && r.after === c.before));
      await rememberSkipped([...left, ...settled], taken);
      setAnswered(a => a + 1);
      setChangedBets(n => n + betsIn(applied));
      setPassed(prev => new Set(prev).add(group.rule));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      console.error('[Reformat] apply failed', e);
      Alert.alert('Couldn’t save', 'Nothing was changed. Try again.');
    } finally {
      setBusy(false);
    }
  }, [group, log, busy, bets, editBets, chosen, excluded, edits, rememberSkipped]);

  const skip = useCallback(async () => {
    if (!group || busy) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!reviewSkipped) await rememberSkipped(group.changes, []);
    setAnswered(a => a + 1);
    setPassed(prev => new Set(prev).add(group.rule));
  }, [group, busy, reviewSkipped, rememberSkipped]);

  /** Takes back the given answers, newest first; each change only where it's still as it was left. */
  const undo = useCallback(async (batches: ReformatBatch[]) => {
    if (!log || busy || batches.length === 0) return;
    // A later answer changed some of the same fields again: it has to go first,
    // or this one would find nothing it recognises and the original be lost.
    const oldest = Math.min(...batches.map(b => log.indexOf(b)));
    const blocking = log.slice(oldest + 1).filter(later => !batches.includes(later)).find(later =>
      later.changes.some(l => batches.some(b => b.changes.some(c => sameField(c, l) && c.after === l.before))));
    if (blocking) {
      Alert.alert('Undo the later one first', `“${blocking.title}” changed some of the same bets afterwards. Undo it, then this.`);
      return;
    }
    setBusy(true);
    try {
      const changes = batches.flatMap(b => b.changes);
      const { reverted } = revertChanges(bets, changes);
      await editBets(current => revertChanges(current, changes).bets);
      // The bets are back. The log only records them: a failure to write it
      // down leaves an entry whose Undo finds nothing left to do.
      const nextLog = log.filter(b => !batches.includes(b));
      setLog(nextLog);
      await saveLog(nextLog).catch(e => console.error('[Reformat] log not saved', e));
      // Taken back, they can be asked about again.
      setPassed(new Set());
      setAnswered(0);
      setChangedBets(0);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      const edited = betsIn(changes.filter(c => !reverted.includes(c)));
      if (edited > 0) {
        Alert.alert('Some left as they are', `${plural(edited, 'bet')} had been edited since, so ${edited === 1 ? 'it was' : 'they were'} left as ${edited === 1 ? 'it is' : 'they are'}.`);
      }
    } catch (e) {
      console.error('[Reformat] undo failed', e);
      Alert.alert('Couldn’t undo', 'Nothing was changed. Try again.');
    } finally {
      setBusy(false);
    }
  }, [log, busy, bets, editBets]);

  const confirmUndoAll = useCallback(() => {
    if (!log || log.length === 0) return;
    Alert.alert(
      'Undo all reformatting?',
      `Puts back how ${plural(betsIn(log.flatMap(b => b.changes)), 'bet')} read before. Anything you've edited by hand since is kept.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Undo All', style: 'destructive', onPress: () => { void undo(log); } },
      ],
    );
  }, [log, undo]);

  const screen = <Stack.Screen options={{ title: 'Reformat Bets', headerShown: true }} />;

  if (!groups || !log) {
    return (
      <View style={styles.center}>
        {screen}
        <ActivityIndicator color={Colors.gradientTeal} />
      </View>
    );
  }

  const lastBatch = log[log.length - 1];

  if (!group) {
    const recent = [...log].reverse().slice(0, 20);
    const anything = answered > 0 || skippedCount > 0;
    return (
      <View style={styles.container}>
        {screen}
        <FlatList
          contentContainerStyle={styles.list}
          data={recent}
          keyExtractor={(b, i) => `${b.at}-${i}`}
          ListHeaderComponent={
            <View style={styles.doneHead} testID="reformat-done">
              <Text style={styles.doneTitle}>
                {reviewSkipped ? 'That’s all the skipped ones' : anything ? 'All done' : 'Nothing to reformat'}
              </Text>
              <Text style={styles.doneText}>
                {changedBets > 0 ? `${plural(changedBets, 'bet')} changed. ` : ''}
                {reviewSkipped
                  ? 'Anything you skipped again stays as it is.'
                  : anything
                    ? 'Your saved bets are in the new format, apart from anything you skipped.'
                    : 'Your saved bets are already in the new format.'}
              </Text>
              {reviewSkipped ? (
                <Pressable style={styles.doneBtn} onPress={() => { setReviewSkipped(false); setPassed(new Set()); }}>
                  <Text style={styles.doneBtnText}>Done</Text>
                </Pressable>
              ) : skippedCount > 0 ? (
                <Pressable
                  style={styles.doneBtn}
                  onPress={() => { setReviewSkipped(true); setPassed(new Set()); setAnswered(0); }}
                  testID="reformat-review-skipped"
                >
                  <Text style={styles.doneBtnText}>Review skipped changes ({plural(skippedCount, 'bet')})</Text>
                </Pressable>
              ) : null}
              {recent.length > 0 ? <Text style={styles.sectionTitle}>Changes made</Text> : null}
            </View>
          }
          renderItem={({ item, index }) => (
            <View style={styles.logRow}>
              <View style={styles.logText}>
                <Text style={styles.logTitle}>{item.title}</Text>
                <Text style={styles.logSub}>{plural(betsIn(item.changes), 'bet')} · {shortDate(item.at)}</Text>
              </View>
              <Pressable style={[styles.undoBtn, busy && styles.disabled]} disabled={busy}
                onPress={() => { void undo([item]); }} testID={`reformat-undo-${index}`}>
                <Undo2 size={14} color={Colors.textSecondary} />
                <Text style={styles.undoBtnText}>Undo</Text>
              </Pressable>
            </View>
          )}
          ListFooterComponent={log.length > 1 ? (
            <Pressable style={styles.undoAll} onPress={confirmUndoAll} disabled={busy} testID="reformat-undo-all">
              <Text style={styles.undoAllText}>Undo All Reformatting</Text>
            </Pressable>
          ) : undefined}
        />
      </View>
    );
  }

  const total = answered + groups.length;

  const header = (
    <View>
      {answered === 0 && !reviewSkipped ? (
        <Text style={styles.intro}>
          Puts your saved bets in the format scanned bets get. Each kind of change is one question, with every change it
          would make listed under it: untick any you don’t want, or tap the pencil to word one your way. Nothing changes
          until you apply it, and anything applied can be undone.
        </Text>
      ) : null}
      <View style={styles.progressRow}>
        <Text style={styles.progress}>
          {reviewSkipped ? 'Skipped · ' : ''}{`${formatNumber(answered + 1)} of ${formatNumber(total)}`}
        </Text>
        {lastBatch && !reviewSkipped ? (
          <Pressable style={styles.undoLink} onPress={() => { void undo([lastBatch]); }} disabled={busy} testID="reformat-undo-last">
            <Undo2 size={14} color={Colors.gradientTeal} />
            <Text style={styles.undoLinkText}>Undo last</Text>
          </Pressable>
        ) : null}
      </View>
      <View style={styles.card}>
        <Text style={styles.title} testID="reformat-title">{group.title}</Text>
        <Text style={styles.example}>{group.example}</Text>
        <Text style={styles.counts}>
          {plural(group.bets, 'bet')} · {plural(group.pairs.length, 'different change')}
        </Text>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      {screen}
      <FlatList
        contentContainerStyle={styles.list}
        data={group.pairs}
        keyExtractor={p => p.key}
        ListHeaderComponent={header}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={15}
        renderItem={({ item, index }) => (
          <PairRow
            pair={item}
            index={index}
            ticked={!excluded.has(item.key)}
            edited={edits[item.key]}
            editing={editing === item.key}
            onToggle={() => toggle(item.key)}
            onEdit={() => setEditing(item.key)}
            onDraft={text => draft(item, text)}
            onDone={() => doneEditing(item)}
            styles={styles}
            Colors={Colors}
          />
        )}
      />
      <View style={styles.footer}>
        <Pressable style={[styles.skipBtn, busy && styles.disabled]} onPress={() => { void skip(); }} disabled={busy} testID="reformat-skip">
          <Text style={styles.skipText}>Skip</Text>
        </Pressable>
        <RingKey
          onPress={() => { void apply(); }}
          disabled={busy || chosenBets === 0}
          unavailable={!busy && chosenBets === 0}
          style={styles.applyKey}
          contentStyle={ringKeyFace}
          accessibilityRole="button"
          testID="reformat-apply"
        >
          {busy ? <ActivityIndicator color={ink.soft} /> : (
            <Text style={[styles.applyText, { color: ink.ink }]}>{chosenBets === 0 ? 'Nothing ticked' : `Change ${plural(chosenBets, 'Bet')}`}</Text>
          )}
        </RingKey>
      </View>
    </View>
  );
}
