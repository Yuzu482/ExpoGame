import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

import { useSettingsStore, type HapticIntensity } from '../store/settingsStore';

export async function triggerHaptic(kind: 'light' | 'medium' | 'heavy' = 'light') {
  if (Platform.OS === 'web') return;
  const settings = useSettingsStore.getState();
  if (!settings.hapticsEnabled) return;

  const strength: Record<HapticIntensity, Haptics.ImpactFeedbackStyle> = {
    light: Haptics.ImpactFeedbackStyle.Light,
    medium: Haptics.ImpactFeedbackStyle.Medium,
    heavy: Haptics.ImpactFeedbackStyle.Heavy,
  };
  const level = { light: 1, medium: 2, heavy: 3 } as const;
  const effective = Math.min(level[kind], level[settings.hapticIntensity]);
  const style = strength[(['light', 'medium', 'heavy'] as const)[effective - 1]];

  try {
    await Haptics.impactAsync(style);
  } catch {
    // Unsupported devices should keep working without feedback.
  }
}
