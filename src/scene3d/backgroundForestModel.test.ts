import { describe, expect, it } from "vitest";
import { buildBackdropTrees } from "./backgroundForestModel";
import { TERRAIN_HALF_EXTENT } from "./sceneBounds";

describe("background forest model", () => {
  it("builds the requested deterministic population across three depths", () => {
    const trees = buildBackdropTrees(84);

    expect(trees).toEqual(buildBackdropTrees(84));
    expect(trees).toHaveLength(84);
    expect(new Set(trees.map((tree) => tree.seed)).size).toBe(84);
    expect(new Set(trees.map((tree) => tree.depthBand))).toEqual(
      new Set([0, 1, 2]),
    );
  });

  it("grounds every depth band inside the terrain mesh", () => {
    for (const tree of buildBackdropTrees(84)) {
      expect(Math.abs(tree.x)).toBeLessThan(TERRAIN_HALF_EXTENT);
      expect(Math.abs(tree.z)).toBeLessThan(TERRAIN_HALF_EXTENT);
    }
  });

  it("thins quality tiers without moving or changing surviving trees", () => {
    const high = buildBackdropTrees(84);
    expect(buildBackdropTrees(64)).toEqual(high.slice(0, 64));
    expect(buildBackdropTrees(44)).toEqual(high.slice(0, 44));
    expect(
      buildBackdropTrees(44)
        .slice(0, 3)
        .map((tree) => tree.depthBand),
    ).toEqual([0, 1, 2]);
  });
});
