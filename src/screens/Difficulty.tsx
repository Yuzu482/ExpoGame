import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GameEnterTransition } from '../components/GameEnterTransition';
import { MenuBackdrop, MenuHeader, MenuTransition, goToMainMenu } from '../components/MenuSurface';
import { eventSurface } from '../theme/eventSurface';
import { fadeOutMainMenuMusic } from '../audio/music';
import { playSfx } from '../audio/sfx';
import { replace } from '../nav/route';
import {
  useExploreStore,
  type Difficulty,
} from '../store/exploreStore';

const OPTIONS: Array<{
  id: Difficulty;
  mark: string;
  title: string;
  subtitle: string;
  detail: string;
}> = [
  {
    id: 'pilgrim',
    mark: 'I',
    title: 'PILGRIM',
    subtitle: 'A measured first descent',
    detail: 'More room to recover · 120 vitality · wider hand',
  },
  {
    id: 'delver',
    mark: 'II',
    title: 'DELVER',
    subtitle: 'The intended expedition',
    detail: 'Balanced map and combat rules',
  },
  {
    id: 'nightmare',
    mark: 'III',
    title: 'NIGHTMARE',
    subtitle: 'For those who know the dark',
    detail: 'Larger map · 80 vitality · tighter hand',
  },
];

export function DifficultyScreen() {
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<Difficulty>('delver');
  const [busy, setBusy] = useState(false);
  const [entering, setEntering] = useState(false);
  const [leavingMenu, setLeavingMenu] = useState(false);
  const saveMeta = useExploreStore((s) => s.saveMeta);
  const saveReady = useExploreStore((s) => s.saveReady);
  const selectedSaveId = useExploreStore((s) => s.selectedSaveId);
  const refreshSaveMeta = useExploreStore((s) => s.refreshSaveMeta);

  useEffect(() => {
    if (!saveReady) void refreshSaveMeta();
  }, [refreshSaveMeta, saveReady]);

  const enter = async (load: () => Promise<boolean>) => {
    if (busy) return;
    setBusy(true);
    setEntering(true);
    try {
      await Promise.all([
        fadeOutMainMenuMusic(550),
        playSfx('encounter', 0.68),
      ]);
      await new Promise((resolve) => setTimeout(resolve, 140));
      const ok = await load();
      if (ok) {
        replace('game');
      } else {
        setEntering(false);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <MenuTransition exiting={leavingMenu} onExited={goToMainMenu}><View style={styles.screen}>
      <MenuBackdrop />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + 18,
            paddingBottom: insets.bottom + 24,
          },
        ]}
      >
        <MenuHeader kicker="NEW EXPEDITION" onBack={() => setLeavingMenu(true)} />

        <View style={styles.headingBlock}>
          <Text style={styles.title}>Choose your descent</Text>
          <Text style={styles.subtitle}>
            The choice shapes the map, the first reserves and every battle that follows.
          </Text>
        </View>

        <View style={styles.options}>
          {OPTIONS.map((option) => {
            const active = option.id === selected;
            return (
              <Pressable
                key={option.id}
                style={[styles.option, active && styles.optionActive]}
                onPress={() => setSelected(option.id)}
                disabled={busy}
                accessibilityRole="radio"
                accessibilityState={{ selected: active, disabled: busy }}
                accessibilityLabel={`${option.title}: ${option.subtitle}`}
              >
                <View style={[styles.optionMark, active && styles.optionMarkActive]}>
                  <Text style={[styles.optionMarkText, active && styles.optionMarkTextActive]}>
                    {option.mark}
                  </Text>
                </View>
                <View style={styles.optionCopy}>
                  <Text style={[styles.optionTitle, active && styles.optionTitleActive]}>
                    {option.title}
                  </Text>
                  <Text style={styles.optionSubtitle}>{option.subtitle}</Text>
                  <Text style={styles.optionDetail}>{option.detail}</Text>
                </View>
                <View style={[styles.radio, active && styles.radioActive]}>
                  {active ? <View style={styles.radioDot} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          style={[styles.startButton, busy && styles.disabled]}
          onPress={() => void enter(() => useExploreStore.getState().beginRun(selected))}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Begin descent"
        >
          <Text style={styles.startButtonText}>BEGIN DESCENT</Text>
          <Text style={styles.startButtonIcon}>→</Text>
        </Pressable>

        {saveMeta && !selectedSaveId ? (
          <Pressable
            style={[styles.resumeButton, busy && styles.disabled]}
            onPress={() => void enter(() => useExploreStore.getState().continueRun())}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel="Continue last run"
          >
            <Text style={styles.resumeTitle}>CONTINUE LAST RUN</Text>
            <Text style={styles.resumeDetail}>
              {saveMeta.mapName ?? saveMeta.mapId} · HP {saveMeta.health} · GOLD {saveMeta.money}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
      {entering ? <GameEnterTransition /> : null}
    </View></MenuTransition>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: eventSurface.panel,
  },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 620,
    alignSelf: 'center',
    paddingHorizontal: 20,
  },
  headingBlock: {
    marginTop: 42,
    marginBottom: 24,
    gap: 8,
  },
  title: {
    color: eventSurface.ink,
    fontFamily: 'serif',
    fontSize: 34,
    fontWeight: '900',
  },
  subtitle: {
    maxWidth: 480,
    color: eventSurface.inkMuted,
    fontSize: 13,
    lineHeight: 20,
  },
  options: {
    gap: 10,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: eventSurface.hairline,
    backgroundColor: eventSurface.panelRaised,
  },
  optionActive: {
    borderColor: eventSurface.rune,
    backgroundColor: '#2a2118',
    shadowColor: eventSurface.rune,
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 2,
  },
  optionMark: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 99,
    backgroundColor: 'rgba(212,178,120,0.12)',
  },
  optionMarkActive: {
    backgroundColor: eventSurface.rune,
  },
  optionMarkText: {
    color: eventSurface.runeDim,
    fontFamily: 'serif',
    fontSize: 15,
    fontWeight: '800',
  },
  optionMarkTextActive: {
    color: eventSurface.panel,
  },
  optionCopy: {
    flex: 1,
    gap: 2,
  },
  optionTitle: {
    color: eventSurface.ink,
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  optionTitleActive: {
    letterSpacing: 1.2,
  },
  optionSubtitle: {
    color: eventSurface.inkMuted,
    fontSize: 12,
  },
  optionDetail: {
    color: eventSurface.inkFaint,
    fontSize: 10,
    marginTop: 2,
  },
  radio: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 99,
    borderWidth: 1,
    borderColor: eventSurface.runeDim,
  },
  radioActive: {
    borderColor: eventSurface.rune,
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 99,
    backgroundColor: eventSurface.rune,
  },
  startButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginTop: 24,
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: eventSurface.rune,
  },
  startButtonText: {
    color: eventSurface.panel,
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  startButtonIcon: {
    color: eventSurface.panel,
    fontSize: 20,
    lineHeight: 18,
  },
  resumeButton: {
    alignItems: 'center',
    marginTop: 16,
    paddingVertical: 12,
    gap: 4,
  },
  resumeTitle: {
    color: eventSurface.ink,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  resumeDetail: {
    color: eventSurface.inkMuted,
    fontSize: 11,
  },
  disabled: {
    opacity: 0.55,
  },
});
