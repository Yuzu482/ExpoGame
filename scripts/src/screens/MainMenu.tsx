import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentProps, useEffect, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CornerIconButton } from '../components/CornerIconButton';
import { GameEnterTransition } from '../components/GameEnterTransition';
import { MenuBackdrop } from '../components/MenuSurface';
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
}> = {
  en: {
    title: 'Outsiders',
    continue: 'Continue Journey',
    newRun: 'Enter The Outlands',
    saveHint: (map, health, money) => `${map} · HP ${health} · Gold ${money}`,
    language: 'Change language',
    close: 'Close',
    comingSoon: 'This section is not available yet.',
  },
  zh: {
    title: '外域行者',
    continue: '继续旅程',
    newRun: '开始新旅程',
    saveHint: (map, health, money) => `${map} · HP ${health} · 金币 ${money}`,
    language: '切换语言',
    close: '关闭',
    comingSoon: '此功能区尚未开放。',
  },
};

export function MainMenuScreen() {
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const isWide = winW >= BREAKPOINT_WIDE;
  const [locale, setLocale] = useState<Locale>('en');
  const [busy, setBusy] = useState(false);
  const [cornerItemId, setCornerItemId] = useState<string | null>(null);
  const [enteringGame, setEnteringGame] = useState(false);
  const saveMeta = useExploreStore((s) => s.saveMeta);
  const saveReady = useExploreStore((s) => s.saveReady);
  const selectedSaveId = useExploreStore((s) => s.selectedSaveId);
  const refreshSaveMeta = useExploreStore((s) => s.refreshSaveMeta);
  const hapticsEnabled = useSettingsStore((s) => s.hapticsEnabled);
  const hapticIntensity = useSettingsStore((s) => s.hapticIntensity);
  const hydrateSettings = useSettingsStore((s) => s.hydrate);
  const setHapticsEnabled = useSettingsStore((s) => s.setHapticsEnabled);
  const setHapticIntensity = useSettingsStore((s) => s.setHapticIntensity);

  useEffect(() => {
    void refreshSaveMeta();
    void hydrateSettings();
  }, [refreshSaveMeta, hydrateSettings]);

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

  return (
    <View style={styles.screen} onTouchStart={() => { void startMainMenuMusic(); }} onPointerDown={() => { void startMainMenuMusic(); }} onTouchStart={() => { void startMainMenuMusic(); }} onTouchStart={() => { void startMainMenuMusic(); }}>
      <MenuBackdrop />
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
        <View style={styles.titleCard}>
          <Text style={styles.title}>{copy.title}</Text>
        </View>
        <View style={styles.heroActions}>
          <Pressable
            style={({ pressed }) => [
              styles.heroAction,
              pressed && styles.heroActionPressed,
              busy && styles.disabled,
            ]}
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
            <Ionicons name="play" size={18} color="#191927" />
          </Pressable>
          <Pressable
            style={({ pressed }) => [
              styles.saveAction,
              pressed && styles.heroActionPressed,
              busy && styles.disabled,
            ]}
            onPress={() => navigate('saves')}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={locale === 'zh' ? '选择存档' : 'Select save'}
          >
            <Ionicons name="save-outline" size={18} color="#f8f9fd" />
          </Pressable>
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
        animationType="fade"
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
    backgroundColor: '#f8f9fd',
  },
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
    backgroundColor: 'rgba(255,255,255,0.82)',
    shadowColor: '#b9bfd2',
    shadowOpacity: 0.22,
    shadowRadius: 9,
    elevation: 2,
  },
  langText: {
    display: 'none',
    color: '#191927',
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
    backgroundColor: 'rgba(255,255,255,0.88)',
    shadowColor: '#b9bfd2',
    shadowOpacity: 0.28,
    shadowRadius: 16,
    elevation: 3,
  },
  title: {
    color: '#191927',
    fontSize: 42,
    fontWeight: '900',
    letterSpacing: -1.2,
    textAlign: 'center',
    fontFamily: 'serif',
  },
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
    backgroundColor: 'rgba(255,255,255,0.96)',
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
    backgroundColor: '#191927',
    shadowColor: '#9ea6c0',
    shadowOpacity: 0.3,
    shadowRadius: 11,
    elevation: 4,
  },
  saveHint: {
    color: 'rgba(25,25,39,0.58)',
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
  settingDisabled: {
    opacity: 0.45,
  },
});
