import { SafeModalFrame } from './SafeModalFrame';
import { RunSummary } from './RunSummary';
import type { InMapStatus } from '../game/player/status/inMapStatus';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { RunClearState } from '../game/run/runClear';
import { colors } from '../theme/colors';

type Props = {
  status?: InMapStatus;
  visible: boolean;
  clear: RunClearState;
  onAcknowledge: () => void;
};

const REASON_COPY: Record<RunClearState['reason'], string> = {
  boss: "The final guardian has fallen.",
  exit: "You reached the exit.",
};

/** Run cleared — acknowledge clears the slot and returns to the title. */
export function RunClearPanel({ visible, clear, onAcknowledge, status }: Props) {
  const insets = useSafeAreaInsets();
  const place = clear.mapName ?? clear.mapId;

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
          <Text style={styles.kicker}>Run complete</Text>
          <Text style={styles.title}>Victory</Text>
          <Text style={styles.body}>{REASON_COPY[clear.reason]}</Text>
          <Text style={styles.meta}>{place}</Text>
          {status ? <RunSummary status={status} /> : null}
          </ScrollView>

          <Pressable
            style={({ pressed }) => [
              styles.confirm,
              pressed && styles.pressed,
            ]}
            onPress={onAcknowledge}
            accessibilityRole="button"
            accessibilityLabel="Acknowledge victory"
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
    backgroundColor: 'rgba(0,0,0,0.88)',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  sheet: {
    flex: 1,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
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
    marginTop: 12,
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
