# Snack compatibility

## Architecture

The local workflow keeps `package.json`'s `expo-router/entry` and the full
`app/` route tree. Both the Router layout and the root `App.tsx` use the shared
providers in `src/AppRoot.tsx`. The Snack entry renders `src/SnackApp.tsx`,
which reuses `src/screens/ExplorePlay.tsx`, the existing store, game engine,
components, assets, and input handling.

Imports in application code are relative so Snack does not need the project's
custom TypeScript alias configuration.

## How to run locally

```bash
npm install
npx expo start
```

The normal local routes remain available, including the main menu and game
routes. Use `npm run typecheck` and the existing map/grid checks for validation.

## How to upload to Snack

Upload/import the root `App.tsx`, `src/`, `assets/`, `package.json`, and the
Expo configuration needed by Snack. Snack should use `App.tsx` as its entry;
the `app/` Router routes are retained for local Expo development and are not
required as Snack navigation.

## Unsupported or degraded features

| Feature | Local Expo | Snack |
| --- | --- | --- |
| Expo Router navigation | Supported | Not used; Snack starts the shared exploration demo directly |
| `expo-gl` first-person renderer | Supported where Expo Go/device WebGL is available | Device/runtime support dependent; the existing GL error surface remains |
| Audio (`expo-av`) | Supported when the platform permits playback | Optional; failures are swallowed and gameplay continues |
| Haptics | Supported on compatible native devices | Disabled on web and unavailable runtimes |
| Local save persistence | Uses AsyncStorage | Supported where the imported dependency is available; Snack storage is not a release-grade save backend |
| Native-only behavior | Kept behind existing platform checks | Web/native fallbacks are used where present |

Snack compatibility does not imply identical performance or device behavior,
especially for WebGL, audio, gestures, and large asset bundles.
