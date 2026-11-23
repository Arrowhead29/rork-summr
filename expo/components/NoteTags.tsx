import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Pressable, StyleSheet, StyleProp, TextStyle, Keyboard } from 'react-native';
import type { ScrollViewInstance } from 'react-native';
import { Text, TextInput } from '@/components/MonoText';
import { Plus, X } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { ColorScheme } from '@/constants/colors';
import { useColors } from '@/providers/ThemeProvider';
import { joinNotes, sameNote, splitNotes, suggestNotes } from '@/utils/notes';
import { WellInput } from '@/components/premium/Well';

interface NoteTagsProps {
  /** The bet's notes, as it keeps them: "The Conglomerate · 30% Boost". */
  value: string;
  onChange: (value: string) => void;
  /** What's typed and not added yet. The sheet keeps it, so Save adds it too. */
  draft: string;
  onChangeDraft: (text: string) => void;
  /** Notes on other bets, the most used first, offered while typing. */
  known: readonly string[];
  /** The sheet's own text box look. */
  inputStyle: StyleProp<TextStyle>;
  placeholderTextColor: string;
  /**
   * The sheet's scroll view, when the notes are the last thing in it before
   * Save: kept scrolled to the end while a note's typed, so the box and what's
   * offered under it stay above the keyboard.
   */
  scrollRef?: React.RefObject<ScrollViewInstance | null>;
  /** The box pressed into the sheet, as Add Bet's fields are. */
  well?: boolean;
  testID?: string;
}

/**
 * A bet's notes: each one a chip, with a box to add another. Return or + adds
 * what's typed; notes on other bets come up to pick from. × takes one off, and
 * tapping one puts it back in the box to change it.
 */
export default function NoteTags({
  value, onChange, draft, onChangeDraft, known, inputStyle, placeholderTextColor, scrollRef, well = false, testID = 'note',
}: NoteTagsProps) {
  const Input = well ? WellInput : TextInput;
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const notes = useMemo(() => splitNotes(value), [value]);
  const [focused, setFocused] = useState(false);
  const typed = draft.trim();
  const inputRef = useRef<TextInput>(null);
  const height = useRef(0);

  const reveal = useCallback(() => { scrollRef?.current?.scrollToEnd({ animated: true }); }, [scrollRef]);

  // Typing a note: to the end now, and again once the keyboard's up.
  useEffect(() => {
    if (!focused || !scrollRef) return;
    reveal();
    const sub = Keyboard.addListener('keyboardDidShow', reveal);
    return () => sub.remove();
  }, [focused, scrollRef, reveal]);

  const offered = useMemo(
    () => (focused ? suggestNotes(known, typed, notes) : []),
    [focused, known, typed, notes],
  );

  const add = (text: string) => {
    void Haptics.selectionAsync();
    onChange(joinNotes([...notes, ...splitNotes(text)]) ?? '');
    onChangeDraft('');
  };

  const remove = (note: string) => {
    void Haptics.selectionAsync();
    onChange(joinNotes(notes.filter(n => !sameNote(n, note))) ?? '');
  };

  // Back in the box to change it. Whatever was typed there is added first.
  const edit = (note: string) => {
    const rest = notes.filter(n => !sameNote(n, note));
    onChange(joinNotes([...rest, ...splitNotes(typed)]) ?? '');
    onChangeDraft(note);
    inputRef.current?.focus();
  };

  return (
    <View
      // A note added, or more offered, while typing: still in view.
      onLayout={e => {
        const h = e.nativeEvent.layout.height;
        if (h === height.current) return;
        height.current = h;
        if (focused) reveal();
      }}
    >
      {notes.length > 0 && (
        <View style={styles.chips}>
          {notes.map((n, i) => (
            <View key={n} style={styles.chip} testID={`${testID}-chip-${i}`}>
              <Pressable
                onPress={() => edit(n)}
                style={styles.chipBody}
                accessibilityRole="button"
                accessibilityLabel={`Change ${n}`}
                testID={`${testID}-edit-${i}`}
              >
                <Text style={styles.chipText} numberOfLines={1} testID={`${testID}-text-${i}`}>{n}</Text>
              </Pressable>
              <Pressable
                onPress={() => remove(n)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${n}`}
                testID={`${testID}-remove-${i}`}
              >
                <X size={14} color={Colors.gradientOrange} strokeWidth={2.5} />
              </Pressable>
            </View>
          ))}
        </View>
      )}

      <View>
        <Input
          ref={inputRef}
          style={[inputStyle, typed !== '' && styles.inputWithAdd]}
          value={draft}
          onChangeText={onChangeDraft}
          // Adds what's typed and keeps the keyboard up, for another; with
          // nothing typed, puts the keyboard away.
          onSubmitEditing={() => { if (typed) add(typed); else inputRef.current?.blur(); }}
          submitBehavior="submit"
          returnKeyType="done"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={notes.length > 0 ? 'Add another note' : 'Notes (Optional)'}
          placeholderTextColor={placeholderTextColor}
          testID={`${testID}-input`}
        />
        {typed !== '' && (
          <Pressable
            style={styles.addBtn}
            onPress={() => add(typed)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Add note"
            testID={`${testID}-add`}
          >
            <Plus size={18} color={Colors.gradientTeal} strokeWidth={2.5} />
          </Pressable>
        )}
      </View>

      {offered.length > 0 && (
        <View style={styles.offered}>
          {offered.map((n, i) => (
            <Pressable key={n} style={styles.offer} onPress={() => add(n)} testID={`${testID}-suggest-${i}`}>
              <Plus size={12} color={Colors.textSecondary} strokeWidth={2.5} />
              <Text style={styles.offerText} numberOfLines={1}>{n}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

function makeStyles(C: ColorScheme) {
  return StyleSheet.create({
    chips: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginBottom: 8,
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      maxWidth: '100%',
      paddingLeft: 10,
      paddingRight: 8,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: C.gradientOrange + '1F',
    },
    chipBody: {
      flexShrink: 1,
    },
    chipText: {
      color: C.gradientOrange,
      fontSize: 13,
      fontWeight: '700' as const,
    },
    inputWithAdd: {
      paddingRight: 44,
    },
    addBtn: {
      position: 'absolute',
      right: 6,
      top: 0,
      bottom: 0,
      width: 34,
      alignItems: 'center',
      justifyContent: 'center',
    },
    offered: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: 8,
    },
    offer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      maxWidth: '100%',
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: C.cardLight,
    },
    offerText: {
      color: C.textSecondary,
      fontSize: 13,
      fontWeight: '600' as const,
      flexShrink: 1,
    },
  });
}
