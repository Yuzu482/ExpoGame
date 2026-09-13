# Card presentation unification — 2026-09-08

Battle hand and reward choices now use the same CardFace and cardVisual tokens: parchment, dark ink, copper borders, carved SVG emblems, and a 3:4 silhouette. Compact full cards are 84 × 112; regular cards are 111 × 148. Deck adjustment retains its dense 54-high rows with 24 × 32 miniatures instead of expanding every row into a full card.

Card titles, kinds, mana costs and combat stats occupy consistent positions. Spell footers show their damage/block/heal payload; field cards identify persistent effects. Detailed reward effects appear after selection, before confirmation. Selected reward labels sit below the face and never cover stats. Battle hand overlap was reduced from 22 to 6 pixels. Deck detail stats and faces now both derive from combat stats, including passive bonuses.

Verification:

- TypeScript check and existing encounter UI verification passed; git diff whitespace check passed.
- Browser 844 × 390 with simulated left safe inset: deck still displays six entries per side.
- Browser 667 × 375 with simulated left safe inset: selected reward details and confirmation control visible; confirmation exercised.
- Browser battle at 844 × 390 and 667 × 375: monster, spell and field faces inspected; monster selection and deployment exercised.
- iOS JavaScript/assets export completed. This is bundle validation, not an installed native build or device rendering proof.

Screenshots: outer workspace artifacts/cards-draft-667x375.png and artifacts/cards-battle-844x390.png. iPhone 17 Pro Max / iOS 26.1 visual and touch acceptance remains a device check. Battlefield tokens retain their tactical layout; they are not expanded to full hand-card dimensions.
