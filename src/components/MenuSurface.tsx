import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { replace } from '../nav/route';
import { eventSurface } from '../theme/eventSurface';

const DOT_COUNT = 264;

export function MenuBackdrop() {
  return (
    <View style={styles.backdrop} pointerEvents="none">
      <View style={styles.runeRing} />
      <View style={styles.ruinLine} />
      <View style={styles.runeLine} />
      <View style={styles.dotGrid}>
      {Array.from({ length: DOT_COUNT }, (_, index) => (
        <View key={index} style={styles.dot} />
      ))}
      </View>
    </View>
  );
}

/** Shared, restrained page motion. Native reduce-motion is honored on every menu. */
export function MenuTransition({
  children,
  exiting = false,
  onExited,
}: {
  children: ReactNode;
  exiting?: boolean;
  onExited?: () => void;
}) {
  const progress = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);
  useEffect(() => {
    progress.stopAnimation();
    if (reduceMotion) {
      progress.setValue(exiting ? 0 : 1);
      if (exiting) onExited?.();
      return;
    }
    if (exiting) {
      Animated.timing(progress, {
        toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true,
      }).start(({ finished }) => { if (finished) onExited?.(); });
      return;
    }
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    }).start();
  }, [exiting, onExited, progress, reduceMotion]);
  return (
    <Animated.View style={{ flex: 1, opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }}>
      {children}
    </Animated.View>
  );
}

type MenuHeaderProps = {
  kicker: string;
  onBack?: () => void;
  backLabel?: string;
};

export function MenuHeader({ kicker, onBack, backLabel = 'MENU' }: MenuHeaderProps) {
  return (
    <View style={styles.topBar}>
      {onBack ? (
        <Pressable
          style={styles.backButton}
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={`Back to ${backLabel.toLowerCase()}`}
        >
          <Text style={styles.backIcon}>‹</Text>
          <Text style={styles.backText}>{backLabel}</Text>
        </Pressable>
      ) : (
        <View style={styles.topBarSpacer} />
      )}
      <Text style={styles.kicker}>{kicker}</Text>
    </View>
  );
}

export function goToMainMenu() {
  replace('mainmenu');
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, overflow: 'hidden', backgroundColor: eventSurface.panel },
  runeRing: { position: 'absolute', width: 260, height: 260, borderRadius: 999, borderWidth: 1, borderColor: eventSurface.hairline, right: -100, top: -110 },
  ruinLine: { position: 'absolute', left: 18, right: 18, top: '24%', height: 1, backgroundColor: 'rgba(239, 231, 214, 0.12)' },
  runeLine: { position: 'absolute', left: 24, right: 24, bottom: '18%', height: 1, backgroundColor: 'rgba(212, 178, 120, 0.18)' },
  dotGrid: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'flex-start',
    paddingTop: 12,
    paddingLeft: 13,
    opacity: 0.66,
  },
  dot: {
    width: 3,
    height: 3,
    borderRadius: 99,
    backgroundColor: eventSurface.runeDim,
    marginRight: 27,
    marginBottom: 25,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topBarSpacer: { flex: 1 },
  backButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 },
  backIcon: { color: eventSurface.rune, fontSize: 28, lineHeight: 26 },
  backText: { color: eventSurface.inkMuted, fontSize: 10, fontWeight: '800', letterSpacing: 1.2 },
  kicker: { color: eventSurface.inkFaint, fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
});
