import { describe, expect, it } from "vitest";
import {
  QUALITY_PRESETS,
  QUALITY_TIERS,
  lowerTier,
  monitorBoundsFor,
  raiseTier,
} from "./quality";

describe("quality tiers", () => {
  it("steps down and up within the tier ladder", () => {
    expect(lowerTier("high")).toBe("medium");
    expect(lowerTier("medium")).toBe("low");
    expect(lowerTier("low")).toBe("low");
    expect(raiseTier("low")).toBe("medium");
    expect(raiseTier("high")).toBe("high");
  });

  it("spends less at every step down the ladder", () => {
    for (let i = 1; i < QUALITY_TIERS.length; i += 1) {
      const richer = QUALITY_PRESETS[QUALITY_TIERS[i - 1]];
      const leaner = QUALITY_PRESETS[QUALITY_TIERS[i]];
      expect(leaner.maxDpr).toBeLessThanOrEqual(richer.maxDpr);
      expect(leaner.shadowMapSize).toBeLessThanOrEqual(richer.shadowMapSize);
      expect(leaner.grassCount).toBeLessThanOrEqual(richer.grassCount);
      expect(leaner.backdropTreeCount).toBe(richer.backdropTreeCount);
      expect(leaner.beeCount).toBeLessThanOrEqual(richer.beeCount);
      expect(leaner.lightShafts).toBeLessThanOrEqual(richer.lightShafts);
      expect(leaner.leafDetail).toBeLessThanOrEqual(richer.leafDetail);
      expect(leaner.targetFps).toBeLessThanOrEqual(richer.targetFps);
      expect(leaner.shadowEveryNthFrame).toBeGreaterThanOrEqual(
        richer.shadowEveryNthFrame,
      );
      expect(leaner.displayStep).toBeGreaterThanOrEqual(richer.displayStep);
    }
  });

  it("bounds the monitor so a paced tier never reads as headroom, except low", () => {
    for (const tier of QUALITY_TIERS) {
      const [lower, upper] = monitorBoundsFor(tier);
      const target = QUALITY_PRESETS[tier].targetFps;
      expect(lower).toBeCloseTo(0.75 * target);
      if (tier === "low") expect(upper).toBeLessThan(target);
      else expect(upper).toBeGreaterThan(target);
    }
  });
});
