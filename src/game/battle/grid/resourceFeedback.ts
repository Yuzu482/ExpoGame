import { getCard } from '../../cards/registry';
import { linkingArrows } from './arrows';
import { previewMaxGridDamage } from './engine';
import { isSkillMonster } from './monsterSkills';
import type { GridCommand, GridDuelSession } from './types';

export type ResourceChange = { label: string; delta: number };
export type ResourceEvent = { turn: number; source: string; changes: ResourceChange[] };
export function battleResourceEvent(before: GridDuelSession, after: GridDuelSession, command: GridCommand): ResourceEvent {
  const name = 'handInstanceId' in command ? getCard(before.hand.find(card => card.instanceId === command.handInstanceId)?.cardId ?? '')?.name
    : 'cell' in command ? before.grid[command.cell]?.name : undefined;
  const names: Partial<Record<GridCommand['type'], string>> = {
    full_link: "Full Link", overlay: "Tribute", place: "Play card", open_hand: "Play field", end_turn: "End turn",
    advance: "Resolve phase", resolve_effect: "Resolve effect", use_item: "Use item", discard: "Discard",
    follow_cell: "Add link", open_cell: "Start chain", pass_chain: "Resolve chain", flip: "Flip", rotate: "Rotate", clear_field: "Remove field",
  };
  const values = (s: GridDuelSession) => ({
    HP: s.playerLp, Block: s.playerBlock, Mana: s.mana ?? 1, Hand: s.hand.length, Deck: s.deck.length,
    Deploy: Math.max(0, s.rules.placeLimit + (s.bonusPlacesThisTurn ?? 0) - s.placesThisTurn),
    Graveyard: s.graveyard.length,
  });
  const prev = values(before), next = values(after);
  return { turn: before.turn, source: `${names[command.type] ?? "Action"}${name ? ` · ${name}` : ''}`,
    changes: (Object.keys(prev) as Array<keyof typeof prev>).flatMap(label => next[label] === prev[label] ? [] : [{ label, delta: next[label] - prev[label] }]) };
}
export const changeText = (change: ResourceChange) => `${change.label} ${change.delta > 0 ? '+' : ''}${change.delta}`;

/** Read-only cost preview. Does not claim to simulate enemy intentions or passive effects. */
export function overlayCostPreview(session: GridDuelSession, targetCell: number, materials: number[]) {
  const selected = new Set(materials.filter(cell => cell !== targetCell && isSkillMonster(session.grid[cell])));
  let lostArrows = 0, mitigation = 0, faceDownBlock = 0;
  session.grid.forEach((unit, cell) => {
    if (!isSkillMonster(unit)) return;
    if (selected.has(cell)) {
      if (unit.faceDown) faceDownBlock += Math.max(1, unit.def);
      else mitigation += Math.floor(Math.max(0, unit.def) / 4);
    }
    if (unit.faceDown) return;
    session.grid.forEach((other, to) => {
      if (to !== cell && isSkillMonster(other) && !other.faceDown && (selected.has(cell) || selected.has(to))) {
        lostArrows += linkingArrows(cell, unit, to).length;
      }
    });
  });
  const after = { ...session, grid: session.grid.map((unit, cell) => selected.has(cell) ? null : unit) };
  return { lostArrows, mitigation, faceDownBlock, damageBefore: previewMaxGridDamage(session).maxDamage, damageAfter: previewMaxGridDamage(after).maxDamage };
}
