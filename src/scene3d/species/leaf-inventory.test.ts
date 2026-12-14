import { describe, expect, it } from "vitest";
import { buildTreeOrgans } from "./treeOrgans";
import { createLeafSystem } from "./leafSystem";
import { TREE_DEFINITIONS } from "./treePresets";
import { evaluateSkeleton } from "./skeleton";
import { makeRng } from "./rng";

describe.each(["durian", "cacao", "jackfruit"] as const)(
  "%s canonical leaves",
  (species) => {
    it("writes the available buffer prefix without changing the modeled inventory", () => {
      const definition = TREE_DEFINITIONS[species];
      const skeleton = definition.buildSkeleton(9);
      const organs = buildTreeOrgans(
        skeleton,
        definition.leaves,
        definition.fruit,
      );
      const before = structuredClone(organs.leaves);
      const writer = createLeafSystem(
        definition.leaves,
        skeleton,
        makeRng(9).fork(1),
        organs.leaves,
      );
      const poses = evaluateSkeleton(skeleton);
      const fullMatrices = new Float32Array(organs.leaves.length * 16);
      const fullColors = new Float32Array(organs.leaves.length * 3);
      expect(organs.leaves.length).toBeGreaterThan(12);
      for (const rotation of [0, 0.23, 0.7, 4.91]) {
        expect(writer.write(poses, rotation, fullMatrices, fullColors)).toBe(
          organs.leaves.length,
        );
        for (const [matrixSize, colorSize] of [
          [0, 30],
          [160, 0],
          [5 * 16 + 7, 12 * 3 + 1],
          [12 * 16 + 7, 5 * 3 + 1],
        ]) {
          const matrices = new Float32Array(matrixSize).fill(-123);
          const colors = new Float32Array(colorSize).fill(-123);
          const capacity = Math.min(
            Math.floor(matrixSize / 16),
            Math.floor(colorSize / 3),
          );
          expect(writer.write(poses, rotation, matrices, colors)).toBe(
            capacity,
          );
          expect(matrices.slice(0, capacity * 16)).toEqual(
            fullMatrices.slice(0, capacity * 16),
          );
          expect(colors.slice(0, capacity * 3)).toEqual(
            fullColors.slice(0, capacity * 3),
          );
          expect([...matrices.slice(capacity * 16)]).toEqual(
            Array(matrixSize - capacity * 16).fill(-123),
          );
          expect([...colors.slice(capacity * 3)]).toEqual(
            Array(colorSize - capacity * 3).fill(-123),
          );
        }
        expect(writer.write(poses, rotation, fullMatrices, fullColors)).toBe(
          organs.leaves.length,
        );
      }
      expect(organs.leaves).toEqual(before);
    });
  },
);
