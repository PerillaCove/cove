import { describe, expect, it } from "vitest";
import { buildCacaoSkeleton } from "./cacao";
import { evaluateSkeleton } from "./skeleton";
describe("established cacao", () => {
  it("retains its seeded branching form through renewal", () => {
    const skeleton = buildCacaoSkeleton(7);
    expect(buildCacaoSkeleton(7)).toEqual(skeleton);
    expect(buildCacaoSkeleton(8)).not.toEqual(skeleton);
    expect(skeleton.axes.some((axis) => axis.kind === "fan")).toBe(true);
    expect(skeleton.height).toBeGreaterThan(2);
    expect(evaluateSkeleton(skeleton, 1000.37)).toEqual(
      evaluateSkeleton(skeleton, 0),
    );
  });
});
