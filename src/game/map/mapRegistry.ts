import { DEMO_MAP } from './demo';
import { DEMO_MAP_2 } from './demo2';
import { PATH_HUB_MAP } from './pathHub';
import type { MapData } from './mapData';

const MAPS: Record<string, MapData> = {
  [DEMO_MAP.id]: DEMO_MAP,
  [DEMO_MAP_2.id]: DEMO_MAP_2,
  [PATH_HUB_MAP.id]: PATH_HUB_MAP,
};

export function registerMap(map: MapData): void {
  MAPS[map.id] = map;
}

export function getMap(mapId: string): MapData {
  const map = MAPS[mapId];
  if (!map) {
    throw new Error(`Unknown map id: ${mapId}`);
  }
  return map;
}

export function hasMap(mapId: string): boolean {
  return mapId in MAPS;
}
