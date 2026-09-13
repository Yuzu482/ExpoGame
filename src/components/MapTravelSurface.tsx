import { SafeModalFrame } from './SafeModalFrame';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme/colors';
import { eventSurface, eventSurfaceBorder } from '../theme/eventSurface';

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
      <SafeModalFrame style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>Leave this floor?</Text>
          <Text style={styles.body}>
            {fromMapId} → {label}
          </Text>
          <Text style={styles.hint}>
            Keep your HP, gold, items and cards. This floor resets when you leave.</Text>
          <View style={styles.row}>
            <Pressable
              style={({ pressed }) => [
                styles.btn,
                styles.cancel,
                pressed && styles.pressed,
              ]}
              onPress={onCancel}
            >
              <Text style={styles.cancelText}>Stay</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [
                styles.btn,
                styles.confirm,
                pressed && styles.pressed,
              ]}
              onPress={onConfirm}
            >
              <Text style={styles.confirmText}>Travel</Text>
            </Pressable>
          </View>
        </View>
      </SafeModalFrame>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: eventSurface.backdrop,
    justifyContent: 'center',
    padding: 24,
  },
  sheet: {
    backgroundColor: eventSurface.panel,
    ...eventSurfaceBorder,
    borderRadius: eventSurface.radius,
    padding: 20,
    gap: 12,
  },
  title: {
    color: eventSurface.ink,
    fontSize: 18,
    fontWeight: '700',
  },
  body: {
    color: eventSurface.inkMuted,
    fontSize: 15,
  },
  hint: {
    color: eventSurface.inkFaint,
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
    backgroundColor: eventSurface.panelRaised,
  },
  confirm: {
    backgroundColor: 'rgba(157,206,168,0.18)',
    borderWidth: 1,
    borderColor: eventSurface.success,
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
