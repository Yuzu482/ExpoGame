import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

export function GameEnterTransition() {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 650,
      easing: Easing.bezier(0.16, 0.8, 0.28, 1),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress]);

  const veilOpacity = progress.interpolate({
    inputRange: [0, 0.68, 1],
    outputRange: [0, 0.96, 1],
  });
  const titleOpacity = progress.interpolate({
    inputRange: [0.12, 0.48, 1],
    outputRange: [0, 1, 1],
    extrapolate: 'clamp',
  });
  const titleScale = progress.interpolate({
    inputRange: [0.12, 0.55, 1],
    outputRange: [0.88, 1.02, 1],
    extrapolate: 'clamp',
  });
  const lineScale = progress.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [0.08, 0.72, 1],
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
        <Text style={styles.kicker}>OUTLANDS / SESSION START</Text>
        <Text style={styles.title}>ENTERING</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 200,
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
