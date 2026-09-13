import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SafeModalFrame } from './SafeModalFrame';
import { eventSurface as theme } from '../theme/eventSurface';
import { useGuideStore, type GuideTopic } from '../store/guideStore';

export function useQuickGuide(topic: GuideTopic, eligible: boolean) {
  // Show each guide once, with replay from the help button. Track exploration and battle separately.
  const ready = useGuideStore(s => s.ready);
  const seen = useGuideStore(s => s.seen[topic]);
  const [replay, setReplay] = useState(false);
  useEffect(() => { void useGuideStore.getState().hydrate(); }, []);
  return {
    visible: eligible && ready && (replay || !seen),
    open: () => setReplay(true),
    close: () => { useGuideStore.getState().dismiss(topic); setReplay(false); },
  };
}

const pages = {
  explore: [
    { title: 'Find your way', icon: 'navigate-outline', lines: ['Swipe up to step forward.', 'Swipe left or right to turn. Swipe down to turn around.'], note: 'Lift your finger between moves. On desktop, use the arrow keys.' },
    { title: 'Explore at your pace', icon: 'map-outline', lines: ['Open the map to check your route.', 'Use the bag for healing and supplies.'], note: 'Reach the exit to move on. Tap ? anytime to see these tips again.' },
  ],
  battle: [
    { title: 'Choose, then place', icon: 'hand-left-outline', lines: ['Open Hand and tap a card. Your hand folds away.', 'Tap a highlighted slot to play it. Tap × to cancel.'], note: 'For a field card, tap Play. Reopen Hand if you prefer to drag your selected card.' },
    { title: 'Link and fight', icon: 'link-outline', lines: ['Point monster arrows toward adjacent monsters to build a chain.', 'Check the enemy’s next action, then tap End turn.'], note: 'Tap ⓘ for card details. Deploy and Mana show what you can still spend.' },
  ],
} as const;

export function GuideButton({ onPress, disabled = false }: { onPress: () => void; disabled?: boolean }) {
  return <Pressable onPress={onPress} disabled={disabled} style={styles.help} accessibilityRole="button" accessibilityLabel="How to play">
    <Ionicons name="help-circle-outline" size={23} color={theme.rune} />
  </Pressable>;
}

export function QuickGuide({ topic, visible, onClose }: { topic: GuideTopic; visible: boolean; onClose: () => void }) {
  const [step, setStep] = useState(0);
  useEffect(() => { if (visible) setStep(0); }, [visible, topic]);
  const page = pages[topic][step];
  return <Modal visible={visible} transparent animationType="fade" supportedOrientations={['landscape-left', 'landscape-right', 'portrait']} onRequestClose={onClose}>
    <SafeModalFrame scroll={false} style={styles.backdrop}>
      <View style={styles.panel} accessibilityViewIsModal>
        <View style={styles.header}>
          <Text style={styles.step}>{topic === 'explore' ? 'Explore' : 'Battle'} · {step + 1}/2</Text>
          <Pressable style={styles.button} onPress={onClose} accessibilityRole="button" accessibilityLabel="Skip tutorial"><Text style={styles.muted}>Skip</Text></Pressable>
        </View>
        <ScrollView key={`${topic}-${step}`} style={styles.scroll} contentContainerStyle={styles.copy}>
          <View style={styles.titleRow}><Ionicons name={page.icon} size={28} color={theme.rune} /><Text style={styles.title} accessibilityRole="header">{page.title}</Text></View>
          {page.lines.map(line => <Text style={styles.line} key={line}>{line}</Text>)}
          <Text style={styles.note}>{page.note}</Text>
        </ScrollView>
        <View style={styles.footer}>
          {step > 0 ? <Pressable style={styles.button} onPress={() => setStep(0)} accessibilityRole="button"><Text style={styles.muted}>Back</Text></Pressable> : <View />}
          <Pressable style={[styles.button, styles.primary]} onPress={() => step === 0 ? setStep(1) : onClose()} accessibilityRole="button">
            <Text style={styles.primaryText}>{step === 0 ? 'Next' : 'Got it'}</Text><Ionicons name="arrow-forward" size={18} color="#182022" />
          </Pressable>
        </View>
      </View>
    </SafeModalFrame>
  </Modal>;
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(0,0,0,0.76)', justifyContent: 'center', alignItems: 'center' },
  panel: { alignSelf: 'center', width: '100%', maxWidth: 520, maxHeight: '100%', minHeight: 200, borderRadius: 18, padding: 12, backgroundColor: theme.panel, borderWidth: 1, borderColor: theme.hairline },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  step: { color: theme.inkMuted, fontSize: 12 },
  scroll: { flexShrink: 1 }, copy: { gap: 10, paddingVertical: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { color: theme.ink, fontSize: 22, fontWeight: '700', flexShrink: 1 },
  line: { color: theme.ink, fontSize: 15, lineHeight: 21 },
  note: { color: theme.inkMuted, fontSize: 12, lineHeight: 18 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8 },
  button: { minWidth: 64, minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 10, borderRadius: 10 },
  primary: { backgroundColor: theme.rune }, primaryText: { color: '#182022', fontWeight: '700' },
  muted: { color: theme.inkMuted, fontSize: 14 },
  help: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
