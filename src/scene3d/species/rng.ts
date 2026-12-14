/**
 * Deterministic randomness for the species kit. Pure: no three.js, no
 * Math.random, so every skeleton, leaf slot and fruit slot is a function of
 * its seed and tests can pin the results.
 */

import { hash01 } from "../determinism";
export { GOLDEN_ANGLE, hash01 } from "../determinism";

export interface Rng {
  /** Next value in [0, 1). */
  next(): number;
  /** Uniform in [min, max). */
  range(min: number, max: number): number;
  /** Integer in [0, count). */
  int(count: number): number;
  pick<T>(items: readonly T[]): T;
  /** An independent stream that depends only on the seed and the label. */
  fork(label: number): Rng;
}

export function makeRng(seed: number): Rng {
  let counter = 0;
  const base = seed * 7.31 + 0.137;
  const rng: Rng = {
    next() {
      counter += 1;
      return hash01(base + counter * 1.6180339887);
    },
    range(min, max) {
      return min + (max - min) * rng.next();
    },
    int(count) {
      return Math.min(count - 1, Math.floor(rng.next() * count));
    },
    pick(items) {
      return items[rng.int(items.length)];
    },
    fork(label) {
      return makeRng(seed * 31.7 + label * 3.1 + 0.5);
    },
  };
  return rng;
}
