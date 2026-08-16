import React from 'react';
import { ExplorePlay } from './screens/ExplorePlay';
import { DifficultyScreen } from './screens/Difficulty';
import { MainMenuScreen } from './screens/MainMenu';
import { SavesScreen } from './screens/Saves';
import { SplashScreen } from './screens/Splash';
import { useRoute } from './nav/route';

/** Snack host for the existing route store. */
export default function SnackApp() {
  const route = useRoute();
  switch (route) {
    case 'splash':
      return <SplashScreen />;
    case 'mainmenu':
      return <MainMenuScreen />;
    case 'difficulty':
      return <DifficultyScreen />;
    case 'saves':
      return <SavesScreen />;
    case 'game':
      return <ExplorePlay />;
    default:
      return <MainMenuScreen />;
  }
}
