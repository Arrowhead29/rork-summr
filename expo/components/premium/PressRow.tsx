import React, { createContext, useContext, useRef } from 'react';
import { Animated, Easing, Pressable, PressableProps, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { motionReduced, springTo } from '@/constants/motion';
import { useIsDark } from '@/providers/ThemeProvider';

/** How far into a press a row is: 0 at rest, 1 held down. */
const Press = createContext<{ icon: Animated.Value; chev: Animated.Value } | null>(null);

interface PressRowProps extends Omit<PressableProps, 'style' | 'children'> {
  style?: StyleProp<ViewStyle>;
  /** The row's corners, where it meets its card's: its highlight rounds the same way. */
  first?: boolean;
  last?: boolean;
  radius?: number;
  children?: React.ReactNode;
}

/**
 * A row you can open: it lights up under your finger, its icon (RowIcon)
 * squashes and its chevron (RowChevron) leans the way it goes, then each
 * springs back.
 */
export default function PressRow({ style, first, last, radius = 16, children, onPressIn, onPressOut, ...rest }: PressRowProps) {
  const isDark = useIsDark();
  const glow = useRef(new Animated.Value(0)).current;
  const icon = useRef(new Animated.Value(0)).current;
  const chev = useRef(new Animated.Value(0)).current;
  const ctx = useRef({ icon, chev }).current;
  const down = () => {
    const t = (v: Animated.Value, ms: number) =>
      Animated.timing(v, { toValue: 1, duration: motionReduced() ? 0 : ms, easing: Easing.bezier(0.3, 0, 0.4, 1), useNativeDriver: true });
    Animated.parallel([t(glow, 60), t(icon, 100), t(chev, 120)]).start();
  };
  const up = () => {
    Animated.parallel([
      Animated.timing(glow, { toValue: 0, duration: motionReduced() ? 0 : 280, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      springTo(icon, 0, 'spring'),
      springTo(chev, 0, 'goo'),
    ]).start();
  };
  const corners = {
    borderTopLeftRadius: first ? radius : 0,
    borderTopRightRadius: first ? radius : 0,
    borderBottomLeftRadius: last ? radius : 0,
    borderBottomRightRadius: last ? radius : 0,
  };
  return (
    <Pressable
      {...rest}
      onPressIn={e => {
        down();
        onPressIn?.(e);
      }}
      onPressOut={e => {
        up();
        onPressOut?.(e);
      }}
      style={style}
    >
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, corners, { backgroundColor: isDark ? 'rgba(4,7,15,0.4)' : 'rgba(15,23,42,0.05)', opacity: glow }]}
      />
      <Press.Provider value={ctx}>{children}</Press.Provider>
    </Pressable>
  );
}

/** A row's icon: it squashes while the row's held. */
export function RowIcon({ children }: { children: React.ReactNode }) {
  const p = useContext(Press);
  if (!p) return <>{children}</>;
  return (
    <Animated.View
      style={{
        transform: [
          { scaleX: p.icon.interpolate({ inputRange: [0, 1], outputRange: [1, 0.8] }) },
          { scaleY: p.icon.interpolate({ inputRange: [0, 1], outputRange: [1, 0.74] }) },
        ],
      }}
    >
      {children}
    </Animated.View>
  );
}

/** A row's chevron: it leans the way the row goes while it's held. */
export function RowChevron({ children }: { children: React.ReactNode }) {
  const p = useContext(Press);
  if (!p) return <>{children}</>;
  return (
    <Animated.View style={{ transform: [{ translateX: p.chev.interpolate({ inputRange: [0, 1], outputRange: [0, 4] }) }] }}>
      {children}
    </Animated.View>
  );
}
