import { IconStat } from './GameIcon';
import { Text, View } from 'react-native';
import type { InMapStatus } from '../game/player/status/inMapStatus';
import { getCard } from '../game/cards/registry';
import { deckCapacityForLevel } from '../game/player/progression';

export function RunSummary({ status }: { status: InMapStatus }) {
  const stats = status.runStats;
  const copies = new Map<string, number>();
  status.battleDeck.forEach(id => copies.set(id, (copies.get(id) ?? 0) + 1));
  return <View style={{ marginTop: 12, padding: 12, borderRadius: 8, backgroundColor: 'rgba(0,0,0,0.25)', gap: 6 }}>
    <Text style={{ color: '#eee3ce', fontSize: 14, fontWeight: '700' }}>Run summary</Text>
    {stats ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      <IconStat icon="stamina" label="Steps" value={stats.steps} />
      <IconStat icon="win" label="Wins" value={stats.wins} />
      <IconStat icon="bag" label="Items used" value={stats.itemsUsed} />
      <IconStat icon="shop" label="Gold spent" value={`${stats.goldSpent}G`} />
    </View> : <Text style={{ color: '#cabd9e', fontSize: 12 }}>No run stats in this save.</Text>}
    {stats?.partial && <Text style={{ color: '#cabd9e', fontSize: 11 }}>Older save: stats start at the update.</Text>}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      <IconStat icon="level" label="Level" value={status.level} />
      <IconStat icon="gold" label="Gold" value={status.money} />
      <IconStat icon="deck" label="Collection" value={status.mementos.length} />
      <IconStat icon="health" label="HP" value={`${status.health}/${status.maxHealth}`} />
      <IconStat icon="stamina" label="Stamina" value={`${status.stamina}/${status.maxStamina}`} />
    </View>
    <Text style={{ color: '#eee3ce', fontSize: 12, lineHeight: 18 }}>Final deck {status.battleDeck.length}/{deckCapacityForLevel(status.level)}: {[...copies].map(([id, count]) => `${getCard(id)?.name ?? id} ×${count}`).join(' · ') || "Empty"}</Text>
    <Text style={{ color: '#cabd9e', fontSize: 11, lineHeight: 16 }}>Cards, gold and upgrades reset each run.</Text>
  </View>;
}
