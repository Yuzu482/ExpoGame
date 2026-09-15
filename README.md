# ExpoGame

ExpoGame is a React Native and Expo game project featuring dungeon exploration, deck building and card battles.

- **TypeScript source:** [GitHub repository](https://github.com/Yuzu482/ExpoGame)
- **Interactive preview:** [Expo Snack](https://snack.expo.dev/@totsugeki/expogame)

The project prioritizes landscape play on iOS and Android. Web is an additional development and preview target.

## TypeScript source and JavaScript preview

The application source in this repository is primarily TypeScript (`.ts`) and React components written in TSX (`.tsx`). The project enables `strict: true` in [tsconfig.json](tsconfig.json). Examples include typed component props in [DraggableBattleCard.tsx](src/components/DraggableBattleCard.tsx) and battle-state models in [types.ts](src/game/battle/grid/types.ts).

The linked Snack exposes JavaScript files as a separately adapted preview. Use the GitHub source to review TypeScript types and application structure; use Snack to try the shared demonstration without setting up the full local project.

### Why the Snack contains JavaScript

The JavaScript preview belongs to a compatibility-oriented Snack adaptation. The preview's own source documents these specific adjustments:

- **Routing:** a lightweight route stack renders the shared screens in Snack, while a navigation adapter is designed to forward navigation to Expo Router in the local project.
- **Dependency resolution:** the preview includes MIT-licensed Zustand runtime modules locally. Its vendor README explains that this avoids Snack treating optional TypeScript declarations as runtime packages.
- **SDK alignment:** the preview's dependencies are selected for its Snack SDK version rather than copied unchanged from the local development environment.

These are project-specific integration choices, not a general claim that Snack requires JavaScript. [Snack supports both JavaScript and TypeScript](https://github.com/expo/snack/blob/main/docs/snack-sdk.md). JavaScript files in the preview do not describe the language used to author the main application.

The current repository snapshot does not include the Snack export script. The exact TS/TSX-to-JavaScript conversion command is therefore not documented here as a verified, reproducible workflow.

### Snapshot differences

At the documentation update on 15 September 2026:

| Source | Observed version |
| --- | --- |
| GitHub application snapshot `7d26f6e` | Expo SDK 54 in `package.json` |
| Linked Snack | Expo SDK 55 |
| Main local project, as described by the Snack README | Expo SDK 57; local files not checked against this repository |

The GitHub snapshot and Snack should not be assumed to have identical features or dependencies. This documentation update does not synchronize newer local application changes.

## Technical structure

| Directory | Responsibility |
| --- | --- |
| `app/` | Expo Router entry points and screens |
| `src/components/` | Interface components and rendering shells |
| `src/game/` | Game rules and domain types |
| `src/engine/fp/` | First-person rendering logic |
| `src/store/` | Zustand application state |
| `src/storage/` | Persistent game data |
| `src/platform/` | Platform and layout handling |
| `scripts/` | Verification and asset-generation scripts |

## Local development

Use a Node.js version satisfying the `engines` field in [package.json](package.json), then:

```sh
npm ci
npm start
```

Other configured commands:

```sh
npm run web
npm run android
npm run ios
npm run typecheck
npm run test:map
```

These commands are provided by the project configuration. Their presence is not a claim that builds, type checks or device tests passed during this documentation update. iOS and Android behavior must be verified separately.

## Credits and license

See [LICENSE](LICENSE) for the repository license and [third-party asset credits](assets/THIRD_PARTY.md) for asset-specific attribution and terms.
