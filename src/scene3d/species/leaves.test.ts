import { describe, expect, it } from "vitest";
import { DURIAN_LEAVES, buildDurianSkeleton } from "./durian";
import { CACAO_LEAVES, buildCacaoSkeleton } from "./cacao";
import { JACKFRUIT_LEAVES, buildJackfruitSkeleton } from "./jackfruit";
import { evaluateSkeleton } from "./skeleton";
import { buildLeafSlots, writeLeafInstances } from "./leaves";
import { makeRng } from "./rng";
import { QUALITY_PRESETS, QUALITY_TIERS } from "../quality";

const cases = [
  ["durian", buildDurianSkeleton(9), DURIAN_LEAVES],
  ["cacao", buildCacaoSkeleton(9), CACAO_LEAVES],
  ["jackfruit", buildJackfruitSkeleton(9), JACKFRUIT_LEAVES],
] as const;

describe.each(cases)("%s leaves", (_name, skeleton, params) => {
  const slots = buildLeafSlots(skeleton, params, makeRng(9));
  const matrices = new Float32Array(params.populationLimit * 16);
  const colors = new Float32Array(params.populationLimit * 3);

  it("keeps the active count under the instancing budget and the slots stable per seed", () => {
    expect(buildLeafSlots(skeleton, params, makeRng(9))).toEqual(slots);
    for (const rotations of [1, 5, 12, 25, 40]) {
      const count = writeLeafInstances(
        skeleton,
        evaluateSkeleton(skeleton, rotations),
        slots,
        rotations,
        params,
        matrices,
        colors,
      );
      expect(count).toBeLessThanOrEqual(params.populationLimit);
    }
  });

  it("writes finite matrices and colours for every active instance", () => {
    const rotations = 12;
    const poses = evaluateSkeleton(skeleton, rotations);
    const count = writeLeafInstances(
      skeleton,
      poses,
      slots,
      rotations,
      params,
      matrices,
      colors,
    );
    for (let i = 0; i < count * 16; i += 1) {
      expect(Number.isFinite(matrices[i])).toBe(true);
    }
    for (let i = 0; i < count * 3; i += 1) {
      expect(colors[i]).toBeGreaterThanOrEqual(0);
      expect(colors[i]).toBeLessThanOrEqual(1.2);
    }
    // Every instance carries a real translation above the ground.
    for (let i = 0; i < count; i += 1) {
      expect(matrices[i * 16 + 13]).toBeGreaterThan(0);
    }
  });
});

it("respects a backing buffer smaller than the population limit", () => {
  const skeleton = buildDurianSkeleton(9);
  const slots = buildLeafSlots(skeleton, DURIAN_LEAVES, makeRng(9));
  const capacity = 400;
  const matrices = new Float32Array(capacity * 16);
  const colors = new Float32Array(capacity * 3);
  const count = writeLeafInstances(
    skeleton,
    evaluateSkeleton(skeleton, 28),
    slots,
    28,
    DURIAN_LEAVES,
    matrices,
    colors,
  );
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThanOrEqual(capacity);
  expect(matrices.subarray(0, count * 16).every(Number.isFinite)).toBe(true);
  expect(colors.subarray(0, count * 3).every(Number.isFinite)).toBe(true);
});

// Quality changes are a rendering concern, not earned leaf loss.
it.each(cases)(
  "preserves %s leaf instances when the renderer changes tier",
  (_name, skeleton, params) => {
    const slots = buildLeafSlots(skeleton, params, makeRng(9));
    const poses = evaluateSkeleton(skeleton);
    const samples = QUALITY_TIERS.map((tier) => {
      const matrices = new Float32Array(params.populationLimit * 16);
      const colors = new Float32Array(params.populationLimit * 3);
      const count = writeLeafInstances(
        skeleton,
        poses,
        slots,
        0.23,
        params,
        matrices,
        colors,
        QUALITY_PRESETS[tier].leafDetail,
      );
      return { count, matrices: matrices.slice(0, count * 16) };
    });
    for (const sample of samples.slice(1)) {
      expect(sample.count).toBe(samples[0].count);
      expect(sample.matrices).toEqual(samples[0].matrices);
    }
  },
);
