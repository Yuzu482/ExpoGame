import type { ReactNode } from 'react';
import { useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Portal } from 'react-native-paper';
import type { ArrowDir } from '../game/battle/grid';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import type { SharedValue } from 'react-native-reanimated';

const DRAG_SCALE = 1.075;
const LINK_OFFSET = 48;
// The arena cells are substantially larger than this threshold. Coalescing
// sub-pixel/small pointer noise keeps target highlighting responsive while
// avoiding a JS bridge hop for every native gesture event.
const DRAG_REPORT_DISTANCE = 2;
const LIFT_TIMING = { duration: 100, easing: Easing.out(Easing.quad) };
const RETURN_TIMING = { duration: 155, easing: Easing.out(Easing.quad) };

type Props = {
  index: number;
  enabled: boolean;
  priority?: boolean;
  linkDirections?: ArrowDir[];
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
  linkDirections = [],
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
  const scale = useSharedValue(1);
  const linkProgress = useSharedValue(0);
  const linkPulse = useSharedValue(0);
  const pointerX = useSharedValue(0);
  const pointerY = useSharedValue(0);
  const guideProgress = useSharedValue(0);
  const dragging = useSharedValue(false);
  const completed = useSharedValue(false);
  const hasReportedPosition = useSharedValue(false);
  const lastReportedX = useSharedValue(0);
  const lastReportedY = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    zIndex: dragging.value ? 100 : 0,
    transform: [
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
        .onStart((event) => {
          'worklet';
          completed.value = false;
          dragging.value = true;
          pointerX.value = event.absoluteX;
          pointerY.value = event.absoluteY;
          guideProgress.value = withTiming(1, { duration: 90, easing: Easing.out(Easing.quad) });
          scale.value = withTiming(DRAG_SCALE, LIFT_TIMING);
          // A restrained overshoot makes the two link cues feel alive without
          // extending farther than their fixed 48px safe offset.
          linkProgress.value = withSequence(
            withTiming(1.1, { duration: 78, easing: Easing.out(Easing.quad) }),
            withTiming(1, { duration: 72, easing: Easing.out(Easing.quad) }),
          );
          linkPulse.value = withRepeat(
            withSequence(
              withTiming(1, { duration: 520, easing: Easing.inOut(Easing.sin) }),
              withTiming(0, { duration: 520, easing: Easing.inOut(Easing.sin) }),
            ),
            -1,
            false,
          );
          hasReportedPosition.value = false;
          runOnJS(startOverlay)();
        })
        .onUpdate((event) => {
          'worklet';
          pointerX.value = event.absoluteX;
          pointerY.value = event.absoluteY;
          const movedEnough =
            !hasReportedPosition.value ||
            Math.abs(event.absoluteX - lastReportedX.value) >= DRAG_REPORT_DISTANCE ||
            Math.abs(event.absoluteY - lastReportedY.value) >= DRAG_REPORT_DISTANCE;
          if (movedEnough) {
            hasReportedPosition.value = true;
            lastReportedX.value = event.absoluteX;
            lastReportedY.value = event.absoluteY;
            runOnJS(onDragMove)(index, event.absoluteX, event.absoluteY);
          }
        })
        .onEnd((event) => {
          'worklet';
          completed.value = true;
          // Always publish the release position before resolving the drop so
          // the final highlighted target cannot lag behind the finger.
          pointerX.value = event.absoluteX;
          pointerY.value = event.absoluteY;
          guideProgress.value = withTiming(0, { duration: 105, easing: Easing.in(Easing.quad) });
          hasReportedPosition.value = true;
          lastReportedX.value = event.absoluteX;
          lastReportedY.value = event.absoluteY;
          runOnJS(onDragMove)(index, event.absoluteX, event.absoluteY);
          runOnJS(onDrop)(index, event.absoluteX, event.absoluteY);
          scale.value = withTiming(1, RETURN_TIMING);
          linkProgress.value = withTiming(0, { duration: RETURN_TIMING.duration, easing: Easing.linear }, (finished) => {
            if (finished) runOnJS(hideOverlay)();
          });
          linkPulse.value = withTiming(0, { duration: RETURN_TIMING.duration, easing: Easing.linear });
        })
        .onFinalize(() => {
          'worklet';
          if (dragging.value && !completed.value) {
            guideProgress.value = withTiming(0, { duration: 105, easing: Easing.in(Easing.quad) });
            linkProgress.value = withTiming(0, { duration: RETURN_TIMING.duration, easing: Easing.linear }, (finished) => {
              if (finished) runOnJS(cancelOverlay)();
            });
            linkPulse.value = withTiming(0, { duration: RETURN_TIMING.duration, easing: Easing.linear });
          }
          dragging.value = false;
          completed.value = false;
          scale.value = withTiming(1, RETURN_TIMING);
        }),
    [enabled, index, onDragCancel, onDragMove, onDragStart, onDrop],
  );

  return (
    <GestureDetector gesture={gesture}>
      <View style={[styles.host, priority && styles.hostPriority]}>
        <Animated.View
          ref={cardRef}
          style={[styles.card, animatedStyle]}
        >
          {children}
        </Animated.View>
        <Portal>
          {overlayVisible && overlayFrame.width > 0 ? (
            <>
              <DragGuide
                anchorX={overlayFrame.x + overlayFrame.width / 2}
                anchorY={overlayFrame.y + overlayFrame.height / 2}
                pointerX={pointerX}
                pointerY={pointerY}
                progress={guideProgress}
              />
              {linkDirections.map((direction, arrowIndex) => (
                <DirectionalLinkArrow
                  key={`${direction}-${arrowIndex}`}
                  direction={direction}
                  pointerX={pointerX}
                  pointerY={pointerY}
                  progress={linkProgress}
                  pulse={linkPulse}
                />
              ))}
            </>
          ) : null}
        </Portal>
      </View>
    </GestureDetector>
  );
}

function DragGuide({
  anchorX,
  anchorY,
  pointerX,
  pointerY,
  progress,
}: {
  anchorX: number;
  anchorY: number;
  pointerX: SharedValue<number>;
  pointerY: SharedValue<number>;
  progress: SharedValue<number>;
}) {
  const lineStyle = useAnimatedStyle(() => {
    const deltaX = pointerX.value - anchorX;
    const deltaY = pointerY.value - anchorY;
    const length = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
    const angle = Math.atan2(deltaY, deltaX);

    return {
      left: (anchorX + pointerX.value) / 2 - length / 2,
      top: (anchorY + pointerY.value) / 2 - 1,
      width: length,
      opacity: progress.value * 0.78,
      transform: [{ rotate: `${angle}rad` }],
    };
  });

  const endpointStyle = useAnimatedStyle(() => ({
    left: pointerX.value - 4,
    top: pointerY.value - 4,
    opacity: progress.value,
  }));

  return (
    <>
      <Animated.View pointerEvents="none" style={[styles.dragGuideLine, lineStyle]} />
      <Animated.View pointerEvents="none" style={[styles.dragGuideEndpoint, endpointStyle]} />
    </>
  );
}

function DirectionalLinkArrow({
  direction,
  pointerX,
  pointerY,
  progress,
  pulse,
}: {
  direction: ArrowDir;
  pointerX: SharedValue<number>;
  pointerY: SharedValue<number>;
  progress: SharedValue<number>;
  pulse: SharedValue<number>;
}) {
  const animatedStyle = useAnimatedStyle(() => {
    const distance = progress.value * LINK_OFFSET + pulse.value * 4;
    const translateX = direction === 'E'
      ? distance
      : direction === 'W'
        ? -distance
        : 0;
    const translateY = direction === 'S'
      ? distance
      : direction === 'N'
        ? -distance
        : 0;

    return {
      left: pointerX.value - 14,
      top: pointerY.value - 14,
      opacity: progress.value,
      transform: [{ translateX }, { translateY }],
    };
  }, [direction]);

  return (
    <Animated.View pointerEvents="none" style={[styles.directionalArrow, animatedStyle]}>
      <View style={[styles.directionalArrowGlyph, directionGlyphStyle(direction)]}>
        <View style={[styles.directionalArrowStroke, styles.directionalArrowStrokeUpper]} />
        <View style={[styles.directionalArrowStroke, styles.directionalArrowStrokeLower]} />
      </View>
    </Animated.View>
  );
}

function directionGlyphStyle(direction: ArrowDir) {
  switch (direction) {
    case 'N': return styles.directionalArrowGlyphN;
    case 'E': return styles.directionalArrowGlyphE;
    case 'S': return styles.directionalArrowGlyphS;
    case 'W': return styles.directionalArrowGlyphW;
  }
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
  dragGuideLine: {
    position: 'absolute',
    height: 2,
    borderRadius: 1,
    backgroundColor: '#f3c969',
    zIndex: 9998,
    shadowColor: '#55d6c2',
    shadowOpacity: 0.65,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
    elevation: 2,
  },
  dragGuideEndpoint: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#f3c969',
    backgroundColor: 'transparent',
    zIndex: 9999,
  },
  directionalArrow: {
    position: 'absolute',
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10000,
  },
  directionalArrowGlyph: {
    position: 'absolute',
    width: 28,
    height: 28,
  },
  directionalArrowGlyphE: {
    transform: [{ rotate: '0deg' }],
  },
  directionalArrowGlyphN: {
    transform: [{ rotate: '-90deg' }],
  },
  directionalArrowGlyphS: {
    transform: [{ rotate: '90deg' }],
  },
  directionalArrowGlyphW: {
    transform: [{ rotate: '180deg' }],
  },
  directionalArrowStroke: {
    position: 'absolute',
    left: 7,
    width: 14,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#f3c969',
    shadowColor: '#55d6c2',
    shadowOpacity: 0.9,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
    elevation: 3,
  },
  directionalArrowStrokeUpper: {
    top: 9,
    transform: [{ rotate: '45deg' }],
  },
  directionalArrowStrokeLower: {
    top: 17,
    transform: [{ rotate: '-45deg' }],
  },
});
