import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

/** Reveals the game scene after the menu-to-game navigation completes. */
export function GameArrivalTransition() {
  const progress = useRef(new Animated.Value(0)).current;
  const cancelledRef = useRef(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    cancelledRef.current = false;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 920,
      easing: Easing.bezier(0.22, 0.82, 0.26, 1),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished && !cancelledRef.current) setDone(true);
    });
    return () => {
      cancelledRef.current = true;
      animation.stop();
    };
  }, [progress]);

  if (done) return null;

  const veilOpacity = progress.interpolate({
    inputRange: [0, 0.62, 1],
    outputRange: [1, 0.92, 0],
    extrapolate: 'clamp',
  });
  const lineScale = progress.interpolate({
    inputRange: [0, 0.55, 1],
    outputRange: [1, 0.35, 0],
    extrapolate: 'clamp',
  });
  const titleOpacity = progress.interpolate({
    inputRange: [0, 0.28, 0.72, 1],
    outputRange: [1, 1, 0.28, 0],
    extrapolate: 'clamp',
  });
  const titleScale = progress.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [1, 1.04, 1.12],
    extrapolate: 'clamp',
  });

  return (
    <View style={styles.root} pointerEvents="auto">
      <Animated.View style={[styles.veil, { opacity: veilOpacity }]} />
      <Animated.View
        style={[styles.line, styles.lineTop, { transform: [{ scaleX: lineScale }] }]}
      />
      <Animated.View
        style={[styles.line, styles.lineBottom, { transform: [{ scaleX: lineScale }] }]}
      />
      <Animated.View
        style={{ opacity: titleOpacity, transform: [{ scale: titleScale }] }}
      >
        <Text style={styles.kicker}>SESSION LINKED</Text>
        <Text style={styles.title}>OUTLANDS</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 180,
    alignItems: 'center',
    justifyContent: 'center',
  },
  veil: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#07090b',
  },
  line: {
    position: 'absolute',
    left: 24,
    right: 24,
    height: 1,
    backgroundColor: '#c6e0e4',
    shadowColor: '#c6e0e4',
    shadowOpacity: 0.75,
    shadowRadius: 8,
  },
  lineTop: { top: '42%' },
  lineBottom: { bottom: '42%' },
  kicker: {
    color: '#9aa8ad',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2.2,
    textAlign: 'center',
  },
  title: {
    color: '#eef3f3',
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: 3,
    marginTop: 8,
    textAlign: 'center',
  },
});
