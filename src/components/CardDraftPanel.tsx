import { CardFace } from './CardFace';
import { cardVisual, cardWidthForHeight } from '../theme/cards';
import { eventSurface } from '../theme/eventSurface';
import { useSafeLayout } from '../platform/safeLayout';
import { SafeModalFrame } from './SafeModalFrame';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CardDraftOffer } from '../game/cards/cardDraft';
import { getCard } from '../game/cards/registry';
import { describeBeastEffects } from '../game/memento/defs';
import { colors } from '../theme/colors';

type Props = {
  visible: boolean;
  draft: CardDraftOffer;
  /** Currently selected choice indexes (into draft.choices) */
  selectedIndexes: number[];
  onToggleIndex: (index: number) => void;
  onConfirm: () => void;
  onSkip: () => void;
  notice?: string | null;
  deckSlots?: number;
  finale?: boolean;
};

/** Post-battle: pick up to pickLimit cards (or skip). */
export function CardDraftPanel({
  visible,
  draft,
  selectedIndexes,
  onToggleIndex,
  onConfirm,
  onSkip,
  notice,
  deckSlots = 0,
  finale = false,
}: Props) {
  const insets = useSafeAreaInsets();
  const safe = useSafeLayout();
  const faceHeight = safe.height < 380 ? 112 : cardVisual.height;
  const selected = selectedIndexes.length;
  const canConfirm = selected > 0 && selected <= draft.pickLimit;

  return (
    <Modal visible={visible} transparent animationType="fade" supportedOrientations={['landscape-left', 'landscape-right']} onRequestClose={onSkip}>
      <SafeModalFrame
        scroll={false}
        style={[
          styles.backdrop,
          {
            paddingTop: Math.max(insets.top, 16),
            paddingBottom: Math.max(insets.bottom, 16),
          },
        ]}
      >
        <View style={styles.sheet}>
          <ScrollView style={{ flex: 1, minHeight: 0 }}>
          <Text style={styles.title}>Choose cards</Text>
          <Text style={styles.subtitle}>
            {draft.source === 'boss' ? 'Boss' : "Battle"} won · Pick {' '}
            {draft.pickLimit}  (selected {selected})
          </Text>
          <Text style={styles.hint}>
            {finale ? "These cards count toward this run only. You may skip this reward." : `Deck slots: ${deckSlots}. Extra cards go to your collection. Edit your deck before battle.`}
          </Text>

          <View style={styles.grid}>
            {draft.choices.map((id, i) => {
              const card = getCard(id);
              const isOn = selectedIndexes.includes(i);
              const atCap =
                !isOn && selectedIndexes.length >= draft.pickLimit;
              return (
                <Pressable
                  key={`draft-${i}-${id}`}
                  style={({ pressed }) => [
                    { width: cardWidthForHeight(faceHeight) },
                    atCap && styles.cardDisabled,
                    pressed && !atCap && styles.pressed,
                  ]}
                  disabled={atCap}
                  onPress={() => onToggleIndex(i)}
                  accessibilityRole="button"
                  accessibilityLabel={card?.name ?? id}
                  accessibilityHint="Tap to select or deselect a card"
                  accessibilityState={{ disabled: atCap, selected: isOn }}
                >
                  <CardFace id={id} height={faceHeight} selected={isOn} />
                  <Text style={styles.badge}>{isOn ? (selectedIndexes.indexOf(i) < deckSlots ? "✓ Deck" : "✓ Collection") : ' '}</Text>
                </Pressable>
              );
            })}
          </View>

          {selectedIndexes.length > 0 ? <Text style={styles.hint}>{selectedIndexes.map(i => { const card = getCard(draft.choices[i]); return !card ? null : `${card.name}: ${card.kind === 'monster' ? describeBeastEffects(card).join(' · ') : card.text}`; }).filter(Boolean).join(' · ')}</Text> : null}
          {notice ? <Text style={styles.notice}>{notice}</Text> : null}
          </ScrollView>

          <View style={styles.actions}>
            <Pressable
              style={({ pressed }) => [
                styles.btn,
                styles.ghost,
                pressed && styles.pressed,
              ]}
              onPress={onSkip}
            >
              <Text style={styles.ghostText}>Skip</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [
                styles.btn,
                styles.confirm,
                !canConfirm && styles.confirmDisabled,
                pressed && canConfirm && styles.pressed,
              ]}
              disabled={!canConfirm}
              onPress={onConfirm}
            >
              <Text style={styles.confirmText}>
                Take cards{selected > 0 ? ` (${selected})` : ''}
              </Text>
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
    backgroundColor: 'rgba(0,0,0,0.82)',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  sheet: {
    flex: 1,
    alignSelf: 'center',
    width: '100%', maxWidth: 720,
    backgroundColor: eventSurface.panel,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.14)',
    padding: 12,

  },
  title: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: '700',
  },
  subtitle: {
    color: '#e8d5a3',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 4,
  },
  hint: {
    color: colors.inkMuted,
    fontSize: 12,
    marginTop: 6,
    marginBottom: 6,
    lineHeight: 17,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'center',
  },
  cardDisabled: {
    opacity: 0.45,
  },
  badge: {
    height: 18, lineHeight: 18, textAlign: 'center',
    color: '#e8d5a3',
    fontSize: 11,
    fontWeight: '700',
  },
  notice: {
    color: '#e8a0a0',
    fontSize: 12,
    marginTop: 10,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  btn: {
    flex: 1,
    borderRadius: 10,
    minHeight: 44,
    paddingVertical: 10,
    alignItems: 'center',
  },
  ghost: {
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.25)',
  },
  ghostText: {
    color: colors.inkMuted,
    fontSize: 14,
    fontWeight: '600',
  },
  confirm: {
    backgroundColor: colors.accent,
  },
  confirmDisabled: {
    opacity: 0.4,
  },
  confirmText: {
    color: colors.bg,
    fontSize: 14,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
});
