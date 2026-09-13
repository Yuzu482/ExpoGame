# English game copy and icons — 2026-09-10

## Scope

Replaced Chinese player-facing strings in the canonical `src` and `app` sources with English, shortened ornamental UI copy, and added semantic icons. Existing working-tree changes were preserved. Gameplay values, card IDs, save IDs, and action callbacks were retained.

The initial syntax-tree inventory found 618 Chinese string/template/JSX text segments across 44 files. The final scan found zero. This checks source text, not Chinese comments, image contents, or historical strings already stored in old saves.

## Visible changes

- Short labels such as Deck, Bag, Rewards, Fight, and Best chain replace verbose headings and instructions.
- HP, stamina, mana, gold, attack, defense, deck and hand counts use icons with numbers. Buttons retain accessible names; shared decorative icons are hidden from screen readers.
- Shop products show useful item descriptions instead of internal IDs. Buy buttons show an icon and price.
- Card names, effects, enemy intentions, combat messages, maps, events, menus and run summaries now use English. Full Link and Tribute retain explanatory rules and activation limits.
- Food descriptions explicitly state healing per step rather than ambiguous total healing.
- The event title now uses the available column width on narrow screens; choices read Offer 8G, Touch altar, and Walk away.
- The UI fixture includes an isolated battle preview. It does not write saved-game state.

## Verification

- `npm run test:all`: all 13 checks passed, including application/script types, imports, map and battle rules, encounter gating, checkpoints, run feedback, battle layout and lifecycle checks.
- Updated text-dependent assertions to the English labels; the encounter check still verifies the confirmation callback and mandatory gate.
- Re-ran application type checking after the final event layout adjustment: passed.
- `git diff --check`: passed after whitespace cleanup.
- Browser screenshot and accessibility inspection at 568×320: shop, inventory, deck, rewards, battle/hand/card details, event, draft, travel, defeat, victory and path fixtures. Shop purchase and deck filter interactions were exercised. Synthetic left-notch safe area was applied to fixture checks.
- Verified the corrected event title and shorter choices at 568×320 and 844×390; checked battle at 844×390, main menu at 1280×720, and difficulty/save pages at 568×320. Scrollable content remains scrollable on the shortest viewport.
- Screenshots were inspected in the task, not exported as image files. Local inventory, before-copy snapshots, and check logs are under `E:\Projects\ExpoGame\artifacts\english-ui-20260910`.

## Limits

This is Web and automated source/headless evidence, not iOS/Android device or release-build validation. Browser logs included an audio autoplay rejection on direct navigation without user interaction; sound startup was not validated in this copy pass.
