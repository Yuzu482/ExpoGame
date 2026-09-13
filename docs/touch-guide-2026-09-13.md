# Touch controls and quick guide — 2026-09-13

## Delivered behavior

- Tapping an empty battle slot with no selected card opens the hand. It never chooses or spends a card automatically.
- Tap a card to select it and fold the hand away, exposing all nine board slots. Valid slots glow using the same placement validation as the game rules.
- Tap a glowing slot to deploy/cast. The selection toolbar provides cancel, card information, and face-up/face-down deployment. Narrow toolbars wrap into two rows with 44-point controls.
- Field cards have an explicit Play button. The existing mana requirement is preserved.
- Reopen Hand to drag a selected card. Drag activation requires 12 points of movement and at most one pointer; a tap can deselect. Invalid drops retain the card and selection, while successful drops retain the existing trailing-press guard.
- Canceling, changing cards, hiding the hand, or ending the turn clears the face-down option so it cannot unexpectedly carry into another selection.
- Selecting a card also opens the tactical projection on desktop. The Formation toggle is hidden while that card's actions are visible to prevent overlapping controls.
- Exploration ignores short swipes and ambiguous diagonals; deliberate up/left/right/down gestures still mean forward/turn left/turn right/turn around. A second touch invalidates the current swipe.
- Bag, deck, map and tutorial visibility gate movement and turning. Opening an overlay also invalidates an in-progress exploration swipe.

## Tutorial

Two short English pages appear on first exploration and two on first battle. Each page has a simple icon, concise instructions, and fixed navigation buttons; body content can scroll on short screens.

Skip and Got it dismiss that topic and store its preference separately from run saves. The `?` button reopens the relevant guide. Exploration and battle completion are independent, and concurrent hydration/ordered preference writes prevent one topic overwriting the other.

## Verification

- `npm run test:all`: all 14 checks passed. Includes type checks, map/battle rules, checkpoint behavior, layout/lifecycle regressions and the new touch/guide checks.
- New `verify-touch-guide.ts` checks cardinal direction classification, short/diagonal rejection, shared guide hydration, independent topic dismissal, ordered persistence and no run-save writes using an in-memory storage boundary.
- Type checking rerun after UI refinements; whitespace diff checked.
- 568×320 Web fixture with synthetic left-notch battle layout: empty-slot tap consumes nothing, selecting exposes the bottom row, cancel/reselect works, slot 9 placement consumes one card and one deployment, narrow selection controls remain usable. Both tutorial pages inspected.
- 844×390: tutorial replay/skip, field Play consumes one mana and applies Scorched Ground, drag placement consumes one card/deployment, release outside the board consumes neither, subsequent tap deselects.
- Exploration harness: tutorial and map both block Right-arrow input with position `(1,1)` and facing `down` unchanged; closing the map restores turning to `left`. Both exploration tutorial pages inspected, including 568×320.
- 1280×720: selecting opens the tactical board; face-down selection followed by tapping slot 5 deploys the chosen card face down. Screenshots inspected in the task, not exported as PNG artifacts.
- No browser console errors were recorded in the exploration check.

Logs: `E:\Projects\ExpoGame\artifacts\touch-guide-20260913`. The UI battle fixture now includes a field card for repeatable touch validation.

## Scope and evidence boundary

The user authorized touch interaction improvements and a short tutorial. Changes stay in UI, input classification, tutorial preferences, fixture and verification files; gameplay rules and values were preserved. Existing unrelated dirty work was retained. Integration and final review were completed locally.

Web pointer/keyboard checks and headless tests do not establish native touch or performance results. iOS and Android multi-touch cancellation, screen rotation, screen-reader behavior, background interruption and actual drag/scroll feel remain device checks. No mobile release build or deployment was performed. The installed SDK's [Expo 57 documentation](https://docs.expo.dev/versions/v57.0.0/) was read before implementation.
