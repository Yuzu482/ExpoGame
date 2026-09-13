/** Player-facing explanations shared by battle surfaces; never expose engine codes. */
export function battleActionMessage(reason: string): string {
  const messages: Record<string, string> = {
    skill_target_invalid: "Select a face-up monster on the board.",
    skill_unavailable: "This monster does not have that skill.",
    skill_used: "Skill used. Available next turn.",
    skill_no_arrows: "This skill requires arrows.",
    skill_not_full_link: "All arrows must be unspent and point to adjacent face-up monsters.",
    skill_deck_empty: "Deck empty. Cannot draw.",
    skill_mana_full: "Mana is already full.",
    overlay_invalid_material: "Choose other monsters on the board. No duplicates.",
    overlay_not_enough: "Tribute at least as many monsters as this monster has arrows.",

    not_enough_mana: "Not enough Mana. Wait until next turn or restore Mana.",
    spell_requires_activated_incoming: "An active monster must point an unspent arrow into this empty slot.",
    no_place_left: "No deployments left. You can still cast or end your turn.",
    bad_cell: "Select an empty slot.",
    bad_hand_index: "Your hand changed. Select the card again.",
    wrong_phase: "Finish the current chain, effect or discard first.",
    pending_chain: "Finish the current chain first.",
    pending_effect: "Activate or skip the current effect first.",
    hand_chain_disabled: "Deploy monsters before linking. Spells cost Mana.",
    already_chained: "This monster has no links left this turn.",
    face_down: "Flip this monster first.",
    empty_cell: "Select a monster on the board.",
    item_limit_reached: "Item already used this turn.",
    no_item: "No items left.",
    no_effect: "That would have no effect.",
    not_in_battle: "Battle ended.",
  };
  return messages[reason] ?? "Unavailable. Check the phase, target and resources.";
}
