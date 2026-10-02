import React, { useCallback, useMemo, useRef } from 'react';
import { Check, X } from 'lucide-react-native';
import { useColors } from '@/providers/ThemeProvider';
import SwipeActions, { SwipeAction } from '@/components/SwipeActions';

export type SwipeResult = 'win' | 'loss';

interface SettleSwipeProps {
  children: React.ReactNode;
  /** Off: the row doesn't move — a settled bet, or while reordering or picking. */
  enabled: boolean;
  onSettle: (result: SwipeResult) => void;
  /** The space under the card (its bottom margin), so the colour behind lines up with it. */
  insetBottom?: number;
  testID?: string;
}

/**
 * Swipe a bet to settle it: right for Won, left for Lost. The colour behind
 * the card says which, and firms up (with a tick) once it's far enough to
 * count; let go short of that and nothing happens. Either way the card slides
 * back — settled, it stays in the list, tinted like any other.
 */
export default React.memo(function SettleSwipe({ children, enabled, onSettle, insetBottom = 8, testID }: SettleSwipeProps) {
  const Colors = useColors();
  const won = useMemo<SwipeAction>(() => ({ key: 'win', label: 'WON', Icon: Check, color: Colors.win }), [Colors.win]);
  const lost = useMemo<SwipeAction>(() => ({ key: 'loss', label: 'LOST', Icon: X, color: Colors.loss }), [Colors.loss]);
  const settle = useRef(onSettle);
  settle.current = onSettle;
  const onAction = useCallback((key: string) => settle.current(key as SwipeResult), []);

  return (
    <SwipeActions enabled={enabled} right={won} left={lost} onAction={onAction} insetBottom={insetBottom} testID={testID}>
      {children}
    </SwipeActions>
  );
});
