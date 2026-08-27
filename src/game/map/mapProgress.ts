/** Runtime progress for one map id (player save / run). */
export type MapProgress = {
  /** Set true the first time the player enters this map */
  entered: boolean;
};

export type MapProgressTable = Record<string, MapProgress>;

export function markMapEntered(
  table: MapProgressTable,
  mapId: string,
): MapProgressTable {
  const prev = table[mapId];
  return {
    ...table,
    [mapId]: {
      ...prev,
      entered: true,
    },
  };
}

/** Gate for starting a floor. Repeatable maps always allow entry. */
export function canEnterMap(
  repeatable: boolean,
  progress: MapProgress | undefined,
): boolean {
  if (repeatable) return true;
  return !progress?.entered;
}
