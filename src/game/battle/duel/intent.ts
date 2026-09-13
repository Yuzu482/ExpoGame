/**
 * Slay-the-Spire-style enemy intents.
 * Player still plays TCG phases; foe only telegraphs + resolves moves.
 */

export type EnemyIntent =
  | { kind: 'attack'; damage: number }
  | { kind: 'defend'; block: number }
  | { kind: 'buff'; atk: number }
  | { kind: 'attack_defend'; damage: number; block: number }
  /** Boss: several smaller hits (block applies per hit). */
  | { kind: 'multi_attack'; hits: number; damage: number }
  /** Boss: deal damage and heal self. */
  | { kind: 'drain'; damage: number; heal: number }
  /** Boss: wind-up; next intent is forced to a heavy attack of `damage`. */
  | { kind: 'charge'; damage: number };

/** Pursuit modifiers are additive per count and apply to every damage/block intent. */
export function scalePursuitIntent(intent: EnemyIntent, pursuitCount = 0): EnemyIntent {
  const count = Math.max(0, Math.floor(pursuitCount));
  if (!count) return intent;
  const damage = (n: number) => Math.ceil(n * (1 + 0.15 * count));
  const block = (n: number) => Math.ceil(n * (1 + 0.2 * count));
  switch (intent.kind) {
    case 'attack': return { ...intent, damage: damage(intent.damage) };
    case 'defend': return { ...intent, block: block(intent.block) };
    case 'attack_defend': return { ...intent, damage: damage(intent.damage), block: block(intent.block) };
    case 'multi_attack': return { ...intent, damage: damage(intent.damage) };
    case 'drain': return { ...intent, damage: damage(intent.damage) };
    case 'charge': return { ...intent, damage: damage(intent.damage) };
    default: return intent;
  }
}

export type EnemyMove = {
  id: string;
  /** Relative weight for random pick */
  weight: number;
  intent: EnemyIntent;
};

export type EnemyPattern = {
  id: string;
  name: string;
  atk: number;
  def: number;
  hp: number;
  moves: EnemyMove[];
};

export type IntentVisual = {
  glyph: string;
  color: string;
  /** Short advice for the player */
  tip: string;
};

/** Soft starter — single hits, soft armor, small buffs. */
export const SLIME_PATTERN: EnemyPattern = {
  id: 'test_slime',
  name: "Slime",
  atk: 8,
  def: 3,
  hp: 24,
  moves: [
    { id: 'tackle', weight: 3, intent: { kind: 'attack', damage: 6 } },
    { id: 'gel_armor', weight: 2, intent: { kind: 'defend', block: 5 } },
    {
      id: 'slime_bash',
      weight: 2,
      intent: { kind: 'attack_defend', damage: 4, block: 3 },
    },
    { id: 'ferment', weight: 1, intent: { kind: 'buff', atk: 2 } },
  ],
};

/** Glass cannon — high chip, little armor. */
export const BAT_PATTERN: EnemyPattern = {
  id: 'cave_bat',
  name: "Cave Bat",
  atk: 11,
  def: 1,
  hp: 18,
  moves: [
    { id: 'swoop', weight: 3, intent: { kind: 'attack', damage: 8 } },
    { id: 'shriek', weight: 2, intent: { kind: 'buff', atk: 2 } },
    {
      id: 'wing_rake',
      weight: 2,
      intent: { kind: 'multi_attack', hits: 2, damage: 4 },
    },
    { id: 'hover', weight: 1, intent: { kind: 'defend', block: 3 } },
  ],
};

/** Ember mite — chip through armor while self-buffing. */
export const MITE_PATTERN: EnemyPattern = {
  id: 'ember_mite',
  name: "Ember Mite",
  atk: 7,
  def: 5,
  hp: 22,
  moves: [
    {
      id: 'cinder_bite',
      weight: 3,
      intent: { kind: 'attack_defend', damage: 5, block: 4 },
    },
    { id: 'spark', weight: 2, intent: { kind: 'attack', damage: 6 } },
    { id: 'ash_shell', weight: 2, intent: { kind: 'defend', block: 7 } },
    { id: 'kindle', weight: 1, intent: { kind: 'buff', atk: 3 } },
  ],
};

/** Ruin gnoll — slow pressure, heavy swings. */
export const GNOLL_PATTERN: EnemyPattern = {
  id: 'ruin_gnoll',
  name: "Ruin Gnoll",
  atk: 10,
  def: 7,
  hp: 28,
  moves: [
    { id: 'cleave', weight: 3, intent: { kind: 'attack', damage: 9 } },
    { id: 'raise_shield', weight: 2, intent: { kind: 'defend', block: 8 } },
    {
      id: 'bash_guard',
      weight: 2,
      intent: { kind: 'attack_defend', damage: 6, block: 5 },
    },
    { id: 'war_cry', weight: 1, intent: { kind: 'buff', atk: 2 } },
  ],
};

/**
 * Elite — mid kit: pierce multi-hit, armor break feel, no full boss charge.
 */
export const ELITE_PATTERN: EnemyPattern = {
  id: 'test_elite',
  name: "Stone Captain",
  atk: 13,
  def: 6,
  hp: 36,
  moves: [
    {
      id: 'halberd_sweep',
      weight: 3,
      intent: { kind: 'multi_attack', hits: 2, damage: 5 },
    },
    {
      id: 'shield_bash',
      weight: 2,
      intent: { kind: 'attack_defend', damage: 7, block: 6 },
    },
    { id: 'tower_guard', weight: 2, intent: { kind: 'defend', block: 10 } },
    {
      id: 'blood_tax',
      weight: 2,
      intent: { kind: 'drain', damage: 6, heal: 5 },
    },
    { id: 'captain_rally', weight: 1, intent: { kind: 'buff', atk: 3 } },
  ],
};

/**
 * Boss — multi-hit, drain, charge nuke.
 * Not a scaled slime table.
 */
export const BOSS_PATTERN: EnemyPattern = {
  id: 'test_boss',
  name: "Outland Guardian",
  atk: 18,
  def: 10,
  hp: 50,
  moves: [
    {
      id: 'twin_crush',
      weight: 3,
      intent: { kind: 'multi_attack', hits: 2, damage: 7 },
    },
    { id: 'iron_wall', weight: 2, intent: { kind: 'defend', block: 12 } },
    {
      id: 'blood_drain',
      weight: 2,
      intent: { kind: 'drain', damage: 9, heal: 8 },
    },
    {
      id: 'core_charge',
      weight: 2,
      intent: { kind: 'charge', damage: 20 },
    },
    { id: 'rage', weight: 1, intent: { kind: 'buff', atk: 3 } },
  ],
};

/** Synthetic move id after a charge resolves (not in pattern.moves). */
export const CHARGED_RELEASE_MOVE_ID = 'charged_release';

const PATTERN_BY_ID: Record<string, EnemyPattern> = {
  [SLIME_PATTERN.id]: SLIME_PATTERN,
  [BAT_PATTERN.id]: BAT_PATTERN,
  [MITE_PATTERN.id]: MITE_PATTERN,
  [GNOLL_PATTERN.id]: GNOLL_PATTERN,
  [ELITE_PATTERN.id]: ELITE_PATTERN,
  [BOSS_PATTERN.id]: BOSS_PATTERN,
};

export function patternByEnemyId(id: string): EnemyPattern {
  return PATTERN_BY_ID[id] ?? SLIME_PATTERN;
}

export function formatIntent(intent: EnemyIntent, atkBonus = 0): string {
  switch (intent.kind) {
    case 'attack':
      return `Attack ${intent.damage + atkBonus}`;
    case 'defend':
      return `Block ${intent.block}`;
    case 'buff':
      return `Buff ATK +${intent.atk}`;
    case 'attack_defend':
      return `Attack ${intent.damage + atkBonus} · Block ${intent.block}`;
    case 'multi_attack':
      return `Multi-hit ×${intent.hits} (each ${intent.damage + atkBonus})`;
    case 'drain':
      return `Drain ${intent.damage + atkBonus} / Heal ${intent.heal}`;
    case 'charge':
      return `Charge → ${intent.damage + atkBonus}`;
  }
}

export function intentVerb(intent: EnemyIntent): string {
  switch (intent.kind) {
    case 'attack':
      return "Attack";
    case 'defend':
      return "Block";
    case 'buff':
      return "Buff";
    case 'attack_defend':
      return "Attack & block";
    case 'multi_attack':
      return "Multi-hit";
    case 'drain':
      return "Drain";
    case 'charge':
      return "Charge";
  }
}

/** Glyph / color / tip for the intent banner. */
export function intentVisual(
  intent: EnemyIntent,
  atkBonus = 0,
): IntentVisual {
  switch (intent.kind) {
    case 'attack':
      return {
        glyph: 'ATK',
        color: '#c97878',
        tip: `Incoming: ${intent.damage + atkBonus} damage. Flip a set monster for block, or heal.`,
      };
    case 'defend':
      return {
        glyph: 'DEF',
        color: '#7a9ec9',
        tip: `Gains ${intent.block} block. Attack before it guards.`,
      };
    case 'buff':
      return {
        glyph: 'BUFF',
        color: '#c9a87a',
        tip: `Gains +${intent.atk} ATK. Prepare more block.`,
      };
    case 'attack_defend':
      return {
        glyph: 'A+D',
        color: '#b87a9e',
        tip: `Attack ${intent.damage + atkBonus} damage and gains ${intent.block} block.`,
      };
    case 'multi_attack': {
      const per = intent.damage + atkBonus;
      const total = per * intent.hits;
      return {
        glyph: `×${intent.hits}`,
        color: '#e07070',
        tip: `Hits ${intent.hits} × ${per} (up to ${total}). Block is consumed by each hit.`,
      };
    }
    case 'drain':
      return {
        glyph: 'DRN',
        color: '#9b6bb8',
        tip: `Deals ${intent.damage + atkBonus} damage and heals ${intent.heal} HP.`,
      };
    case 'charge':
      return {
        glyph: 'CHG',
        color: '#d4a017',
        tip: `Charging: ${intent.damage + atkBonus} damage next turn. Prepare block or healing.`,
      };
  }
}

/** True if this intent will deal LP damage when resolved. */
export function intentDealsDamage(intent: EnemyIntent): boolean {
  return (
    intent.kind === 'attack' ||
    intent.kind === 'attack_defend' ||
    intent.kind === 'multi_attack' ||
    intent.kind === 'drain'
  );
}
