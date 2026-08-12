import { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { playSfx } from '../audio/sfx';

type Props = {
  cameraTurn: Animated.Value;
  onComplete: () => void;
};

/** A short, input-blocking encounter sting used before the duel surface opens. */
export function EncounterTransition({ cameraTurn, onComplete }: Props) {
  const { width, height } = useWindowDimensions();
  const useNativeDriver = Platform.OS !== 'web';
  const progress = useRef(new Animated.Value(0)).current;
  const titleProgress = useRef(new Animated.Value(0)).current;
  const completedRef = useRef(false);
  const textProgress = titleProgress.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [0, 1, 1],
    extrapolate: 'clamp',
  });
  const textScale = titleProgress.interpolate({
    inputRange: [0, 0.7, 1],
    outputRange: [0.78, 1.08, 1],
    extrapolate: 'clamp',
  });
  const lineWidth = progress.interpolate({
    inputRange: [0, 0.58],
    outputRange: [0, width / 2],
    extrapolate: 'clamp',
  });
  const coverHeight = progress.interpolate({
    inputRange: [0.3, 1],
    outputRange: [0, height * 0.4],
    extrapolate: 'clamp',
  });

  useEffect(() => {
    void playSfx('battleEncounter', 0.78);
    completedRef.current = false;
    progress.setValue(0);
    titleProgress.setValue(0);
    cameraTurn.setValue(0);
    const fieldAnimation = Animated.parallel([
      Animated.timing(cameraTurn, {
        toValue: 1,
        duration: 1200,
        // Fast initial sweep, then a long smooth deceleration into the final heading.
        easing: Easing.bezier(0.18, 0.88, 0.32, 1),
        useNativeDriver,
      }),
      Animated.sequence([
        Animated.timing(progress, {
          toValue: 0.58,
          duration: 620,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(progress, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: false,
        }),
      ]),
    ]);
    const titleAnimation = Animated.sequence([
      Animated.delay(820),
      Animated.timing(titleProgress, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.back(1.3)),
        useNativeDriver,
      }),
      Animated.delay(820),
    ]);
    const animation = Animated.parallel([fieldAnimation, titleAnimation]);
    const finish = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      onComplete();
    };
    animation.start(({ finished }) => {
      if (finished) finish();
    });
    // iOS can occasionally miss the completion callback when native and JS
    // driven animations finish in parallel. Keep the transition recoverable.
    const fallback = setTimeout(finish, 2400);
    return () => {
      animation.stop();
      clearTimeout(fallback);
    };
  }, [cameraTurn, onComplete, progress, titleProgress]);

  return (
    <View style={styles.root} pointerEvents="auto">
      <Animated.View style={[styles.coverTop, { height: coverHeight }]} />
      <Animated.View style={[styles.coverBottom, { height: coverHeight }]} />
      <Animated.View style={[styles.line, styles.lineLeft, { width: lineWidth }]} />
      <Animated.View style={[styles.line, styles.lineRight, { width: lineWidth }]} />
      <Animated.View
        style={[
          styles.titleWrap,
          {
            opacity: textProgress,
            transform: [{ scale: textScale }],
          },
        ]}
      >
        <Text style={styles.kicker}>TACTICAL CONTACT</Text>
        <Text style={styles.title}>ENCOUNTER!</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
    backgroundColor: 'rgba(8,10,12,0.12)',
  },
  coverTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: '#050607',
  },
  coverBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#050607',
  },
  line: {
    position: 'absolute',
    top: '50%',
    height: 2,
    marginTop: -1,
    backgroundColor: '#c6e0e4',
    shadowColor: '#c6e0e4',
    shadowOpacity: 0.85,
    shadowRadius: 8,
  },
  lineLeft: {
    left: 0,
  },
  lineRight: {
    right: 0,
  },
  titleWrap: {
    position: 'absolute',
    top: '50%',
    left: 20,
    right: 20,
    alignItems: 'center',
    marginTop: -34,
  },
  kicker: {
    color: '#aebfc3',
    fontSize: 10,
    fontFamily: 'monospace',
    fontWeight: '700',
    letterSpacing: 2,
  },
  title: {
    color: '#eef3f3',
    fontSize: 42,
    fontWeight: '900',
    letterSpacing: 2.5,
    textShadowColor: 'rgba(198,224,228,0.8)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 12,
  },
});
