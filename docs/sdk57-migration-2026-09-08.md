# SDK 57 migration

## Scope and acceptance

User authorized preserving SDK 54 then migrating the current project to SDK 57. Preserve existing uncommitted gameplay/UI changes. Allowed changes: dependencies and lockfile, audio migration, compatibility fixes, tests, and version documentation. No commits, pushes, deployments or native signing changes.

SDK 54 snapshot: `E:\Projects\ExpoGame\backups\sdk54-20260908-prec57`. 426 files hash-verified; original test:all passed. Snapshot excludes node_modules, .expo, dist and .git; its README explains independent startup.

Local pre-review: proceed with incremental dependency migration through SDK 55 and 56, replace expo-av with expo-audio, align SDK 57 dependencies, run tests and platform bundling, then restart LAN server. Dependency and audio changes were verified together.

Required local evidence: reproducible dependency tree, Expo dependency check/Doctor, existing full test suite, iOS/Android/Web bundle exports and SDK 57 server manifest. Native device validation remains separate: GL rendering/context recovery, hand dragging, sound playback, battle settlement, rotation and background resume on both iOS and Android.

## Sources

- https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/
- https://expo.dev/changelog/sdk-55
- https://expo.dev/changelog/sdk-56
- https://expo.dev/changelog/sdk-57
- https://docs.expo.dev/versions/v57.0.0/sdk/audio/

## Changes

- Migrated through Expo 55.0.31 and 56.0.21 to 57.0.20, React Native 0.86.3, React 19.2.3, Reanimated 4.5.1 and Worklets 0.10.1. Each intermediate SDK passed application typechecking and dependency alignment before continuing.
- Replaced expo-av with expo-audio 57.0.4. Retained track selection, looping, volumes and fade durations. Shared audio-session setup, cancellation of pending starts, scene-specific cleanup and one-shot disposal prevent stale players and interrupted clips from leaking. Recording permission is disabled because this game only plays audio.
- Replaced 43 removed StyleSheet.absoluteFillObject references with the equivalent StyleSheet.absoluteFill. Compared all 36 existing component/screen TSX files with the SDK 54 snapshot before the subsequent CardEmblem fix: only this API replacement differed.
- CardEmblem now uses aria-hidden on Web and accessible=false on native; this fixes React's non-boolean DOM attribute warning without changing the seal artwork.
- TypeScript 6 requires explicit Node types for scripts. Added @types/node and types:[node] to the scripts config; excluded generated snack-out and dist from application typechecking. Existing generated Snack output remains a previous preview artifact; regenerate with npm run sync:snack before any future upload.
- Updated current SDK references in project guidance. Gameplay rules, resources, saves and the FP rendering pipeline were preserved.

## Verification

- SDK 54 baseline: npm run test:all passed before changes.
- SDK 57: npm ci passed from the final dependency lockfile; npm ls --depth=0 passed.
- Expo install --check passed. Expo Doctor: 21/21 passed after removing the temporary direct expo-modules-core declaration. No Doctor checks were suppressed.
- npm run test:all passed again after npm ci: application/scripts typechecks, imports, field staging, 84 map checks, 12 grid checks, 16 battle-loop checks, encounter UI, Reanimated guard and new audio lifecycle tests. The audio tests use a mocked native boundary and do not prove audible playback.
- iOS and Android Hermes bytecode plus Web JavaScript exported successfully. These are bundle exports, not signed IPA/APK builds.
- Browser smoke: menu -> difficulty -> old save -> GL exploration -> turn; debug fixed elite encounter -> deck confirmation -> battle -> hand expansion -> Iron Echo drag to cell 1 -> end turn. Turn 2 restored two placements, drew a card to five, and increased energy to two. Screenshot: E:\Projects\ExpoGame\artifacts\sdk57-battle-web.png. Fresh-page card inspection found 16 decorative SVGs with aria-hidden and zero invalid accessible attributes; no new console errors were captured after the fix.
- LAN server: iOS and Android manifests returned HTTP 200, sdkVersion 57.0.0, hostUri 192.168.50.51:8081. Metro launched in Expo Go/LAN mode. This proves host-side responses, not connectivity from the user's phone.
- git diff --check passed. Snapshot comparison found no removed original files or unrelated gameplay changes.

Logs are under E:\Projects\ExpoGame\artifacts: sdk57-ci.log, sdk57-tests-final.log, sdk57-check-final.log, sdk57-export-final.log, sdk57-server-check.json and sdk57-audit.json.

## Remaining boundaries

Native iOS/Android device playback, GL context restoration, touch behavior, rotation, background resume, performance and signed native builds are unverified. SDK 57 requires iOS 16.4 or later and an SDK 57 compatible Expo Go (or rebuilt development client).

npm audit reports 13 moderate findings in the Expo/tooling dependency chain, with zero high/critical findings. No forced dependency overrides or audit fix --force were applied. Existing Web deprecation warnings (shadow/pointerEvents) and the grid module require cycle remain outside this migration; the pre-existing garbled old-save label is also unchanged.

Source migration and local checks completed; native device acceptance remains pending.
