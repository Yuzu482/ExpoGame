import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { BattleEncounter } from '../game/battle/session';
import {
  DECK_MAX_SIZE,
  DECK_MIN_SIZE,
  canAddToDeck,
  countIds,
  validateBattleDeck,
} from '../game/deck/editDeck';
import {
  cardKindLabel,
  getCard,
  isKnownCard,
} from '../game/cards/registry';
import { describeBeastEffects } from '../game/memento/defs';
import { colors } from '../theme/colors';

type Props = {
  visible: boolean;
  encounter: BattleEncounter;
  owned: string[];
  draft: string[];
  onChangeDraft: (next: string[]) => void;
  /** Save draft then start duel */
  onConfirm: () => void;
  /** Leave surface without fighting */
  onCancel: () => void;
  notice?: string | null;
};

/**
 * Auto surface before duel: show equipped deck, allow edits, then confirm.
 */
export function PreBattleDeckSurface({
  visible,
  encounter,
  owned,
  draft,
  onChangeDraft,
  onConfirm,
  onCancel,
  notice,
}: Props) {
  const insets = useSafeAreaInsets();
  const ownedCounts = countIds(owned);
  const draftCounts = countIds(draft);
  const uniqueOwned = Object.keys(ownedCounts).sort();
  const check = validateBattleDeck(owned, draft, isKnownCard);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      presentationStyle="overFullScreen"
      supportedOrientations={['landscape-left', 'landscape-right']}
      onRequestClose={onCancel}
    >
      <View
        style={[
          styles.backdrop,
          {
            paddingTop: Math.max(insets.top, 12),
            paddingBottom: Math.max(insets.bottom, 12),
            paddingLeft: Math.max(insets.left, 16),
            paddingRight: Math.max(insets.right, 16),
          },
        ]}
      >
        <View style={styles.sheet}>
          <Text style={styles.title}>开战准备</Text>
          <Text style={styles.enemy}>
            vs {encounter.enemyName} · HP {encounter.enemyHp} · ATK{' '}
            {encounter.enemyAtk} / DEF {encounter.enemyDef}
          </Text>
          <Text style={styles.subtitle}>
            装备卡组 {draft.length}/{DECK_MIN_SIZE}–{DECK_MAX_SIZE} · 可直接修改
          </Text>

          <Text style={styles.section}>当前卡组（点选移除）</Text>
          <ScrollView
            horizontal
            style={styles.deckScroll}
            contentContainerStyle={styles.deckRow}
          >
            {draft.length === 0 ? (
              <Text style={styles.empty}>空 — 从下方收藏加入</Text>
            ) : (
              draft.map((id, i) => {
                const card = getCard(id);
                return (
                  <Pressable
                    key={`pd-${i}-${id}`}
                    style={({ pressed }) => [
                      styles.deckCard,
                      pressed && styles.pressed,
                    ]}
                    onPress={() => {
                      const next = [...draft];
                      next.splice(i, 1);
                      onChangeDraft(next);
                    }}
                  >
                    <Text style={styles.deckName} numberOfLines={2}>
                      {card?.name ?? id}
                    </Text>
                    <Text style={styles.deckMeta}>
                      {card?.kind === 'monster'
                        ? `${card.atk}/${card.def}`
                        : card
                          ? cardKindLabel(card.kind)
                          : '—'}
                    </Text>
                  </Pressable>
                );
              })
            )}
          </ScrollView>

          <Text style={styles.section}>收藏（加入卡组）</Text>
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
            {uniqueOwned.length === 0 ? (
              <Text style={styles.empty}>没有卡牌</Text>
            ) : (
              uniqueOwned.map((id) => {
                const card = getCard(id);
                const have = ownedCounts[id] ?? 0;
                const used = draftCounts[id] ?? 0;
                const canAdd = canAddToDeck(owned, draft, id);
                return (
                  <View key={id} style={styles.row}>
                    <View style={styles.info}>
                      <Text style={styles.name}>
                        [{card ? cardKindLabel(card.kind) : '?'}]{' '}
                        {card?.name ?? id} · {used}/{have}
                      </Text>
                      <Text style={styles.meta}>
                        {card?.kind === 'monster'
                          ? `ATK ${card.atk} / DEF ${card.def}`
                          : card?.kind === 'spell' || card?.kind === 'field'
                            ? card.text
                            : '未知'}
                      </Text>
                      {card?.kind === 'monster' ? (
                        <Text style={styles.fx} numberOfLines={1}>
                          {describeBeastEffects(card).join(' · ')}
                        </Text>
                      ) : null}
                    </View>
                    <Pressable
                      style={({ pressed }) => [
                        styles.mini,
                        !canAdd && styles.miniDisabled,
                        pressed && canAdd && styles.pressed,
                      ]}
                      disabled={!canAdd}
                      onPress={() => onChangeDraft([...draft, id])}
                    >
                      <Text style={styles.miniText}>加入</Text>
                    </Pressable>
                  </View>
                );
              })
            )}
          </ScrollView>

          {!check.ok ? (
            <Text style={styles.warn}>
              卡组未就绪：{check.reason}
              {check.detail ? ` (${check.detail})` : ''}
            </Text>
          ) : (
            <Text style={styles.ok}>卡组合法，可以开战</Text>
          )}
          {notice ? <Text style={styles.warn}>{notice}</Text> : null}

          <View style={styles.actions}>
            <Pressable
              style={({ pressed }) => [
                styles.btn,
                styles.ghost,
                pressed && styles.pressed,
              ]}
              onPress={onCancel}
            >
              <Text style={styles.ghostText}>暂不作战</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [
                styles.btn,
                styles.confirm,
                !check.ok && styles.miniDisabled,
                pressed && check.ok && styles.pressed,
              ]}
              disabled={!check.ok}
              onPress={onConfirm}
            >
              <Text style={styles.confirmText}>确认开战</Text>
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
    backgroundColor: '#121212',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.14)',
    paddingHorizontal: 14,
    paddingTop: 16,
    paddingBottom: 14,
    maxHeight: '94%',
  },
  title: {
    color: colors.ink,
    fontSize: 22,
    fontWeight: '700',
  },
  enemy: {
    color: '#e8b4b4',
    fontSize: 14,
    fontWeight: '600',
    marginTop: 6,
  },
  subtitle: {
    color: colors.inkMuted,
    fontSize: 12,
    marginTop: 4,
    marginBottom: 12,
  },
  section: {
    color: colors.inkMuted,
    fontSize: 12,
    marginBottom: 6,
  },
  deckScroll: {
    maxHeight: 100,
    marginBottom: 10,
  },
  deckRow: {
    gap: 8,
    paddingVertical: 2,
    alignItems: 'center',
  },
  deckCard: {
    width: 78,
    minHeight: 76,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(232,213,163,0.4)',
    backgroundColor: 'rgba(232,213,163,0.1)',
    padding: 8,
    justifyContent: 'center',
  },
  deckName: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  deckMeta: {
    color: colors.inkMuted,
    fontSize: 10,
    textAlign: 'center',
    marginTop: 4,
    fontFamily: 'monospace',
  },
  list: {
    maxHeight: 160,
    marginBottom: 8,
  },
  listContent: {
    gap: 8,
  },
  empty: {
    color: colors.inkMuted,
    fontSize: 12,
    paddingVertical: 8,
  },
  row: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.14)',
    borderRadius: 8,
    padding: 10,
  },
  info: {
    flex: 1,
    gap: 2,
  },
  name: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '600',
  },
  meta: {
    color: colors.inkMuted,
    fontSize: 11,
    fontFamily: 'monospace',
  },
  fx: {
    color: '#b8a88a',
    fontSize: 10,
  },
  mini: {
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.28)',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  miniDisabled: {
    opacity: 0.35,
  },
  miniText: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: '600',
  },
  warn: {
    color: '#e8a0a0',
    fontSize: 12,
    marginBottom: 6,
  },
  ok: {
    color: '#9dcea8',
    fontSize: 12,
    marginBottom: 6,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  btn: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: 'center',
    borderWidth: 1,
  },
  ghost: {
    borderColor: 'rgba(245,245,245,0.25)',
  },
  ghostText: {
    color: colors.inkMuted,
    fontSize: 14,
    fontWeight: '600',
  },
  confirm: {
    borderColor: 'rgba(232,213,163,0.5)',
    backgroundColor: 'rgba(232,213,163,0.14)',
  },
  confirmText: {
    color: '#e8d5a3',
    fontSize: 15,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
});
