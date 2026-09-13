import { GameIcon } from './GameIcon';
import { overlayCostPreview } from '../game/battle/grid/resourceFeedback';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { getMemoryBeast, resourceSkillText } from '../game/memento/defs';
import type { GridCommand, GridDuelSession } from '../game/battle/grid/types';
import { isSkillMonster, monsterSkillError, overlayRequirement } from '../game/battle/grid/monsterSkills';
import { battleActionMessage } from '../game/battle/grid/feedback';
import { SafeModalFrame } from './SafeModalFrame';

export function MonsterSkillActions({ session, cell, onCommand }: {
  session: GridDuelSession; cell: number; onCommand: (command: GridCommand) => void;
}) {
  const [open, setOpen] = useState(false);
  const [materials, setMaterials] = useState<number[]>([]);
  const target = session.grid[cell];
  if (!isSkillMonster(target) || target.faceDown) return null;
  const def = getMemoryBeast(target.cardId)!;
  const fullError = monsterSkillError(session, cell, 'full_link');
  const overlayError = monsterSkillError(session, cell, 'overlay');
  const cost = open ? overlayCostPreview(session, cell, materials) : null;
  const confirmError = monsterSkillError(session, cell, 'overlay', materials);
  const close = () => { setOpen(false); setMaterials([]); };
  return <>
    {def.fullLinkSkill ? <Pressable accessibilityRole="button" accessibilityLabel="Use Full Link skill" accessibilityState={{ disabled: !!fullError }} disabled={!!fullError} style={[styles.action, fullError && styles.disabled]} onPress={() => onCommand({ type: 'full_link', cell })}>
      <View style={styles.row}><GameIcon name="link" size={15} /><Text style={styles.text}>Full Link · {resourceSkillText(def.fullLinkSkill)}</Text></View>
      {fullError ? <Text style={styles.small}>{battleActionMessage(fullError)}</Text> : null}
    </Pressable> : null}
    {def.overlaySkill ? <Pressable accessibilityRole="button" accessibilityLabel="Choose tribute monsters" accessibilityState={{ disabled: !!overlayError }} disabled={!!overlayError} style={[styles.action, overlayError && styles.disabled]} onPress={() => { setMaterials([]); setOpen(true); }}>
      <View style={styles.row}><GameIcon name="tribute" size={15} /><Text style={styles.text}>Tribute · {resourceSkillText(def.overlaySkill)}</Text></View>
      <Text style={styles.small}>{overlayError ? battleActionMessage(overlayError) : `Tribute at least ${overlayRequirement(target)} monsters`}</Text>
    </Pressable> : null}
    <Modal visible={open} transparent animationType="fade" supportedOrientations={['landscape-left', 'landscape-right']} onRequestClose={close}>
      <SafeModalFrame style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>Tribute · {target.name}</Text>
          <Text style={styles.text}>Choose at least {overlayRequirement(target)}  other monsters (selected {materials.length}). Tributes go to the graveyard; this monster stays. Extra tributes give no bonus.</Text>
          <View style={styles.grid}>{session.grid.map((unit, index) => {
            const eligible = index !== cell && isSkillMonster(unit);
            const selected = materials.includes(index);
            return <Pressable key={index} accessibilityRole="button" accessibilityLabel={`Tribute slot ${index + 1}, ${unit?.name ?? "Empty"}`} accessibilityState={{ disabled: !eligible, selected }} disabled={!eligible} style={[styles.material, !eligible && styles.disabled, selected && styles.selected]} onPress={() => setMaterials(values => selected ? values.filter(value => value !== index) : [...values, index])}>
              <Text style={styles.text} numberOfLines={1}>{index + 1} · {unit?.name ?? "Empty"}{index === cell ? " (target)" : selected ? ' ✓' : ''}</Text>
            </Pressable>;
          })}</View>
          <Text style={styles.small}>{confirmError ? battleActionMessage(confirmError) : `Tribute ${materials.length} monsters → ${resourceSkillText(def.overlaySkill!)}`}</Text>
          {cost && materials.length > 0 ? <Text style={[styles.small, { color: '#e4b88b', marginTop: 4 }]}>
            Cost: lose {cost.lostArrows}  arrows · Damage reduction per hit -{cost.mitigation}  · Next set block -{cost.faceDownBlock}{'\n'}
            Best chain base damage {cost.damageBefore} → {cost.damageAfter} (before passive changes, enemy block and skill gains)</Text> : null}
          <View style={styles.row}>
            <Pressable accessibilityRole="button" accessibilityLabel="Cancel tribute" style={[styles.action, styles.flex]} onPress={close}><Text style={styles.text}>Cancel</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Confirm tribute and activate skill" accessibilityState={{ disabled: !!confirmError }} disabled={!!confirmError} style={[styles.action, styles.flex, confirmError && styles.disabled]} onPress={() => { if (!confirmError) { onCommand({ type: 'overlay', cell, materialCells: materials }); close(); } }}><Text style={styles.text}>Tribute & activate</Text></Pressable>
          </View>
        </View>
      </SafeModalFrame>
    </Modal>
  </>;
}
const styles = StyleSheet.create({
  action: { minHeight: 44, justifyContent: 'center', padding: 6, marginTop: 4, backgroundColor: '#454333', borderWidth: 1, borderColor: '#a48a62', borderRadius: 6 },
  text: { color: '#eee3ce', fontSize: 11, lineHeight: 15 },
  small: { color: '#c6b999', fontSize: 10, lineHeight: 13 },
  title: { color: '#eee3ce', fontSize: 16, fontWeight: '700', marginBottom: 6 },
  disabled: { opacity: 0.5 }, selected: { borderColor: '#ecd09b', backgroundColor: '#6b5538' },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.82)' },
  sheet: { width: '100%', maxWidth: 620, padding: 12, backgroundColor: '#25251e', borderRadius: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 8 },
  material: { width: '31%', flexGrow: 1, minHeight: 44, padding: 5, justifyContent: 'center', borderWidth: 1, borderColor: '#756747', borderRadius: 5 },
  row: { flexDirection: 'row', gap: 8, marginTop: 6 }, flex: { flex: 1 },
});
