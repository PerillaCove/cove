import { describe, expect, it } from "vitest";
import { COVE, isWater, keepOnLand, shoreDistance } from "./coast";
import { terrainHeight } from "./terrain";
import { buildBackdropTrees } from "./backgroundForestModel";

describe("shared coastline", () => {
  it("agrees with the terrain throughout the bay, entrance and sea", () => {
    for (let z = -65; z <= 30; z += 1.7) {
      for (let x = -60; x <= 60; x += 1.7) {
        expect(isWater(x, z)).toBe(terrainHeight(x, z) < COVE.waterLevel);
      }
    }
  });

  it("leaves dry ground alone and finds land from the basin, throat and sea", () => {
    expect(keepOnLand(-20, 4, 1)).toEqual([-20, 4]);
    for (const point of [
      [COVE.x, COVE.z],
      [12, -32],
      [14, -60],
    ]) {
      const [x, z] = keepOnLand(point[0], point[1], 1.2);
      expect(Number.isFinite(x) && Number.isFinite(z)).toBe(true);
      expect(shoreDistance(x, z)).toBeGreaterThanOrEqual(1.2);
    }
  });

  it("stays on the home bank even when the requested endpoint is on the opposite bank", () => {
    const home = [-3, -32] as const;
    const [x, z] = keepOnLand(28, -32, 1.2, home);
    expect(x).toBeLessThan(12);
    for (let t = 0; t <= 1; t += 0.01) {
      expect(
        isWater(home[0] + (x - home[0]) * t, home[1] + (z - home[1]) * t, 1.19),
      ).toBe(false);
    }
  });

  it("roots every backdrop quality prefix on dry terrain", () => {
    const trees = buildBackdropTrees(84);
    for (const tree of trees) {
      expect(isWater(tree.x, tree.z, 2.9)).toBe(false);
    }
    expect(buildBackdropTrees(44)).toEqual(trees.slice(0, 44));
  });
});
