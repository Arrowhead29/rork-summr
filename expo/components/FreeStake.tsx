import React, { useMemo } from 'react';
import { StyleProp, StyleSheet, Text, TextInput, TextStyle, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { ColorScheme } from '@/constants/colors';
import { useColors } from '@/providers/ThemeProvider';
import { formatNumber } from '@/utils/calculations';
import { RING } from '@/components/SunsetRing';
import SlideRing from '@/components/premium/SlideRing';
import Pressy from '@/components/premium/Pressy';

const KINDS = ['free', 'part'] as const;
const LABELS = { free: ['Free Bet', 'free-bet-toggle'], part: ['Part Free', 'part-free-toggle'] } as const;

/** A stake: all cash, all a free bet, or part of each. */
export type StakeKind = 'cash' | 'free' | 'part';

/** The free part of a stake, from what's picked and typed; never more than the stake. */
export function freePart(kind: StakeKind, stake: number, typed: string): number {
  if (!(stake > 0)) return 0;
  if (kind === 'free') return stake;
  if (kind !== 'part') return 0;
  const n = parseFloat(typed);
  return Number.isFinite(n) && n > 0 ? Math.min(n, stake) : 0;
}

/** How a saved stake reads, from its free part. */
export function stakeKindOf(stake: number, free: number): StakeKind {
  if (!(free > 0)) return 'cash';
  return free >= stake ? 'free' : 'part';
}

/**
 * Free Bet and Part Free, side by side: tap one for it, tap it again for an
 * ordinary cash bet. A free bet needs nothing more; part free asks how much
 * of the stake was free, under the Risk it's part of (FreePartRow).
 */
export function FreeStakePicker({ kind, onChange }: { kind: StakeKind; onChange: (kind: StakeKind) => void }) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const pick = (k: StakeKind) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onChange(kind === k ? 'cash' : k);
  };
  return (
    <View style={styles.pills}>
      {/* One ring that slides to the one picked, stretching on the way, and shrinks away for a cash bet. */}
      <SlideRing
        keys={KINDS}
        value={kind === 'cash' ? null : kind}
        radius={10}
        testID="stake-ring"
        render={(k, on) => (
          <Pressy
            style={[styles.pill, on && styles.pillOn]}
            onPress={() => pick(k)}
            squash={[0.93, 0.88]}
            accessibilityRole="switch"
            accessibilityState={{ checked: on }}
            testID={LABELS[k][1]}
          >
            <Text style={[styles.pillText, on && styles.pillTextOn]}>{LABELS[k][0]}</Text>
          </Pressy>
        )}
      />
    </View>
  );
}

/** How much of a part-free stake was free, and what's left of it yours. */
export function FreePartRow({ value, onChangeText, stake, inputStyle, placeholderTextColor }: {
  value: string;
  onChangeText: (text: string) => void;
  stake: number;
  inputStyle: StyleProp<TextStyle>;
  placeholderTextColor: string;
}) {
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const free = freePart('part', stake, value);
  const hint = free > 0 && free < stake
    ? `$${formatNumber(stake - free, 2)} of your own`
    : free > 0 ? 'The whole stake' : '';
  return (
    <View style={styles.partRow}>
      <View style={styles.half}>
        <TextInput
          style={inputStyle}
          value={value}
          onChangeText={onChangeText}
          placeholder="Free part ($)"
          placeholderTextColor={placeholderTextColor}
          keyboardType="numeric"
          testID="free-amount-input"
        />
      </View>
      <Text style={[styles.half, styles.partHint]} numberOfLines={2} testID="free-amount-hint">{hint}</Text>
    </View>
  );
}

function makeStyles(C: ColorScheme) {
  return StyleSheet.create({
    pills: {
      flexDirection: 'row',
      justifyContent: 'center',
      gap: 8,
    },
    // In a sunset ring's room (on round the one picked), so as big as before.
    pill: {
      backgroundColor: C.inputBg,
      paddingHorizontal: 16 - RING,
      paddingVertical: 10 - RING,
      borderRadius: 10 - RING,
    },
    // Picked, the ring's pressed-in well shows through it.
    pillOn: {
      backgroundColor: 'transparent',
    },
    pillText: {
      color: C.textMuted,
      fontSize: 14,
      fontWeight: '600',
    },
    pillTextOn: {
      color: C.gradientOrange,
    },
    partRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    half: {
      flex: 1,
    },
    partHint: {
      color: C.textMuted,
      fontSize: 13,
    },
  });
}
