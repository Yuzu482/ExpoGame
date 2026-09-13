import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

export type GuideTopic = 'explore' | 'battle';
const KEY = 'expogame.quick-guide.v1';
// Keep tutorial progress separate from the current run save.
let hydration: Promise<void> | undefined;
let writes = Promise.resolve();
export const useGuideStore = create<{
  ready: boolean;
  seen: Record<GuideTopic, boolean>;
  hydrate: () => Promise<void>;
  dismiss: (topic: GuideTopic) => void;
}>((set, get) => ({
  ready: false,
  seen: { explore: false, battle: false },
  hydrate: () => {
    if (get().ready) return Promise.resolve();
    return hydration ??= (async () => {
      try {
        const saved = JSON.parse(await AsyncStorage.getItem(KEY) ?? '{}');
        set({ seen: { explore: saved?.explore === true, battle: saved?.battle === true } });
      } catch { /* Unavailable or corrupt storage keeps the guide accessible. */ }
      finally { set({ ready: true }); }
    })();
  },
  dismiss: topic => {
    const seen = { ...get().seen, [topic]: true };
    set({ seen });
    writes = writes.then(() => AsyncStorage.setItem(KEY, JSON.stringify(seen))).catch(() => undefined);
  },
}));
