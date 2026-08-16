export type SfxId =
  | 'uiClick'
  | 'denied'
  | 'encounter'
  | 'battleEncounter'
  | 'chain'
  | 'attack'
  | 'hit';

/** Snack smoke-test variant: sound effects are intentionally disabled. */
export async function playSfx(id: SfxId, volume = 0.62) {
  void id;
  void volume;
  return null;
}
