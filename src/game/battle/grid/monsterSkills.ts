import { getMemoryBeast, type MonsterResourceSkill } from '../../memento/defs';
import { availableArrows, neighborCell } from './arrows';
import type { GridDuelSession, GridUnit } from './types';

export function isSkillMonster(unit: GridUnit | null | undefined): unit is GridUnit {
  return !!unit && (unit.role ?? 'unit') === 'unit' && !!getMemoryBeast(unit.cardId);
}
export function overlayRequirement(unit: GridUnit): number {
  return new Set(unit.arrows).size;
}
export function resourceSkillError(session: GridDuelSession, skill: MonsterResourceSkill): string | null {
  if (skill.kind === 'draw' && session.deck.length === 0) return 'skill_deck_empty';
  if (skill.kind === 'mana' && (session.mana ?? 1) >= (session.maxMana ?? 3)) return 'skill_mana_full';
  return null;
}
export function monsterSkillError(session: GridDuelSession, cell: number, mode: 'full_link' | 'overlay', materials?: number[]): string | null {
  // Check eligibility without spending resources. The battle flow applies the skill afterward.
  if (session.phase !== 'main' || session.pendingChain || session.pendingEffect) return 'wrong_phase';
  const target = session.grid[cell];
  if (!isSkillMonster(target) || target.faceDown) return 'skill_target_invalid';
  const skill = mode === 'full_link' ? getMemoryBeast(target.cardId)?.fullLinkSkill : getMemoryBeast(target.cardId)?.overlaySkill;
  if (!skill) return 'skill_unavailable';
  if ((mode === 'full_link' ? target.fullLinkUsedTurn : target.overlayUsedTurn) === session.turn) return 'skill_used';
  const count = overlayRequirement(target);
  if (count < 1) return 'skill_no_arrows';
  if (mode === 'full_link') {
    if (availableArrows(target).length !== count || !target.arrows.every(dir => {
      const neighbor = session.grid[neighborCell(cell, dir)];
      return isSkillMonster(neighbor) && !neighbor.faceDown;
    })) return 'skill_not_full_link';
  } else if (materials) {
    if (new Set(materials).size !== materials.length || materials.includes(cell) ||
        materials.some(index => !Number.isInteger(index) || index < 0 || index > 8 || !isSkillMonster(session.grid[index]))) return 'overlay_invalid_material';
    if (materials.length < count) return 'overlay_not_enough';
  }
  return resourceSkillError(session, skill);
}
