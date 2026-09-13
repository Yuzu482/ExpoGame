import { GameIcon, IconStat } from './GameIcon';
import { useSafeLayout } from '../platform/safeLayout';
import { SafeModalFrame } from './SafeModalFrame';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';

import { stackBackpack } from '../game/items/defs';
import { eventSurface } from '../theme/eventSurface';

type Props = {
  visible: boolean;
  backpack: string[];
  health: number;
  maxHealth: number;
  stamina: number;
  maxStamina: number;
  onUse: (itemId: string) => void;
  onClose: () => void;
  notice?: string | null;
  canUseItem?: (itemId: string) => boolean;
  unavailableLabel?: string;
};

export function BackpackButton({ itemCount, onPress, top = 12, right = 12 }: { itemCount: number; onPress: () => void; top?: number; right?: number }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.backpackButton, { top, right }, pressed && styles.backpackPressed]}
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`Open backpack, ${itemCount} items`}
      accessibilityHint="Opens the inventory"
    >
      <Ionicons name="briefcase-outline" size={20} color="#f4e8d7" />
      <View style={styles.backpackCountBadge}><Text style={styles.backpackCount}>{itemCount}</Text></View>
    </Pressable>
  );
}

export function InventoryPanel({ visible, backpack, health, maxHealth, stamina, maxStamina, onUse, onClose, notice, canUseItem, unavailableLabel = "Unavailable" }: Props) {
  const safe = useSafeLayout();
  const short = safe.height < 400;
  const stacks = useMemo(() => stackBackpack(backpack), [backpack]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = stacks.find((item) => item.id === selectedId) ?? stacks[0];
  const selectedCanBeUsed = selected ? canUseItem?.(selected.id) ?? true : false;
  return <Modal visible={visible} transparent animationType="fade" supportedOrientations={['landscape-left', 'landscape-right']} onRequestClose={onClose}>
    <SafeModalFrame scroll={false} style={styles.backdrop}><View style={[styles.sheet, { height: Math.min(safe.height, 520) }, short && { padding: 12 }]}>
      <Image source={require('../assets/textures/Rock057.png')} style={StyleSheet.absoluteFill} resizeMode="cover" /><LinearGradient colors={['rgba(20,16,11,0.88)', 'rgba(10,8,6,0.96)']} style={StyleSheet.absoluteFill} />
      <View style={styles.cornerTop} /><View style={styles.cornerBottom} />
      <View style={styles.header}><View><GameIcon name="bag" size={20} /><Text style={styles.title}>Bag</Text></View><View style={styles.vitals}><IconStat icon="health" label="HP" value={`${health}/${maxHealth}`} /><IconStat icon="stamina" label="Stamina" value={`${stamina}/${maxStamina}`} /></View></View>
      <View style={styles.rule} />
      <View style={styles.columns}><View style={styles.listCol}><View style={styles.listHeader}><Text style={styles.section}>Items</Text><Text style={styles.count}>{stacks.length}  types · {backpack.length}  items</Text></View><ScrollView style={styles.list} contentContainerStyle={styles.grid}>{stacks.length === 0 ? <Text style={styles.empty}>Your bag is empty.</Text> : stacks.map((item, index) => <Pressable key={item.id} style={[styles.itemCard, item.id === selected?.id && styles.itemSelected]} onPress={() => setSelectedId(item.id)} accessibilityRole="button" accessibilityLabel={`Inspect ${item.def.name}`} accessibilityHint="Selects this item and shows its details" accessibilityState={{ selected: item.id === selected?.id }}><Text style={styles.index}>{String(index + 1).padStart(2, '0')}</Text><Text style={styles.itemName} numberOfLines={2}>{item.def.name}</Text><Text style={styles.qty}>×{item.qty}</Text></Pressable>)}</ScrollView></View><ScrollView style={styles.detail} contentContainerStyle={{ paddingBottom: 8 }}>{selected ? <><Text style={styles.detailName}>{selected.def.name}</Text><Text style={styles.detailMeta}>Owned {selected.qty}</Text><Text style={styles.description}>{selected.def.description}</Text><Pressable disabled={!selectedCanBeUsed} style={({ pressed }) => [styles.use, !selectedCanBeUsed && styles.useDisabled, pressed && selectedCanBeUsed && styles.pressed]} onPress={() => onUse(selected.id)} accessibilityRole="button" accessibilityState={{ disabled: !selectedCanBeUsed }} accessibilityLabel={`Use ${selected.def.name}`} accessibilityHint={selectedCanBeUsed ? 'Uses the selected item' : unavailableLabel}><Text style={[styles.useText, !selectedCanBeUsed && styles.useTextDisabled]}>{selectedCanBeUsed ? "Use" : unavailableLabel}</Text></Pressable></> : <Text style={styles.empty}>Select an item.</Text>}</ScrollView></View>
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}<Pressable style={({ pressed }) => [styles.close, pressed && styles.pressed]} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close bag" accessibilityHint="Closes the inventory" accessibilityState={{ disabled: false }}><GameIcon name="close" /></Pressable>
    </View></SafeModalFrame>
  </Modal>;
}

const styles = StyleSheet.create({
  backpackButton: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 12,
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(238, 177, 110, 0.55)',
    borderRadius: 99,
    backgroundColor: '#A26A3D',
    shadowColor: '#9ea6c0',
    shadowOpacity: 0.3,
    shadowRadius: 11,
    elevation: 4,
  },
  backpackPressed: {
    opacity: 0.85,
    transform: [{ scale: 0.92 }],
  },
  backpackCountBadge: {
    position: 'absolute',
    right: -2,
    top: -2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#31494f',
    borderWidth: 1,
    borderColor: 'rgba(244,232,215,0.62)',
  },
  backpackCount: {
    color: '#f4e8d7',
    fontFamily: 'monospace',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  backdrop: { flex: 1, backgroundColor: eventSurface.backdrop, justifyContent: 'center', paddingHorizontal: 26 },
  sheet: { position: 'relative', overflow: 'hidden', backgroundColor: eventSurface.panel, borderWidth: 1, borderColor: eventSurface.hairline, padding: 20, minHeight: 0, shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 12 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  kicker: { color: eventSurface.runeDim, fontFamily: 'monospace', fontSize: 10, letterSpacing: 2, marginBottom: 6 },
  title: { color: eventSurface.ink, fontSize: 27, fontWeight: '700' },
  vitals: { flexDirection: 'row', gap: 18 },
  vital: { color: eventSurface.runeDim, fontFamily: 'monospace', fontSize: 11 },
  vitalValue: { color: eventSurface.ink },
  rule: { height: 1, backgroundColor: eventSurface.hairline, marginVertical: 14 },
  columns: { flexDirection: 'row', flex: 1, minHeight: 0, gap: 18 },
  listCol: { flex: 1.4, minHeight: 0, borderRightWidth: 1, borderRightColor: eventSurface.hairline, paddingRight: 18 },
  detail: { flex: 1, minWidth: 0, paddingTop: 2 },
  listHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  section: { color: eventSurface.ink, fontSize: 15, fontWeight: '700' },
  count: { color: eventSurface.inkMuted, fontFamily: 'monospace', fontSize: 11 },
  list: { flex: 1, minHeight: 0, marginTop: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  itemCard: { width: 96, minWidth: 44, minHeight: 66, backgroundColor: 'rgba(8,7,5,0.5)', borderWidth: 1, borderColor: eventSurface.hairline, padding: 8 },
  itemSelected: { borderColor: eventSurface.rune, backgroundColor: 'rgba(212,178,120,0.12)' },
  index: { color: eventSurface.runeDim, fontFamily: 'monospace', fontSize: 10 },
  itemName: { color: eventSurface.ink, fontSize: 12, fontWeight: '600', marginTop: 5 },
  qty: { color: eventSurface.runeDim, fontFamily: 'monospace', fontSize: 11, position: 'absolute', right: 7, bottom: 7 },
  detailName: { color: eventSurface.ink, fontSize: 22, fontWeight: '700', marginBottom: 6 },
  detailMeta: { color: eventSurface.runeDim, fontFamily: 'monospace', fontSize: 11 },
  description: { color: eventSurface.inkMuted, fontSize: 14, lineHeight: 21, marginTop: 18, minHeight: 44 },
  use: { backgroundColor: eventSurface.rune, minWidth: 44, minHeight: 44, paddingVertical: 11, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  useDisabled: { backgroundColor: 'rgba(212,178,120,0.18)', borderWidth: 1, borderColor: eventSurface.hairline },
  useText: { color: eventSurface.panel, fontWeight: '700', fontSize: 14 },
  useTextDisabled: { color: eventSurface.inkMuted },
  empty: { color: eventSurface.inkMuted, paddingVertical: 10, fontSize: 13 },
  notice: { color: eventSurface.danger, fontSize: 12, marginTop: 10 },
  close: { borderWidth: 1, borderColor: eventSurface.runeDim, minWidth: 44, minHeight: 44, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', marginTop: 14 },
  closeText: { color: eventSurface.ink, fontSize: 14, fontWeight: '600' },
  pressed: { opacity: 0.82 },
  cornerTop: { position: 'absolute', top: 8, right: 8, width: 11, height: 11, borderTopWidth: 1, borderRightWidth: 1, borderColor: eventSurface.runeDim, zIndex: 2 },
  cornerBottom: { position: 'absolute', bottom: 8, right: 8, width: 11, height: 11, borderBottomWidth: 1, borderRightWidth: 1, borderColor: eventSurface.runeDim, zIndex: 2 },
});
