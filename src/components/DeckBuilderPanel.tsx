import { GameIcon, type GameIconName } from './GameIcon';
import { useSafeLayout } from '../platform/safeLayout';
import { SafeModalFrame } from './SafeModalFrame';
import { useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Image, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { DECK_MAX_SIZE, DECK_MIN_SIZE, canAddToDeck, countIds, validateBattleDeck } from '../game/deck/editDeck';
import { cardKindLabel, getCard, isKnownCard } from '../game/cards/registry';
import { describeBeastEffects, getBattleStats } from '../game/memento/defs';
import { eventSurface } from '../theme/eventSurface';
import { CardFace } from './CardFace';

type Props = { visible: boolean; owned: string[]; draft: string[]; onChangeDraft: (next: string[]) => void; onSave: () => void; onClose: () => void; notice?: string | null; hideClose?: boolean; saveLabel?: string; maxSize?: number };
type Filter = 'all' | 'monster' | 'spell' | 'field';

export function DeckBuilderPanel({ visible, owned, draft, onChangeDraft, onSave, onClose, notice, hideClose = false, saveLabel = 'Save', maxSize = DECK_MAX_SIZE }: Props) {
  const { width, height } = useWindowDimensions();
  const safe = useSafeLayout();
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const zones = useRef({ library: { x: 0, y: 0, width: 0, height: 0 }, deck: { x: 0, y: 0, width: 0, height: 0 } });
  const libraryRef = useRef<View | null>(null); const deckRef = useRef<View | null>(null);
  const measureZone = (key: 'library' | 'deck', ref: MutableRefObject<View | null>) => ref.current?.measureInWindow((x, y, width, height) => { zones.current[key] = { x, y, width, height }; });
  const ownedCounts = countIds(owned); const draftCounts = countIds(draft);
  const ids = useMemo(() => Object.keys(ownedCounts).filter((id) => { const c = getCard(id); return filter === 'all' || c?.kind === filter; }).sort(), [ownedCounts, filter]);
  const selected = getCard(selectedId ?? ids[0] ?? draft[0]);
  const check = validateBattleDeck(owned, draft, isKnownCard, maxSize);
  const splitHeader = safe.width < 640;
  const shortLandscape = width > height && height < 520;
  const twoCardsPerRow = (safe.width - (shortLandscape ? 24 : 40) - 12) / 2 >= 320;
  const slotWidth = twoCardsPerRow ? '49%' : '100%';
  const add = (id: string) => { if (canAddToDeck(owned, draft, id, maxSize)) onChangeDraft([...draft, id]); };
  const remove = (index: number) => onChangeDraft(draft.filter((_, i) => i !== index));
  const dragResponder = (id: string, from: 'library' | 'deck', index?: number) => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4,
    onPanResponderGrant: () => { setDragging(id); measureZone('library', libraryRef); measureZone('deck', deckRef); },
    onPanResponderRelease: (_e, g) => {
      const inDeckZone = g.moveX >= zones.current.deck.x && g.moveX <= zones.current.deck.x + zones.current.deck.width && g.moveY >= zones.current.deck.y && g.moveY <= zones.current.deck.y + zones.current.deck.height;
      const inLibraryZone = g.moveX >= zones.current.library.x && g.moveX <= zones.current.library.x + zones.current.library.width && g.moveY >= zones.current.library.y && g.moveY <= zones.current.library.y + zones.current.library.height;
      if (from === 'library' && inDeckZone) add(id);
      if (from === 'deck' && inLibraryZone && index != null) remove(index);
      setDragging(null);
    },
    onPanResponderTerminate: () => setDragging(null),
  });
  return <Modal visible={visible} transparent animationType="fade" supportedOrientations={['landscape-left', 'landscape-right']} onRequestClose={onClose}><SafeModalFrame scroll={false} style={[styles.backdrop, shortLandscape && styles.backdropShort]}><View style={[styles.sheet, shortLandscape && styles.sheetShort, { height: Math.min(safe.height, 620) }]}>
    <Image source={require('../assets/textures/Rock057.png')} style={StyleSheet.absoluteFill} resizeMode="cover" /><LinearGradient colors={['rgba(20,16,11,0.9)', 'rgba(10,8,6,0.98)']} style={StyleSheet.absoluteFill} />
    <View style={[styles.header, splitHeader && styles.headerSplit]}>
      <View style={[styles.headingRow, splitHeader && styles.headingRowSplit]}>
        <Text style={styles.title}>Deck</Text>
        <Text style={styles.capacity}>{draft.length}<Text style={styles.muted}> / {maxSize}</Text></Text>
      </View>
      <View style={styles.filters}>{(['all', 'monster', 'spell', 'field'] as Filter[]).map((key) => <Pressable key={key} style={[styles.filter, filter === key && styles.filterActive]} onPress={() => setFilter(key)} accessibilityRole="button" accessibilityLabel={`Filter ${key === 'all' ? 'all cards' : key + ' cards'}`} accessibilityState={{ selected: filter === key }}><GameIcon name={key === 'all' ? 'deck' : key as GameIconName} size={17} /></Pressable>)}</View>
    </View>
    <View style={[styles.columns, shortLandscape && styles.columnsShort]}>
      <View ref={libraryRef} style={styles.zone} onLayout={() => measureZone('library', libraryRef)}><View style={styles.sectionHead}><Text style={styles.section}>Collection</Text><Text style={styles.count}>{ids.length} cards</Text></View><ScrollView style={styles.gridScroll} contentContainerStyle={styles.grid}>{ids.map((id, i) => { const responder = dragResponder(id, 'library'); return <View key={id} {...responder.panHandlers} style={[styles.cardSlot, { width: slotWidth }]}><Pressable accessibilityRole="button" onPress={() => { setSelectedId(id); add(id); }} accessibilityLabel={`Add ${getCard(id)?.name ?? id} to deck`}><CardFace row id={id} index={i} selected={id === selectedId} /></Pressable><Text style={styles.stock}>{draftCounts[id] ?? 0}/{ownedCounts[id]}</Text></View>; })}</ScrollView></View>
      <View ref={deckRef} style={styles.zone} onLayout={() => measureZone('deck', deckRef)}><View style={styles.sectionHead}><Text style={styles.section}>Deck</Text><Text style={[styles.count, !check.ok && styles.warn]}>{draft.length} / {DECK_MIN_SIZE}–{maxSize}</Text></View><ScrollView style={[styles.gridScroll, shortLandscape && styles.gridScrollShort]} contentContainerStyle={{ paddingBottom: 8 }}><View style={styles.grid}>{draft.map((id, i) => { const responder = dragResponder(id, 'deck', i); return <View key={`${id}-${i}`} {...responder.panHandlers} style={[styles.cardSlot, { width: slotWidth }]}><Pressable accessibilityRole="button" onPress={() => remove(i)} accessibilityLabel={`Remove ${getCard(id)?.name ?? id} from deck`}><CardFace row id={id} index={i} inDeck /></Pressable></View>; })}</View><View style={[styles.detail, shortLandscape && styles.detailShort]}>{selected ? <><Text style={styles.detailName}>{selected.name}</Text><Text style={styles.detailText}>{selected.kind === 'monster' ? `ATK ${getBattleStats(selected).atk} / DEF ${getBattleStats(selected).def}\n${describeBeastEffects(selected).join(' · ')}` : `${cardKindLabel(selected.kind)} · ${selected.text}`}</Text></> : null}</View></ScrollView></View>
    </View>
    <View style={styles.actions}><View style={styles.footerCopy}>{dragging ? <Text style={styles.notice}>Release in the other column</Text> : null}{!check.ok ? <Text style={styles.warn}>Deck invalid: {check.reason}{check.detail ? ` (${check.detail})` : ''}</Text> : <Text style={styles.ok}>Ready · {draft.length}/{maxSize} cards</Text>}{notice ? <Text style={styles.notice} numberOfLines={2}>{notice}</Text> : null}</View>{!hideClose ? <Pressable style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close deck builder"><GameIcon name="close" /></Pressable> : null}<Pressable style={[styles.save, !check.ok && styles.dim]} disabled={!check.ok} onPress={onSave} accessibilityRole="button" accessibilityLabel={saveLabel} accessibilityState={{ disabled: !check.ok }}><GameIcon name="confirm" size={16} color={eventSurface.panel} /><Text style={styles.saveText}>{saveLabel}</Text></Pressable></View>
  </View></SafeModalFrame></Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: eventSurface.backdrop, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 12 }, backdropShort: { paddingHorizontal: 12, paddingVertical: 12 }, sheet: { overflow: 'hidden', backgroundColor: eventSurface.panel, borderWidth: 1, borderColor: eventSurface.hairline, padding: 20, minHeight: 0, maxHeight: '100%', flexShrink: 1 }, sheetShort: { padding: 12 },
  headerSplit: { flexDirection: 'column', alignItems: 'stretch', gap: 2 },
  headingRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  headingRowSplit: { flex: 0, minHeight: 28 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 6, minHeight: 44 }, kicker: { color: eventSurface.runeDim, fontFamily: 'monospace', fontSize: 10, letterSpacing: 2 }, title: { color: eventSurface.ink, fontSize: 20, fontWeight: '700', flex: 1, minWidth: 0 }, capacity: { color: eventSurface.rune, fontFamily: 'monospace', fontSize: 20 }, muted: { color: eventSurface.inkMuted, fontSize: 13 }, rule: { height: 1, backgroundColor: eventSurface.hairline, marginVertical: 14 }, columns: { flexDirection: 'row', gap: 12, flex: 1, minHeight: 0 }, columnsShort: { gap: 10 }, zone: { flex: 1, minWidth: 0, minHeight: 0 }, sectionHead: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6, justifyContent: 'space-between', alignItems: 'center', minHeight: 26, marginBottom: 4 }, section: { color: eventSurface.ink, fontSize: 16, fontWeight: '700' }, count: { color: eventSurface.inkMuted, fontFamily: 'monospace', fontSize: 11 }, filters: { flexDirection: 'row', gap: 4, flexShrink: 0 }, filter: { borderWidth: 1, borderColor: eventSurface.hairline, minWidth: 44, minHeight: 44, paddingHorizontal: 8, paddingVertical: 5, alignItems: 'center', justifyContent: 'center' }, filterActive: { borderColor: eventSurface.rune, backgroundColor: 'rgba(212,178,120,0.16)' }, filterText: { color: eventSurface.inkMuted, fontSize: 10, fontFamily: 'monospace' }, gridScroll: { flex: 1, minHeight: 0 }, gridScrollShort: { flex: 1 }, grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 6, justifyContent: 'space-between', alignContent: 'flex-start', paddingVertical: 4 }, cardSlot: { width: 112, position: 'relative' }, stock: { position: 'absolute', right: 5, bottom: 9, color: '#655d4e', backgroundColor: '#eee3ce', fontFamily: 'monospace', fontSize: 9, paddingHorizontal: 3 }, dim: { opacity: 0.42 }, hint: { color: eventSurface.inkMuted, fontSize: 11, flex: 1, minWidth: 0, textAlign: 'right' }, detail: { borderTopWidth: 1, borderTopColor: eventSurface.hairline, marginTop: 8, paddingTop: 10, minHeight: 80 }, detailShort: { minHeight: 56, marginTop: 4, paddingTop: 6 }, detailName: { color: eventSurface.ink, fontSize: 18, fontWeight: '700', marginTop: 5 }, detailText: { color: eventSurface.inkMuted, fontSize: 12, lineHeight: 18, marginTop: 6 }, warn: { color: eventSurface.danger, fontSize: 12 }, ok: { color: eventSurface.success, fontSize: 12 }, toolbar: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 6 }, footerCopy: { flex: 1, minWidth: 0, gap: 3 }, notice: { color: eventSurface.inkMuted, fontSize: 11 }, actions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 }, close: { minWidth: 44, minHeight: 44, paddingHorizontal: 18, justifyContent: 'center', borderWidth: 1, borderColor: eventSurface.runeDim, paddingVertical: 11, alignItems: 'center' }, closeText: { color: eventSurface.ink, fontWeight: '600' }, save: { flexDirection: 'row', gap: 6, minWidth: 44, minHeight: 44, justifyContent: 'center', maxWidth: '48%', paddingHorizontal: 18, backgroundColor: eventSurface.rune, paddingVertical: 11, alignItems: 'center' }, saveText: { color: eventSurface.panel, fontWeight: '700' },
});
