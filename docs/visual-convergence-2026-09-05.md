# Stone ruins visual convergence / 石墟视觉收敛

2026-09-05

## Delivered / 本轮完成

- Keep the existing 2.5D CPU-ray/GPU-shading pipeline and gameplay.
- Stone theme: saturation 0.16, contrast 0.68, wall variation 0.22, wall UV scale 1.25. The source Rock057 texture contains green lichen; theme controls restrain that colour without replacing the asset.
- Cooler sky horizon and fog; neutral final grade; darker floor and stronger wall-base/side shading to separate surfaces.
- Reduce prop muting from 0.28 to 0.12 so existing interest-point accents retain more colour.
- New optional wall controls default to 1 for other themes. Floor and side/base shading changes are shared by all themes; only the default stone theme was visually checked.
- No new texture, render pass, FBO, per-frame allocation, ray budget change, or AA default change. Two scalar uniforms and simple colour arithmetic were added; device performance was not measured.

## Evidence / 验证

- Initial implementation: `npm run test:all` passed (including 84 map and 12 Grid Duel checks).
- Final contrast adjustment: `npm run typecheck`, `npm run test:map`, and `git diff --check` passed.
- Local Expo Web: inspected the same debug-map spawn before/after; final walls appear neutral grey with less colour/contrast noise and a darker floor.
- Verified formal game route through Settings > Open fixed developer inspection map, turn and successful forward movement (SP 15 to 14), and debug AA off/FXAA rendering.
- Reload created a fresh GL view with the changed shaders and loaded textures successfully.
- Final default-AA screenshot: `E:/Projects/ExpoGame/artifacts/visual-convergence-2026-09-05/stone-ruins-after.png`.

## Limits / 未验证与已知限制

- No Android device was attached (`adb devices -l` empty); no iOS runtime validation. Frame rate, thermal behaviour, memory, rotation, background recovery, context-loss recovery, and texture-failure fallback are unverified on device.
- 844 x 390 Web viewport retained the scrollable desktop layout, with the scene extending below the viewport. This is not evidence of native safe-area or mobile-layout correctness. Temporary viewport override was reset.
- Browser logs include React 19 element.ref compatibility diagnostics, existing style/audio deprecation warnings and a battle-module require cycle. This was not a zero-console-error acceptance.
- Low-column silhouette steps and repeating wall geometry remain. No new scene geometry, dynamic light, or shadow system was added.
- Existing unrelated working-tree edits/deletions were preserved. Nothing was committed, pushed, or deployed.
