# Unit testing

## Run the tests

From the repository root, install dependencies with `npm install`.

The coursework ZIP excludes `package-lock.json`, so `npm ci` is not suitable
for its initial installation. It is only an option in a checkout with a valid,
matching lockfile. See `../readme.md` for the environment and startup steps.

Then run:

```sh
npm test
```

`npm test` runs `npm run test:unit`. The suite uses Node's built-in `node:test`
runner, strict assertions and the existing `tsx` dependency. No additional test
framework, emulator, server, account or network connection is needed after installation.
The recorded environment is Windows with Node 22.23.1.

To print the results and also write a JUnit XML report:

```sh
npm run test:unit:report
```

This creates `unit-test-results.xml` at the project root. The generated report is
ignored by Git; run the command again to obtain results for the current revision.
For all unit tests, type checks and existing regression checks, run:

```sh
npm run test:all
```

## Test scope

The four suites contain 36 named tests. Some tests check several values around
the same boundary; those assertions are not counted as separate test cases.

| Suite | Tests | Behaviours checked |
| --- | ---: | --- |
| [Shop](../tests/unit/shop.test.ts) | 6 | Exact-price purchases, gold deduction, one item per purchase, insufficient funds, missing offers, purchases outside shops and repeated purchases |
| [Deck](../tests/unit/deck.test.ts) | 8 | Empty and undersized decks, minimum/maximum size, supplied capacity, unknown cards, ownership and duplicate-copy limits |
| [Items](../tests/unit/items.test.ts) | 10 | Healing and stamina caps, single-copy consumption, no-effect rejection, missing/unknown items, phase restrictions, burning removal and food-effect preservation |
| [Save](../tests/unit/save.test.ts) | 12 | Serialization, safe resume state, malformed data, timestamps, map identity, tile data, position bounds, resource values, collections and legacy fog-of-war data |

Tests call the real exported game functions. The deck suite supplies a small
known-card predicate to isolate validation from the production card catalog.
Each stateful case creates its own input; mutation-sensitive cases freeze that
input recursively. Save tests use a fixed timestamp and a bundled map. No test
reads or writes the player's AsyncStorage saves.

The existing `scripts/verify-*.ts` checks remain in place. They cover broader
behaviour such as battle completion, checkpoints, app lifecycle, layout and guides.
The new unit suite is part of the same `test:all` command.

## Representative report cases

| Case | Input / action | Expected result |
| --- | --- | --- |
| Exact shop balance | Buy a 12-gold potion with 12 gold | Balance becomes 0; exactly one potion is added |
| Repeated purchase | Try another purchase after spending the remaining gold | `cannot_afford`; no extra item |
| Duplicate ownership | Put three copies in a deck when only two are owned | `not_owned` |
| Healing cap | Drink a 30-HP potion at 95/100 HP | HP becomes 100; one potion is consumed |
| No useful effect | Drink a potion at full HP | `no_effect`; potion is retained |
| Corrupt timestamp | Load a save containing a non-finite timestamp, including JSON `1e309` | `bad_savedAt` |
| Map boundary | Load a position at `x = map.width` | `out_of_bounds` |

The timestamp test exposed an existing validation gap: checking only the JavaScript
type allowed `NaN` and infinity through. `parseRunSave` now also requires a finite
number. The regression checks both direct input and an overflowing JSON number.

## Submission and evidence

Verified on 14 September 2026: **36/36 unit tests passed** across four suites,
with no failed, skipped or cancelled cases. All **15 checks in `test:all` passed**,
including application/test TypeScript checks and the existing regression suites.
The JUnit report command also completed successfully. These results describe this
reviewed working tree; rerun the commands after later changes.

Include `tests/`, the test scripts, package configuration and this guide with the
source ZIP. The coursework submission page requests the project source and a PDF
report; the report can reference the cases above and attach current test output.
Keep the test names and run date visible in any evidence screenshot.

These tests run locally under Node. They are not a player-facing menu and are not
copied into the Snack runtime. Snack cannot run this Node test command; assessors
can run it from the submitted source directory.

Unit-test success does not establish iOS/Android touch behaviour, GL rendering,
audio playback, safe areas or device performance. Those still need separate device
and usability evidence. No whole-project coverage percentage is claimed.
