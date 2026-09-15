# ExpoGame — Outsiders

Outsiders is a landscape mobile dungeon exploration and card-battle game built
with React Native and Expo. Explore a first-person dungeon, manage health and
stamina, collect cards and items, visit shops, and resolve tactical grid battles.
Run saves and settings are stored locally on the device.

## Choose the correct version

Submission documentation date: **14 September 2026**.

| Version | Expo SDK | Intended use |
| --- | --- | --- |
| Submitted source ZIP / local project | **57** | Main version for assessment on a physical iOS or Android device using compatible Expo Go |
| [Public Snack preview](https://snack.expo.dev/@totsugeki/expogame) | **55** | Browser preview using the older SDK supported by the project's Snack workflow |

**For mobile Expo Go assessment, use the submitted source and run
`npx expo start` on your computer. Scan the local project's QR code, rather than
the SDK 55 Snack QR code, with an Expo Go installation that supports SDK 57.**

The local project declares Expo `~57.0.20`, React Native `0.86.3` and React
`19.2.3`. The author reports that Snack currently offers SDK 55 as its highest
available version, so the Snack preview uses SDK 55 compatibility adaptations.
This is a dated submission constraint; Snack's available SDK versions may change.

The [Expo Go download page](https://expo.dev/go) currently lists SDK 57 as latest.
Expo Go compatibility depends on the installed client version, rather than on
the phone alone. See Expo's [SDK compatibility guidance](https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/).
Starting the server does not upgrade Expo Go or convert SDK 55 code to SDK 57.
If a version mismatch appears, obtain the SDK 57-compatible client using Expo's
platform-specific installation instructions.

Both versions share the project screens and game logic, but their SDK packages
and navigation entry points differ. Local development uses Expo Router;
Snack uses `App.js` and `src/SnackApp.tsx`. Browser rendering, audio, haptics,
storage and touch behaviour may differ from native execution. Treat Snack as a
supplementary preview; assess mobile behaviour using the local SDK 57 version.

## Requirements

- A Windows, macOS or Linux computer with Node.js and npm. The recorded test
  environment used **Node 22.23.1**. The package supports Node
  `^20.19.4 || ^22.13.0 || >=24.3.0`; Node 22.23.1 is a suitable matching choice.
- An iOS or Android phone with an Expo Go client compatible with **SDK 57**.
- Internet access to install dependencies, and a network connection between
  the phone and the development computer while loading the app.
- For the optional Web preview, a browser with WebGL enabled.

## Install and start from the source ZIP

1. Extract the ZIP into a writable directory. Open a terminal in the folder
   containing `package.json`, `app.json`, `app/`, `src/` and this `readme.md`.
   If extraction creates an outer folder, enter the inner project folder first.
2. Install the project dependencies, including development dependencies:

   ```sh
   npm install
   ```

   The coursework ZIP excludes `node_modules/` and `package-lock.json`.
   **Do not use `npm ci` for this initial installation:** it requires a lockfile.
   `npm install` creates a new local lockfile; exact resolved patch versions may
   therefore differ from the author's existing installation.

3. Start the local development server:

   ```sh
   npx expo start
   ```

4. Keep the terminal open and connect the phone and computer to the same Wi-Fi.
   If the CLI is targeting a development build, press `s` to select Expo Go.
   On Android, scan the displayed QR code using Expo Go; on iOS, scan it using
   the Camera app and open the link in the compatible Expo Go client. Allow
   local-network access if prompted. Use the phone in landscape orientation.
5. Wait for the bundle and assets to load. The game should reach the
   **Outsiders** main menu after its splash screen. Stop the server with `Ctrl+C`
   when finished.

If the phone cannot connect, check local-network permissions, firewall access
and Wi-Fi client isolation. An optional alternative is `npx expo start --tunnel`,
which requires internet access and may prompt to install Expo's tunnel helper.
For a stale bundle, stop the server and restart with `npx expo start --clear`.

For an optional local browser preview, run `npm run web`. This starts the local
SDK 57 project in Web mode; it is separate from the hosted SDK 55 Snack preview.

## Touch controls and a short assessment route

1. Tap **New run** and choose a difficulty. Use **Continue** or the save
   selection control when an existing run is available.
2. In exploration, swipe up to move forward, left/right to turn, and down to
   turn around. Each deliberate swipe performs one action. Where the on-screen
   direction buttons are shown, **Back** moves backward rather than turning.
3. Open the map, inventory and deck controls to inspect the route, use items
   and manage cards. Follow the in-game guidance when entering an encounter.
4. In a grid battle, drag cards from the hand to valid board positions and use
   the displayed rotate, cancel, chain and end-turn controls as applicable.
   Follow the available actions and resource requirements shown by the game.
5. Visit a shop, inspect an offer, and buy an affordable item. Complete an
   encounter and review its reward or settlement screen.
6. Return to the menu and use the save controls to check that a saved run can
   resume. Settings and the English **Credits** panel are available from the menu.

Check this route separately on iOS and Android, including landscape safe areas,
audio, touch input and recovery after backgrounding the app. Successful browser
play does not establish physical-device compatibility or performance.

## Automated tests

Run these commands from the installed project directory:

```sh
npm test
npm run test:all
```

`npm test` runs the 36 Node unit tests for shops, decks, items and saves.
`npm run test:all` runs the combined 15-check suite, including unit tests,
TypeScript checks and existing regression checks. A successful command exits
with code 0; inspect the output for failures. For a JUnit XML report, run
`npm run test:unit:report`. More detail is in `docs/UNIT_TESTS.md`.

The recorded review on **14 September 2026** passed 36/36 unit tests and all
15 combined checks. These are previous results for the reviewed working tree,
not a claim that a fresh installation or either physical platform has passed.
Run the commands again when validating the final extracted ZIP or after code
or dependency changes. Node tests run from the source package, not inside Snack.

## Snack preview and source synchronization

Open https://snack.expo.dev/@totsugeki/expogame and use its Web preview for a
quick demonstration. A saved Snack can lag behind the submitted source; this
documentation edit does not certify a fresh synchronization of that public copy.

For maintainers, `npm run sync:snack` rebuilds `snack-out/` from the current local
source and merges its assets. **It copies the SDK 57 dependency versions; it does
not perform the SDK 55 compatibility conversion or publish the preview.**
Before updating the public Snack, select SDK 55 in Snack, align the preview's
dependencies with that SDK, review any required API/entry adaptations, import
the complete generated source and assets, and verify the resulting preview.
Keep these adaptations separate from the canonical SDK 57 source. See
`docs/SNACK_SYNC.md` for the staging layout and final synchronization checklist.

## Known limits and credits

- Snack and Web do not reproduce all native GL, audio, haptic, safe-area or
  lifecycle behaviour. Platform-specific visual and performance checks remain
  separate from the automated tests.
- Saves are local to the device/runtime. The browser, Snack and native app do
  not share a cloud save; clearing application/browser storage can remove saves.
- A clean installation from the final submission ZIP has not been verified as
  part of this documentation update.
- `docs/mobile-optimization-report.md` is a historical **SDK 54** report dated
  16 August 2026. Its findings describe that version, not current SDK 57 status.

Third-party media sources, authors, licenses and modification notes are listed
in `assets/THIRD_PARTY.md`, with retained license texts in `assets/licenses/`.
The main menu's **Credits** panel provides an English summary. Keep these files
and the root `LICENSE` in the submitted source; dependencies retain their own
licenses. This README can also be uploaded separately from the source ZIP.
