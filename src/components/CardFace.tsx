import { StyleSheet, Text, View } from 'react-native';
import { cardKindLabel, getCard } from '../game/cards/registry';
import { eventSurface } from '../theme/eventSurface';

type Props = { id: string; index?: number; selected?: boolean; compact?: boolean; inDeck?: boolean };

/** Shared physical card face used by loadout and battle surfaces. */
export function CardFace({ id, index, selected, compact, inDeck }: Props) {
  const card = getCard(id);
  const kind = card?.kind ?? 'unknown';
  const accent = kind === 'monster' ? eventSurface.rune : kind === 'spell' ? '#c58d87' : '#9dcea8';
  return (
    <View style={[styles.card, compact && styles.compact, selected && styles.selected, inDeck && styles.deck]}>
      <View style={[styles.art, { borderColor: accent, backgroundColor: `${accent}22` }]}>
        <Text style={[styles.glyph, { color: accent }]}>{kind === 'monster' ? '✦' : kind === 'spell' ? '◇' : '⌂'}</Text>
        {index != null ? <Text style={styles.index}>{String(index + 1).padStart(2, '0')}</Text> : null}
      </View>
      <Text style={styles.name} numberOfLines={2}>{card?.name ?? id}</Text>
      <Text style={styles.meta} numberOfLines={1}>{card ? cardKindLabel(card.kind) : 'UNKNOWN'}{card?.kind === 'monster' ? ` · ${card.atk}/${card.def}` : ''}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: 112, minHeight: 138, padding: 8, borderWidth: 1, borderColor: eventSurface.hairline, backgroundColor: 'rgba(25,20,15,0.82)', shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 8, elevation: 3 },
  compact: { width: 88, minHeight: 112, padding: 6 },
  deck: { borderColor: eventSurface.runeDim, backgroundColor: 'rgba(212,178,120,0.12)' },
  selected: { borderColor: eventSurface.rune, backgroundColor: 'rgba(212,178,120,0.18)' },
  art: { height: 62, alignItems: 'center', justifyContent: 'center', borderWidth: 1, backgroundColor: 'rgba(212,178,120,0.08)' },
  compactArt: { height: 46 },
  glyph: { fontSize: 30, fontWeight: '700' },
  index: { position: 'absolute', top: 4, left: 5, color: eventSurface.runeDim, fontFamily: 'monospace', fontSize: 9 },
  name: { color: eventSurface.ink, fontSize: 12, fontWeight: '700', marginTop: 7 },
  meta: { color: eventSurface.inkMuted, fontFamily: 'monospace', fontSize: 9, marginTop: 4 },
});
