import { readFileSync } from 'node:fs';

const duel = readFileSync('src/components/GridDuelPanel.tsx', 'utf8');

if (!duel.includes("Platform.OS !== 'ios' && Platform.OS !== 'web'")) {
  throw new Error('GridDuelPanel must disable Reanimated mount/layout animations on Web');
}

if (!duel.includes('enableMountAnimations ?')) {
  throw new Error('GridDuelPanel lost the shared mount-animation guard');
}

console.log('Reanimated Web verification passed: DOM layout ownership is disabled on Web.');
