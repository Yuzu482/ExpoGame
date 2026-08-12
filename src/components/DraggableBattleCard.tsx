import type { ReactNode } from 'react';
import { useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Portal } from 'react-native-paper';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

const DRAG_SCALE = 1.08;
const CARD_SPRING = { damping: 18, stiffness: 180 };

type Props = {
  index: number;
  enabled: boolean;
  priority?: boolean;
  children: ReactNode;
  onDragStart: (index: number) => void;
  onDragMove: (index: number, absoluteX: number, absoluteY: number) => void;
  onDrop: (index: number, absoluteX: number, absoluteY: number) => void;
  onDragCancel: (index: number) => void;
};

/** Owns the complete card gesture and the card's UI-thread animation state. */
export function DraggableBattleCard({
  index,
  enabled,
  priority = false,
  children,
  onDragStart,
  onDragMove,
  onDrop,
  onDragCancel,
}: Props) {
  const cardRef = useRef<View | null>(null);
  const [overlayVisible, setOverlayVisible] = useState(false);
  const [overlayFrame, setOverlayFrame] = useState({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  });
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const scale = useSharedValue(1);
  const dragging = useSharedValue(false);
  const completed = useSharedValue(false);

  const animatedStyle = useAnimatedStyle(() => ({
    zIndex: dragging.value ? 100 : 0,
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
    shadowOpacity: dragging.value ? 0.42 : 0.22,
    elevation: dragging.value ? 10 : 2,
  }));

  const startOverlay = () => {
    cardRef.current?.measureInWindow((x, y, width, height) => {
      setOverlayFrame({ x, y, width, height });
      setOverlayVisible(true);
    });
    onDragStart(index);
  };

  const hideOverlay = () => {
    setOverlayVisible(false);
  };

  const cancelOverlay = () => {
    setOverlayVisible(false);
    onDragCancel(index);
  };

  const gesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enabled)
        // Selection is armed by the first tap on the card. Once armed, the
        // next touch can begin dragging immediately instead of waiting for a
        // fixed long-press timeout.
        .activateAfterLongPress(0)
        .onStart(() => {
          'worklet';
          completed.value = false;
          dragging.value = true;
          scale.value = withSpring(DRAG_SCALE, CARD_SPRING);
          runOnJS(startOverlay)();
        })
        .onUpdate((event) => {
          'worklet';
          translateX.value = event.translationX;
          translateY.value = event.translationY;
          runOnJS(onDragMove)(index, event.absoluteX, event.absoluteY);
        })
        .onEnd((event) => {
          'worklet';
          completed.value = true;
          runOnJS(onDrop)(index, event.absoluteX, event.absoluteY);
          translateX.value = withSpring(0, CARD_SPRING, (finished) => {
            if (finished) runOnJS(hideOverlay)();
          });
          translateY.value = withSpring(0, CARD_SPRING);
          scale.value = withSpring(1, CARD_SPRING);
        })
        .onFinalize(() => {
          'worklet';
          if (dragging.value && !completed.value) {
            runOnJS(cancelOverlay)();
            translateX.value = withSpring(0, CARD_SPRING);
            translateY.value = withSpring(0, CARD_SPRING);
          }
          dragging.value = false;
          completed.value = false;
          scale.value = withSpring(1, CARD_SPRING);
        }),
    [enabled, index, onDragCancel, onDragMove, onDragStart, onDrop],
  );

  return (
    <GestureDetector gesture={gesture}>
      <View style={[styles.host, priority && styles.hostPriority]}>
        <Animated.View
          ref={cardRef}
          style={[styles.card, animatedStyle, overlayVisible && styles.hiddenCard]}
        >
          {children}
        </Animated.View>
        <Portal>
          {overlayVisible && overlayFrame.width > 0 ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.overlayCard,
                {
                  left: overlayFrame.x,
                  top: overlayFrame.y,
                  width: overlayFrame.width,
                  height: overlayFrame.height,
                },
                animatedStyle,
              ]}
            >
              {children}
            </Animated.View>
          ) : null}
        </Portal>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'relative',
  },
  hostPriority: {
    zIndex: 50,
    elevation: 8,
  },
  card: {
    shadowColor: '#000',
  },
  hiddenCard: {
    opacity: 0,
  },
  overlayCard: {
    position: 'absolute',
    zIndex: 10000,
    shadowColor: '#000',
  },
});
