import { GameIcon, IconStat } from './GameIcon';
import { StyleSheet, Text, View } from 'react-native';
import { cardKindLabel, getCard } from '../game/cards/registry';
import { getGridCardKit } from '../game/battle/grid/cardKit';
import { cardVisual, cardWidthForHeight } from '../theme/cards';
import { CardEmblem } from './CardEmblem';

type Props = { id: string; index?: number; selected?: boolean; compact?: boolean; inDeck?: boolean; row?: boolean; height?: number };

/** Shared presentation only; selection, gestures and game actions belong to the parent. */
export function CardFace({ id, selected, compact, row, height = compact ? 112 : cardVisual.height }: Props) {
  const card = getCard(id);
  const kit = getGridCardKit(id);
  const tint = card?.kind === 'spell' ? cardVisual.spell : card?.kind === 'field' ? cardVisual.field : cardVisual.monster;
  const label = card ? cardKindLabel(card.kind) : '?';
  const stats = <View style={styles.statRow}>
    {kit?.role === 'unit' ? <>
      <IconStat icon="attack" label="Attack" value={kit.atk} color={cardVisual.ink} size={9} />
      <IconStat icon="block" label="Defense" value={kit.def} color={cardVisual.ink} size={9} />
    </> : <IconStat icon="mana" label="Mana cost" value={kit?.manaCost ?? 1} color={cardVisual.ink} size={9} />}
  </View>;
  const payload = <View style={styles.statRow}>
    {kit?.role === 'field' ? <GameIcon name="field" size={12} color={tint} /> : <>
      {!!kit?.chainDamage && <IconStat icon="attack" label="Damage" value={kit.chainDamage} color={cardVisual.ink} size={9} />}
      {!!kit?.chainBlock && <IconStat icon="block" label="Block" value={kit.chainBlock} color={cardVisual.ink} size={9} />}
      {!!kit?.chainHeal && <IconStat icon="health" label="Heal" value={kit.chainHeal} color={cardVisual.ink} size={9} />}
    </>}
  </View>;
  return <View style={[styles.card, { borderColor: selected ? cardVisual.selected : cardVisual.border }, row ? styles.row : { width: cardWidthForHeight(height), height }, selected && styles.selected]}>
    {row ? <>
      <View style={[styles.miniature, { borderTopColor: tint }]}><CardEmblem id={id} /></View>
      <View style={styles.rowCopy}><Text style={styles.name} numberOfLines={1}>{card?.name ?? id}</Text>{stats}</View>
    </> : <>
      <Text style={[styles.name, styles.title]} numberOfLines={2}>{card?.name ?? id}</Text>
      <Text style={[styles.kind, { color: tint }]} numberOfLines={1}>{label}{kit?.role !== 'unit' ? ` · Mana ${kit?.manaCost ?? 1}` : ''}</Text>
      <View style={[styles.art, { borderColor: tint }]}><CardEmblem id={id} /></View>
      <View style={styles.statRow}>{kit?.role === 'unit' ? stats : payload}</View>
    </>}
  </View>;
}

const styles = StyleSheet.create({
  statRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 3 },
  card: { padding: 6, borderWidth: 1, borderRadius: cardVisual.radius, backgroundColor: cardVisual.paper, overflow: 'hidden' },
  selected: { backgroundColor: '#f7ecd8' },
  name: { color: cardVisual.ink, fontSize: 11, lineHeight: 14, fontWeight: '700' },
  title: { height: 28, flexShrink: 0 },
  kind: { fontSize: 9, lineHeight: 13, fontWeight: '600', marginBottom: 3 },
  art: { flex: 1, minHeight: 18, padding: 3, borderWidth: 1, borderRadius: 3, backgroundColor: cardVisual.art },
  stats: { color: cardVisual.ink, fontSize: 9, lineHeight: 13, marginTop: 4 },
  meta: { color: cardVisual.muted, fontSize: 9, marginTop: 4 },
  row: { width: '100%', minHeight: 54, padding: 7, paddingRight: 32, flexDirection: 'row', alignItems: 'center', gap: 7 },
  miniature: { width: 24, height: 32, borderWidth: 1, borderColor: cardVisual.border, borderTopWidth: 3, borderRadius: 3, padding: 2, backgroundColor: cardVisual.art },
  rowCopy: { flex: 1, minWidth: 0 },
});
