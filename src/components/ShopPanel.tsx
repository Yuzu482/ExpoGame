import { AccessibilityInfo, Animated, Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';

import type { ShopOffer } from '../game/shop/catalog';
import { eventSurface } from '../theme/eventSurface';

type Props = {
  visible: boolean;
  money: number;
  offers: ShopOffer[];
  onBuy: (offerId: string) => void;
  onClose: () => void;
  notice?: string | null;
};

export function ShopPanel({ visible, money, offers, onBuy, onClose, notice }: Props) {
  const [reduceMotion, setReduceMotion] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => mounted && setReduceMotion(enabled));
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    progress.setValue(visible && !reduceMotion ? 0 : 1);
    if (visible && !reduceMotion) {
      Animated.timing(progress, { toValue: 1, duration: 220, useNativeDriver: true }).start();
    }
  }, [visible, reduceMotion, progress]);

  return (
    <Modal visible={visible} transparent animationType="none" supportedOrientations={['landscape-left', 'landscape-right']} onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Animated.View style={[styles.sheet, { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>
          <Image source={require('../assets/textures/Rock057.png')} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
          <LinearGradient colors={['rgba(20,16,11,0.87)', 'rgba(10,8,6,0.95)']} style={StyleSheet.absoluteFillObject} />
          <View style={styles.cornerTop} pointerEvents="none" /><View style={styles.cornerBottom} pointerEvents="none" />
          <View style={styles.columns}>
            <View style={styles.intro}>
              <Text style={styles.kicker}>FIELD DEPOT</Text>
              <View style={styles.rule} />
              <Text style={styles.title}>Shop</Text>
              <Text style={styles.subtitle}>补给与装备 · 选择后立即扣除资金</Text>
              <View style={styles.ledger}><Text style={styles.ledgerLabel}>持有金币</Text><Text style={styles.ledgerValue}>{String(money).padStart(3, '0')}</Text></View>
            </View>
            <View style={styles.listCol}>
              <Text style={styles.kicker}>AVAILABLE STOCK</Text>
              <View style={styles.list}>
                {offers.map((offer, index) => {
                  const canAfford = money >= offer.price;
                  return <View key={offer.id} style={styles.row}>
                    <Text style={styles.index}>{String(index + 1).padStart(2, '0')}</Text>
                    <View style={styles.rowInfo}><Text style={[styles.rowName, !canAfford && styles.dim]} numberOfLines={1}>{offer.name}</Text><Text style={styles.rowMeta}>{offer.itemId} · {offer.price}G</Text></View>
                    <Pressable style={({ pressed }) => [styles.buyBtn, !canAfford && styles.buyDisabled, pressed && canAfford && styles.pressed]} onPress={() => onBuy(offer.id)} disabled={!canAfford} accessibilityRole="button" accessibilityLabel={`Buy ${offer.name}`}><Text style={[styles.buyText, !canAfford && styles.buyTextDisabled]}>购买</Text></Pressable>
                  </View>;
                })}
              </View>
              {notice ? <Text style={styles.notice}>{notice}</Text> : null}
              <Pressable style={({ pressed }) => [styles.close, pressed && styles.pressed]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Leave shop"><Text style={styles.closeText}>离开商店</Text></Pressable>
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: eventSurface.backdrop, justifyContent: 'center', paddingHorizontal: 28 },
  sheet: { position: 'relative', overflow: 'hidden', backgroundColor: eventSurface.panel, borderWidth: 1, borderColor: eventSurface.hairline, minHeight: 280, shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 12 },
  columns: { flexDirection: 'row', flex: 1 },
  intro: { flexBasis: '42%', padding: 22, borderRightWidth: 1, borderRightColor: eventSurface.hairline },
  listCol: { flex: 1, padding: 20, justifyContent: 'center' },
  kicker: { fontFamily: 'monospace', fontSize: 10, letterSpacing: 2, color: eventSurface.runeDim, marginBottom: 8 },
  rule: { height: 1, backgroundColor: eventSurface.hairline, marginBottom: 16 },
  title: { color: eventSurface.ink, fontSize: 28, fontWeight: '700' },
  subtitle: { color: eventSurface.inkMuted, fontSize: 13, lineHeight: 20, marginTop: 10 },
  ledger: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderBottomWidth: 1, borderColor: eventSurface.hairline, paddingVertical: 9, marginTop: 22 },
  ledgerLabel: { color: eventSurface.runeDim, fontFamily: 'monospace', fontSize: 11 },
  ledgerValue: { color: eventSurface.ink, fontFamily: 'monospace', fontSize: 15 },
  list: { marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, borderBottomWidth: 1, borderBottomColor: eventSurface.hairline },
  index: { color: eventSurface.runeDim, fontFamily: 'monospace', fontSize: 11 },
  rowInfo: { flex: 1, gap: 3 },
  rowName: { color: eventSurface.ink, fontSize: 15, fontWeight: '600' },
  rowMeta: { color: eventSurface.inkMuted, fontFamily: 'monospace', fontSize: 11 },
  dim: { color: eventSurface.inkFaint },
  buyBtn: { backgroundColor: eventSurface.rune, paddingHorizontal: 14, paddingVertical: 8 },
  buyDisabled: { backgroundColor: 'rgba(245,245,245,0.12)' },
  buyText: { color: eventSurface.panel, fontSize: 13, fontWeight: '700' },
  buyTextDisabled: { color: eventSurface.inkMuted },
  notice: { color: eventSurface.danger, fontSize: 12, marginTop: 10 },
  close: { borderWidth: 1, borderColor: eventSurface.runeDim, paddingVertical: 10, alignItems: 'center', marginTop: 14 },
  closeText: { color: eventSurface.ink, fontSize: 14, fontWeight: '600' },
  pressed: { opacity: 0.82 },
  cornerTop: { position: 'absolute', top: 8, right: 8, width: 11, height: 11, borderTopWidth: 1, borderRightWidth: 1, borderColor: eventSurface.runeDim, zIndex: 2 },
  cornerBottom: { position: 'absolute', bottom: 8, right: 8, width: 11, height: 11, borderBottomWidth: 1, borderRightWidth: 1, borderColor: eventSurface.runeDim, zIndex: 2 },
});
