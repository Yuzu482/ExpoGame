import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentProps, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';

import { CornerIconButton } from '../components/CornerIconButton';
import { GameEnterTransition } from '../components/GameEnterTransition';
import { startMainMenuMusic, stopMainMenuMusic } from '../audio/music';
import { fadeOutMainMenuMusic } from '../audio/music';
import { playSfx } from '../audio/sfx';
import { BREAKPOINT_WIDE } from '../platform/useExploreLayout';
import { useExploreStore } from '../store/exploreStore';
import { useSettingsStore, type HapticIntensity } from '../store/settingsStore';
import { colors } from '../theme/colors';
import { navigate } from '../nav/route';

type IconName = ComponentProps<typeof Ionicons>['name'];
type Locale = 'en' | 'zh';

const CORNER_ITEMS: {
  id: string;
  icon: IconName;
  labels: Record<Locale, string>;
}[] = [
  {
    id: 'settings',
    icon: 'settings-outline',
    labels: { en: 'Settings', zh: '设置' },
  },
  {
    id: 'credits',
    icon: 'people-outline',
    labels: { en: 'Credits', zh: '制作人员' },
  },
];

const LOCALE_LABEL: Record<Locale, string> = {
  en: 'EN',
  zh: '中文',
};

const COPY: Record<Locale, {
  title: string;
  continue: string;
  newRun: string;
  saveHint: (map: string, health: number, money: number) => string;
  language: string;
  close: string;
  comingSoon: string;
  devMapTitle: string;
  devMapHint: string;
  devMapButton: string;
  devMapAccessibility: string;
}> = {
  en: {
    title: 'Outsiders',
    continue: 'Continue Journey',
    newRun: 'Enter The Outlands',
    saveHint: (map, health, money) => `${map} · HP ${health} · Gold ${money}`,
    language: 'Change language',
    close: 'Close',
    comingSoon: 'This section is not available yet.',
    devMapTitle: 'Developer inspection map',
    devMapHint: 'Disposable fixed map with every traversal and event node. Normal saves are not changed.',
    devMapButton: 'OPEN FIXED MAP',
    devMapAccessibility: 'Open fixed developer inspection map',
  },
  zh: {
    title: '外域行者',
    continue: '继续旅程',
    newRun: '开始新旅程',
    saveHint: (map, health, money) => `${map} · HP ${health} · 金币 ${money}`,
    language: '切换语言',
    close: '关闭',
    comingSoon: '此功能区尚未开放。',
    devMapTitle: '开发验收地图',
    devMapHint: '一次性固定小地图，包含所有移动与事件节点，不会修改正常存档。',
    devMapButton: '打开固定地图',
    devMapAccessibility: '打开固定开发验收地图',
  },
};

function pressScale(value: Animated.Value, toValue: number, reduceMotion: boolean) {
  value.stopAnimation();
  if (reduceMotion) {
    value.setValue(1);
    return;
  }
  Animated.spring(value, {
    toValue,
    speed: 28,
    bounciness: 4,
    useNativeDriver: true,
  }).start();
}

function MainMenuBackdrop() {
  return (
    <View style={styles.backdrop} pointerEvents="none">
      <LinearGradient
        colors={['#080d15', '#111a24', '#171a1e']}
        locations={[0, 0.58, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.cyanGlow} />
      <View style={styles.warmRune} />
      <View style={styles.ruinBand} />
      <View style={styles.ruinBandLower} />
      <View style={styles.stoneGrid} />
    </View>
  );
}

export function MainMenuScreen() {
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const isWide = winW >= BREAKPOINT_WIDE;
  const [locale, setLocale] = useState<Locale>('en');
  const [busy, setBusy] = useState(false);
  const [cornerItemId, setCornerItemId] = useState<string | null>(null);
  const [enteringGame, setEnteringGame] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const contentProgress = useRef(new Animated.Value(0)).current;
  const playScale = useRef(new Animated.Value(1)).current;
  const saveScale = useRef(new Animated.Value(1)).current;
  const saveMeta = useExploreStore((s) => s.saveMeta);
  const saveReady = useExploreStore((s) => s.saveReady);
  const selectedSaveId = useExploreStore((s) => s.selectedSaveId);
  const refreshSaveMeta = useExploreStore((s) => s.refreshSaveMeta);
  const hapticsEnabled = useSettingsStore((s) => s.hapticsEnabled);
  const hapticIntensity = useSettingsStore((s) => s.hapticIntensity);
  const hydrateSettings = useSettingsStore((s) => s.hydrate);
  const setHapticsEnabled = useSettingsStore((s) => s.setHapticsEnabled);
  const setHapticIntensity = useSettingsStore((s) => s.setHapticIntensity);
  const startDevMap = useExploreStore((s) => s.startDevMap);

  useEffect(() => {
    void refreshSaveMeta();
    void hydrateSettings();
  }, [refreshSaveMeta, hydrateSettings]);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    contentProgress.stopAnimation();
    contentProgress.setValue(reduceMotion ? 1 : 0);
    if (!reduceMotion) {
      Animated.timing(contentProgress, {
        toValue: 1,
        duration: 480,
        delay: 80,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }
  }, [contentProgress, reduceMotion]);

  useEffect(() => {
    void startMainMenuMusic();
    return () => {
      void stopMainMenuMusic();
    };
  }, []);

  const cycleLocale = () => {
    setLocale((prev) => (prev === 'en' ? 'zh' : 'en'));
  };

  const copy = COPY[locale];
  const selectedCornerItem = CORNER_ITEMS.find((item) => item.id === cornerItemId);

  const enterGame = async (load: () => Promise<boolean>) => {
    if (busy) return;
    setBusy(true);
    setEnteringGame(true);
    try {
      await Promise.all([
        fadeOutMainMenuMusic(550),
        playSfx('encounter', 0.68),
      ]);
      await new Promise((resolve) => setTimeout(resolve, 140));
      const ok = await load();
      if (ok) {
        navigate('game');
      } else {
        setEnteringGame(false);
        await startMainMenuMusic();
      }
    } finally {
      setBusy(false);
    }
  };

  const onContinue = async () => {
    await enterGame(() => useExploreStore.getState().continueRun());
  };

  const onOpenDevMap = async () => {
    setCornerItemId(null);
    await enterGame(async () => startDevMap());
  };

  return (
    <View style={styles.screen}>
      <MainMenuBackdrop />
      <View
        style={[
          styles.container,
          {
            paddingTop: insets.top + 16,
            paddingBottom: insets.bottom + 16,
            maxWidth: isWide ? 720 : undefined,
          },
        ]}
      >
      <View style={styles.topBar}>
        <View style={styles.topBarSpacer} />
        <Pressable
          style={({ pressed }) => [
            styles.langButton,
            pressed && styles.pressed,
          ]}
          onPress={cycleLocale}
          accessibilityRole="button"
          accessibilityLabel={copy.language}
        >
          <Ionicons name="language-outline" size={18} color="#191927" />
          <Text style={styles.langText}>{LOCALE_LABEL[locale]}</Text>
        </Pressable>
      </View>

      <View
        style={[
          styles.center,
        ]}
      >
        <Animated.View
          style={[
            styles.titleCard,
            {
              opacity: contentProgress,
              transform: [{ translateY: contentProgress.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }],
            },
          ]}
        >
          <Text style={styles.title}>{copy.title}</Text>
          <Text style={styles.subtitle}>RUINS BEYOND THE VEIL</Text>
        </Animated.View>
        <View style={styles.heroActions}>
          <Animated.View style={{ transform: [{ scale: playScale }] }}>
          <Pressable
            style={[styles.heroAction, busy && styles.disabled]}
            onPressIn={() => pressScale(playScale, 0.93, reduceMotion)}
            onPressOut={() => pressScale(playScale, 1, reduceMotion)}
            onPress={() => {
              if (selectedSaveId) {
                void onContinue();
              } else {
                navigate('difficulty');
              }
            }}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={selectedSaveId ? copy.continue : copy.newRun}
          >
            <Ionicons name="play" size={18} color={colors.ink} />
          </Pressable>
          </Animated.View>
          <Animated.View style={{ transform: [{ scale: saveScale }] }}>
          <Pressable
            style={[styles.saveAction, busy && styles.disabled]}
            onPressIn={() => pressScale(saveScale, 0.93, reduceMotion)}
            onPressOut={() => pressScale(saveScale, 1, reduceMotion)}
            onPress={() => navigate('saves')}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={locale === 'zh' ? '选择存档' : 'Select save'}
          >
            <Ionicons name="save-outline" size={18} color={colors.ink} />
          </Pressable>
          </Animated.View>
        </View>
        {saveReady && saveMeta ? (
          <Text style={styles.saveHint}>
            {copy.saveHint(
              saveMeta.mapName ?? saveMeta.mapId,
              saveMeta.health,
              saveMeta.money,
            )}
          </Text>
        ) : null}
      </View>

      <View style={styles.bottomLeft}>
        {CORNER_ITEMS.map((item) => (
          <CornerIconButton
            key={item.id}
            label={item.labels[locale]}
            icon={item.icon}
            onActivate={() => setCornerItemId(item.id)}
            circle
          />
        ))}
      </View>

      <Modal
        visible={selectedCornerItem !== undefined}
        transparent
        animationType={reduceMotion ? 'none' : 'fade'}
        supportedOrientations={['landscape-left', 'landscape-right']}
        onRequestClose={() => setCornerItemId(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {selectedCornerItem?.labels[locale]}
            </Text>
            {selectedCornerItem?.id === 'settings' ? (
              <>
                <View style={styles.settingRow}>
                  <View style={styles.settingCopy}>
                    <Text style={styles.settingLabel}>Vibration</Text>
                    <Text style={styles.settingHint}>
                      Feedback for combat and interface actions
                    </Text>
                  </View>
                  <Switch
                    value={hapticsEnabled}
                    onValueChange={setHapticsEnabled}
                    trackColor={{ false: '#3A3A3A', true: colors.accent }}
                    thumbColor={colors.ink}
                  />
                </View>
                <Text style={styles.settingSection}>Vibration strength</Text>
                <View style={styles.intensityRow}>
                  {(['light', 'medium', 'heavy'] as HapticIntensity[]).map(
                    (intensity) => (
                      <Pressable
                        key={intensity}
                        style={[
                          styles.intensityButton,
                          hapticIntensity === intensity && styles.intensityActive,
                          !hapticsEnabled && styles.settingDisabled,
                        ]}
                        disabled={!hapticsEnabled}
                        onPress={() => setHapticIntensity(intensity)}
                      >
                        <Text
                          style={[
                            styles.intensityText,
                            hapticIntensity === intensity && styles.intensityTextActive,
                          ]}
                        >
                          {intensity[0].toUpperCase() + intensity.slice(1)}
                        </Text>
                      </Pressable>
                    ),
                  )}
                </View>
                <View style={styles.devBlock}>
                  <Text style={styles.settingSection}>{copy.devMapTitle}</Text>
                  <Text style={styles.settingHint}>{copy.devMapHint}</Text>
                  <Pressable
                    style={({ pressed }) => [styles.devMapButton, pressed && styles.pressed, busy && styles.disabled]}
                    onPress={() => void onOpenDevMap()}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityLabel={copy.devMapAccessibility}
                  >
                    <Ionicons name="map-outline" size={16} color={colors.bg} />
                    <Text style={styles.devMapButtonText}>{copy.devMapButton}</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <Text style={styles.modalBody}>{copy.comingSoon}</Text>
            )}
            <Pressable
              style={({ pressed }) => [
                styles.modalButton,
                pressed && styles.pressed,
              ]}
              onPress={() => setCornerItemId(null)}
            >
              <Text style={styles.modalButtonText}>{copy.close}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      {enteringGame ? <GameEnterTransition /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  backdrop: { ...StyleSheet.absoluteFillObject, overflow: 'hidden', backgroundColor: colors.bg },
  cyanGlow: { position: 'absolute', width: 280, height: 280, borderRadius: 999, top: -110, right: -70, backgroundColor: 'rgba(78, 170, 184, 0.12)' },
  warmRune: { position: 'absolute', width: 190, height: 190, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(190, 126, 71, 0.2)', bottom: -92, left: -55 },
  ruinBand: { position: 'absolute', height: 1, left: 22, right: 22, top: '25%', backgroundColor: 'rgba(126, 151, 157, 0.18)' },
  ruinBandLower: { position: 'absolute', height: 1, left: 12, right: 12, bottom: '18%', backgroundColor: 'rgba(167, 112, 66, 0.14)' },
  stoneGrid: { ...StyleSheet.absoluteFillObject, opacity: 0.12, borderWidth: 1, borderColor: '#78909a', margin: 10 },
  container: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
    backgroundColor: 'transparent',
    paddingHorizontal: 20,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  topBarSpacer: {
    flex: 1,
  },
  langButton: {
    width: 38,
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 99,
    backgroundColor: 'rgba(31, 46, 54, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(117, 196, 205, 0.25)',
    shadowColor: '#b9bfd2',
    shadowOpacity: 0.22,
    shadowRadius: 9,
    elevation: 2,
  },
  langText: {
    display: 'none',
    color: colors.ink,
    fontSize: 11,
    fontWeight: '600',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  titleCard: {
    minWidth: 300,
    paddingHorizontal: 28,
    paddingVertical: 18,
    borderRadius: 12,
    backgroundColor: 'rgba(21, 31, 38, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(120, 183, 189, 0.32)',
    shadowColor: '#b9bfd2',
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 3,
  },
  title: {
    color: colors.ink,
    fontSize: 42,
    fontWeight: '900',
    letterSpacing: -1.2,
    textAlign: 'center',
    fontFamily: 'serif',
  },
  subtitle: { color: 'rgba(144, 205, 207, 0.72)', fontSize: 9, fontWeight: '700', letterSpacing: 2.4, textAlign: 'center', marginTop: 6 },
  heroActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  heroAction: {
    width: 48,
    height: 48,
    padding: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 99,
    backgroundColor: 'rgba(49, 73, 79, 0.96)',
    borderWidth: 1,
    borderColor: 'rgba(25,25,39,0.08)',
    overflow: 'hidden',
    shadowColor: '#9ea6c0',
    shadowOpacity: 0.3,
    shadowRadius: 11,
    elevation: 4,
  },
  heroActionPressed: {
    transform: [{ scale: 0.92 }],
  },
  saveAction: {
    width: 48,
    height: 48,
    padding: 0,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 99,
    backgroundColor: '#A26A3D',
    borderWidth: 1,
    borderColor: 'rgba(238, 177, 110, 0.55)',
    shadowColor: '#9ea6c0',
    shadowOpacity: 0.3,
    shadowRadius: 11,
    elevation: 4,
  },
  saveHint: {
    color: 'rgba(203, 220, 218, 0.7)',
    fontSize: 12,
    marginTop: -8,
  },
  disabled: {
    opacity: 0.55,
  },
  bottomLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 4,
  },
  pressed: {
    opacity: 0.85,
  },
  modalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(0,0,0,0.72)',
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    padding: 24,
    gap: 14,
    borderRadius: 14,
    backgroundColor: '#1C1C1C',
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.18)',
  },
  modalTitle: {
    color: colors.ink,
    fontSize: 20,
    fontWeight: '700',
  },
  modalBody: {
    color: colors.inkMuted,
    fontSize: 14,
    lineHeight: 22,
  },
  modalButton: {
    alignSelf: 'flex-end',
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: colors.accent,
  },
  modalButtonText: {
    color: colors.bg,
    fontWeight: '700',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
  },
  settingCopy: {
    flex: 1,
    gap: 4,
  },
  settingLabel: {
    color: colors.ink,
    fontSize: 16,
    fontWeight: '700',
  },
  settingHint: {
    color: colors.inkMuted,
    fontSize: 12,
    lineHeight: 18,
  },
  settingSection: {
    color: colors.ink,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 4,
  },
  intensityRow: {
    flexDirection: 'row',
    gap: 8,
  },
  intensityButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(245,245,245,0.2)',
  },
  intensityActive: {
    borderColor: colors.accent,
    backgroundColor: 'rgba(198,224,228,0.12)',
  },
  intensityText: {
    color: colors.inkMuted,
    fontSize: 13,
    fontWeight: '600',
  },
  intensityTextActive: {
    color: colors.ink,
  },
  devBlock: {
    gap: 8,
    marginTop: 8,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(245,245,245,0.12)',
  },
  devMapButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
    paddingVertical: 11,
    borderRadius: 8,
    backgroundColor: colors.accent,
  },
  devMapButtonText: {
    color: colors.bg,
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
  },
  settingDisabled: {
    opacity: 0.45,
  },
});
