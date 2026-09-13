import { readFileSync } from 'node:fs';

const surface = readFileSync('src/components/PreBattleDeckSurface.tsx', 'utf8');
const deckSurface = readFileSync('src/components/DeckBuilderPanel.tsx', 'utf8');
const screen = readFileSync('src/screens/ExplorePlay.tsx', 'utf8');
const duel = readFileSync('src/game/battle/duel/beginDuel.ts', 'utf8').replace(/\r\n/g, '\n');

if (!surface.includes('hideClose')) throw new Error('pre-battle surface exposes a close/decline control');
if (!surface.includes('onSave={onConfirm}') || !surface.includes('saveLabel="Fight"')) throw new Error('pre-battle surface lost its mandatory battle action');
if (surface.includes('暂不作战') || surface.includes('onCancel:')) throw new Error('pre-battle surface exposes a decline path');
if (screen.includes('onCancel={onCancelPreBattle}')) throw new Error('screen still wires a decline action');
if (!deckSurface.includes('animationType="fade"')) throw new Error('pre-battle surface has no transition');
if (!duel.includes('export function cancelBattlePending(status: InMapStatus): InMapStatus {\n  return status;')) throw new Error('game-state cancellation still exits pending encounter');
if (duel.includes('cancelPathBattle(status)')) throw new Error('game-state cancellation still returns to path exploration');
console.log('Encounter UI verification passed: mandatory gate, deck-only edit, animated surface.');
