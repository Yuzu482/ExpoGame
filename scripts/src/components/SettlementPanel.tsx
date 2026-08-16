import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { SettlementResult } from '../game/settlement/types';
import { colors } from '../theme/colors';

const SOURCE_TITLE: Record<SettlementResult['source'], string> = {
  chest: 'Chest',
  battle: 'Battle',
  elite: 'Elite',
  event: 'Event',
  boss: 'Boss',
};

type Props = {
  visible: boolean;
  result: SettlementResult;
  onConfirm: () => void;
};

/**
 * Thin settlement shell: money / XP / items / 忆念体.
 * Reusable once battle/shop also produce SettlementResult.
 */
export function SettlementPanel({ visible, result, onConfirm }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      presentationStyle="overFullScreen"
      supportedOrientations={['landscape-left', 'landscape-right']}
      onRequestClose={onConfirm}
    >
      <View
        style={[
          styles.backdrop,
          {
            paddingTop: Math.max(insets.top, 16),
            paddingBottom: Math.max(insets.bottom, 16),
            paddingLeft: Math.max(insets.left, 28),
            paddingRight: Math.max(insets.right, 28),
          },
        ]}
      >
        <View style={styles.sheet} accessibilityRole="summary">
          <Text style={styles.title}>Settlement</Text>
          <Text style={styles.subtitle}>
            {SOURCE_TITLE[result.source]}
            {result.outcome === 'win'
              ? ' · 胜利'
              : result.outcome === 'lose'
                ? ' · 败北'
                : ''}
          </Text>
          {result.battleSummary ? (
            <Text style={styles.clash}>
              {result.battleSummary.fighterName} ATK
              {result.battleSummary.fighterAtk} vs{' '}
              {result.battleSummary.enemyName} ATK
              {result.battleSummary.enemyAtk}
              {result.battleSummary.rounds != null
                ? ` · ${result.battleSummary.rounds} 回合`
                : ''}
            </Text>
          ) : null}

          <View style={styles.rows}>
            <Row label="金钱" value={`+${result.money}`} />
            <Row label="经验" value={`+${result.experience}`} />
            <Row
              label="道具"
              value={
                result.items.length === 0
                  ? '—'
                  : result.items.map((i) => `${i.id} ×${i.qty}`).join('\n')
              }
            />
            <Row
              label="忆念体"
              value={
                result.mementos.length === 0
                  ? result.outcome === 'win' &&
                    (result.source === 'battle' ||
                      result.source === 'elite' ||
                      result.source === 'boss')
                    ? '确认后挑选卡牌'
                    : result.outcome === 'lose'
                      ? '确认后进入失败'
                      : '—'
                  : result.mementos.map((m) => m.id).join('\n')
              }
            />
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.confirm,
              pressed && styles.pressed,
            ]}
            onPress={onConfirm}
            accessibilityRole="button"
            accessibilityLabel="Confirm settlement"
          >
            <Text style={styles.confirmText}>确认</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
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
    letterSpacing: 0.5,
  },
  subtitle: {
    color: colors.inkMuted,
    fontSize: 13,
    marginTop: 4,
    marginBottom: 8,
  },
  clash: {
    color: colors.ink,
    fontSize: 13,
    fontFamily: 'monospace',
    marginBottom: 16,
  },
  rows: {
    gap: 14,
    marginBottom: 22,
  },
  row: {
    gap: 4,
  },
  rowLabel: {
    color: colors.inkMuted,
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  rowValue: {
    color: colors.ink,
    fontSize: 16,
    fontFamily: 'monospace',
    lineHeight: 22,
  },
  confirm: {
    backgroundColor: colors.accent,
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  confirmText: {
    color: colors.bg,
    fontSize: 16,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.85,
  },
});
