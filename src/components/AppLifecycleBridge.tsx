import { useEffect } from 'react';
import { AppState, Platform, Pressable, Text, View } from 'react-native';
import { Portal } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createVisibilityHandler } from '../platform/appLifecycle';
import { setAppActive, useAppLifecycleStore } from '../store/appLifecycleStore';
import { useExploreStore } from '../store/exploreStore';
import { setMusicActive } from '../audio/music';
import { setSfxActive } from '../audio/sfx';

export function AppLifecycleBridge() {
  const active = useAppLifecycleStore(s => s.active);
  const saveError = useAppLifecycleStore(s => s.saveError);
  const insets = useSafeAreaInsets();
  const save = async () => {
    try {
      await useExploreStore.getState().persistNow();
      useAppLifecycleStore.setState({ saveError: false });
    } catch {
      useAppLifecycleStore.setState({ saveError: true });
    }
  };
  useEffect(() => {
    const handler = createVisibilityHandler(AppState.currentState, active => {
      if (!setAppActive(active)) return;
      setMusicActive(active);
      setSfxActive(active);
      if (!active) void save();
    });
    const subscriptions = [AppState.addEventListener('change', handler.change)];
    if (Platform.OS === 'android') {
      subscriptions.push(AppState.addEventListener('blur', handler.blur), AppState.addEventListener('focus', handler.focus));
    }
    return () => subscriptions.forEach(subscription => subscription.remove());
  }, []);
  if (!active || !saveError) return null;
  return <Portal><View style={{ position: 'absolute', bottom: insets.bottom + 12, left: insets.left + 12, right: insets.right + 12, padding: 12, backgroundColor: '#3d241d', borderRadius: 8 }}>
    <Text accessibilityRole="alert" style={{ color: '#fff0dd' }}>Could not save. Your progress is still available until you close the game.</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Retry checkpoint save" onPress={() => void save()} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: '#fff0dd' }}>Retry</Text></Pressable>
  </View></Portal>;
}
