import { router, Stack, type Href } from 'expo-router';

import { AppProviders } from '../src/AppRoot';
import { setNavAdapter, type RouteName } from '../src/nav/route';

/** Route name → expo-router href. Keep in sync with the files in `app/`. */
const HREF: Record<RouteName, Href> = {
  splash: '/' as Href,
  mainmenu: '/mainmenu' as Href,
  difficulty: '/difficulty' as Href,
  saves: '/saves' as Href,
  game: '/game' as Href,
};

/**
 * Local dev runs on expo-router, so point the portable nav layer at it.
 * Installed at module scope: screens may navigate before the first effect.
 * Expo Snack never loads this file, so no adapter is installed there and the
 * nav layer falls back to its own stack (see `src/nav/route.ts`).
 */
setNavAdapter({
  push: (name) => router.push(HREF[name]),
  replace: (name) => router.replace(HREF[name]),
  back: () => {
    if (router.canGoBack()) router.back();
    else router.replace(HREF.mainmenu);
  },
});

export default function RootLayout() {
  return (
    <AppProviders>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#111111' },
        }}
      >
        {/* Gameplay owns horizontal swipes; native dismiss gestures can steal them. */}
        <Stack.Screen
          name="game"
          options={{ gestureEnabled: false, fullScreenGestureEnabled: false }}
        />
        <Stack.Screen
          name="debug-map"
          options={{ gestureEnabled: false, fullScreenGestureEnabled: false }}
        />
      </Stack>
    </AppProviders>
  );
}
