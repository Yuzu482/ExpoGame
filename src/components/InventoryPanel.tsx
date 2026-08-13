import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { stackBackpack } from '../game/items/defs';
import { colors } from '../theme/colors';

type Props = {
  visible: boolean;
  backpack: string[];
  health: number;
  stamina: number;
  onUse: (itemId: string) => void;
  onClose: () => void;
  notice?: string | null;
};

export function InventoryPanel({
  visible,
  backpack,
  health,
  stamina,
  onUse,
  onClose,
  notice,
}: Props) {
  const stacks = stackBackpack(backpack);

  return (
    <Modal
      visible={visible}
      supportedOrientations={['landscape-left', 'landscape-right']}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>背包</Text>
          <Text style={styles.subtitle}>
            HP {health} · Stamina {stamina}
          </Text>

          <View style={styles.list}>
            {stacks.length === 0 ? (
              <Text style={styles.empty}>空空如也</Text>
            ) : (
              stacks.map((row) => (
                <View key={row.id} style={styles.row}>
                  <View style={styles.info}>
                    <Text style={styles.name}>
                      {row.def.name} ×{row.qty}
                    </Text>
                    <Text style={styles.meta}>{row.def.description}</Text>
                  </View>
                  <Pressable
                    style={({ pressed }) => [
                      styles.useBtn,
                      pressed && styles.pressed,
                    ]}
                    onPress={() => onUse(row.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Use ${row.def.name}`}
                  >
                    <Text style={styles.useText}>使用</Text>
                  </Pressable>
                </View>
              ))
            )}
          </View>

          {notice ? <Text style={styles.notice}>{notice}</Text> : null}

          <Pressable
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close bag"
          >
            <Text style={styles.closeText}>关闭</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  sheet: {
    backgroundColor: '#161616',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.16)',
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 18,
  },
  title: {
    color: colors.ink,
    fontSize: 22,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.inkMuted,
    fontSize: 13,
    marginTop: 4,
    marginBottom: 16,
  },
  list: {
    gap: 10,
    marginBottom: 12,
  },
  empty: {
    color: colors.inkMuted,
    fontSize: 13,
    paddingVertical: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(245,245,245,0.12)',
  },
  info: {
    flex: 1,
    gap: 2,
  },
  name: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '600',
  },
  meta: {
    color: colors.inkMuted,
    fontSize: 12,
  },
  useBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: colors.accent,
  },
  useText: {
    color: colors.bg,
    fontSize: 13,
    fontWeight: '700',
  },
  notice: {
    color: '#e8a0a0',
    fontSize: 12,
    marginBottom: 10,
  },
  close: {
    marginTop: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.25)',
    paddingVertical: 12,
    alignItems: 'center',
  },
  closeText: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.85,
  },
});
