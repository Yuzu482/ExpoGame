import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { GameOverState } from '../game/run/gameOver';
import { colors } from '../theme/colors';
import { eventSurface, eventSurfaceBorder } from '../theme/eventSurface';

type Props = {
  visible: boolean;
  gameOver: GameOverState;
  onAcknowledge: () => void;
};

const REASON_COPY: Record<GameOverState['reason'], string> = {
  lp_zero: '生命值归零，旅程在此终结。',
};

/** Run failed — acknowledge clears the slot and returns to the title. */
export function GameOverPanel({
  visible,
  gameOver,
  onAcknowledge,
}: Props) {
  const insets = useSafeAreaInsets();
  const sourceLabel =
    gameOver.source === 'boss'
      ? 'Boss'
      : gameOver.source === 'elite'
        ? '精英战'
        : gameOver.source === 'battle'
          ? '战斗'
          : null;

  return (
    <Modal visible={visible} transparent animationType="fade" supportedOrientations={['landscape-left', 'landscape-right']}>
      <View
        style={[
          styles.backdrop,
          {
            paddingTop: Math.max(insets.top, 16),
            paddingBottom: Math.max(insets.bottom, 16),
          },
        ]}
      >
        <View style={styles.sheet}>
          <Text style={styles.kicker}>旅程失败</Text>
          <Text style={styles.title}>Game Over</Text>
          <Text style={styles.body}>{REASON_COPY[gameOver.reason]}</Text>
          {sourceLabel || gameOver.enemyName ? (
            <Text style={styles.meta}>
              {[sourceLabel, gameOver.enemyName].filter(Boolean).join(' · ')}
            </Text>
          ) : null}

          <Pressable
            style={({ pressed }) => [
              styles.confirm,
              pressed && styles.pressed,
            ]}
            onPress={onAcknowledge}
            accessibilityRole="button"
            accessibilityLabel="Acknowledge game over"
          >
            <Text style={styles.confirmText}>返回主菜单</Text>
          </Pressable>
        </View>
      </View>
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
    marginTop: 24,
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
