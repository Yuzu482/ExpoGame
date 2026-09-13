import { SafeModalFrame } from './SafeModalFrame';
import { RunSummary } from './RunSummary';
import type { InMapStatus } from '../game/player/status/inMapStatus';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { GameOverState } from '../game/run/gameOver';
import { colors } from '../theme/colors';
import { eventSurface, eventSurfaceBorder } from '../theme/eventSurface';

type Props = {
  status?: InMapStatus;
  visible: boolean;
  gameOver: GameOverState;
  onAcknowledge: () => void;
};

const REASON_COPY: Record<GameOverState['reason'], string> = {
  lp_zero: "You ran out of HP.",
};

/** Run failed — acknowledge clears the slot and returns to the title. */
export function GameOverPanel({
  visible,
  gameOver,
  status,
  onAcknowledge,
}: Props) {
  const insets = useSafeAreaInsets();
  const sourceLabel =
    gameOver.source === 'boss'
      ? 'Boss'
      : gameOver.source === 'elite'
        ? "Elite battle"
        : gameOver.source === 'battle'
          ? "Battle"
          : null;

  return (
    <Modal visible={visible} transparent animationType="fade" supportedOrientations={['landscape-left', 'landscape-right']}>
      <SafeModalFrame
        scroll={false}
        style={[
          styles.backdrop,
          {
            paddingTop: Math.max(insets.top, 16),
            paddingBottom: Math.max(insets.bottom, 16),
          },
        ]}
      >
        <View style={styles.sheet}>
          <ScrollView style={{ flex: 1, minHeight: 0 }}>
          <Text style={styles.kicker}>Run ended</Text>
          <Text style={styles.title}>Game Over</Text>
          <Text style={styles.body}>{REASON_COPY[gameOver.reason]}</Text>
          {sourceLabel || gameOver.enemyName ? (
            <Text style={styles.meta}>
              {[sourceLabel, gameOver.enemyName].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
          {status ? <RunSummary status={status} /> : null}

          </ScrollView>
          <Pressable
            style={({ pressed }) => [
              styles.confirm,
              pressed && styles.pressed,
            ]}
            onPress={onAcknowledge}
            accessibilityRole="button"
            accessibilityLabel="Acknowledge game over"
          >
            <Text style={styles.confirmText}>Main menu</Text>
          </Pressable>
        </View>
      </SafeModalFrame>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 3, 3, 0.86)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  sheet: {
    flex: 1,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    backgroundColor: eventSurface.panel,
    ...eventSurfaceBorder,
    borderColor: 'rgba(232,160,160,0.34)',
    borderRadius: eventSurface.radius,
    padding: 22,
  },
  kicker: {
    color: '#e8a0a0',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  title: {
    color: eventSurface.ink,
    fontSize: 28,
    fontWeight: '800',
    marginTop: 6,
  },
  body: {
    color: eventSurface.inkMuted,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 12,
  },
  meta: {
    color: '#c4a0a0',
    fontSize: 13,
    marginTop: 10,
    fontFamily: 'monospace',
  },
  confirm: {
    marginTop: 12,
    backgroundColor: 'rgba(232,160,160,0.18)',
    borderWidth: 1,
    borderColor: eventSurface.danger,
    borderRadius: eventSurface.radius,
    paddingVertical: 14,
    alignItems: 'center',
  },
  confirmText: {
    color: eventSurface.ink,
    fontSize: 16,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
});
