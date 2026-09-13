# UI acceptance: iPhone 17 Pro Max / iOS 26.1

User requested full-project UI acceptance and rounded-screen compatibility. Scope: safe-area handling, small-landscape overflow, reachable actions, and visible text; preserve gameplay, art direction, navigation fixes and SDK 54 snapshot.

Pre-review: use system-provided four-sided safe-area insets plus inner spacing; backgrounds may remain full bleed. Bound floating HUD and dialogs separately rather than shrinking the GL world. Scroll overflowing dialog content; preserve deck/hand gesture ownership. Review menus, saves, exploration/map, battle/decisions, backpack, deck, event, shop, settlement, rewards, travel, defeat and victory.

The user's iOS launch report is current evidence of startup only. Browser viewport/inset simulations do not establish native rounded-screen, rotation or touch acceptance. Native iOS/Android recheck remains required.

Implementation and local review completed; native acceptance remains pending.

Changes:
- Added SafeModalFrame and useSafeLayout: full-bleed dimmers, system insets on all four edges plus 12 points of interior spacing, scrollable tall content. Backpack/deck/path use their own bounded scroll regions.
- Applied the shared frame to settings/credits, inventory, deck, event, shop, settlement, draft, travel, path, defeat/victory and legacy summon surfaces.
- Added horizontal safe-area padding to menus/saves/difficulty/splash and exploration HUD positioning. Battle sizing and its padding now use matching inset-plus-gap calculations; card detail/decision dialogs respect four edges.
- Fixed deck details consuming the carried-card list: cards and details now share a scroll region, with save actions remaining visible.
- Fixed save-page title overlapping the menu header and the third row being unreachable on short landscapes. Header remains fixed, records scroll below it.
- Fixed landscape event content inheriting the portrait overlay layout. Story scrolls independently beside the options wheel.
- Raised language, menu-back, shop and settlement controls to at least 44 points. Settlement rewards show catalog names when known.
- Added a development-only Web fixture route /ui-check; fixtures do not modify saved game data. Native and production route rendering is disabled.

Observed browser checks:
- 844 x 390, synthetic insets top=0, bottom=21, left=62, right=34: backpack, deck, event and settlement. Event selection displayed its result and returned to the fixture launcher; deck list remained visible after the fix.
- 667 x 375, synthetic insets left=34, right=62, bottom=21: shop, draft, travel, defeat, victory and path. These are stress values, not measured iPhone 17 Pro Max insets.
- 667 x 375, normal Web insets: main menu, settings, saves, difficulty, exploration and tactical map. Closing tall settings scrolled the close action into view. Saves no longer overlapped the header.
- Fixed debug-map battle at 956 x 440 and 667 x 375: all nine cells, collapsed/expanded hand, card-detail dialog, and click deployment of Iron Echo into cell 1. Hand overlays the lower arena when expanded; it does not reduce the arena viewport.
- Native-only immersive exploration HUD was inspected in source, not exercised in the browser. Browser exploration uses the desktop layout.

Verification:
- npm run test:all: exit 0 (includes both typechecks, imports, staging, 84 map checks, 12 grid checks, 16 battle-loop checks, encounter UI, Reanimated Web and audio lifecycle).
- npx expo export --platform all: exit 0, Web JS plus iOS/Android Hermes bundles emitted. This is bundle generation, not native device testing or signed application building.
- git diff --check: exit 0 after whitespace cleanup.
- Metro /status responded packager-status:running on port 8081. Existing LAN address: exp://192.168.50.51:8081.
- Logs and selected screenshots: ../artifacts/ui-acceptance-2026-09-08/ relative to the Git root.

Remaining evidence and findings:
- iPhone 17 Pro Max / iOS 26.1: reload Expo Go, check both landscape directions, corner controls, home-indicator clearance, tall-dialog scrolling, deck dragging and closing, battle hand selection/deployment, and the previously fixed navigation swipe. Device insets must be supplied by the OS; no model-specific cutout values are hardcoded.
- Native rotation, dynamic text size, VoiceOver, frame pacing, background/resume, and Android runtime are unverified. No full-project native acceptance claim is made.
- A pre-existing browser save has a garbled map-name string, visible in menu/save/map labels. That saved record was not rewritten as part of this layout pass. Some surfaces also retain mixed Chinese/English copy.
- Existing root safe-area provider and iOS navigation-gesture disablement were preserved. Gameplay and SDK 54 backup were not changed.


Deck density follow-up:
- Combined title, type filters and capacity into one 44-point toolbar; combined validation and actions into one footer.
- Added opt-in row layout to CardFace for the deck editor: 54-point minimum height, small emblem, single-line name and metadata. Other card surfaces retain their existing layout.
- Each zone switches between two columns and one column based on available safe width. Removed the 150-point cap on the carried list.
- At 844 x 390 with synthetic left=62/right=34/bottom=21 insets, six cards per zone are fully visible; at 667 x 375 the rows use full column width.
- Gesture review found only Y bounds were checked despite side-by-side columns. Now both X and Y must be inside the destination; horizontal movement claims dragging, leaving vertical motion available for scrolling.
- Browser checks passed: click remove/add (6 -> 5 -> 6), cross-column drag remove/add (6 -> 5 -> 6), same-column drag leaves six cards unchanged, spell filter shows two cards. Native touch/scroll remains to be checked on device.
- Typecheck and 84 map / 12 grid checks passed. No gameplay rules or saved records changed by fixture tests.
