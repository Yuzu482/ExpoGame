import { GameIcon, IconStat, type GameIconName } from './GameIcon';
import { SafeModalFrame } from './SafeModalFrame';
import { AccessibilityInfo, Animated, Image, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeLayout } from '../platform/safeLayout';

import { ITEMS } from '../game/items/defs';
import { getCard } from '../game/cards/registry';
import type { SettlementResult } from '../game/settlement/types';
import { eventSurface } from '../theme/eventSurface';

const SOURCE_TITLE: Record<SettlementResult['source'], string> = {
  chest: 'CHEST', battle: 'BATTLE', elite: 'ELITE', event: 'EVENT', boss: 'BOSS',
};

type Props = { visible: boolean; result: SettlementResult; onConfirm: () => void; growth?: string; finale?: boolean };

export function SettlementPanel({ visible, result, onConfirm, growth, finale }: Props) {
  const safe = useSafeLayout();
  const compact = safe.width < 620;
  const [reduceMotion, setReduceMotion] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => mounted && setReduceMotion(enabled));
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    progress.stopAnimation();
    progress.setValue(visible && !reduceMotion ? 0 : 1);
    if (visible && !reduceMotion) {
      Animated.timing(progress, { toValue: 1, duration: 260, useNativeDriver: true }).start();
    }
  }, [visible, reduceMotion, progress]);

  const outcome = result.outcome === 'lose' ? 'DEFEAT' : result.outcome === 'win' ? 'VICTORY' : 'RECORDED';
  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      presentationStyle="overFullScreen"
      supportedOrientations={['landscape-left', 'landscape-right']}
      onRequestClose={onConfirm}
    >
      <SafeModalFrame scroll={false} style={styles.backdrop}>
        <Animated.View
          style={[styles.sheet, { height: Math.min(safe.height, 460), opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}
          accessibilityRole="summary"
        >
          <Image source={require('../assets/textures/Rock057.png')} style={StyleSheet.absoluteFill} resizeMode="cover" />
          <LinearGradient colors={['rgba(20,16,11,0.88)', 'rgba(10,8,6,0.96)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <View style={styles.cornerTop} pointerEvents="none" />
          <View style={styles.cornerBottom} pointerEvents="none" />
          <View style={[styles.columns, compact && styles.columnsCompact]}>
            <View style={[styles.intro, compact && styles.introCompact]}>
              {!compact && <><GameIcon name="win" size={24} /><View style={styles.rule} /></>}
              <Text style={styles.title}>{result.source === 'chest' ? 'Chest' : 'Rewards'}</Text>
              <Text style={[styles.subtitle, compact && styles.subtitleCompact]}>{SOURCE_TITLE[result.source]}  /  {outcome}</Text>
              {!compact && result.battleSummary ? (
                <Text style={styles.clash} numberOfLines={2}>
                  {result.battleSummary.fighterName} ATK {result.battleSummary.fighterAtk}  /  {result.battleSummary.enemyName} ATK {result.battleSummary.enemyAtk}
                </Text>
              ) : null}
            </View>
            <View style={[styles.rewardCol, compact && styles.rewardColCompact]}>
              <ScrollView style={styles.rewardScroll} keyboardShouldPersistTaps="handled">
              {compact && result.battleSummary ? <Text style={styles.battleSummary}>{result.battleSummary.fighterName} ATK {result.battleSummary.fighterAtk} / {result.battleSummary.enemyName} ATK {result.battleSummary.enemyAtk}</Text> : null}

              {growth ? <Text style={{ color: '#d8e3bd', fontSize: 12, lineHeight: 18, marginBottom: 8 }}>After claiming: {growth}</Text> : null}
              {finale ? <Text style={{ color: '#e8d5a3', fontSize: 12, lineHeight: 18 }}>Final rewards. Choose cards, then review your run.</Text> : null}
              <View style={styles.primaryRewards}>
                <RewardStat icon="gold" label="Gold" value={`+${result.money}`} accent />
                <RewardStat icon="xp" label="XP" value={`+${result.experience}`} />
              </View>
              <RewardGroup label="Items">
                {result.items.length ? result.items.map((item) => <RewardChip key={item.id} label={ITEMS[item.id]?.name ?? item.id} value={`×${item.qty}`} />) : <EmptyReward />}
              </RewardGroup>
              <RewardGroup label="Cards">
                {result.mementos.length ? result.mementos.map((memento) => <RewardChip key={memento.id} label={getCard(memento.id)?.name ?? memento.id} />) : <EmptyReward />}
              </RewardGroup>
              </ScrollView>
              <Pressable style={({ pressed }) => [styles.confirm, pressed && styles.pressed]} onPress={onConfirm} accessibilityRole="button" accessibilityLabel="Confirm settlement">
                <Text style={styles.confirmText}>Continue</Text><GameIcon name="next" size={16} color={eventSurface.panel} />
              </Pressable>
            </View>
          </View>
        </Animated.View>
      </SafeModalFrame>
    </Modal>
  );
}

function RewardStat({ icon, label, value, accent = false }: { icon: GameIconName; label: string; value: string; accent?: boolean }) {
  return <View style={[styles.stat, accent && styles.statAccent]}><IconStat icon={icon} label={label} value={value} size={18} /></View>;
}

function RewardGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return <View style={styles.group}><Text style={styles.groupLabel}>{label}</Text><View style={styles.chips}>{children}</View></View>;
}

function RewardChip({ label, value }: { label: string; value?: string }) {
  return <View style={styles.chip}><Text style={styles.chipMark}>◆</Text><Text style={styles.chipLabel} numberOfLines={1}>{label}</Text>{value ? <Text style={styles.chipValue}>{value}</Text> : null}</View>;
}

function EmptyReward() { return <Text style={styles.empty}>None</Text>; }

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: eventSurface.backdrop, justifyContent: 'center' },
  sheet: { position: 'relative', overflow: 'hidden', width: '100%', maxWidth: 920, minHeight: 0, alignSelf: 'center', backgroundColor: eventSurface.panel, borderWidth: 1, borderColor: eventSurface.hairline, shadowColor: '#000', shadowOpacity: 0.58, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 12 },
  columns: { flexDirection: 'row', flex: 1, minHeight: 0 },
  columnsCompact: { flexDirection: 'column' },
  intro: { flexBasis: '38%', padding: 22, justifyContent: 'center', borderRightWidth: 1, borderRightColor: eventSurface.hairline },
  introCompact: { flexBasis: 'auto', paddingHorizontal: 12, paddingVertical: 8, borderRightWidth: 0, borderBottomWidth: 1, borderBottomColor: eventSurface.hairline },
  subtitleCompact: { marginTop: 2 },
  rewardCol: { flex: 1, minHeight: 0, minWidth: 0, padding: 20 },
  rewardColCompact: { padding: 10 },
  rewardScroll: { flex: 1, minHeight: 0 },
  battleSummary: { color: eventSurface.inkMuted, fontSize: 11, marginBottom: 8 },
  kicker: { fontFamily: 'monospace', fontSize: 10, letterSpacing: 2, color: eventSurface.runeDim, marginBottom: 8 },
  rule: { height: 1, backgroundColor: eventSurface.hairline, marginBottom: 16 },
  title: { color: eventSurface.ink, fontSize: 27, fontWeight: '700', letterSpacing: 0.3 },
  subtitle: { color: eventSurface.runeDim, fontFamily: 'monospace', fontSize: 12, marginTop: 10, letterSpacing: 1 },
  clash: { color: eventSurface.inkMuted, fontFamily: 'monospace', fontSize: 11, lineHeight: 18, marginTop: 20 },
  primaryRewards: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  stat: { flex: 1, minHeight: 58, padding: 10, backgroundColor: eventSurface.panelInset, borderWidth: 1, borderColor: eventSurface.hairline },
  statAccent: { borderColor: eventSurface.runeDim },
  statLabel: { color: eventSurface.runeDim, fontFamily: 'monospace', fontSize: 9, letterSpacing: 1 },
  statValue: { color: eventSurface.ink, fontFamily: 'monospace', fontSize: 21, fontWeight: '700', marginTop: 5 },
  group: { marginBottom: 10 },
  groupLabel: { color: eventSurface.runeDim, fontFamily: 'monospace', fontSize: 9, letterSpacing: 1, marginBottom: 5 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%', paddingVertical: 6, paddingHorizontal: 8, backgroundColor: eventSurface.panelRaised, borderWidth: 1, borderColor: eventSurface.hairline },
  chipMark: { color: eventSurface.rune, fontSize: 9, marginRight: 6 },
  chipLabel: { color: eventSurface.ink, fontFamily: 'monospace', fontSize: 11, maxWidth: 180 },
  chipValue: { color: eventSurface.rune, fontFamily: 'monospace', fontSize: 11, marginLeft: 8 },
  empty: { color: eventSurface.inkFaint, fontFamily: 'monospace', fontSize: 10 },
  confirm: { flexDirection: 'row', gap: 8, minHeight: 44, flexShrink: 0, justifyContent: 'center', alignSelf: 'stretch', backgroundColor: eventSurface.rune, paddingVertical: 11, marginTop: 8, alignItems: 'center' },
  confirmText: { color: eventSurface.panel, fontFamily: 'monospace', fontSize: 12, letterSpacing: 1.2, fontWeight: '700' },
  pressed: { opacity: 0.82 },
  cornerTop: { position: 'absolute', top: 8, right: 8, width: 11, height: 11, borderTopWidth: 1, borderRightWidth: 1, borderColor: eventSurface.runeDim, zIndex: 2 },
  cornerBottom: { position: 'absolute', bottom: 8, right: 8, width: 11, height: 11, borderBottomWidth: 1, borderRightWidth: 1, borderColor: eventSurface.runeDim, zIndex: 2 },
});
