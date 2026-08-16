import type { Direction, Position } from '../../game/player/behaviours/movement';

const DELTA: Record<Direction, Position> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export function deltaOf(facing: Direction): Position {
  return DELTA[facing];
}

export function turnLeft(facing: Direction): Direction {
  switch (facing) {
    case 'up':
      return 'left';
    case 'left':
      return 'down';
    case 'down':
      return 'right';
    case 'right':
      return 'up';
  }
}

export function turnRight(facing: Direction): Direction {
  switch (facing) {
    case 'up':
      return 'right';
    case 'right':
      return 'down';
    case 'down':
      return 'left';
    case 'left':
      return 'up';
  }
}
