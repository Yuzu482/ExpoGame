import { SafeModalFrame } from './SafeModalFrame';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { BattleEncounter } from '../game/battle/thinBattle';
import {
  describeBeastEffects,
  getMemoryBeast,
  type MemoryBeastDef,
} from '../game/memento/defs';
import { colors } from '../theme/colors';

type Props = {
  visible: boolean;
  encounter: BattleEncounter;
  /** Owned memento ids (may contain duplicates) */
  ownedIds: string[];
  onSummon: (fighterId: string | null) => void;
};

function uniqueOwned(ownedIds: string[]): MemoryBeastDef[] {
  const seen = new Set<string>();
  const out: MemoryBeastDef[] = [];
  for (const id of ownedIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const def = getMemoryBeast(id);
    if (def) out.push(def);
  }
  return out.sort((a, b) => b.atk - a.atk);
}

/** Choose which memory beast to summon for thin battle. */
export function SummonPanel({
  visible,
  encounter,
  ownedIds,
  onSummon,
}: Props) {
  const roster = uniqueOwned(ownedIds);

  return (
    <Modal
      visible={visible}
      supportedOrientations={['landscape-left', 'landscape-right']}
      transparent
      animationType="fade"
      onRequestClose={() => onSummon(null)}
    >
      <SafeModalFrame style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>Choose a monster</Text>
          <Text style={styles.subtitle}>
            vs {encounter.enemyName} · HP {encounter.enemyHp} · ATK{' '}
            {encounter.enemyAtk} / DEF {encounter.enemyDef}
          </Text>

          <View style={styles.list}>
            {roster.length === 0 ? (
              <Text style={styles.empty}>No monsters available.</Text>
            ) : (
              roster.map((card) => (
                <Pressable
                  key={card.id}
                  style={({ pressed }) => [
                    styles.card,
                    pressed && styles.pressed,
                  ]}
                  onPress={() => onSummon(card.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`Summon ${card.name}`}
                >
                  <View style={styles.cardInfo}>
                    <Text style={styles.cardName}>{card.name}</Text>
                    <Text style={styles.cardMeta}>
                      Lv{card.level} · ATK {card.atk} · DEF {card.def}
                    </Text>
                    {card.effects.length > 0 ? (
                      <Text style={styles.cardEffect}>
                        {describeBeastEffects(card).join(' · ')}
                      </Text>
                    ) : null}
                  </View>
                </Pressable>
              ))
            )}
          </View>

          <Pressable
            style={({ pressed }) => [styles.bare, pressed && styles.pressed]}
            onPress={() => onSummon(null)}
            accessibilityRole="button"
            accessibilityLabel="Fight bare-handed"
          >
            <Text style={styles.bareText}>Fight unarmed (ATK 0)</Text>
          </Pressable>
        </View>
      </SafeModalFrame>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  sheet: {
    backgroundColor: '#161616',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.16)',
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 18,
  },
  title: {
    color: colors.ink,
    fontSize: 22,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.inkMuted,
    fontSize: 13,
    marginTop: 4,
    marginBottom: 16,
  },
  list: {
    gap: 8,
    marginBottom: 14,
  },
  empty: {
    color: colors.inkMuted,
    fontSize: 13,
    paddingVertical: 8,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.18)',
  },
  cardInfo: {
    flex: 1,
    gap: 2,
  },
  cardName: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '600',
  },
  cardMeta: {
    color: colors.inkMuted,
    fontSize: 12,
    fontFamily: 'monospace',
  },
  cardEffect: {
    color: '#b8a88a',
    fontSize: 11,
    marginTop: 2,
    lineHeight: 15,
  },
  bare: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.25)',
    paddingVertical: 12,
    alignItems: 'center',
  },
  bareText: {
    color: colors.inkMuted,
    fontSize: 14,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.85,
  },
});
