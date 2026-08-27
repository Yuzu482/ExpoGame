import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

export type HapticIntensity = 'light' | 'medium' | 'heavy';

type SettingsStore = {
  hapticsEnabled: boolean;
  hapticIntensity: HapticIntensity;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setHapticsEnabled: (enabled: boolean) => void;
  setHapticIntensity: (intensity: HapticIntensity) => void;
};

const SETTINGS_KEY = 'expogame.settings.v1';

function persist(settings: Pick<SettingsStore, 'hapticsEnabled' | 'hapticIntensity'>) {
  void AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)).catch(() => undefined);
}

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  hapticsEnabled: true,
  hapticIntensity: 'medium',
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const raw = await AsyncStorage.getItem(SETTINGS_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as Partial<SettingsStore>;
        set({
          hapticsEnabled: saved.hapticsEnabled !== false,
          hapticIntensity:
            saved.hapticIntensity === 'light' ||
            saved.hapticIntensity === 'heavy'
              ? saved.hapticIntensity
              : 'medium',
        });
      }
    } catch {
      // Keep defaults when storage is unavailable or corrupt.
    } finally {
      set({ hydrated: true });
    }
  },

  setHapticsEnabled: (enabled) => {
    set({ hapticsEnabled: enabled });
    persist({
      hapticsEnabled: enabled,
      hapticIntensity: get().hapticIntensity,
    });
  },

  setHapticIntensity: (intensity) => {
    set({ hapticIntensity: intensity });
    persist({
      hapticsEnabled: get().hapticsEnabled,
      hapticIntensity: intensity,
    });
  },
}));
