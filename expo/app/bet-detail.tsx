import React, { useMemo, useRef, useEffect, useState } from 'react';
import { View, StyleSheet, Pressable, Animated, Easing, useWindowDimensions } from 'react-native';
import { Text } from '@/components/MonoText';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { sheetFrame, usePanes } from '@/components/premium/usePanes';
import { ColorScheme } from '@/constants/colors';
import { useColors } from '@/providers/ThemeProvider';
import { useApp } from '@/providers/AppProvider';
import BetDetailBody, { useLegPicks } from '@/components/BetDetail';
import { SheetGrab, pulledPastTop, useSheetDrag } from '@/components/SheetDrag';
import { exitTo, fadeTo, motionReduced, springTo } from '@/constants/motion';

function makeStyles(C: ColorScheme) {
  return StyleSheet.create({
    overlay: {
      flex: 1,
    },
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: 'rgba(0,0,0,0.6)',
    },
    backdropPress: {
      flex: 1,
    },
    sheetContainer: {
      position: 'absolute',
      bottom: 0,
      maxHeight: '90%',
      backgroundColor: C.background,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      overflow: 'hidden',
    },
    handleBar: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: C.textMuted,
      alignSelf: 'center',
      marginTop: 10,
    },
    emptyState: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 40,
    },
    emptyText: {
      color: C.textMuted,
      fontSize: 16,
    },
  });
}

/** A bet in full, as a sheet over whatever it was opened from (BetDetailBody). */
export default function BetDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bets } = useApp();
  const Colors = useColors();
  const styles = useMemo(() => makeStyles(Colors), [Colors]);

  const insets = useSafeAreaInsets();
  // A phone's full width; on the open Duo, over the right pane.
  const frame = sheetFrame(usePanes());
  const { height: screenHeight } = useWindowDimensions();

  const slideAnim = useRef(new Animated.Value(screenHeight)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;

  const bet = useMemo(() => bets.find(b => b.id === id), [bets, id]);
  const legs = useLegPicks(bet);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    Animated.parallel([
      springTo(slideAnim, 0, 'sheet', { useNativeDriver: true, delay: 40 }),
      fadeTo(backdropAnim, 1, 320),
    ]).start();
  }, [slideAnim, backdropAnim]);

  // While Share is up over it, the sheet steps back a little; it comes forward again after.
  const recede = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = shareOpen
      ? Animated.timing(recede, { toValue: 1, duration: motionReduced() ? 0 : 280, easing: Easing.bezier(0.3, 0.7, 0.3, 1), useNativeDriver: true })
      : springTo(recede, 0, 'spring');
    a.start();
    return () => a.stop();
  }, [shareOpen, recede]);

  // Once it's closing it's closing: a second tap mustn't go back twice.
  const closing = useRef(false);

  /** Slides the sheet away, then does `after`, if anything, and goes back. */
  const closeThen = (after?: () => void) => {
    if (closing.current) return;
    closing.current = true;
    legs.saveLegPicks();
    // It drops away quickly; the list behind lights back up.
    Animated.parallel([
      exitTo(slideAnim, screenHeight, 260),
      fadeTo(backdropAnim, 0, 240),
    ]).start(() => {
      after?.();
      router.back();
    });
  };

  const handleClose = () => closeThen();

  // Pulled down, by its top or past the top of what's in it, it closes as the X closes it.
  const sheetDrag = useSheetDrag(slideAnim, handleClose, 'detail-drag');

  if (!bet) {
    return (
      <View style={styles.overlay}>
        <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
          <Pressable style={styles.backdropPress} onPress={handleClose} />
        </Animated.View>
        <Animated.View style={[styles.sheetContainer, frame, { transform: [{ translateY: slideAnim }], paddingBottom: insets.bottom }]}>
          <SheetGrab gesture={sheetDrag}>
            <View style={styles.handleBar} />
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>Bet not found</Text>
            </View>
          </SheetGrab>
        </Animated.View>
      </View>
    );
  }

  return (
    <View style={styles.overlay}>
      <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]}>
        <Pressable style={styles.backdropPress} onPress={handleClose} />
      </Animated.View>

      <Animated.View
        style={[
          styles.sheetContainer,
          frame,
          {
            paddingBottom: insets.bottom,
            transformOrigin: 'top',
            transform: [
              { translateY: slideAnim },
              { translateY: recede.interpolate({ inputRange: [0, 1], outputRange: [0, -10] }) },
              { scale: recede.interpolate({ inputRange: [0, 1], outputRange: [1, 0.93] }) },
            ],
          },
        ]}
      >
        <BetDetailBody
          bet={bet}
          legs={legs}
          onClose={closeThen}
          onDuplicated={() => router.back()}
          onShareOpenChange={setShareOpen}
          wrapToolbar={toolbar => (
            <SheetGrab gesture={sheetDrag}>
              <View style={styles.handleBar} />
              {toolbar}
            </SheetGrab>
          )}
          onScrollEndDrag={e => { if (pulledPastTop(e)) handleClose(); }}
        />
      </Animated.View>
    </View>
  );
}
