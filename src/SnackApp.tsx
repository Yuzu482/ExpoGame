/**
 * Snack host.
 *
 * Renders the same screens as the local expo-router build, driven by the
 * lightweight stack in `src/nav/route.ts` instead of file-based routing.
 * Android hardware back is wired to the same `back()` used by in-app buttons.
 */

import { useEffect } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';

import { back, useRoute, type RouteName } from './nav/route';
import { DifficultyScreen } from './screens/Difficulty';
import { ExplorePlay } from './screens/ExplorePlay';
import { MainMenuScreen } from './screens/MainMenu';
import { SavesScreen } from './screens/Saves';
import { SplashScreen } from './screens/Splash';

export default function SnackApp() {
  const route = useRoute();

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, []);

  return <View style={styles.root}>{renderRoute(route)}</View>;
}

function renderRoute(route: RouteName) {
  switch (route) {
    case 'mainmenu':
      return <MainMenuScreen />;
    case 'difficulty':
      return <DifficultyScreen />;
    case 'saves':
      return <SavesScreen />;
    case 'game':
      return <ExplorePlay />;
    case 'splash':
    default:
      return <SplashScreen />;
  }
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#111111',
  },
});
