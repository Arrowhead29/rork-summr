import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleProp, ViewStyle } from 'react-native';
import { motionReduced, springTo, SpringKind } from '@/constants/motion';

/** Where a row sits in its list, from its own onLayout. */
export interface Box {
  y: number;
  h: number;
}

/**
 * How far each row moves when a list is put in a new order: where it was, less
 * where it's going. Rows keep the gaps between them; rows that don't move are
 * left out.
 */
export function flipOffsets(before: string[], after: string[], boxes: Record<string, Box | undefined>): Record<string, number> {
  const known = before.filter(id => boxes[id]);
  if (known.length !== before.length) return {};
  const top = Math.min(...before.map(id => boxes[id]!.y));
  // The gap after each place in the list, as it was.
  const gaps = before.map((id, i) => (i + 1 < before.length ? boxes[before[i + 1]]!.y - (boxes[id]!.y + boxes[id]!.h) : 0));
  const out: Record<string, number> = {};
  let y = top;
  after.forEach((id, i) => {
    const b = boxes[id];
    if (!b) return;
    const dy = b.y - y;
    if (Math.abs(dy) > 0.5) out[id] = dy;
    y += b.h + (gaps[i] ?? 0);
  });
  return out;
}

interface Glide {
  /** How far it's drawn from its place, and how big: both 0 and 1 at rest. */
  y: Animated.Value;
  s: Animated.Value;
  /** Where it is now, while it glides (from the native side, a frame behind at most). */
  now: number;
  anim: Animated.CompositeAnimation | null;
  listener: string | null;
}

/**
 * Rows gliding to their new places. Give `start` how far each one has moved
 * (and which one you moved, which lifts a little as it goes), in the same
 * update as the new order: each is drawn where it was, then glides home.
 *
 * Each row keeps its own pair of values for good (`glideOf`), and the glides
 * run on the native driver, so a redraw of the list can't make them stutter.
 * The offsets are set the moment the new order is committed, in the same
 * frame as it.
 */
export function useGlides(kind: SpringKind = 'spring') {
  const all = useRef<Record<string, Glide>>({});
  const [lifted, setLifted] = useState<Record<string, true>>({});
  const pending = useRef<{ offsets: Record<string, number>; lead?: string } | null>(null);
  const [, bump] = useState(0);

  const glideOf = useCallback((id: string): Glide => {
    let g = all.current[id];
    if (!g) {
      g = { y: new Animated.Value(0), s: new Animated.Value(1), now: 0, anim: null, listener: null };
      all.current[id] = g;
    }
    return g;
  }, []);

  const start = useCallback((offsets: Record<string, number>, lead?: string) => {
    if (motionReduced() || Object.keys(offsets).length === 0) return;
    pending.current = { offsets, lead };
    // The rows on the move go over the rest while they do; and either way this
    // draw is the one the new order lands in, so the offsets go on after it.
    setLifted(l => ({ ...l, ...Object.fromEntries(Object.keys(offsets).map(id => [id, true as const])) }));
    bump(n => n + 1);
  }, []);

  useLayoutEffect(() => {
    const p = pending.current;
    if (!p) return;
    pending.current = null;
    Object.entries(p.offsets).forEach(([id, dy]) => {
      const g = glideOf(id);
      // Still gliding from the last move: it goes on from where it is now.
      const from = g.anim ? g.now : 0;
      g.anim?.stop();
      if (g.listener == null) g.listener = g.y.addListener(({ value }) => { g.now = value; });
      g.now = dy + from;
      g.y.setValue(dy + from);
      g.s.setValue(id === p.lead ? 1.03 : 1);
      const a = Animated.parallel([
        springTo(g.y, 0, kind, { useNativeDriver: true }),
        springTo(g.s, 1, 'spring', { useNativeDriver: true }),
      ], { stopTogether: false });
      g.anim = a;
      a.start(({ finished }) => {
        if (!finished || g.anim !== a) return;
        g.anim = null;
        g.now = 0;
        if (g.listener != null) {
          g.y.removeListener(g.listener);
          g.listener = null;
        }
        setLifted(l => {
          if (!l[id]) return l;
          const rest = { ...l };
          delete rest[id];
          return rest;
        });
      });
    });
  });

  useEffect(() => () => {
    Object.values(all.current).forEach(g => {
      g.anim?.stop();
      if (g.listener != null) g.y.removeListener(g.listener);
    });
  }, []);

  return { glideOf, lifted, start };
}

/** A row that glides: drawn offset by its glide, and over its neighbours while it does. */
export function GlideView({ glide, lifted, style, children, onLayout, testID }: {
  glide?: Glide;
  lifted?: boolean;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
  onLayout?: React.ComponentProps<typeof Animated.View>['onLayout'];
  testID?: string;
}) {
  return (
    <Animated.View
      onLayout={onLayout}
      testID={testID}
      style={[style, lifted ? { zIndex: 2 } : null, glide ? { transform: [{ translateY: glide.y }, { scale: glide.s }] } : null]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * Shaking its head: a short side-to-side wobble for "nothing to do" (an empty
 * leg saved, the last leg removed). Returns the style for what shakes and the
 * call that shakes it.
 */
export function useShake() {
  const v = useRef(new Animated.Value(0)).current;
  const shake = useCallback(() => {
    if (motionReduced()) return;
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 420, easing: Easing.linear, useNativeDriver: true }).start();
  }, [v]);
  const style = {
    transform: [{ translateX: v.interpolate({ inputRange: [0, 0.18, 0.36, 0.54, 0.72, 1], outputRange: [0, -7, 6, -4, 2, 0] }) }],
  };
  return [style, shake] as const;
}

// So a row can type the glide it's handed.
export type { Glide };
