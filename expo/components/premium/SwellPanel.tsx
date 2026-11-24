import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { motionReduced, springConfig } from '@/constants/motion';
import { usePremium } from '@/components/premium/tokens';

interface SwellPanelProps {
  open: boolean;
  /** A tap anywhere outside it while it's open. */
  onClose: () => void;
  /** How wide it grows: the row it sits in. */
  width: number;
  /** The button it grows out of, as it sits in the row. */
  closedWidth: number;
  closedHeight: number;
  /**
   * How far down the row the button sits: the panel starts there, so it lies
   * exactly over the button (a key centred in a taller row sits lower).
   */
  top?: number;
  /** Its top row: the button's own face, which stays put as it grows. */
  header: React.ReactNode;
  children: React.ReactNode;
  testID?: string;
}

const EASE_OUT = Easing.bezier(0.4, 0, 0.2, 1);

/**
 * A button that swells into a panel: its far corner trails, so it stretches as
 * it grows, and what's in it eases in once there's room. A tap anywhere else
 * folds it back into the button. Laid over what's below, in the row's own
 * room, so nothing under it moves.
 */
export default function SwellPanel({ open, onClose, width, closedWidth, closedHeight, top = 6.5, header, children, testID }: SwellPanelProps) {
  const T = usePremium();
  const [contentH, setContentH] = useState(0);
  const [shown, setShown] = useState(open);
  const w = useRef(new Animated.Value(closedWidth)).current;
  const h = useRef(new Animated.Value(closedHeight)).current;
  const r = useRef(new Animated.Value(10)).current;
  const o = useRef(new Animated.Value(0)).current;
  const c = useRef(new Animated.Value(0)).current;
  const first = useRef(true);
  const isOpen = useRef(open);
  isOpen.current = open;
  const fullH = closedHeight + contentH;

  useEffect(() => {
    if (open) setShown(true);
    if (first.current && !open) {
      first.current = false;
      return;
    }
    first.current = false;
    if (motionReduced()) {
      w.setValue(open ? width : closedWidth);
      h.setValue(open ? fullH : closedHeight);
      r.setValue(open ? 16 : 10);
      o.setValue(open ? 1 : 0);
      c.setValue(open ? 1 : 0);
      if (!open) setShown(false);
      return;
    }
    const anim = open
      ? Animated.parallel([
          Animated.timing(o, { toValue: 1, duration: 80, useNativeDriver: false }),
          Animated.spring(w, { toValue: width, ...springConfig('spring'), useNativeDriver: false }),
          Animated.spring(h, { toValue: fullH, ...springConfig('goo'), delay: 30, useNativeDriver: false }),
          Animated.timing(r, { toValue: 16, duration: 260, useNativeDriver: false }),
          Animated.timing(c, { toValue: 1, duration: 200, delay: 120, useNativeDriver: false }),
          // Its height and width are taken over as what's in it is measured: the rest goes on.
        ], { stopTogether: false })
      : Animated.parallel([
          Animated.timing(c, { toValue: 0, duration: 90, useNativeDriver: false }),
          Animated.timing(w, { toValue: closedWidth, duration: 240, easing: EASE_OUT, useNativeDriver: false }),
          Animated.timing(h, { toValue: closedHeight, duration: 220, easing: EASE_OUT, useNativeDriver: false }),
          Animated.timing(r, { toValue: 10, duration: 220, useNativeDriver: false }),
          Animated.timing(o, { toValue: 0, duration: 120, delay: 160, useNativeDriver: false }),
        ], { stopTogether: false });
    anim.start(() => {
      // Folded all the way (and not opened again meanwhile): gone.
      if (!isOpen.current) setShown(false);
    });
    return () => anim.stop();
    // Sizes are read as it opens; a change while it's open is followed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Open, it keeps fitting what's in it (a row of picks that comes and goes) and the row it's in.
  useEffect(() => {
    if (!open || first.current) return;
    const a = Animated.parallel([
      Animated.spring(h, { toValue: fullH, ...springConfig('spring'), useNativeDriver: false }),
      Animated.spring(w, { toValue: width, ...springConfig('spring'), useNativeDriver: false }),
    ]);
    a.start();
    return () => a.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullH, width]);

  if (!shown) return null;
  return (
    <>
      {/* Anywhere else, a tap folds it away. */}
      {open && <Pressable style={styles.catcher} onPress={onClose} testID={testID ? `${testID}-outside` : undefined} />}
      <Animated.View
        testID={testID}
        style={[styles.panel, { top, width: w, height: h, borderRadius: r, opacity: o, boxShadow: T.isDark ? DROP : DROP_LIGHT }]}
        pointerEvents={open ? 'auto' : 'none'}
      >
        <LinearGradient pointerEvents="none" colors={T.isDark ? FACE : FACE_LIGHT} style={StyleSheet.absoluteFill} />
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { boxShadow: T.raisedLip }]} />
        <View style={{ height: closedHeight }}>{header}</View>
        <Animated.View
          style={[
            styles.content,
            { top: closedHeight, width, opacity: c, transform: [{ translateY: c.interpolate({ inputRange: [0, 1], outputRange: [-6, 0] }) }] },
          ]}
        >
          <View onLayout={e => setContentH(Math.round(e.nativeEvent.layout.height))}>{children}</View>
        </Animated.View>
      </Animated.View>
    </>
  );
}

/** The panel's face, dark and light: shared with the filter card that stays open on the Duo. */
export const FACE = ['#212844', '#181D33'] as const;
export const FACE_LIGHT = ['#FFFFFF', '#F4F6FA'] as const;
const DROP = '0px 1px 0px rgba(0,0,0,0.6), 0px 18px 40px rgba(0,0,0,0.55)';
const DROP_LIGHT = '0px 1px 0px rgba(15,23,42,0.08), 0px 14px 30px rgba(15,23,42,0.18)';

const styles = StyleSheet.create({
  panel: { position: 'absolute', left: 0, overflow: 'hidden', zIndex: 3 },
  content: { position: 'absolute', left: 0 },
  // Over the list below the row and out to the screen's edges.
  catcher: { position: 'absolute', left: -16, right: -16, top: -400, height: 4000, zIndex: 2 },
});
