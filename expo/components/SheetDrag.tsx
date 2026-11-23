import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Modal, Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { sheetFrame, usePanes } from '@/components/premium/usePanes';

/** How far a sheet's pulled down before letting go closes it. */
const CLOSE_DISTANCE = 110;
/** A flick down this fast (points a second) closes it from nearer the top. */
const CLOSE_VELOCITY = 900;

/** How far past its top a sheet's content is pulled, and let go, to close it. */
const PULL_TO_CLOSE = 70;

type SheetGesture = ReturnType<typeof Gesture.Pan>;

/**
 * Whether a sheet's content was let go pulled down past its top: the other way
 * to pull a sheet closed, from anywhere in it once it's scrolled to the top.
 * (On iOS the content stretches past its top; elsewhere, its top is the way.)
 */
export function pulledPastTop(e: NativeSyntheticEvent<NativeScrollEvent>): boolean {
  return e.nativeEvent.contentOffset.y < -PULL_TO_CLOSE;
}

/**
 * Pulling a bottom sheet down by its top — the handle and the title row — to
 * close it, as iOS sheets close. `y` is the sheet's translateY: the drag moves
 * it, and let go far enough (or flicked) `onClose` closes it from there; short
 * of that it springs back up. `onClose` can say no — a question to answer
 * first — by returning false, and the sheet springs back too.
 *
 * Only a downward drag counts, so taps on the buttons up there still land.
 */
export function useSheetDrag(y: Animated.Value, onClose: () => boolean | void, testID?: string): SheetGesture {
  const close = useRef(onClose);
  close.current = onClose;
  return useMemo(() => {
    let gesture = Gesture.Pan()
      .runOnJS(true)
      .activeOffsetY(6)
      .failOffsetY(-6)
      .onUpdate(e => {
        y.setValue(Math.max(0, e.translationY));
      })
      .onEnd(e => {
        const far = e.translationY > CLOSE_DISTANCE || (e.translationY > 12 && e.velocityY > CLOSE_VELOCITY);
        if (far && close.current() !== false) return;
        Animated.spring(y, { toValue: 0, useNativeDriver: true, tension: 120, friction: 14 }).start();
      });
    if (testID) gesture = gesture.withTestId(testID);
    return gesture;
  }, [y, testID]);
}

/**
 * What a bottom sheet slides by `y` (its translateY) in: the whole screen, the
 * sheet at its foot. The slide can't be on the sheet itself: on iOS a view
 * that changes size while it's sliding (the keyboard coming up shrinks a tall
 * sheet) is put back where its last render had it — the bottom of the screen,
 * where the slide began — so a field tapped as the sheet came up left it gone
 * and the backdrop dimmed. This never changes size.
 */
export function SheetSlide({ y, children, testID }: {
  y: Animated.Value;
  children: React.ReactNode;
  testID?: string;
}) {
  return (
    <Animated.View style={[styles.slide, { transform: [{ translateY: y }] }]} pointerEvents="box-none" testID={testID}>
      {children}
    </Animated.View>
  );
}

/** The top of a sheet — handle and title — that it's pulled down by. */
export function SheetGrab({ gesture, children, style }: {
  gesture: SheetGesture;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <GestureDetector gesture={gesture}>
      <View collapsable={false} style={style}>{children}</View>
    </GestureDetector>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * A sheet that slides up in its own Modal — a picker, the date wheels,
 * Import — closed by a tap outside it or by pulling it down by `header`.
 */
export function ModalSheet({ visible, onClose, overlayStyle, contentStyle, header, children, testID }: {
  visible: boolean;
  onClose: () => void;
  /** Fills the screen behind the sheet, the sheet at its foot. */
  overlayStyle: StyleProp<ViewStyle>;
  contentStyle: StyleProp<ViewStyle>;
  /** The handle and title row: what it's pulled down by. */
  header: React.ReactNode;
  children: React.ReactNode;
  testID?: string;
}) {
  const y = useRef(new Animated.Value(0)).current;
  // A phone's full width; on the open Duo, over the right pane, as the sheet it came from.
  const frame = sheetFrame(usePanes());
  // Each time it opens, it opens all the way.
  useEffect(() => { if (visible) y.setValue(0); }, [visible, y]);
  const drag = useSheetDrag(y, onClose, testID ? `${testID}-drag` : undefined);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* A Modal is outside the app's own gesture root, so it has one of its own. */}
      <GestureHandlerRootView style={styles.fill}>
        <Pressable style={overlayStyle} onPress={onClose}>
          <AnimatedPressable style={[contentStyle, { marginLeft: frame.left, width: frame.width, transform: [{ translateY: y }] }]} onPress={() => {}} testID={testID}>
            <SheetGrab gesture={drag}>{header}</SheetGrab>
            {children}
          </AnimatedPressable>
        </Pressable>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  slide: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end' },
});
