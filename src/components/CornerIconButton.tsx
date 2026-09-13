import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentProps, useMemo } from 'react';
import { StyleSheet, Text } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  measure,
  runOnJS,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { colors } from '../theme/colors';
import { triggerHaptic } from '../platform/haptics';

type IconName = ComponentProps<typeof Ionicons>['name'];

const COLLAPSED_SIZE = 44;
const EXPAND_MS = 380;
const LONG_PRESS_MS = 380;
const HAPTIC_AT = 0.25;

type Props = {
  label: string;
  icon: IconName;
  onActivate: () => void;
  circle?: boolean;
};

async function triggerExpandHaptic() {
  try {
    await triggerHaptic('medium');
  } catch {
    // Web / unsupported devices: ignore
  }
}

/**
 * Icon-only corner control: tap opens; long-press expands with label,
 * haptic at 25% expand. Expanded state stays while finger is down (even off-button);
 * on release: inside → open, outside → collapse only.
 */
export function CornerIconButton({ label, icon, onActivate, circle = false }: Props) {
  const ref = useAnimatedRef<Animated.View>();
  const expand = useSharedValue(0);
  const fingerInside = useSharedValue(true);
  const hapticFired = useSharedValue(false);
  const didLongPress = useSharedValue(false);

  const expandedWidth = useMemo(
    () => Math.max(120, 52 + label.length * 8.2),
    [label],
  );

  const collapse = () => {
    'worklet';
    hapticFired.value = false;
    didLongPress.value = false;
    expand.value = withTiming(0, {
      duration: EXPAND_MS * 0.85,
      easing: Easing.out(Easing.cubic),
    });
  };

  const startExpand = () => {
    'worklet';
    didLongPress.value = true;
    fingerInside.value = true;
    hapticFired.value = false;
    expand.value = withTiming(1, {
      duration: EXPAND_MS,
      easing: Easing.out(Easing.cubic),
    });
  };

  useAnimatedReaction(
    () => expand.value,
    (current, previous) => {
      const prev = previous ?? 0;
      if (!hapticFired.value && prev < HAPTIC_AT && current >= HAPTIC_AT) {
        hapticFired.value = true;
        runOnJS(triggerExpandHaptic)();
      }
    },
  );

  const isInsideBounds = (absoluteX: number, absoluteY: number) => {
    'worklet';
    const m = measure(ref);
    if (m === null) {
      return fingerInside.value;
    }
    const pad = 8;
    return (
      absoluteX >= m.pageX - pad &&
      absoluteX <= m.pageX + m.width + pad &&
      absoluteY >= m.pageY - pad &&
      absoluteY <= m.pageY + m.height + pad
    );
  };

  const tap = Gesture.Tap().onEnd(() => {
    runOnJS(onActivate)();
  });

  // Pan after long-press keeps the expand visible while finger moves away;
  // open vs collapse is decided only on finger up.
  const holdReveal = Gesture.Pan()
    .activateAfterLongPress(LONG_PRESS_MS)
    .onStart(() => {
      startExpand();
    })
    .onUpdate((e) => {
      fingerInside.value = isInsideBounds(e.absoluteX, e.absoluteY);
    })
    .onEnd((e) => {
      const inside = isInsideBounds(e.absoluteX, e.absoluteY);
      if (didLongPress.value && inside) {
        runOnJS(onActivate)();
      }
      collapse();
    })
    .onFinalize((_e, success) => {
      // Touch cancelled by system (not a deliberate slide-away): still collapse only if needed
      if (didLongPress.value && !success && expand.value > 0) {
        collapse();
      }
    });

  const gesture = Gesture.Exclusive(holdReveal, tap);

  const shellStyle = useAnimatedStyle(() => ({
    width:
      COLLAPSED_SIZE + (expandedWidth - COLLAPSED_SIZE) * expand.value,
    height: COLLAPSED_SIZE,
    borderColor: `${circle ? 'rgba(200,173,118,' : 'rgba(238,227,206,'}${interpolate(
      expand.value,
      [0, 1],
      circle ? [0.14, 0.3] : [0.18, 0.34],
      Extrapolation.CLAMP,
    )})`,
    backgroundColor: `${circle ? 'rgba(48,45,37,' : 'rgba(238,227,206,'}${interpolate(
      expand.value,
      [0, 1],
      circle ? [0.92, 0.98] : [0, 0.06],
      Extrapolation.CLAMP,
    )})`,
    borderRadius: circle ? COLLAPSED_SIZE / 2 : 10,
    paddingHorizontal: circle ? 13 * expand.value : 13,
    gap: circle ? 8 * expand.value : 8,
  }));

  const labelStyle = useAnimatedStyle(() => ({
    opacity: interpolate(
      expand.value,
      [0.12, 0.4],
      [0, 1],
      Extrapolation.CLAMP,
    ),
    maxWidth: interpolate(
      expand.value,
      [0, 1],
      [0, expandedWidth - 48],
      Extrapolation.CLAMP,
    ),
    transform: [
      {
        translateX: interpolate(
          expand.value,
          [0, 1],
          [-4, 0],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        ref={ref}
        style={[styles.shell, circle && styles.circleShell, shellStyle]}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={`Activates ${label}`}
        accessibilityState={{ disabled: false, busy: false }}
      >
        <Ionicons name={icon} size={18} color={colors.ink} />
        <Animated.View style={[styles.labelClip, labelStyle]}>
          <Text style={styles.label} numberOfLines={1}>
            {label}
          </Text>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  shell: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingHorizontal: 13,
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
  },
  circleShell: {
    justifyContent: 'center',
    paddingHorizontal: 0,
  },
  labelClip: {
    overflow: 'hidden',
  },
  label: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '600',
  },
});
