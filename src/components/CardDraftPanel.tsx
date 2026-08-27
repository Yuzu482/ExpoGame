import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CardDraftOffer } from '../game/cards/cardDraft';
import { cardKindLabel, getCard } from '../game/cards/registry';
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
}: Props) {
  const insets = useSafeAreaInsets();
  const selected = selectedIndexes.length;
  const canConfirm = selected > 0 && selected <= draft.pickLimit;

  return (
    <Modal visible={visible} transparent animationType="fade" supportedOrientations={['landscape-left', 'landscape-right']} onRequestClose={onSkip}>
      <View
        style={[
          styles.backdrop,
          {
            paddingTop: Math.max(insets.top, 16),
            paddingBottom: Math.max(insets.bottom, 16),
          },
        ]}
      >
        <View style={styles.sheet}>
          <Text style={styles.title}>战利品 · 选卡</Text>
          <Text style={styles.subtitle}>
            {draft.source === 'boss' ? 'Boss' : '战斗'}胜利 · 可选{' '}
            {draft.pickLimit} 张（已选 {selected}）
          </Text>
          <Text style={styles.hint}>
            点选加入收藏与牌组；也可跳过。日后特殊道具可提高可选张数。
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
                    styles.card,
                    card?.kind === 'spell' && styles.cardSpell,
                    card?.kind === 'field' && styles.cardField,
                    isOn && styles.cardSelected,
                    atCap && styles.cardDisabled,
                    pressed && !atCap && styles.pressed,
                  ]}
                  disabled={atCap}
                  onPress={() => onToggleIndex(i)}
                   accessibilityRole="button"
                   accessibilityLabel={card?.name ?? id}
                   accessibilityHint="点按选择或取消选择卡牌"
                   accessibilityState={{ disabled: atCap, selected: isOn }}
                >
                  <Text style={styles.kind}>
                    {card ? cardKindLabel(card.kind) : '?'}
                  </Text>
                  <Text style={styles.name} numberOfLines={2}>
                    {card?.name ?? id}
                  </Text>
                  <Text style={styles.meta} numberOfLines={3}>
                    {card?.kind === 'monster'
                      ? `ATK ${card.atk} / DEF ${card.def}`
                      : card?.kind === 'spell' || card?.kind === 'field'
                        ? card.text
                        : id}
                  </Text>
                  {isOn ? (
                    <Text style={styles.badge}>已选</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          {notice ? <Text style={styles.notice}>{notice}</Text> : null}

          <View style={styles.actions}>
            <Pressable
              style={({ pressed }) => [
                styles.btn,
                styles.ghost,
                pressed && styles.pressed,
              ]}
              onPress={onSkip}
            >
              <Text style={styles.ghostText}>跳过</Text>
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
                确认加入{selected > 0 ? `（${selected}）` : ''}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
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
    backgroundColor: '#141418',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.14)',
    padding: 16,
    maxHeight: '92%',
  },
  title: {
    color: colors.ink,
    fontSize: 20,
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
    marginBottom: 14,
    lineHeight: 17,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'center',
  },
  card: {
    width: '30%',
    minWidth: 96,
    maxWidth: 140,
    flexGrow: 1,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.22)',
    backgroundColor: 'rgba(0,0,0,0.35)',
    padding: 10,
    minHeight: 120,
  },
  cardSpell: {
    borderColor: 'rgba(155,107,184,0.7)',
  },
  cardField: {
    borderColor: 'rgba(212,160,23,0.7)',
  },
  cardSelected: {
    borderColor: '#e8d5a3',
    backgroundColor: 'rgba(232,213,163,0.12)',
  },
  cardDisabled: {
    opacity: 0.45,
  },
  kind: {
    color: '#a8c4e8',
    fontSize: 10,
    fontWeight: '700',
  },
  name: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
  },
  meta: {
    color: colors.inkMuted,
    fontSize: 11,
    marginTop: 6,
    lineHeight: 15,
  },
  badge: {
    marginTop: 8,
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
    marginTop: 16,
  },
  btn: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 12,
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
