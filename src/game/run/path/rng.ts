/** Deterministic RNG for path generation (mulberry32). */
export type SeededRng = () => number;

export function mulberry32(seed: number): SeededRng {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickInt(rng: SeededRng, min: number, maxInclusive: number): number {
  return min + Math.floor(rng() * (maxInclusive - min + 1));
}

export function pickOne<T>(rng: SeededRng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]!;
}
