import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Line } from 'react-native-svg';
import { ColorScheme, DARK_CARD_BORDER } from '@/constants/colors';
import { BetResult } from '@/types/bet';

/**
 * A dark card's hairlines, top and bottom only. A ticket has none down its
 * sides: they'd run straight on past the notches instead of round them.
 */
export const TICKET_EDGES = {
  borderTopWidth: DARK_CARD_BORDER.borderTopWidth,
  borderTopColor: DARK_CARD_BORDER.borderTopColor,
  borderBottomWidth: DARK_CARD_BORDER.borderBottomWidth,
  borderBottomColor: DARK_CARD_BORDER.borderBottomColor,
};

/** The perforation's colour: the bet's result, faintly, or the card's edge while it's open. */
export function tearDash(C: ColorScheme, isDark: boolean, status: BetResult): string {
  switch (status) {
    case 'win': return C.win + '4D';
    case 'loss': return C.loss + '4D';
    case 'push': return C.push + '4D';
    default: return isDark ? '#2C3358' : C.border;
  }
}

interface TicketTearProps {
  /** The notches' radius. The tear is twice this tall. */
  notch: number;
  /** What's behind the ticket: the notches are cut out in it. */
  cut: string;
  /** The dashed line's colour. */
  dash: string;
  /** How far in from each side the dashes start. */
  inset: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Where a ticket tears: a dashed line across it, and a half circle out of
 * either edge. It goes between the ticket's two parts, full width.
 */
export default function TicketTear({ notch, cut, dash, inset, style, testID }: TicketTearProps) {
  const half = { width: notch, height: notch * 2, backgroundColor: cut };
  return (
    <View style={[{ height: notch * 2, justifyContent: 'center' }, style]} pointerEvents="none" testID={testID}>
      <View style={[styles.notch, half, { left: 0, borderTopRightRadius: notch, borderBottomRightRadius: notch }]} />
      <View style={{ height: 2, marginHorizontal: inset }}>
        <Svg width="100%" height={2}>
          <Line x1={0} y1={1} x2="100%" y2={1} stroke={dash} strokeWidth={1.5} strokeDasharray="4 3" />
        </Svg>
      </View>
      <View style={[styles.notch, half, { right: 0, borderTopLeftRadius: notch, borderBottomLeftRadius: notch }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  notch: {
    position: 'absolute',
    top: 0,
  },
});
