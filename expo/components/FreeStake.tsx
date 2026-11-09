import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, StyleProp, StyleSheet, TextStyle, View } from 'react-native';
import { Text, TextInput } from '@/components/MonoText';
import * as Haptics from 'expo-haptics';
import { ColorScheme } from '@/constants/colors';
import { useColors } from '@/providers/ThemeProvider';
import { formatNumber } from '@/utils/calculations';
import SlideRing from '@/components/premium/SlideRing';
import Pressy from '@/components/premium/Pressy';
import { WellInput } from '@/components/premium/Well';
import KeyFace from '@/components/premium/KeyFace';
import { usePremium } from '@/components/premium/tokens';
import { fadeTo } from '@/constants/motion';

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
        render={(k, on) => <StakeKey label={LABELS[k][0]} on={on} onPress={() => pick(k)} testID={LABELS[k][1]} />}
      />
    </View>
  );
}

/**
 * A key that's on or off by itself, in the same look as Free Bet and Part Free
 * (the promo sheet's Free and Live): raised while it's off; on, a sunset ring
 * of its own springs up round it and its face gives way to the pressed-in
 * well, and off again the ring shrinks away.
 */
export function RingToggle({ label, on, onToggle, testID }: { label: string; on: boolean; onToggle: () => void; testID: string }) {
  const keys = useMemo(() => [label] as const, [label]);
  return (
    <SlideRing
      keys={keys}
      value={on ? label : null}
      radius={10}
      testID={`${testID}-ring`}
      render={(_, isOn) => <StakeKey label={label} on={isOn} onPress={onToggle} testID={testID} />}
    />
  );
}

/**
 * One of the two: a raised key, until it's picked; then its face fades away
 * and the ring's pressed-in well shows where it was.
 */
function StakeKey({ label, on, onPress, testID }: { label: string; on: boolean; onPress: () => void; testID: string }) {
  const Colors = useColors();
  const T = usePremium();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const face = useRef(new Animated.Value(on ? 0 : 1)).current;
  const [down, setDown] = useState(false);
  useEffect(() => {
    fadeTo(face, on ? 0 : 1, 240).start();
  }, [on, face]);
  return (
    <Pressy
      style={styles.pill}
      onPress={onPress}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      squash={[0.93, 0.88]}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      testID={testID}
    >
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { borderRadius: 10, opacity: face, boxShadow: down ? T.pressedDrop : T.raisedDrop }]}
      >
        <KeyFace radius={10} down={down} />
      </Animated.View>
      <Text style={[styles.pillText, on && styles.pillTextOn]}>{label}</Text>
    </Pressy>
  );
}

/** How much of a part-free stake was free, and what's left of it yours. */
export function FreePartRow({ value, onChangeText, stake, inputStyle, placeholderTextColor, well = false }: {
  value: string;
  onChangeText: (text: string) => void;
  stake: number;
  inputStyle: StyleProp<TextStyle>;
  placeholderTextColor: string;
  /** The field pressed into the sheet, as Add Bet's are. */
  well?: boolean;
}) {
  const Input = well ? WellInput : TextInput;
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);
  const free = freePart('part', stake, value);
  const hint = free > 0 && free < stake
    ? `$${formatNumber(stake - free, 2)} of your own`
    : free > 0 ? 'The whole stake' : '';
  return (
    <View style={styles.partRow}>
      <View style={styles.half}>
        <Input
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
    // In a sunset ring's room (on round the one picked).
    pill: {
      width: 97,
      paddingVertical: 8.5,
      borderRadius: 10,
      alignItems: 'center',
    },
    pillText: {
      color: C.textMuted,
      fontSize: 14,
      lineHeight: 19,
      fontWeight: '600',
    },
    pillTextOn: {
      color: C.textPrimary,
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
