import { describe, expect, it } from "vitest";
import { BANANA_LEAVES, buildBananaSkeleton } from "./banana";
import { writeCrownLeaves } from "./crownLeaves";
import { evaluateSkeleton } from "./skeleton";

describe("crown leaves", () => {
  it("writes finite leaves above the ground, within the budget, through repeated renewal", () => {
    const skeleton = buildBananaSkeleton(41);
    const matrices = new Float32Array(BANANA_LEAVES.capacity * 16);
    const colors = new Float32Array(BANANA_LEAVES.capacity * 3);
    let peak = 0;
    for (let rotations = 0; rotations <= 30; rotations += 0.1) {
      const poses = evaluateSkeleton(skeleton, rotations);
      const count = writeCrownLeaves(
        skeleton,
        poses,
        rotations,
        BANANA_LEAVES,
        matrices,
        colors,
      );
      expect(count).toBeLessThanOrEqual(BANANA_LEAVES.capacity);
      peak = Math.max(peak, count);
      for (let i = 0; i < count; i += 1) {
        for (let k = 0; k < 16; k += 1) {
          expect(Number.isFinite(matrices[i * 16 + k])).toBe(true);
        }
        for (let k = 0; k < 3; k += 1) {
          expect(colors[i * 3 + k]).toBeGreaterThanOrEqual(0);
          expect(colors[i * 3 + k]).toBeLessThanOrEqual(1);
        }
        const size = Math.hypot(...matrices.slice(i * 16 + 8, i * 16 + 11));
        if (size > 0) expect(matrices[i * 16 + 13]).toBeGreaterThan(0);
        else expect(matrices[i * 16 + 13]).toBeGreaterThanOrEqual(0);
      }
    }
    expect(peak).toBeGreaterThan(20);
  });
});
