import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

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
  owned: string[];
  /** Working draft (not yet saved) */
  draft: string[];
  onChangeDraft: (next: string[]) => void;
  onSave: () => void;
  onClose: () => void;
  notice?: string | null;
};

/** Idle-only main deck builder: collection copies → battleDeck. */
export function DeckBuilderPanel({
  visible,
  owned,
  draft,
  onChangeDraft,
  onSave,
  onClose,
  notice,
}: Props) {
  const ownedCounts = countIds(owned);
  const draftCounts = countIds(draft);
  const uniqueOwned = Object.keys(ownedCounts).sort();
  const check = validateBattleDeck(owned, draft, isKnownCard);

  return (
    <Modal visible={visible} transparent animationType="fade" supportedOrientations={['landscape-left', 'landscape-right']} onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>牌组构筑</Text>
          <Text style={styles.subtitle}>
            {draft.length}/{DECK_MIN_SIZE}–{DECK_MAX_SIZE} · 不能超过持有张数
          </Text>

          <Text style={styles.section}>收藏</Text>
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
                            : '未知卡'}
                      </Text>
                      {card?.kind === 'monster' ? (
                        <Text style={styles.fx} numberOfLines={2}>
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

          <Text style={styles.section}>主牌组（点选移除）</Text>
          <ScrollView
            horizontal
            style={styles.deckScroll}
            contentContainerStyle={styles.deckRow}
          >
            {draft.length === 0 ? (
              <Text style={styles.empty}>空 — 从收藏加入</Text>
            ) : (
              draft.map((id, i) => {
                const card = getCard(id);
                return (
                  <Pressable
                    key={`d-${i}-${id}`}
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
                  </Pressable>
                );
              })
            )}
          </ScrollView>

          {!check.ok ? (
            <Text style={styles.warn}>
              未就绪：{check.reason}
              {check.detail ? ` (${check.detail})` : ''}
            </Text>
          ) : (
            <Text style={styles.ok}>牌组合法，可保存</Text>
          )}
          {notice ? <Text style={styles.warn}>{notice}</Text> : null}

          <View style={styles.actions}>
            <Pressable
              style={({ pressed }) => [styles.btn, styles.ghost, pressed && styles.pressed]}
              onPress={onClose}
            >
              <Text style={styles.ghostText}>关闭</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [
                styles.btn,
                styles.save,
                !check.ok && styles.miniDisabled,
                pressed && check.ok && styles.pressed,
              ]}
              disabled={!check.ok}
              onPress={onSave}
            >
              <Text style={styles.saveText}>保存牌组</Text>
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
    backgroundColor: 'rgba(0,0,0,0.78)',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  sheet: {
    backgroundColor: '#141414',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.14)',
    paddingHorizontal: 14,
    paddingTop: 16,
    paddingBottom: 14,
    maxHeight: '92%',
  },
  title: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.inkMuted,
    fontSize: 12,
    marginTop: 4,
    marginBottom: 10,
  },
  section: {
    color: colors.inkMuted,
    fontSize: 12,
    marginBottom: 6,
  },
  list: {
    maxHeight: 180,
    marginBottom: 10,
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
  deckScroll: {
    maxHeight: 96,
    marginBottom: 10,
  },
  deckRow: {
    gap: 8,
    paddingVertical: 2,
    alignItems: 'center',
  },
  deckCard: {
    width: 76,
    minHeight: 72,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(232,213,163,0.35)',
    backgroundColor: 'rgba(232,213,163,0.08)',
    padding: 8,
    justifyContent: 'center',
  },
  deckName: {
    color: colors.ink,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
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
    paddingVertical: 12,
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
  save: {
    borderColor: 'rgba(232,213,163,0.45)',
    backgroundColor: 'rgba(232,213,163,0.12)',
  },
  saveText: {
    color: '#e8d5a3',
    fontSize: 14,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
});
