/** Encounter foes — not TCG cards. Stats feed duel HP/DEF; moves live in intent patterns. */

export type ThinEnemy = {
  id: string;
  name: string;
  atk: number;
  def: number;
  /** Encounter HP pool */
  hp: number;
};

/** Soft starter — gel armor and light hits. */
export const TEST_SLIME: ThinEnemy = {
  id: 'test_slime',
  name: "Slime",
  atk: 8,
  def: 3,
  hp: 24,
};

/** Fast glass cannon — more damage, less HP. */
export const CAVE_BAT: ThinEnemy = {
  id: 'cave_bat',
  name: "Cave Bat",
  atk: 11,
  def: 1,
  hp: 18,
};

/** Chip + armor — favors attack_defend. */
export const EMBER_MITE: ThinEnemy = {
  id: 'ember_mite',
  name: "Ember Mite",
  atk: 7,
  def: 5,
  hp: 22,
};

/** Slow bruiser — defend / heavy swing. */
export const RUIN_GNOLL: ThinEnemy = {
  id: 'ruin_gnoll',
  name: "Ruin Gnoll",
  atk: 10,
  def: 7,
  hp: 28,
};

/** Mid-tier foe for elite tiles. */
export const TEST_ELITE: ThinEnemy = {
  id: 'test_elite',
  name: "Stone Captain",
  atk: 13,
  def: 6,
  hp: 36,
};

export const TEST_BOSS: ThinEnemy = {
  id: 'test_boss',
  name: "Outland Guardian",
  atk: 18,
  def: 10,
  hp: 50,
};

/** Forced at zero stamina: stronger than elite, but not a boss encounter. */
export const TEST_FATIGUE: ThinEnemy = {
  id: 'fatigue_guardian',
  name: 'Fatigue Pursuer',
  atk: 16,
  def: 8,
  hp: 42,
};

/** @deprecated alias — prefer TEST_SLIME */
export const TEST_ENEMY = TEST_SLIME;

/** Pool for normal / ambush encounters. */
export const MINOR_ENEMIES: readonly ThinEnemy[] = [
  TEST_SLIME,
  CAVE_BAT,
  EMBER_MITE,
  RUIN_GNOLL,
];

export function enemyById(id: string): ThinEnemy | undefined {
  const all = [...MINOR_ENEMIES, TEST_ELITE, TEST_FATIGUE, TEST_BOSS];
  return all.find((e) => e.id === id);
}
