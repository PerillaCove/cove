import { describe, expect, it } from "vitest";
import { BANANA_LEAVES, buildBananaSkeleton } from "./banana";
import { DURIAN_LEAVES, buildDurianSkeleton } from "./durian";
import { createLeafSystem } from "./leafSystem";
import { makeRng } from "./rng";
import { evaluateSkeleton } from "./skeleton";

describe("leaf systems", () => {
  it("keeps a crown's architectural leaves when the rendering tier changes", () => {
    const skeleton = buildBananaSkeleton(41);
    const system = createLeafSystem(
      { kind: "crown", params: BANANA_LEAVES },
      skeleton,
      makeRng(41),
    );
    const poses = evaluateSkeleton(skeleton, 0.7);
    const matrices = new Float32Array(system.capacity * 16);
    const colors = new Float32Array(system.capacity * 3);
    const full = system.write(poses, 0.7, matrices, colors, 1);
    expect(full).toBeGreaterThan(0);
    expect(system.write(poses, 0.7, matrices, colors, 0.35)).toBe(full);
  });

  it("renews host geometry only for soft stems", () => {
    const skeleton = buildDurianSkeleton(4);
    const system = createLeafSystem(
      { kind: "slots", params: DURIAN_LEAVES },
      skeleton,
      makeRng(4).fork(1),
    );
    // Only soft stems need their host geometry renewed.
    expect(system.renewingStructure).toBe(false);
    expect(
      createLeafSystem(
        { kind: "crown", params: BANANA_LEAVES },
        buildBananaSkeleton(4),
        makeRng(4).fork(1),
      ).renewingStructure,
    ).toBe(true);
  });
});
