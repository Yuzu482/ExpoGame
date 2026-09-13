import { GameIcon, IconStat } from './GameIcon';
import { ITEMS } from '../game/items/defs';
import { SafeModalFrame } from './SafeModalFrame';
import { AccessibilityInfo, Animated, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';

import type { ShopOffer } from '../game/shop/catalog';
import { eventSurface } from '../theme/eventSurface';
import { useSafeLayout } from '../platform/safeLayout';

type Props = {
  visible: boolean;
  money: number;
  offers: ShopOffer[];
  onBuy: (offerId: string) => void;
  onClose: () => void;
  notice?: string | null;
};

export function ShopPanel({ visible, money, offers, onBuy, onClose, notice }: Props) {
  const safe = useSafeLayout();
  const compact = safe.width < 620;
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
      <SafeModalFrame scroll={false} style={styles.backdrop}>
        <Animated.View style={[styles.sheet, { height: Math.min(safe.height, 440), opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }]}>
          <Image source={require('../assets/textures/Rock057.png')} style={StyleSheet.absoluteFill} resizeMode="cover" />
          <LinearGradient colors={['rgba(20,16,11,0.87)', 'rgba(10,8,6,0.95)']} style={StyleSheet.absoluteFill} />
          <View style={styles.cornerTop} pointerEvents="none" /><View style={styles.cornerBottom} pointerEvents="none" />
          <View style={[styles.columns, compact && styles.columnsCompact]}>
            {compact ? <View style={styles.introCompact}>
              <View style={styles.compactHeading}><Text style={styles.title}>Shop</Text><IconStat icon="gold" label="Gold" value={money} /></View>
              <Text style={styles.subtitleCompact}>Supplies for the next fight.</Text>
            </View> : <ScrollView style={styles.intro} contentContainerStyle={styles.introContent}>
              <GameIcon name="shop" size={24} />
              <View style={styles.rule} />
              <Text style={styles.title}>Shop</Text>
              <Text style={styles.subtitle}>Supplies for the next fight.</Text>
              <View style={styles.ledger}><IconStat icon="gold" label="Gold" value={money} /></View>
            </ScrollView>}
            <View style={[styles.listCol, compact && styles.listColCompact]}>

              <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
                {offers.map((offer, index) => {
                  const canAfford = money >= offer.price;
                  return <View key={offer.id} style={styles.row}>
                    <Text style={styles.index}>{String(index + 1).padStart(2, '0')}</Text>
                    <View style={styles.rowInfo}><Text style={[styles.rowName, !canAfford && styles.dim]} numberOfLines={1}>{offer.name}</Text><Text style={styles.rowMeta}>{ITEMS[offer.itemId]?.description ?? `${offer.price}G`}</Text></View>
                    <Pressable style={({ pressed }) => [styles.buyBtn, !canAfford && styles.buyDisabled, pressed && canAfford && styles.pressed]} onPress={() => onBuy(offer.id)} disabled={!canAfford} accessibilityRole="button" accessibilityLabel={`Buy ${offer.name}`} accessibilityHint={`Costs ${offer.price} gold`}><GameIcon name="gold" size={14} color={canAfford ? eventSurface.panel : eventSurface.inkMuted} /><Text style={[styles.buyText, !canAfford && styles.buyTextDisabled]}>{offer.price}</Text></Pressable>
                  </View>;
                })}
              </ScrollView>
              {notice ? <ScrollView style={styles.noticeArea}><Text style={styles.notice} accessibilityLiveRegion="polite">{notice}</Text></ScrollView> : null}
              <Pressable style={({ pressed }) => [styles.close, pressed && styles.pressed]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Leave shop"><GameIcon name="next" size={16} /><Text style={styles.closeText}>Leave</Text></Pressable>
            </View>
          </View>
        </Animated.View>
      </SafeModalFrame>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: eventSurface.backdrop, justifyContent: 'center', paddingHorizontal: 28 },
  sheet: { position: 'relative', overflow: 'hidden', width: '100%', maxWidth: 920, alignSelf: 'center', minHeight: 0, backgroundColor: eventSurface.panel, borderWidth: 1, borderColor: eventSurface.hairline, shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 12 },
  columns: { flexDirection: 'row', flex: 1, minHeight: 0 },
  columnsCompact: { flexDirection: 'column' },
  intro: { width: '32%', flexGrow: 0, borderRightWidth: 1, borderRightColor: eventSurface.hairline },
  introContent: { padding: 20 },
  introCompact: { paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: eventSurface.hairline },
  compactHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  subtitleCompact: { color: eventSurface.inkMuted, fontSize: 12, marginTop: 2 },
  listCol: { flex: 1, minWidth: 0, minHeight: 0, padding: 20 },
  listColCompact: { padding: 10 },
  kicker: { fontFamily: 'monospace', fontSize: 10, letterSpacing: 2, color: eventSurface.runeDim, marginBottom: 8 },
  rule: { height: 1, backgroundColor: eventSurface.hairline, marginBottom: 16 },
  title: { color: eventSurface.ink, fontSize: 28, fontWeight: '700' },
  subtitle: { color: eventSurface.inkMuted, fontSize: 13, lineHeight: 20, marginTop: 10 },
  ledger: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderBottomWidth: 1, borderColor: eventSurface.hairline, paddingVertical: 9, marginTop: 22 },
  ledgerLabel: { color: eventSurface.runeDim, fontFamily: 'monospace', fontSize: 11 },
  ledgerValue: { color: eventSurface.ink, fontFamily: 'monospace', fontSize: 15 },
  list: { flex: 1, minHeight: 0, marginTop: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 54, borderBottomWidth: 1, borderBottomColor: eventSurface.hairline },
  index: { color: eventSurface.runeDim, fontFamily: 'monospace', fontSize: 11 },
  rowInfo: { flex: 1, minWidth: 0, gap: 3 },
  rowName: { color: eventSurface.ink, fontSize: 15, fontWeight: '600' },
  rowMeta: { color: eventSurface.inkMuted, fontFamily: 'monospace', fontSize: 11 },
  dim: { color: eventSurface.inkFaint },
  buyBtn: { flexDirection: 'row', gap: 4, minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center', backgroundColor: eventSurface.rune, paddingHorizontal: 14, paddingVertical: 8 },
  buyDisabled: { backgroundColor: 'rgba(245,245,245,0.12)' },
  buyText: { color: eventSurface.panel, fontSize: 13, fontWeight: '700' },
  buyTextDisabled: { color: eventSurface.inkMuted },
  noticeArea: { flexGrow: 0, flexShrink: 0, maxHeight: 48 },
  notice: { color: eventSurface.danger, fontSize: 12, marginTop: 10 },
  close: { flexDirection: 'row', gap: 6, minHeight: 44, flexShrink: 0, justifyContent: 'center', borderWidth: 1, borderColor: eventSurface.runeDim, paddingVertical: 10, alignItems: 'center', marginTop: 8 },
  closeText: { color: eventSurface.ink, fontSize: 14, fontWeight: '600' },
  pressed: { opacity: 0.82 },
  cornerTop: { position: 'absolute', top: 8, right: 8, width: 11, height: 11, borderTopWidth: 1, borderRightWidth: 1, borderColor: eventSurface.runeDim, zIndex: 2 },
  cornerBottom: { position: 'absolute', bottom: 8, right: 8, width: 11, height: 11, borderBottomWidth: 1, borderRightWidth: 1, borderColor: eventSurface.runeDim, zIndex: 2 },
});
