import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet } from 'react-native';
import { motionReduced, springConfig } from '@/constants/motion';
import { usePremium } from '@/components/premium/tokens';

interface GrowFieldProps {
  open: boolean;
  /** The row it grows across: its width. */
  width: number;
  /** The key it grows out of: its size, at the row's right end. */
  keySize?: number;
  /** In from the row's right and top, where the key's face is. */
  inset?: number;
  /** Called once it has shrunk back into the key. */
  onShut?: () => void;
  children: React.ReactNode;
  testID?: string;
}

/**
 * A field that stretches out of its key across the row, its leading edge
 * running ahead with a wobble, and shrinks back into the key when it's
 * closed. Pressed into the surface, like every field.
 */
export default function GrowField({ open, width, keySize = 32, inset = 6, onShut, children, testID }: GrowFieldProps) {
  const T = usePremium();
  const shut = width - inset * 2 - keySize;
  const [shown, setShown] = useState(open);
  const left = useRef(new Animated.Value(open ? 0 : shut)).current;
  const o = useRef(new Animated.Value(open ? 1 : 0)).current;
  const inner = useRef(new Animated.Value(open ? 1 : 0)).current;
  const first = useRef(true);
  const done = useRef(onShut);
  done.current = onShut;

  useEffect(() => {
    if (first.current) {
      first.current = false;
      left.setValue(open ? 0 : shut);
      return;
    }
    if (open) {
      setShown(true);
      // From the key, wherever the row has put it.
      if (!shown) left.setValue(shut);
    }
    if (motionReduced()) {
      left.setValue(open ? 0 : shut);
      o.setValue(open ? 1 : 0);
      inner.setValue(open ? 1 : 0);
      if (!open) {
        setShown(false);
        done.current?.();
      }
      return;
    }
    const anim = open
      ? Animated.parallel([
          Animated.timing(o, { toValue: 1, duration: 60, useNativeDriver: false }),
          Animated.spring(left, { toValue: 0, ...springConfig('goo'), useNativeDriver: false }),
          Animated.timing(inner, { toValue: 1, duration: 180, delay: 140, useNativeDriver: false }),
        ])
      : Animated.parallel([
          Animated.timing(inner, { toValue: 0, duration: 90, useNativeDriver: false }),
          Animated.timing(left, { toValue: shut, duration: 260, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: false }),
        ]);
    anim.start(({ finished }) => {
      if (!finished || open) return;
      o.setValue(0);
      setShown(false);
      done.current?.();
    });
    return () => anim.stop();
    // The row's width is read as it opens or closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!shown || width <= 0) return null;
  return (
    <Animated.View
      testID={testID}
      style={[
        styles.field,
        { top: inset, right: inset, height: keySize, left, opacity: o, backgroundColor: T.wellBg, boxShadow: T.isDark ? WELL : WELL_LIGHT },
      ]}
    >
      <Animated.View style={[styles.inner, { opacity: inner }]}>{children}</Animated.View>
    </Animated.View>
  );
}

const WELL = 'inset 0px 2px 5px rgba(0,0,0,0.75), 0px 1px 0px rgba(255,255,255,0.06)';
const WELL_LIGHT = 'inset 0px 2px 4px rgba(15,23,42,0.14), 0px 1px 0px rgba(255,255,255,0.9)';

const styles = StyleSheet.create({
  field: { position: 'absolute', borderRadius: 9, overflow: 'hidden', zIndex: 4 },
  inner: { flex: 1, flexDirection: 'row', alignItems: 'center' },
});
