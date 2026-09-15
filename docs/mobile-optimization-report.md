# ExpoGame Mobile Optimization Report

> Historical report: this document records the SDK 54 review of 16 August 2026.
> Its test failures and device evidence are retained as historical facts, not
> current SDK 57 status. For current setup see `../readme.md`; for the recorded
> 14 September 2026 result (36 unit tests and all 15 combined checks passed), see
> `UNIT_TESTS.md`. Those automated results do not establish physical-device readiness.

Date: 2026-08-16  
Project: `E:\Projects\ExpoGame\ExpoGame`  
Target: Expo SDK 54 / React Native 0.81.5; landscape iOS and Android

## Executive summary

This optimization pass applied four bounded, non-gameplay changes. The work preserved map generation, battle rules, deck rules, movement callbacks, camera rendering algorithms, shader source, AA policy, animation algorithms, modal behavior, and navigation semantics.

Commits:

1. `4a04f15` — `fix: clean up first-person GL lifecycle`
2. `60168e1` — `fix: harden exploration accessibility controls`
3. `5b58f5d` — `fix: harden mobile control accessibility`
4. `f2af3ab` — `fix: improve battle control accessibility`
5. `f843c47` — `fix: close remaining GL and save accessibility gaps`

Each code packet was independently scoped, pre-reviewed by Geburah, implemented by Chesed, independently checked by Netzach, and committed separately. The final report is intentionally a separate commit.

## Changes delivered

### 1. First-person GL lifecycle safety

Files:

- `src/components/FirstPersonGlStage.tsx`
- `src/engine/fp/fpGlRuntime.ts`
- `src/engine/fp/themeTextures.ts`

Delivered:

- Added idempotent `destroyFpGlState` cleanup for the scene target, theme textures, column/map textures, buffer, and four programs.
- Invalidated asynchronous theme loads on context replacement and unmount.
- Destroyed stale texture results on the originating GL context instead of silently leaking them.
- Cleaned partially allocated theme textures when upload fails.
- Added construction-failure cleanup for buffers, textures, programs, and shader objects.
- Deleted linked shader objects after successful program linking.

Preserved:

- CPU DDA → packed column texture → GPU scene pipeline.
- Shader source and paint output.
- RAF scheduling, camera interpolation, AA mode selection, and gameplay behavior.

### 2. Exploration control accessibility

Files:

- `src/components/CornerIconButton.tsx`
- `src/screens/ExplorePlay.tsx`

Delivered:

- Added actionable labels, hints, roles, and dynamic disabled/busy/checked state where applicable.
- Added practical target sizing for compact map/zoom/back controls.
- Preserved movement callbacks, long-press expansion, gesture behavior, and navigation.

### 3. Panel control accessibility

Files:

- `src/components/TacticalMapOverlay.tsx`
- `src/screens/Saves.tsx`
- `src/components/InventoryPanel.tsx`
- `src/components/DeckBuilderPanel.tsx`

Delivered:

- Added semantics and visible 44dp targets for isolated zoom, close, delete, use, selection, filter, save, and panel controls.
- Corrected the save deletion announcement to explicitly say `Delete ... save`.
- Avoided broad hit slop on adjacent deck filters.
- Intentionally excluded card drag/add/remove ownership, save-slot selection cards, map backdrop handling, and modal/back behavior.

### 4. Battle control accessibility

File:

- `src/components/GridDuelPanel.tsx`

Delivered:

- Added labels, hints, roles, and busy/disabled/expanded state to quick rotate/cancel, pass-chain, battle-item, hand collapse/expand, and end-turn controls.
- Added visible minimum sizing to those isolated action controls.
- Preserved card gestures, scrolling, animation, callbacks, battle state, and rules.

## Verification gates

### Static checks

Passed:

- `npm run typecheck`
- `npm run typecheck:scripts`
- `npm run check:imports`
- `npm run test:field-staging`
- `npm run test:encounter-ui`
- `npm run test:reanimated-web`
- `git diff --check` for every packet
- Packet scope checks: only approved files were staged in each code commit

Blocked by an existing environment/tooling issue:

- `npm run test:map`
- `npm run test:grid` through the map suite

Failure is reproducible under Node `v24.9.0`: `tsx`/esbuild cannot transform the installed React Native Flow entry at `node_modules/react-native/index.js:27` (`import typeof ...`, error `Unexpected "typeof"`). The failure is outside the changed files and was also reproduced by `npm run test:all`; all other `test:all` steps passed.

The earlier baseline record reported map/grid checks passing before this environment failure; the current failure is not attributed to these optimization diffs. It should be resolved by the project’s supported Node/toolchain configuration before relying on map/grid automation.

### Independent review status

- Geburah pre-review: approved each implementation packet and the lifecycle/label repair.
- Netzach: static verification passed for all committed packets; the map suite was blocked by the external transform failure.
- Geburah post-review: static scope and behavior approved; constructor cleanup and misleading save label were repaired before the final repair commit.

## Mobile evidence and limitations

Existing Android emulator evidence (API 36, 1280×720) covered main menu, saves, difficulty, exploration load, GL rendering, gesture movement/turning, tactical map, and backpack panel without an application crash. That evidence predates the final packet commits and is not a substitute for regression testing.

Still required for mobile-release readiness:

- iOS physical-device or approved development-build validation, including notched landscape left/right.
- Android physical-device/development-build validation, including gesture navigation and three-button navigation.
- VoiceOver and TalkBack traversal, announcement quality, focus order, and touch-target checks.
- FP GL unmount/remount, delayed texture completion, background/resume, rotation, and forced context recreation on both platforms.
- Memory/thermal/frame-time comparison during cold theme load and sustained first-person rendering.
- Battle flow regression on device; prior evidence did not cover the complete battle chain.
- Re-run `test:map`/`test:grid` after the supported Node/esbuild/React Native test configuration is restored.

Deferred rather than changed:

- RAF camera update coalescing/quantization, because it can affect visual interpolation, GL pacing, and input timing without frame-time/device evidence.
- Procedural shader simplification, prop batching/caps, texture recompression, lazy theme loading, and orientation policy changes, because each needs visual/performance or platform evidence.
- Android back behavior changes and short-landscape structural redesign, because intended modal/navigation semantics and device measurements were not confirmed.

## Dirty-worktree boundary

The repository contained unrelated pre-existing deletions, modifications, and untracked configuration/test files. They were not staged or altered by this optimization pass. Code commits above contain only their approved packet files; this report commit contains only this report.

## Final assessment

The delivered changes are statically safe, bounded, and non-gameplay. They improve GL resource ownership and accessibility coverage, but the project is **not yet mobile-release verified** because iOS/Android device evidence and the map/grid automation environment remain outstanding.
