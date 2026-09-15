# Snack Sync Checklist

This repository is the source of truth. Run `npm run sync:snack` to create the
`snack-out/` staging tree. The command rebuilds that generated directory, copies
source/assets and checks import paths; it does not publish or adapt SDK versions.
Do not move individual source files manually in the Snack editor.

## SDK 57 source and SDK 55 preview (14 September 2026)

The canonical package targets SDK 57. The public preview is
https://snack.expo.dev/@totsugeki/expogame. The author reports SDK 55 as Snack's
current maximum, so the preview requires separate SDK 55 adaptations. The public
copy and the SDK selector were not live-verified during this documentation update.

The sync script copies runtime dependencies from the local package unchanged.
Consequently, its output currently contains SDK 57 versions and is **not an
automatically compatible SDK 55 package**. The source ZIP should retain SDK 57;
mobile assessors should use `npm install` followed by `npx expo start` and a
compatible SDK 57 Expo Go client. See `../readme.md`.

Before a final Snack update:

1. Generate staging from the final working tree, including intended uncommitted
   and untracked source/assets. Do not export only HEAD.
2. Keep a separate preview adaptation copy: regeneration replaces `snack-out/`.
   Select SDK 55 in Snack and align the preview dependencies with its supported
   versions, including React, React Native, Expo modules and animation packages.
   Changing only the Expo version number is insufficient.
3. Retain the `App.js` / `SnackApp` entry boundary, review APIs against SDK 55,
   and record any required compatibility adapters separately. Do not copy the
   adapted dependency manifest back into the canonical SDK 57 project.
4. Import the complete source and merged assets with their paths intact. Preserve
   attribution and any adapter license notices. Confirm dependencies resolve and
   the main menu, exploration, textures, battles and audio load in the preview.
5. Verify the saved public link and record the source revision/date and observed
   differences. Use local SDK 57 separately for iOS/Android device assessment.

These are required publishing checks, not checks performed by the sync script
or by this documentation update.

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
| `assets/THIRD_PARTY.md` | NOTICE | Include as `scripts/assets/THIRD_PARTY.md` with the preview and source submission. |
| `assets/licenses/` | NOTICE | Include as `scripts/assets/licenses/`; retain the upstream copyright and license text. |
| `docs/SNACK_SYNC.md` | BUILD-ONLY | Repository checklist; do not copy into Snack. |

## Historical atlas warning — recheck before publication

An earlier Snack copy of `stoneRuins.ts` used `const ATLAS = WALL_STONE` as a
missing-asset fallback. Remove that fallback during synchronization. Upload
the real `props_atlas.png` and keep `nodesAtlas` pointed at the real node atlas
and `propsAtlas` pointed at the real prop atlas. Otherwise the prop sampler
reads an opaque wall texture, `c.a < 0.08` never discards, and every node prop
renders as an opaque rock rectangle.

## Historical Snack Web limitation — recheck before publication

An earlier Snack-side `themeTextures.ts` returned `null` for web, disabling theme
textures and using the procedural fallback. The four wall/floor textures in
that preview therefore did not appear in Snack Web. The current canonical loader
has a Web image-loading path, so this old workaround must not be described as a
current universal limitation. Recheck the final published preview on its actual SDK.

## Payload Budget

An earlier measured payload was about 7.23 MB. Audio was about 4.26 MB, or 59% of the
payload. Optional product-level reductions are to keep one BGM or lower audio
bitrate. The sync script never removes or re-encodes assets automatically.

The script reports top-level directory sizes and the largest files, and warns
above its 8 MB soft threshold without failing or deleting anything.

## Layout Validation

The earlier layout task was deferred pending manual verification of nested
`src/` layouts. Treat layout/import acceptance as pending until the final staging
tree has actually been loaded in snack.expo.dev; local import checks alone do
not prove hosted runtime compatibility.

## Runtime Notes

- `collectMapProps.ts`, `propShaders.ts`, and `fpGlRuntime.ts` must be synced together so the elite accent field and uniform stay aligned.
- The atlas remains 4 columns by 8 rows at 512x1024; do not add an elite row.
- `scripts/gen-stone-ruins-props.ts` remains local build tooling and is not a Snack dependency.
