import { describe, expect, it } from "vitest";
import { buildJackfruitSkeleton } from "./jackfruit";
import { evaluateSkeleton } from "./skeleton";
describe("established jackfruit", () => {
  it("retains its seeded branching form through renewal", () => {
    const skeleton = buildJackfruitSkeleton(7);
    expect(buildJackfruitSkeleton(7)).toEqual(skeleton);
    expect(buildJackfruitSkeleton(8)).not.toEqual(skeleton);
    expect(skeleton.axes.some((axis) => axis.kind === "limb")).toBe(true);
    expect(skeleton.height).toBeGreaterThan(2);
    expect(evaluateSkeleton(skeleton, 1000.37)).toEqual(
      evaluateSkeleton(skeleton, 0),
    );
  });
});
