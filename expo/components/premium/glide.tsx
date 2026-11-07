import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  y: Animated.Value;
  s: Animated.Value;
  started: boolean;
}

/**
 * Rows gliding to their new places. Give `start` how far each one has moved
 * (and which one you moved, which lifts a little as it goes), in the same
 * update as the new order: each is drawn where it was, then glides home.
 */
export function useGlides(kind: SpringKind = 'spring') {
  const [glides, setGlides] = useState<Record<string, Glide>>({});
  const live = useRef(glides);
  live.current = glides;

  const start = useCallback((offsets: Record<string, number>, lead?: string) => {
    if (motionReduced()) return;
    const next: Record<string, Glide> = {};
    Object.entries(offsets).forEach(([id, dy]) => {
      // Still gliding from the last move: it's moving from where it is now.
      let now = 0;
      live.current[id]?.y.stopAnimation(v => { now = v; });
      next[id] = { y: new Animated.Value(dy + now), s: new Animated.Value(id === lead ? 1.03 : 1), started: false };
    });
    if (Object.keys(next).length) setGlides(g => ({ ...g, ...next }));
  }, []);

  // Once they're drawn where they were, they set off.
  useEffect(() => {
    Object.entries(glides).forEach(([id, g]) => {
      if (g.started) return;
      g.started = true;
      Animated.parallel([
        springTo(g.y, 0, kind, { useNativeDriver: false }),
        springTo(g.s, 1, 'spring', { useNativeDriver: false }),
      ]).start(({ finished }) => {
        if (!finished) return;
        setGlides(all => {
          if (all[id] !== g) return all;
          const rest = { ...all };
          delete rest[id];
          return rest;
        });
      });
    });
  }, [glides, kind]);

  return { glides, start };
}

/** A row that glides: drawn offset by its glide, if it has one, and over its neighbours while it does. */
export function GlideView({ glide, style, children, onLayout, testID }: {
  glide?: Glide;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
  onLayout?: React.ComponentProps<typeof Animated.View>['onLayout'];
  testID?: string;
}) {
  return (
    <Animated.View
      onLayout={onLayout}
      testID={testID}
      style={[style, glide ? { zIndex: 2, transform: [{ translateY: glide.y }, { scale: glide.s }] } : null]}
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
