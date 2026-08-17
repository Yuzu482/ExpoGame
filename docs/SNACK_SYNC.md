# Snack Sync Checklist

This repository is the source of truth. Run `npm run sync:snack` once to create
the complete, uploadable `snack-out/` staging tree, then import that directory
as one Snack project. Do not move files manually in the Snack editor.

The staging tree contains `App.js`, Snack-specific `app.json` and
`package.json`, plus `scripts/src/` and merged `scripts/assets/`. The sync
command rewrites source specifiers and app asset paths using resolved paths.
`snackrepo` has been replaced by `snack-out/`; do not maintain a second manual
copy.

## Files Involved

| Repository file | Kind | Snack path / action |
|---|---|---|
| `App.js` | RUNTIME | Snack root `App.js`; it imports `scripts/src/AppRoot` and `scripts/src/SnackApp`. |
| `scripts/sync-snack.ts` | BUILD-ONLY | Run locally with `npm run sync:snack`; do not upload it as runtime code. |
| `scripts/gen-stone-ruins-props.ts` | BUILD-ONLY | Do not sync or run in Snack. |
| `src/engine/fp/sceneShaders.ts` | RUNTIME | `scripts/src/engine/fp/sceneShaders.ts`; no import change. |
| `src/engine/fp/collectMapProps.ts` | RUNTIME | `scripts/src/engine/fp/collectMapProps.ts`; no import change. |
| `src/engine/fp/propShaders.ts` | RUNTIME | `scripts/src/engine/fp/propShaders.ts`; no import change. |
| `src/engine/fp/fpGlRuntime.ts` | RUNTIME | `scripts/src/engine/fp/fpGlRuntime.ts`; no import change. |
| `src/game/art/themes/stoneRuins.ts` | RUNTIME | `scripts/src/game/art/themes/stoneRuins.ts`; change `../../../assets/...` imports to `../../../../assets/...`. |
| `src/assets/textures/Rock057.png` | ASSET | Upload as `scripts/assets/textures/Rock057.png`. |
| `src/assets/textures/Moss002.png` | ASSET | Upload as `scripts/assets/textures/Moss002.png`. |
| `src/assets/textures/Bricks075B.png` | ASSET | Upload as `scripts/assets/textures/Bricks075B.png`. |
| `src/assets/textures/Asphalt027C.png` | ASSET | Upload as `scripts/assets/textures/Asphalt027C.png`. |
| `src/assets/themes/stone-ruins/props_atlas.png` | ASSET | Upload as `scripts/assets/themes/stone-ruins/props_atlas.png`. |
| `assets/THIRD_PARTY.md` | BUILD-ONLY | Repository credit record; Snack runtime does not need it. |
| `docs/SNACK_SYNC.md` | BUILD-ONLY | Repository checklist; do not copy into Snack. |

## Critical Atlas Warning

The Snack-side `stoneRuins.ts` currently uses `const ATLAS = WALL_STONE` as a
missing-asset fallback. Remove that fallback during synchronization. Upload
the real `props_atlas.png` and keep `nodesAtlas` pointed at the real node atlas
and `propsAtlas` pointed at the real prop atlas. Otherwise the prop sampler
reads an opaque wall texture, `c.a < 0.08` never discards, and every node prop
renders as an opaque rock rectangle.

## Snack Web Limitation

Snack-side `themeTextures.ts` currently returns `null` for web, disabling theme
textures and using the procedural fallback. The four wall/floor textures in
this task therefore do not appear in Snack web preview; they apply only to
native Expo Go. This is a known Snack runtime issue and is outside this task.

## Payload Budget

The current payload is about 7.23 MB. Audio is about 4.26 MB, or 59% of the
payload. Optional product-level reductions are to keep one BGM or lower audio
bitrate. The sync script never removes or re-encodes assets automatically.

The script reports top-level directory sizes and the largest files, and warns
above its 8 MB soft threshold without failing or deleting anything.

## Layout Validation

Task 4 is intentionally skipped until Snack's support for arbitrary nested
`src/` layouts is manually verified in snack.expo.dev.

## Runtime Notes

- `collectMapProps.ts`, `propShaders.ts`, and `fpGlRuntime.ts` must be synced together so the elite accent field and uniform stay aligned.
- The atlas remains 4 columns by 8 rows at 512x1024; do not add an elite row.
- `scripts/gen-stone-ruins-props.ts` remains local build tooling and is not a Snack dependency.
