import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme/colors';

type Props = {
  visible: boolean;
  fromMapId: string;
  toMapId: string;
  toMapName?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Confirm leaving the current floor via an exit tile. */
export function MapTravelSurface({
  visible,
  fromMapId,
  toMapId,
  toMapName,
  onConfirm,
  onCancel,
}: Props) {
  const label = toMapName ?? toMapId;

  return (
    <Modal visible={visible} transparent animationType="fade" supportedOrientations={['landscape-left', 'landscape-right']}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>离开当前区域</Text>
          <Text style={styles.body}>
            {fromMapId} → {label}
          </Text>
          <Text style={styles.hint}>
            会携带生命、金钱、背包、忆念体与装备牌组；本层格子状态重置。
          </Text>
          <View style={styles.row}>
            <Pressable
              style={({ pressed }) => [
                styles.btn,
                styles.cancel,
                pressed && styles.pressed,
              ]}
              onPress={onCancel}
            >
              <Text style={styles.cancelText}>暂不离开</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [
                styles.btn,
                styles.confirm,
                pressed && styles.pressed,
              ]}
              onPress={onConfirm}
            >
              <Text style={styles.confirmText}>前往</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 24,
  },
  sheet: {
    backgroundColor: '#1e1e24',
    borderRadius: 12,
    padding: 20,
    gap: 12,
  },
  title: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: '700',
  },
  body: {
    color: colors.inkMuted,
    fontSize: 15,
  },
  hint: {
    color: colors.inkMuted,
    fontSize: 13,
    lineHeight: 18,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  btn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  cancel: {
    backgroundColor: '#2a2a32',
  },
  confirm: {
    backgroundColor: '#3d5a4a',
  },
  cancelText: {
    color: '#ccc',
    fontWeight: '600',
  },
  confirmText: {
    color: '#e8ffe8',
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
});
