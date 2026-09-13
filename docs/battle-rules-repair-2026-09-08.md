# Battle rules and checkpoint repair — 2026-09-08

Authorized scope: fix the audited progression/continuity gaps and prevent spell casting from opening or following a chain to bypass mana. Local verification only; native-device acceptance remains pending.

## Final rules

- Only deployed, face-up monsters can participate in arrow chains. All hand-follow commands are rejected, including stale field offers; the old hand-follow UI was removed.
- Normal spells still require an empty cell with an incoming arrow from an activated monster. They pay mana once, apply their card operations once, occupy the cell until turn end, and never invoke chain-completion effects.
- Fields pay mana into the separate field slot and replace the previous aura. No free field follow-up remains.
- Removed the unused spellEnergy/maxSpellEnergy counters and their log messages. Monster CL3 refresh stays; explicit card resonance can still restore actual mana.
- UI uses “法力”, displays spell costs, excludes spells/face-down monsters from chain preview, and labels temporary spell cells “已施放 / 回合结束移除”.

## Other closed gaps

- Deck editor, pre-battle gate, saved deck validation and both battle entry paths share the level-based capacity. Level 2 supports 16 cards.
- Battle mana cap is base 3 plus the permanent progression bonus stored in status.maxMana. Starting mana remains 1; next-turn recovery remains +1.
- Added face-down deployment toggle and flip action. Click and drag use the same selected deployment mode; face-down cards display their defensive state.
- Encounters and reward selection now use checkpoints: save before entering an unresolved encounter, hold partial battle/settlement/draft changes, then save after the entire result closes. Restart returns to the pre-encounter checkpoint, not the exact interrupted turn.
- Terminal runs cancel queued checkpoints and remove the save immediately. Store writes/deletions are serialized. Developer-map acknowledgement does not delete a normal save.

## Evidence

- Added regression cases for level-two capacity and mana, paid spells without chain effects, zero-mana rejection, stale hand-follow rejection, and encounter/reward checkpoint boundaries.
- Added verify-checkpoint.ts using the real store and serializer with in-memory AsyncStorage: pre-encounter restoration, reward commit and terminal deletion pass without touching user saves.
- Existing monster CL3 refresh assertions are retained; the obsolete energy-accumulation assertion is replaced by no-free-mana/no-second-currency assertions.
- Encounter-source check normalizes CRLF before matching its unchanged mandatory-gate invariant.
- Browser 844 x 390, fresh debug-map elite battle: selected Link Cub, toggled face-down, deployed in cell 1, selected and flipped it; deployed Ember Wisp in cell 2; cast Spark in cell 3 after both monster placements. Mana 1 -> 0, enemy HP 36 -> 31, no chain decision appeared. Later UI pass labels the spell as cast rather than chained.
- npm run test:all passed (84 map, 12 grid, 20 battle-loop cases plus import/staging/UI/audio/checkpoint suites). Both typechecks passed after the final UI pass; checkpoint integration additionally verifies developer-map acknowledgement preserves the normal slot. Three-platform Expo export and git diff --check passed.
- Final command results are recorded in ../artifacts/battle-rules-repair-tests.log and battle-rules-repair-export.log. Screenshots are supplementary Web evidence.

## Boundaries

No exact mid-turn save/resume was implemented: interruption deliberately rolls back the encounter as one unit. Previously written partial saves cannot be reconstructed. Reload Expo and start a fresh battle so hot-reloaded legacy sessions do not retain old resource or follow-chain state. iOS/Android touch, lifecycle and complete-run acceptance remain unverified.
