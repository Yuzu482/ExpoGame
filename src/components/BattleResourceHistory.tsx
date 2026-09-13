import { GameIcon } from './GameIcon';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { changeText, type ResourceEvent } from '../game/battle/grid/resourceFeedback';
import type { GridLogLine } from '../game/battle/grid/types';
import { SafeModalFrame } from './SafeModalFrame';

export function BattleResourceHistory({ events, log }: { events: ResourceEvent[]; log: GridLogLine[] }) {
  const [open, setOpen] = useState(false);
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel="Open battle log" hitSlop={{ top: 8, bottom: 8 }} style={[styles.button, { minHeight: 44, paddingVertical: 0 }]} onPress={() => setOpen(true)}><GameIcon name="log" size={18} /></Pressable>
    <Modal visible={open} transparent animationType="fade" supportedOrientations={['landscape-left', 'landscape-right']} onRequestClose={() => setOpen(false)}>
      <SafeModalFrame scroll={false} style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>Battle log</Text>
          <Text style={styles.hint}>Last 30 actions. Resource totals combine costs and gains from the same action.</Text>
          <ScrollView style={styles.scroll} contentContainerStyle={{ paddingBottom: 12 }}>
            {events.length === 0 ? <Text style={styles.text}>No actions yet.</Text> : events.map((event, index) => <View key={index} style={styles.entry}>
              <Text style={styles.text}>Turn {event.turn}  · {event.source}</Text>
              <Text style={styles.hint}>{event.changes.length ? event.changes.map(changeText).join(' · ') : "No resource change"}</Text>
            </View>)}
            <Text style={styles.title}>Actions</Text>
            {[...log].reverse().map((line, index) => <Text key={index} style={styles.entryText}>Turn {line.turn}  · {line.text}</Text>)}
          </ScrollView>
          <Pressable accessibilityRole="button" accessibilityLabel="Close battle log" style={styles.button} onPress={() => setOpen(false)}><GameIcon name="close" /></Pressable>
        </View>
      </SafeModalFrame>
    </Modal>
  </>;
}
const styles = StyleSheet.create({
  button: { minWidth: 44, minHeight: 44, padding: 6, justifyContent: 'center', alignItems: 'center' },
  text: { color: '#eee3ce', fontSize: 12, lineHeight: 17 },
  title: { color: '#eee3ce', fontSize: 16, fontWeight: '700', marginVertical: 6 },
  hint: { color: '#cabd9e', fontSize: 11, lineHeight: 16 },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.82)', justifyContent: 'center', alignItems: 'center' },
  sheet: { flex: 1, width: '100%', maxWidth: 680, padding: 12, borderRadius: 10, backgroundColor: '#25251e' },
  scroll: { flex: 1, minHeight: 0 }, entry: { marginVertical: 6 }, entryText: { color: '#cabd9e', fontSize: 11, lineHeight: 17, marginTop: 5 },
});
