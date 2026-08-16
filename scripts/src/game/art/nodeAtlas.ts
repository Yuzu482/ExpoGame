/**
 * Node floor atlas layout — keep in sync with SCENE_FRAG `nodeSlot()`
 * and `scripts/gen-theme-textures.ts`.
 *
 * Atlas is 4×2 cells. Corridor `road` uses `floorMoss`, not this atlas.
 */
export const NODE_ATLAS = {
  cols: 4,
  rows: 2,
  /** TILE_TEXEL id → atlas slot (row-major). */
  slotByTexelId: {
    3: 0, // entrance
    4: 1, // exit
    5: 2, // battle
    6: 3, // event
    7: 4, // shop
    8: 5, // boss
    9: 6, // chest
    12: 7, // river
  } as const,
  /** File stem order = slot index. */
  keys: [
    'entrance',
    'exit',
    'battle',
    'event',
    'shop',
    'boss',
    'chest',
    'river',
  ] as const,
} as const;

export type NodeAtlasKey = (typeof NODE_ATLAS.keys)[number];

export function nodeAtlasSlot(texelId: number): number | null {
  const slot =
    NODE_ATLAS.slotByTexelId[
      texelId as keyof typeof NODE_ATLAS.slotByTexelId
    ];
  return slot === undefined ? null : slot;
}
