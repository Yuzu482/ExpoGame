import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ShopOffer } from '../game/shop/catalog';
import { colors } from '../theme/colors';

type Props = {
  visible: boolean;
  money: number;
  offers: ShopOffer[];
  onBuy: (offerId: string) => void;
  onClose: () => void;
  /** Last buy error for inline feedback */
  notice?: string | null;
};

export function ShopPanel({
  visible,
  money,
  offers,
  onBuy,
  onClose,
  notice,
}: Props) {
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
          <Text style={styles.title}>Shop</Text>
          <Text style={styles.subtitle}>金钱 {money}</Text>

          <View style={styles.list}>
            {offers.map((offer) => {
              const canAfford = money >= offer.price;
              return (
                <View key={offer.id} style={styles.row}>
                  <View style={styles.rowInfo}>
                    <Text style={styles.rowName}>{offer.name}</Text>
                    <Text style={styles.rowMeta}>
                      {offer.itemId} · {offer.price}G
                    </Text>
                  </View>
                  <Pressable
                    style={({ pressed }) => [
                      styles.buyBtn,
                      !canAfford && styles.buyDisabled,
                      pressed && canAfford && styles.pressed,
                    ]}
                    onPress={() => onBuy(offer.id)}
                    disabled={!canAfford}
                    accessibilityRole="button"
                    accessibilityLabel={`Buy ${offer.name}`}
                  >
                    <Text
                      style={[
                        styles.buyText,
                        !canAfford && styles.buyTextDisabled,
                      ]}
                    >
                      购买
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>

          {notice ? <Text style={styles.notice}>{notice}</Text> : null}

          <Pressable
            style={({ pressed }) => [styles.close, pressed && styles.pressed]}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Leave shop"
          >
            <Text style={styles.closeText}>离开</Text>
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(245,245,245,0.12)',
  },
  rowInfo: {
    flex: 1,
    gap: 2,
  },
  rowName: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '600',
  },
  rowMeta: {
    color: colors.inkMuted,
    fontSize: 12,
    fontFamily: 'monospace',
  },
  buyBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
    backgroundColor: colors.accent,
  },
  buyDisabled: {
    backgroundColor: 'rgba(245,245,245,0.12)',
  },
  buyText: {
    color: colors.bg,
    fontSize: 13,
    fontWeight: '700',
  },
  buyTextDisabled: {
    color: colors.inkMuted,
  },
  notice: {
    color: '#e8a0a0',
    fontSize: 12,
    marginBottom: 10,
  },
  close: {
    marginTop: 6,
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
