import { describe, expect, it } from "vitest";
import { SCENE_PLACEMENTS } from "./layout";
import { markerHeight } from "./growth";
describe("established marker anchors", () => {
  it("keeps every anchor finite and scales it with its placement", () => {
    for (const placement of SCENE_PLACEMENTS) {
      const height = markerHeight({ ...placement, scale: 1 });
      expect(height).toBeGreaterThan(0);
      expect(Number.isFinite(height)).toBe(true);
      expect(markerHeight({ ...placement, scale: 2 })).toBeCloseTo(height * 2);
    }
  });
});
