import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GameEnterTransition } from '../src/components/GameEnterTransition';
import { MenuBackdrop, MenuHeader, goToMainMenu } from '../src/components/MenuSurface';
import { fadeOutMainMenuMusic } from '../src/audio/music';
import { playSfx } from '../src/audio/sfx';
import {
  useExploreStore,
  type Difficulty,
} from '../src/store/exploreStore';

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

export default function DifficultyScreen() {
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<Difficulty>('delver');
  const [busy, setBusy] = useState(false);
  const [entering, setEntering] = useState(false);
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
        router.replace('/game' as Href);
      } else {
        setEntering(false);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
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
        <MenuHeader kicker="NEW EXPEDITION" onBack={goToMainMenu} />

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
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#f8f9fd',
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
    color: '#191927',
    fontFamily: 'serif',
    fontSize: 34,
    fontWeight: '900',
  },
  subtitle: {
    maxWidth: 480,
    color: 'rgba(25,25,39,0.62)',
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
    borderColor: 'rgba(25,25,39,0.12)',
    backgroundColor: 'rgba(255,255,255,0.72)',
  },
  optionActive: {
    borderColor: '#191927',
    backgroundColor: 'rgba(255,255,255,0.96)',
    shadowColor: '#9ea6c0',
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
    backgroundColor: 'rgba(25,25,39,0.08)',
  },
  optionMarkActive: {
    backgroundColor: '#191927',
  },
  optionMarkText: {
    color: 'rgba(25,25,39,0.62)',
    fontFamily: 'serif',
    fontSize: 15,
    fontWeight: '800',
  },
  optionMarkTextActive: {
    color: '#f8f9fd',
  },
  optionCopy: {
    flex: 1,
    gap: 2,
  },
  optionTitle: {
    color: '#191927',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  optionTitleActive: {
    letterSpacing: 1.2,
  },
  optionSubtitle: {
    color: 'rgba(25,25,39,0.68)',
    fontSize: 12,
  },
  optionDetail: {
    color: 'rgba(25,25,39,0.46)',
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
    borderColor: 'rgba(25,25,39,0.26)',
  },
  radioActive: {
    borderColor: '#191927',
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 99,
    backgroundColor: '#191927',
  },
  startButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginTop: 24,
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: '#191927',
  },
  startButtonText: {
    color: '#f8f9fd',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  startButtonIcon: {
    color: '#f8f9fd',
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
    color: '#191927',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  resumeDetail: {
    color: 'rgba(25,25,39,0.52)',
    fontSize: 11,
  },
  disabled: {
    opacity: 0.55,
  },
});
