import { describe, expect, it } from "vitest";
import { BANANA_FRUIT, buildBananaSkeleton } from "./banana";
import { buildFruitSlots } from "./fruit";
import { makeRng } from "./rng";
import { axisPoint, evaluateSkeleton } from "./skeleton";
describe("renewing banana mat", () => {
  it("reuses four stems indefinitely and always keeps a standing mat", () => {
    for (const seed of [1, 7, 20]) {
      const skeleton = buildBananaSkeleton(seed);
      const stems = skeleton.axes.filter((axis) => axis.kind === "pseudostem");
      expect(stems).toHaveLength(4);
      for (let step = 0; step < 100; step++) {
        const rotation = step / 100;
        const poses = evaluateSkeleton(skeleton, rotation);
        expect(
          stems.filter((axis) => poses[axis.id].length > 0.5).length,
        ).toBeGreaterThanOrEqual(2);
        const repeated = evaluateSkeleton(skeleton, rotation + 1000);
        for (const axis of stems)
          expect(repeated[axis.id].length).toBeCloseTo(
            poses[axis.id].length,
            8,
          );
      }
      const slots = buildFruitSlots(skeleton, BANANA_FRUIT, makeRng(seed));
      expect(slots).toHaveLength(4);
      expect(new Set(slots.map((slot) => slot.axisId)).size).toBe(4);
    }
  });
});

it("keeps the fallen shoot in place as its tissue disappears", () => {
  const skeleton = buildBananaSkeleton(7);
  const shoot = skeleton.axes[0];
  const at = (rotation: number) => {
    const pose = evaluateSkeleton(skeleton, rotation)[0];
    return { pose, tip: axisPoint(shoot, pose, pose.length).position };
  };
  const landed = at(0.95),
    spent = at(0.995);
  expect(
    Math.hypot(spent.tip[0] - landed.tip[0], spent.tip[2] - landed.tip[2]),
  ).toBeLessThan(0.01);
  expect(Math.hypot(spent.tip[0], spent.tip[2])).toBeGreaterThan(
    shoot.maxLength * 0.85,
  );
  expect(spent.pose.radius).toBeLessThan(landed.pose.radius);
});
