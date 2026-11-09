import React, { useCallback, useMemo, useRef } from 'react';
import { Check, Equal, Undo2, X } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { ColorScheme } from '@/constants/colors';
import { useColors } from '@/providers/ThemeProvider';
import { BetResult } from '@/types/bet';
import SwipeActions, { SwipeAction } from '@/components/SwipeActions';

export type SwipeResult = BetResult;

/**
 * Where a swipe takes a bet, from what it is now. Open: right for Won, left
 * for Lost. Won or Lost, the other way takes it back to Open, and the same
 * way again makes it a Push — right twice is a push, and so is left twice.
 * Pushed, left is Won and right is Lost: the way back to either.
 */
export function swipeTargets(status: BetResult): { right: SwipeResult; left: SwipeResult } | null {
  switch (status) {
    case 'pending': return { right: 'win', left: 'loss' };
    case 'win': return { right: 'push', left: 'pending' };
    case 'loss': return { right: 'pending', left: 'push' };
    case 'push': return { right: 'loss', left: 'win' };
    default: return null;
  }
}

/** How each result reads: behind the card (WON), and on the Undo after (Marked Won). */
export const RESULT_LOOKS: Record<SwipeResult, { label: string; word: string; Icon: LucideIcon }> = {
  win: { label: 'WON', word: 'Won', Icon: Check },
  loss: { label: 'LOST', word: 'Lost', Icon: X },
  push: { label: 'PUSHED', word: 'Pushed', Icon: Equal },
  pending: { label: 'OPEN', word: 'Open', Icon: Undo2 },
};

/** A result's colour, as the bet's status shows it everywhere else. */
export function resultColor(C: ColorScheme, result: SwipeResult): string {
  return { win: C.win, loss: C.loss, push: C.push, pending: C.pending }[result];
}

interface SettleSwipeProps {
  children: React.ReactNode;
  /** What the bet is now: what a swipe each way does follows from it. */
  status: BetResult;
  /** Off: the row doesn't move — while picking. */
  enabled: boolean;
  /** While set (Sort), a swipe doesn't start; read as it would, so turning it on redraws nothing. */
  blocked?: { current: boolean };
  onSettle: (result: SwipeResult) => void;
  /** The space under the card (its bottom margin), so the colour behind lines up with it. */
  insetBottom?: number;
  testID?: string;
}

/**
 * Swipe a bet to settle it — or take it back, or push it (swipeTargets). The
 * colour behind the card says which, and firms up once it's far enough to
 * count; let go short of that and nothing happens. Either way the card slides
 * back, and stays in the list, tinted like any other.
 */
export default React.memo(function SettleSwipe({ children, status, enabled, blocked, onSettle, insetBottom = 8, testID }: SettleSwipeProps) {
  const Colors = useColors();
  const targets = swipeTargets(status);
  const actions = useMemo(() => {
    const action = (result: SwipeResult): SwipeAction => ({
      key: result, label: RESULT_LOOKS[result].label, Icon: RESULT_LOOKS[result].Icon, color: resultColor(Colors, result),
    });
    return { win: action('win'), loss: action('loss'), push: action('push'), pending: action('pending') };
  }, [Colors]);
  const settle = useRef(onSettle);
  settle.current = onSettle;
  const onAction = useCallback((key: string) => settle.current(key as SwipeResult), []);

  return (
    <SwipeActions
      enabled={enabled && targets !== null}
      right={actions[targets?.right ?? 'win']}
      left={actions[targets?.left ?? 'loss']}
      onAction={onAction}
      blocked={blocked}
      insetBottom={insetBottom}
      testID={testID}
    >
      {children}
    </SwipeActions>
  );
});
