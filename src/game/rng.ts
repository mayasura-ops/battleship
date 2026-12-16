/** A random-number source returning values in [0, 1), like `Math.random`. */
export type Rng = () => number;

/** Deterministic RNG (mulberry32) so tests and games can be reproduced from a seed. */
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [0, upperExclusive). */
export function nextInt(rng: Rng, upperExclusive: number): number {
  if (!Number.isInteger(upperExclusive) || upperExclusive <= 0) {
    throw new RangeError(`nextInt bound must be a positive integer, got ${upperExclusive}`);
  }
  const value = Math.floor(rng() * upperExclusive);
  // Clamp in case a custom RNG returns exactly 1.
  return Math.min(value, upperExclusive - 1);
}

/** Uniformly pick an element from a non-empty list. */
export function pickRandom<T>(rng: Rng, items: readonly T[]): T {
  if (items.length === 0) {
    throw new Error('pickRandom called with an empty list');
  }
  return items[nextInt(rng, items.length)] as T;
}
