import { useEffect, useRef } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import type { ArrowDir } from '../game/battle/grid';

type Props = {
  direction: ArrowDir;
  activated?: boolean;
  spent?: boolean;
  size?: number;
};

const ICON: Record<ArrowDir, keyof typeof Ionicons.glyphMap> = {
  N: 'arrow-up',
  E: 'arrow-forward',
  S: 'arrow-down',
  W: 'arrow-back',
};

/** A compact vector link marker. Activated receivers get a restrained live glow. */
export function LinkArrow({ direction, activated = false, spent = false, size = 14 }: Props) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!activated || spent) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 780, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 780, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [activated, pulse, spent]);

  const color = spent ? 'rgba(126, 180, 207, 0.26)' : activated ? '#d8fbff' : '#78b7d3';
  return (
    <View style={[styles.wrap, { width: size + 3, height: size + 3 }]} pointerEvents="none">
      {activated && !spent ? (
        <Animated.View style={[styles.halo, { opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0.88] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.82, 1.16] }) }] }]} />
      ) : null}
      <Ionicons name={ICON[direction]} size={size} color={color} style={activated && !spent ? styles.litIcon : styles.icon} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: '92%', height: '92%', borderRadius: 99, backgroundColor: '#8ce8f4' },
  icon: { textShadowColor: 'rgba(5, 18, 25, 0.9)', textShadowRadius: 2 },
  litIcon: { textShadowColor: '#7ee8f4', textShadowRadius: 5 },
});
