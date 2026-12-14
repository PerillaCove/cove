import { describe, expect, it } from "vitest";
import { buildDurianSkeleton } from "./durian";
import { evaluateSkeleton } from "./skeleton";
describe("established durian", () => {
  it("retains its seeded branching form through renewal", () => {
    const skeleton = buildDurianSkeleton(7);
    expect(buildDurianSkeleton(7)).toEqual(skeleton);
    expect(buildDurianSkeleton(8)).not.toEqual(skeleton);
    expect(skeleton.axes.some((axis) => axis.kind === "tier")).toBe(true);
    expect(skeleton.height).toBeGreaterThan(2);
    expect(evaluateSkeleton(skeleton, 1000.37)).toEqual(
      evaluateSkeleton(skeleton, 0),
    );
  });
});
