import { useMemo, useRef, useState, type MutableRefObject } from 'react';
import { Image, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { DECK_MAX_SIZE, DECK_MIN_SIZE, canAddToDeck, countIds, validateBattleDeck } from '../game/deck/editDeck';
import { cardKindLabel, getCard, isKnownCard } from '../game/cards/registry';
import { describeBeastEffects } from '../game/memento/defs';
import { eventSurface } from '../theme/eventSurface';
import { CardFace } from './CardFace';

type Props = { visible: boolean; owned: string[]; draft: string[]; onChangeDraft: (next: string[]) => void; onSave: () => void; onClose: () => void; notice?: string | null; hideClose?: boolean; saveLabel?: string };
type Filter = 'all' | 'monster' | 'spell' | 'field';

export function DeckBuilderPanel({ visible, owned, draft, onChangeDraft, onSave, onClose, notice, hideClose = false, saveLabel = 'Save deck' }: Props) {
  const { width, height } = useWindowDimensions();
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const zones = useRef({ library: { y: 0, height: 0 }, deck: { y: 0, height: 0 } });
  const libraryRef = useRef<View | null>(null); const deckRef = useRef<View | null>(null);
  const measureZone = (key: 'library' | 'deck', ref: MutableRefObject<View | null>) => ref.current?.measureInWindow((_x, y, _w, height) => { zones.current[key] = { y, height }; });
  const ownedCounts = countIds(owned); const draftCounts = countIds(draft);
  const ids = useMemo(() => Object.keys(ownedCounts).filter((id) => { const c = getCard(id); return filter === 'all' || c?.kind === filter; }).sort(), [ownedCounts, filter]);
  const selected = getCard(selectedId ?? ids[0] ?? draft[0]);
  const check = validateBattleDeck(owned, draft, isKnownCard);
  const shortLandscape = width > height && height < 520;
  const shortSheetHeight = Math.max(280, height - 24);
  const add = (id: string) => { if (canAddToDeck(owned, draft, id)) onChangeDraft([...draft, id]); };
  const remove = (index: number) => onChangeDraft(draft.filter((_, i) => i !== index));
  const dragResponder = (id: string, from: 'library' | 'deck', index?: number) => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => setDragging(id),
    onPanResponderRelease: (_e, g) => {
      const inDeckZone = g.moveY >= zones.current.deck.y && g.moveY <= zones.current.deck.y + zones.current.deck.height;
      const inLibraryZone = g.moveY >= zones.current.library.y && g.moveY <= zones.current.library.y + zones.current.library.height;
      if (from === 'library' && inDeckZone) add(id);
      if (from === 'deck' && inLibraryZone && index != null) remove(index);
      setDragging(null);
    },
    onPanResponderTerminate: () => setDragging(null),
  });
  return <Modal visible={visible} transparent animationType="fade" supportedOrientations={['landscape-left', 'landscape-right']} onRequestClose={onClose}><View style={[styles.backdrop, shortLandscape && styles.backdropShort]}><View style={[styles.sheet, shortLandscape && styles.sheetShort, shortLandscape && { height: shortSheetHeight }]}>
    <Image source={require('../assets/textures/Rock057.png')} style={StyleSheet.absoluteFillObject} resizeMode="cover" /><LinearGradient colors={['rgba(20,16,11,0.9)', 'rgba(10,8,6,0.98)']} style={StyleSheet.absoluteFillObject} />
    <View style={styles.header}><View><Text style={styles.kicker}>LOADOUT / DECK</Text><Text style={styles.title}>Deck adjustment</Text></View><Text style={styles.capacity}>{draft.length}<Text style={styles.muted}> / {DECK_MAX_SIZE}</Text></Text></View><View style={styles.rule} />
    <View style={[styles.columns, shortLandscape && styles.columnsShort]}>
      <View ref={libraryRef} style={styles.zone} onLayout={() => measureZone('library', libraryRef)}><View style={styles.sectionHead}><Text style={styles.section}>Owned library</Text><Text style={styles.count}>{ids.length} cards</Text></View><View style={styles.filters}>{(['all', 'monster', 'spell', 'field'] as Filter[]).map((key) => <Pressable key={key} style={[styles.filter, filter === key && styles.filterActive]} onPress={() => setFilter(key)} accessibilityRole="button" accessibilityLabel={`Filter ${key === 'all' ? 'all cards' : key + ' cards'}`} accessibilityHint="Filters the owned card library" accessibilityState={{ selected: filter === key }}><Text style={styles.filterText}>{key === 'all' ? 'ALL' : key.toUpperCase()}</Text></Pressable>)}</View><ScrollView style={styles.gridScroll} contentContainerStyle={styles.grid}>{ids.map((id, i) => { const canAddNow = canAddToDeck(owned, draft, id); const responder = dragResponder(id, 'library'); return <View key={id} {...responder.panHandlers} style={[styles.cardSlot, !canAddNow && styles.dim]}><Pressable onPress={() => { setSelectedId(id); add(id); }} accessibilityLabel={`Add ${getCard(id)?.name ?? id} to deck`}><CardFace id={id} index={i} selected={id === selectedId} /></Pressable><Text style={styles.stock}>{draftCounts[id] ?? 0}/{ownedCounts[id]}</Text></View>; })}</ScrollView></View>
      <View ref={deckRef} style={styles.zone} onLayout={() => measureZone('deck', deckRef)}><View style={styles.sectionHead}><Text style={styles.section}>Carried deck</Text><Text style={[styles.count, !check.ok && styles.warn]}>{draft.length} / {DECK_MIN_SIZE}–{DECK_MAX_SIZE}</Text></View><Text style={styles.hint}>{dragging ? 'Release over a zone to move the card' : 'Drag cards between zones · tap a library card to add'}</Text><ScrollView style={[styles.gridScroll, shortLandscape && styles.gridScrollShort]} contentContainerStyle={styles.grid}>{draft.map((id, i) => { const responder = dragResponder(id, 'deck', i); return <View key={`${id}-${i}`} {...responder.panHandlers} style={styles.cardSlot}><Pressable onPress={() => remove(i)} accessibilityLabel={`Remove ${getCard(id)?.name ?? id} from deck`}><CardFace id={id} index={i} inDeck /></Pressable></View>; })}</ScrollView><View style={[styles.detail, shortLandscape && styles.detailShort]}>{selected ? <><Text style={styles.kicker}>CARD DETAIL</Text><Text style={styles.detailName}>{selected.name}</Text><Text style={styles.detailText}>{selected.kind === 'monster' ? `ATK ${selected.atk} / DEF ${selected.def}\n${describeBeastEffects(selected).join(' · ')}` : `${cardKindLabel(selected.kind)} · ${selected.text}`}</Text></> : null}</View></View>
    </View>
    {!check.ok ? <Text style={styles.warn}>Deck invalid: {check.reason}{check.detail ? ` (${check.detail})` : ''}</Text> : <Text style={styles.ok}>Deck valid · ready to save</Text>}{notice ? <Text style={styles.warn}>{notice}</Text> : null}<View style={styles.actions}>{!hideClose ? <Pressable style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close deck builder" accessibilityHint="Closes the deck builder" accessibilityState={{ disabled: false }}><Text style={styles.closeText}>Close</Text></Pressable> : null}<Pressable style={[styles.save, !check.ok && styles.dim]} disabled={!check.ok} onPress={onSave} accessibilityRole="button" accessibilityLabel={saveLabel} accessibilityHint="Saves the current deck" accessibilityState={{ disabled: !check.ok }}><Text style={styles.saveText}>{saveLabel}</Text></Pressable></View>
  </View></View></Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: eventSurface.backdrop, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 12 }, backdropShort: { paddingHorizontal: 12, paddingVertical: 12 }, sheet: { overflow: 'hidden', backgroundColor: eventSurface.panel, borderWidth: 1, borderColor: eventSurface.hairline, padding: 20, minHeight: 0, maxHeight: '94%', flexShrink: 1 }, sheetShort: { padding: 12 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }, kicker: { color: eventSurface.runeDim, fontFamily: 'monospace', fontSize: 10, letterSpacing: 2 }, title: { color: eventSurface.ink, fontSize: 26, fontWeight: '700', marginTop: 5 }, capacity: { color: eventSurface.rune, fontFamily: 'monospace', fontSize: 25 }, muted: { color: eventSurface.inkMuted, fontSize: 13 }, rule: { height: 1, backgroundColor: eventSurface.hairline, marginVertical: 14 }, columns: { flexDirection: 'row', gap: 18, flex: 1, minHeight: 0 }, columnsShort: { gap: 10 }, zone: { flex: 1, minWidth: 0, minHeight: 0 }, sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }, section: { color: eventSurface.ink, fontSize: 16, fontWeight: '700' }, count: { color: eventSurface.inkMuted, fontFamily: 'monospace', fontSize: 11 }, filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 9 }, filter: { borderWidth: 1, borderColor: eventSurface.hairline, minWidth: 44, minHeight: 44, paddingHorizontal: 8, paddingVertical: 5, alignItems: 'center', justifyContent: 'center' }, filterActive: { borderColor: eventSurface.rune, backgroundColor: 'rgba(212,178,120,0.16)' }, filterText: { color: eventSurface.inkMuted, fontSize: 10, fontFamily: 'monospace' }, gridScroll: { flex: 1, maxHeight: 320, minHeight: 0 }, gridScrollShort: { maxHeight: 150 }, grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignContent: 'flex-start', paddingVertical: 4 }, cardSlot: { width: 112, position: 'relative' }, stock: { position: 'absolute', right: 5, top: 5, color: eventSurface.ink, backgroundColor: eventSurface.panel, fontFamily: 'monospace', fontSize: 9, paddingHorizontal: 3 }, dim: { opacity: 0.42 }, hint: { color: eventSurface.inkMuted, fontSize: 11, marginVertical: 8 }, detail: { borderTopWidth: 1, borderTopColor: eventSurface.hairline, marginTop: 8, paddingTop: 10, minHeight: 80 }, detailShort: { minHeight: 56, marginTop: 4, paddingTop: 6 }, detailName: { color: eventSurface.ink, fontSize: 18, fontWeight: '700', marginTop: 5 }, detailText: { color: eventSurface.inkMuted, fontSize: 12, lineHeight: 18, marginTop: 6 }, warn: { color: eventSurface.danger, fontSize: 12, marginTop: 8 }, ok: { color: eventSurface.success, fontSize: 12, marginTop: 8 }, actions: { flexDirection: 'row', gap: 10, marginTop: 12 }, close: { minWidth: 44, minHeight: 44, flex: 1, borderWidth: 1, borderColor: eventSurface.runeDim, paddingVertical: 11, alignItems: 'center' }, closeText: { color: eventSurface.ink, fontWeight: '600' }, save: { minWidth: 44, minHeight: 44, justifyContent: 'center', flex: 1, backgroundColor: eventSurface.rune, paddingVertical: 11, alignItems: 'center' }, saveText: { color: eventSurface.panel, fontWeight: '700' },
});
