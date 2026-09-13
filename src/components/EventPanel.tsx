import { IconStat } from './GameIcon';
import { SafeModalFrame } from './SafeModalFrame';
import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, Line, Pattern, Rect } from 'react-native-svg';

import type { EventChoice, MapScriptEvent } from '../game/event/demoEvent';
import { eventSurface } from '../theme/eventSurface';

type Props = {
  visible: boolean;
  event: MapScriptEvent;
  money: number;
  onChoose: (choiceId: string) => void;
  notice?: string | null;
};

type TransitionPhase = 'idle' | 'collapse' | 'center' | 'expand' | 'result';
type Point = { x: number; y: number };

const GOLD = eventSurface.rune;
const GOLD_DIM = eventSurface.runeDim;
const GOLD_HAIRLINE = eventSurface.hairline;
const INK = eventSurface.ink;
const INK_DIM = eventSurface.inkMuted;
const EVENT_CYAN = eventSurface.event;
const PRIMARY_BLUE = eventSurface.primary;
const SPHERE_SIZE = 40;

function CornerMark({ corner }: { corner: 'tr' | 'br' }) {
  const vertical = corner === 'tr' ? { top: -1 } : { bottom: -1 };
  return (
    <View style={[styles.cornerMark, corner === 'tr' ? { top: 8, right: 8 } : { bottom: 8, right: 8 }]} pointerEvents="none">
      <View style={[styles.cornerMarkV, vertical]} />
      <View style={[styles.cornerMarkH, corner === 'tr' ? { top: 0 } : { bottom: 0 }]} />
    </View>
  );
}

function LockHatch() {
  return (
    <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <Pattern id="lockHatch" patternUnits="userSpaceOnUse" width={7} height={7} patternTransform="rotate(45)">
          <Line x1={0} y1={0} x2={0} y2={7} stroke="rgba(232,213,163,0.14)" strokeWidth={3} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#lockHatch)" />
    </Svg>
  );
}

function resultSummary(choice: EventChoice) {
  const { effect } = choice;
  const effects: string[] = [];
  if (effect.money) effects.push(`Gold ${effect.money > 0 ? '+' : ''}${effect.money}`);
  if (effect.experience) effects.push(`XP ${effect.experience > 0 ? '+' : ''}${effect.experience}`);
  if (effect.health) effects.push(`HP ${effect.health > 0 ? '+' : ''}${effect.health}`);
  if (effect.addMemento) effects.push("Gain a card");
  if (effect.addItem) effects.push("Gain an item");
  return effects.length > 0 ? effects.join('  ·  ') : "No effect";
}

function ChoiceRow({
  index, label, hint, locked, selected, enabled, contentOpacity, onPress, onPressIn, onRef, compact,
}: {
  index: number;
  label: string;
  hint?: string;
  locked: boolean;
  selected: boolean;
  enabled: boolean;
  contentOpacity?: Animated.Value;
  onPress: () => void;
  onPressIn: () => void;
  onRef: (node: View | null) => void;
  compact?: boolean;
}) {
  return (
    <Pressable
      ref={onRef}
      style={({ pressed }) => [styles.choiceRow, compact && styles.choiceRowCompact, selected && styles.choiceRowSelected, pressed && enabled && !locked && styles.choiceRowPressed]}
      onPress={onPress}
      onPressIn={onPressIn}
      disabled={locked || !enabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={locked ? "Unavailable" : "Tap to inspect, then tap again to choose"}
      accessibilityState={{ disabled: locked || !enabled, selected }}
    >
      {locked ? <LockHatch /> : null}
      <Animated.View style={[styles.choiceContent, compact && styles.choiceContentCompact, contentOpacity ? { opacity: contentOpacity } : null]}>
        <View style={[styles.choiceIcon, selected && styles.choiceIconSelected, locked && styles.choiceIconLocked]}>
          <Ionicons
            name={locked ? 'lock-closed' : index === 0 ? 'search-outline' : index === 1 ? 'sparkles-outline' : 'exit-outline'}
            size={16}
            color={locked ? GOLD_DIM : selected ? GOLD : INK_DIM}
          />
        </View>
        <View style={styles.choiceCopy}>
          <Text style={[styles.choiceLabel, compact && styles.choiceLabelCompact, locked && styles.dimText]} numberOfLines={1}>{label}</Text>
          {hint ? <Text style={[styles.choiceHint, compact && styles.choiceHintCompact, locked && styles.dimText]} numberOfLines={2}>{hint}</Text> : null}
        </View>
        <Text style={[styles.choiceIndex, compact && styles.choiceIndexCompact]}>{String(index + 1).padStart(2, '0')}</Text>
      </Animated.View>
    </Pressable>
  );
}

export function EventPanel({ visible, event, money, onChoose, notice }: Props) {
  const [reduceMotion, setReduceMotion] = useState(false);
  const [phase, setPhase] = useState<TransitionPhase>('idle');
  const [activeChoice, setActiveChoice] = useState<EventChoice | null>(null);
  const [focusedChoiceId, setFocusedChoiceId] = useState<string | null>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const rootRef = useRef<View>(null);
  const choiceRefs = useRef<Record<string, View | null>>({});
  const resolveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const choiceTextOpacity = useRef(new Animated.Value(1)).current;
  const choiceScale = useRef(new Animated.Value(1)).current;
  const sphereOpacity = useRef(new Animated.Value(0)).current;
  const sphereScale = useRef(new Animated.Value(0.8)).current;
  const sphereX = useRef(new Animated.Value(0)).current;
  const sphereY = useRef(new Animated.Value(0)).current;
  const fillOpacity = useRef(new Animated.Value(0)).current;
  const fillScale = useRef(new Animated.Value(0.01)).current;
  const resultOpacity = useRef(new Animated.Value(0)).current;

  const optionsScrollRef = useRef<ScrollView>(null);
  const pressSelectedRef = useRef(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => mounted && setReduceMotion(enabled));
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    if (!visible) {
      if (resolveTimer.current) clearTimeout(resolveTimer.current);
      setPhase('idle');
      setActiveChoice(null);
      setFocusedChoiceId(null);
      choiceTextOpacity.setValue(1);
      choiceScale.setValue(1);
      sphereOpacity.setValue(0);
      sphereScale.setValue(0.8);
      fillOpacity.setValue(0);
      fillScale.setValue(0.01);
      resultOpacity.setValue(0);
      return;
    }
    progress.setValue(reduceMotion ? 1 : 0);
    if (!reduceMotion) Animated.timing(progress, { toValue: 1, duration: 260, useNativeDriver: true }).start();
  }, [choiceScale, choiceTextOpacity, fillOpacity, fillScale, progress, reduceMotion, resultOpacity, sphereOpacity, sphereScale, visible]);

  useEffect(() => {
    if (!visible) return;
    const firstAvailable = event.choices.find((choice) => {
      const cost = choice.effect.money !== undefined && choice.effect.money < 0 ? -choice.effect.money : 0;
      return cost <= money;
    });
    setFocusedChoiceId(firstAvailable?.id ?? event.choices[0]?.id ?? null);
  }, [event, money, visible]);

  useEffect(() => () => {
    if (resolveTimer.current) clearTimeout(resolveTimer.current);
    [progress, choiceTextOpacity, choiceScale, sphereOpacity, sphereScale, sphereX, sphereY, fillOpacity, fillScale, resultOpacity]
      .forEach((value) => value.stopAnimation());
  }, [choiceScale, choiceTextOpacity, fillOpacity, fillScale, progress, resultOpacity, sphereOpacity, sphereScale, sphereX, sphereY]);

  const queueResolve = (choiceId: string) => {
    resolveTimer.current = setTimeout(() => onChoose(choiceId), reduceMotion ? 420 : 520);
  };

  const animateFrom = (choice: EventChoice, origin: Point) => {
    const centerX = viewport.width > 0 ? viewport.width / 2 : origin.x;
    const centerY = viewport.height > 0 ? viewport.height / 2 : origin.y;
    sphereX.setValue(origin.x - SPHERE_SIZE / 2);
    sphereY.setValue(origin.y - SPHERE_SIZE / 2);
    if (reduceMotion) {
      setPhase('result');
      fillOpacity.setValue(1);
      fillScale.setValue(1);
      resultOpacity.setValue(1);
      queueResolve(choice.id);
      return;
    }
    setPhase('collapse');
    Animated.sequence([
      Animated.timing(choiceTextOpacity, { toValue: 0, duration: 280, useNativeDriver: true }),
      Animated.timing(choiceScale, { toValue: 0.14, duration: 260, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (!finished) return;
      setPhase('center');
      sphereOpacity.setValue(1);
      sphereScale.setValue(1);
      Animated.parallel([
        Animated.timing(sphereX, { toValue: centerX - SPHERE_SIZE / 2, duration: 240, useNativeDriver: true }),
        Animated.timing(sphereY, { toValue: centerY - SPHERE_SIZE / 2, duration: 240, useNativeDriver: true }),
      ]).start(({ finished: centered }) => {
        if (!centered) return;
        setPhase('expand');
        Animated.parallel([
          Animated.timing(fillOpacity, { toValue: 1, duration: 80, useNativeDriver: true }),
          Animated.timing(fillScale, { toValue: 1, duration: 520, useNativeDriver: true }),
          Animated.timing(sphereOpacity, { toValue: 0, duration: 200, useNativeDriver: true }),
        ]).start(({ finished: expanded }) => {
          if (!expanded) return;
          setPhase('result');
          Animated.timing(resultOpacity, { toValue: 1, duration: 220, useNativeDriver: true }).start(({ finished: shown }) => {
            if (shown) queueResolve(choice.id);
          });
        });
      });
    });
  };

  const startTransition = (choice: EventChoice) => {
    if (phase !== 'idle') return;
    setFocusedChoiceId(choice.id);
    setActiveChoice(choice);
    choiceTextOpacity.setValue(1);
    choiceScale.setValue(1);
    sphereOpacity.setValue(0);
    sphereScale.setValue(0.8);
    fillOpacity.setValue(0);
    fillScale.setValue(0.01);
    resultOpacity.setValue(0);
    const fallback = { x: viewport.width > 0 ? viewport.width * 0.72 : 360, y: viewport.height > 0 ? viewport.height / 2 : 190 };
    const choiceNode = choiceRefs.current[choice.id];
    const rootNode = rootRef.current;
    if (
      !choiceNode
      || !rootNode
      || typeof choiceNode.measureInWindow !== 'function'
      || typeof rootNode.measureInWindow !== 'function'
    ) {
      animateFrom(choice, fallback);
      return;
    }
    rootNode.measureInWindow((rootX, rootY) => {
      choiceNode.measureInWindow((choiceX, choiceY, width, height) => {
        animateFrom(choice, { x: choiceX - rootX + width / 2, y: choiceY - rootY + height / 2 });
      });
    });
  };

  const fillSize = Math.max(Math.hypot(viewport.width, viewport.height) * 2, 1200);
  const compact = viewport.width > 0 && (viewport.width < 620 && viewport.height > viewport.width);
  const narrow = viewport.width > 0 && viewport.width < 700;
  // Mirrors Stitch's py-[40vh] wheel spacing while keeping the first
  // available action on the visual centerline in the landscape layout.
  const wheelInset = Math.max(32, Math.min(320, viewport.height * 0.35));
  const wheelRowStep = compact ? 86 : 108;
  const centerChoice = (choiceId: string, animated = true) => {
    const index = event.choices.findIndex((choice) => choice.id === choiceId);
    if (index < 0) return;
    const wheelHeight = Math.max(0, viewport.height - (compact ? 70 : 88));
    const target = Math.max(0, wheelInset + index * wheelRowStep - wheelHeight / 2 + wheelRowStep / 2);
    optionsScrollRef.current?.scrollTo({ y: target, animated });
  };
  const fillStyle = {
    width: fillSize,
    height: fillSize,
    borderRadius: fillSize / 2,
    left: viewport.width / 2 - fillSize / 2,
    top: viewport.height / 2 - fillSize / 2,
  };
  const displayChoice = activeChoice ?? event.choices.find((choice) => choice.id === focusedChoiceId) ?? event.choices[0];

  useEffect(() => {
    if (!visible || !focusedChoiceId || viewport.height <= 0) return;
    const timer = setTimeout(() => centerChoice(focusedChoiceId, false), 40);
    return () => clearTimeout(timer);
  }, [focusedChoiceId, visible, viewport.height]);

  return (
    <Modal visible={visible} transparent animationType="none" supportedOrientations={['landscape-left', 'landscape-right']} onRequestClose={() => undefined}>
      <SafeModalFrame style={styles.backdrop} scroll={false}><View ref={rootRef} style={{ flex: 1, minHeight: 0 }} onLayout={({ nativeEvent: { layout } }) => setViewport({ width: layout.width, height: layout.height })}>
        <Image source={require('../assets/textures/Rock057.png')} style={styles.backgroundTexture} blurRadius={18} resizeMode="cover" />
        <LinearGradient
          colors={['rgba(5,10,16,0.62)', 'rgba(8,16,24,0.78)', 'rgba(4,7,12,0.90)']}
          locations={[0, 0.58, 1]}
          style={styles.backgroundWash}
          pointerEvents="none"
        />
        <Animated.View style={[styles.dock, compact && styles.dockCompact, { opacity: progress, transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}> 
          <View style={[styles.panel, compact && styles.panelCompact]}>
            <Image source={require('../assets/textures/Rock057.png')} style={styles.panelTexture} resizeMode="cover" />
            <LinearGradient colors={['rgba(18,37,53,0.78)', 'rgba(8,16,24,0.94)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
            <CornerMark corner="tr" />
            <CornerMark corner="br" />
            <View style={[styles.screenContent, compact && styles.screenContentCompact]}>
              <ScrollView style={{ flex: 1, minWidth: 0 }} contentContainerStyle={[styles.eventContent, compact && styles.eventContentCompact, !compact && { paddingHorizontal: 20, paddingVertical: 16 }]}>
                <View style={styles.eventContentInner}>
                  <View style={[styles.artFrame, compact && styles.artFrameCompact]}>
                    <Image source={require('../assets/textures/Rock057.png')} style={styles.artTexture} resizeMode="cover" />
                    <LinearGradient colors={['rgba(12,24,36,0.08)', 'rgba(8,16,24,0.82)']} style={StyleSheet.absoluteFill} />
                    <View style={styles.artScanline} />
                  </View>
                  <View style={[styles.eventHeading, narrow && { flexDirection: 'column', gap: 8, marginTop: 12 }]}>
                    <View style={[styles.headingCopy, narrow && { flex: 0, width: '100%' }]}>
                      <View style={styles.titleLine}>
                        <Ionicons name="sparkles-outline" size={18} color={GOLD} />
                        <Text style={[styles.title, { flexShrink: 1 }, narrow && styles.titleCompact]} numberOfLines={2}>{event.title}</Text>
                      </View>
                      <Text style={styles.rewardLine} numberOfLines={2}>{displayChoice?.hint ?? "Inspect a choice to see its effects"}</Text>
                    </View>
                    <View style={styles.moneyChip}>
                      <IconStat icon="gold" label="Gold" value={money} />
                    </View>
                  </View>
                  <Text style={[styles.body, compact && styles.bodyCompact]}>{event.body}</Text>
                </View>
              </ScrollView>
              <View style={[styles.tacticalDrawer, !compact && { width: Math.min(360, Math.max(240, viewport.width * 0.46)), borderTopLeftRadius: 24, borderBottomLeftRadius: 24 }, compact && styles.tacticalDrawerCompact]}>
                <View style={styles.drawerEdge} />
                <View style={styles.drawerHeader}>
                  <Text style={styles.sectionLabel}>Choose</Text>
                  <Text style={styles.sectionHint}>{phase === 'idle' ? "Tap an option" : "Resolving…"}</Text>
                </View>
                <ScrollView
                  ref={optionsScrollRef}
                  style={styles.optionsContainer}
                  contentContainerStyle={[styles.optionsList, { paddingVertical: wheelInset }]}
                  showsVerticalScrollIndicator={false}
                  snapToInterval={wheelRowStep}
                  decelerationRate="fast"
                  accessibilityHint="Swipe up or down to browse choices"
                  onMomentumScrollEnd={({ nativeEvent }) => {
                    if (phase !== 'idle') return;
                    const wheelHeight = Math.max(0, viewport.height - (compact ? 70 : 88));
                    const rawIndex = Math.round((nativeEvent.contentOffset.y + wheelHeight / 2 - wheelInset - wheelRowStep / 2) / wheelRowStep);
                    const next = event.choices[Math.max(0, Math.min(event.choices.length - 1, rawIndex))];
                    if (next && next.id !== focusedChoiceId) setFocusedChoiceId(next.id);
                  }}
                >
                  {event.choices.map((choice, index) => {
                      const cost = choice.effect.money !== undefined && choice.effect.money < 0 ? -choice.effect.money : 0;
                      const locked = cost > 0 && money < cost;
                      const selected = phase === 'idle' ? focusedChoiceId === choice.id : activeChoice?.id === choice.id;
                      return (
                      <Animated.View key={choice.id} style={[styles.choiceSlot, { height: wheelRowStep }, selected ? { transform: [{ scale: choiceScale }] } : styles.choiceSlotInactive]}>
                        <ChoiceRow
                          index={index}
                          label={choice.label}
                          hint={choice.hint}
                          locked={locked}
                          selected={selected}
                          enabled={phase === 'idle'}
                          contentOpacity={selected ? choiceTextOpacity : undefined}
                          onPressIn={() => { pressSelectedRef.current = selected; }}
                          onPress={() => {
                            if (phase !== 'idle' || locked) return;
                            const wasSelected = pressSelectedRef.current;
                            pressSelectedRef.current = false;
                            if (!wasSelected) {
                              setFocusedChoiceId(choice.id);
                              centerChoice(choice.id);
                              return;
                            }
                            startTransition(choice);
                          }}
                          onRef={(node) => { choiceRefs.current[choice.id] = node; }}
                          compact={compact}
                        />
                      </Animated.View>
                    );
                  })}
                </ScrollView>
                {notice ? <Text style={styles.notice}>{notice}</Text> : null}
              </View>
            </View>
          </View>
        </Animated.View>
        {phase !== 'idle' && activeChoice ? (
          <View pointerEvents="none" style={styles.transitionStage}>
            <Animated.View style={[styles.sphere, { opacity: sphereOpacity, transform: [{ translateX: sphereX }, { translateY: sphereY }, { scale: sphereScale }] }]} />
            <Animated.View style={[styles.fill, fillStyle, { opacity: fillOpacity, transform: [{ scale: fillScale }] }]}>
              <Image source={require('../assets/textures/Rock057.png')} style={StyleSheet.absoluteFill} resizeMode="cover" />
              <LinearGradient colors={['rgba(69,194,217,0.98)', 'rgba(87,166,231,0.96)', 'rgba(8,16,24,0.97)']} locations={[0, 0.58, 1]} start={{ x: 0.18, y: 0.14 }} end={{ x: 0.88, y: 0.92 }} style={StyleSheet.absoluteFill} />
            </Animated.View>
            <Animated.View style={[styles.resultCard, { opacity: resultOpacity }]}> 
              <Text style={styles.resultKicker}>Result</Text>
              <Text style={styles.resultTitle}>{activeChoice.label}</Text>
              <Text style={styles.resultEffect}>{resultSummary(activeChoice)}</Text>
            </Animated.View>
          </View>
        ) : null}
      </View></SafeModalFrame>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', overflow: 'hidden', backgroundColor: 'rgba(7,13,22,0.84)' },
  backgroundTexture: { ...StyleSheet.absoluteFill, opacity: 0.16, transform: [{ scale: 1.08 }] },
  backgroundWash: { ...StyleSheet.absoluteFill },
  panelTexture: { ...StyleSheet.absoluteFill, opacity: 0.05 },
  dock: { width: '100%', height: '100%', maxWidth: 1200, justifyContent: 'center' },
  dockCompact: { width: '100%', height: '100%' },
  panel: { position: 'relative', overflow: 'hidden', width: '100%', height: '100%', minHeight: 0, borderWidth: 1, borderColor: 'rgba(245,245,245,0.18)', borderRadius: 12, backgroundColor: 'rgba(8,16,24,0.78)', shadowColor: '#000', shadowOpacity: 0.48, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 16 },
  panelCompact: { borderRadius: 0 },
  screenContent: { flex: 1, flexDirection: 'row', minHeight: 0, zIndex: 1 },
  screenContentCompact: { flexDirection: 'column' },
  eventContent: { flexGrow: 1, minWidth: 0, justifyContent: 'center', paddingHorizontal: 48, paddingVertical: 32 },
  eventContentCompact: { flex: 1, paddingHorizontal: 20, paddingTop: 28, paddingBottom: 250, justifyContent: 'flex-start' },
  eventContentInner: { width: '100%', maxWidth: 600, alignSelf: 'center' },
  artFrame: { width: '100%', aspectRatio: 21 / 9, minHeight: 120, overflow: 'hidden', borderRadius: 12, borderWidth: 1, borderColor: 'rgba(245,245,245,0.15)', backgroundColor: '#0e0e0e', shadowColor: '#000', shadowOpacity: 0.55, shadowRadius: 22, shadowOffset: { width: 0, height: 10 }, elevation: 10 },
  artFrameCompact: { aspectRatio: 4 / 3, maxHeight: 190 },
  artTexture: { ...StyleSheet.absoluteFill, opacity: 0.84 },
  artScanline: { ...StyleSheet.absoluteFill, opacity: 0.22, borderTopWidth: 1, borderTopColor: 'rgba(232,213,163,0.24)', borderBottomWidth: 1, borderBottomColor: 'rgba(232,213,163,0.14)' },
  eventHeading: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 18, marginTop: 22 },
  headingCopy: { flex: 1, minWidth: 0 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tacticalDrawer: { position: 'relative', width: 360, height: '100%', backgroundColor: 'rgba(8,16,24,0.78)', borderLeftWidth: 1, borderLeftColor: 'rgba(245,245,245,0.15)', borderTopLeftRadius: 150, borderBottomLeftRadius: 150, shadowColor: '#081018', shadowOpacity: 0.55, shadowRadius: 28, shadowOffset: { width: -8, height: 0 }, elevation: 14, overflow: 'hidden' },
  // Stitch's mobile source promotes the tactical drawer to a full-height
  // overlay, so the centered wheel never gets clipped by the viewport edge.
  tacticalDrawerCompact: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, width: '100%', height: '100%', borderTopLeftRadius: 120, borderBottomLeftRadius: 120, borderTopRightRadius: 0 },
  drawerEdge: { position: 'absolute', left: 0, top: '10%', bottom: '10%', width: 1, backgroundColor: 'rgba(232,213,163,0.30)', zIndex: 2 },
  drawerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 28, paddingBottom: 8 },
  optionsContainer: { flex: 1 },
  optionsList: { paddingHorizontal: 22 },
  choiceSlot: { width: '100%', justifyContent: 'center' },
  choiceSlotInactive: { opacity: 0.50, transform: [{ scale: 0.90 }] },
  cornerMark: { position: 'absolute', width: 11, height: 11 },
  cornerMarkV: { position: 'absolute', left: 5, width: 1, height: '100%', backgroundColor: GOLD_DIM },
  cornerMarkH: { position: 'absolute', left: 0, width: '100%', height: 1, backgroundColor: GOLD_DIM },
  title: { color: INK, fontSize: 24, lineHeight: 29, fontWeight: '700', letterSpacing: 0.2 },
  titleCompact: { fontSize: 18, lineHeight: 23 },
  rewardLine: { fontFamily: 'monospace', fontSize: 11, lineHeight: 16, letterSpacing: 1.2, color: GOLD_DIM, marginTop: 8 },
  body: { color: INK_DIM, fontSize: 16, lineHeight: 24, marginTop: 18, paddingLeft: 16, borderLeftWidth: 1, borderLeftColor: 'rgba(232,213,163,0.30)' },
  bodyCompact: { fontSize: 12, lineHeight: 18, marginTop: 8 },
  moneyChip: { alignItems: 'flex-end', paddingLeft: 18, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: GOLD_HAIRLINE },
  ledgerLabel: { fontFamily: 'monospace', fontSize: 11, letterSpacing: 1, color: 'rgba(245,245,245,0.65)' },
  ledgerValue: { fontFamily: 'monospace', fontSize: 15, color: INK, fontVariant: ['tabular-nums'] },
  sectionLabel: { fontFamily: 'monospace', fontSize: 10, letterSpacing: 2, color: EVENT_CYAN },
  sectionHint: { fontFamily: 'monospace', fontSize: 10, color: 'rgba(245,245,245,0.5)' },
  choiceRow: { position: 'relative', overflow: 'hidden', minHeight: 78, justifyContent: 'center', marginBottom: 12, borderWidth: 1, borderColor: GOLD_HAIRLINE, borderRadius: 8, backgroundColor: 'rgba(14,14,14,0.30)', padding: 16 },
  choiceRowCompact: { minHeight: 68, marginBottom: 8, padding: 12 },
  choiceRowSelected: { backgroundColor: 'rgba(42,42,42,0.78)', borderColor: GOLD, shadowColor: GOLD, shadowOpacity: 0.15, shadowRadius: 18, elevation: 3 },
  choiceRowPressed: { backgroundColor: 'rgba(69,194,217,0.18)' },
  choiceContent: { flexDirection: 'row', alignItems: 'center', gap: 12, minWidth: 0 },
  choiceContentCompact: { gap: 9 },
  choiceIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', flexShrink: 0, borderWidth: 1, borderColor: GOLD_HAIRLINE, backgroundColor: 'rgba(14,14,14,0.50)' },
  choiceIconSelected: { borderColor: 'rgba(232,213,163,0.55)', backgroundColor: 'rgba(232,213,163,0.10)' },
  choiceIconLocked: { opacity: 0.65 },
  choiceCopy: { flex: 1, minWidth: 0 },
  choiceLabel: { color: INK, fontSize: 16, lineHeight: 20, fontWeight: '700' },
  choiceLabelCompact: { fontSize: 13 },
  choiceHint: { marginTop: 4, fontFamily: 'monospace', fontSize: 11, lineHeight: 15, color: 'rgba(245,245,245,0.65)' },
  choiceHintCompact: { fontSize: 9, lineHeight: 13 },
  choiceIndex: { position: 'absolute', top: 8, right: 10, fontFamily: 'monospace', fontSize: 9, color: GOLD_DIM },
  choiceIndexCompact: { top: 6, right: 8, fontSize: 8 },
  lockIcon: { marginLeft: 4 },
  dimText: { color: 'rgba(245,245,245,0.4)' },
  notice: { color: '#e8a0a0', fontSize: 12, marginTop: 10 },
  transitionStage: { ...StyleSheet.absoluteFill, zIndex: 30, elevation: 30, overflow: 'hidden' },
  sphere: { position: 'absolute', width: SPHERE_SIZE, height: SPHERE_SIZE, borderRadius: SPHERE_SIZE / 2, backgroundColor: EVENT_CYAN, shadowColor: EVENT_CYAN, shadowOpacity: 0.72, shadowRadius: 18, shadowOffset: { width: 0, height: 0 }, elevation: 16 },
  fill: { position: 'absolute', overflow: 'hidden' },
  resultCard: { position: 'absolute', left: 24, right: 24, top: '50%', transform: [{ translateY: -54 }], alignItems: 'center' },
  resultKicker: { fontFamily: 'monospace', fontSize: 11, letterSpacing: 3, color: 'rgba(245,245,245,0.76)' },
  resultTitle: { marginTop: 12, color: '#f5f5f5', fontSize: 30, fontWeight: '800', letterSpacing: 0.5 },
  resultEffect: { marginTop: 10, color: 'rgba(245,245,245,0.86)', fontFamily: 'monospace', fontSize: 13, textAlign: 'center' },
});
