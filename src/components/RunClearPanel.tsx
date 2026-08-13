import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { RunClearState } from '../game/run/runClear';
import { colors } from '../theme/colors';

type Props = {
  visible: boolean;
  clear: RunClearState;
  onAcknowledge: () => void;
};

const REASON_COPY: Record<RunClearState['reason'], string> = {
  boss: '击败最终威胁，旅程告一段落。',
  exit: '抵达出口，外域探索完成。',
};

/** Run cleared — acknowledge clears the slot and returns to the title. */
export function RunClearPanel({ visible, clear, onAcknowledge }: Props) {
  const insets = useSafeAreaInsets();
  const place = clear.mapName ?? clear.mapId;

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
          <Text style={styles.kicker}>旅程完成</Text>
          <Text style={styles.title}>Victory</Text>
          <Text style={styles.body}>{REASON_COPY[clear.reason]}</Text>
          <Text style={styles.meta}>{place}</Text>

          <Pressable
            style={({ pressed }) => [
              styles.confirm,
              pressed && styles.pressed,
            ]}
            onPress={onAcknowledge}
            accessibilityRole="button"
            accessibilityLabel="Acknowledge victory"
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
    backgroundColor: 'rgba(0,0,0,0.88)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  sheet: {
    backgroundColor: '#0e1210',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(157,206,168,0.35)',
    padding: 22,
  },
  kicker: {
    color: '#9dcea8',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  title: {
    color: colors.ink,
    fontSize: 28,
    fontWeight: '800',
    marginTop: 6,
  },
  body: {
    color: colors.inkMuted,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 12,
  },
  meta: {
    color: '#9dcea8',
    fontSize: 13,
    marginTop: 10,
    fontFamily: 'monospace',
  },
  confirm: {
    marginTop: 24,
    backgroundColor: colors.accent,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  confirmText: {
    color: colors.bg,
    fontSize: 16,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
});
