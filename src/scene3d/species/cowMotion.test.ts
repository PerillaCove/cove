import { describe, expect, it } from "vitest";
import { advanceCowMotion, type CowMotionState } from "./cowMotion";
import { COVE, shoreDistance } from "../coast";
import { SCENE_PLACEMENTS } from "../layout";

const stateAt = (time: number): CowMotionState => ({
  time,
  stridePhase: 0,
  moveBlend: 0,
  graze: 0,
  lastX: 0,
  lastZ: 0,
  heading: 0,
  strideLength: 0.6,
  initialized: false,
});
const input = {
  position: [-13, 0, 7] as const,
  phase: 0.7,
  seed: 41,
  grazeRadius: 5,
};

describe("cow locomotion", () => {
  it("starts settled and takes strides only after moving", () => {
    const state = stateAt(0);
    advanceCowMotion(state, input, 1 / 30);
    expect(state.initialized).toBe(true);
    expect(state.stridePhase).toBe(0);
    expect(state.moveBlend).toBe(0);
    let strongestWalk = 0;
    for (let frame = 1; frame < 900; frame++) {
      state.time = frame / 30;
      advanceCowMotion(state, input, 1 / 30);
      strongestWalk = Math.max(strongestWalk, state.moveBlend);
    }
    expect(state.stridePhase).toBeGreaterThan(0);
    expect(strongestWalk).toBeGreaterThan(0);
  });
  it("grazes at a settled patch and raises its head before travelling", () => {
    const state = stateAt(0);
    let grazed = false;
    let travelled = false;
    for (let frame = 0; frame < 2400; frame++) {
      const previousStride = state.stridePhase;
      state.time = frame / 30;
      advanceCowMotion(state, input, 1 / 30);
      if (state.stridePhase !== previousStride) {
        travelled = true;
        expect(state.graze).toBeLessThan(0.5);
      }
      if (state.graze > 0.9) grazed = true;
    }
    expect(grazed && travelled).toBe(true);
  });
  it("cannot acquire a walking gait from elapsed time alone", () => {
    const state = stateAt(0);
    for (let frame = 0; frame < 180; frame++) {
      state.time = frame / 30;
      advanceCowMotion(state, { ...input, grazeRadius: 0 }, 1 / 30);
    }
    expect(state.lastX).toBe(-13);
    expect(state.lastZ).toBe(7);
    expect(state.stridePhase).toBe(0);
    expect(state.moveBlend).toBe(0);
  });
  it("keeps its path outside the cove even when its home is in the water", () => {
    const state = stateAt(0);
    state.lastX = COVE.x + 0.1;
    state.lastZ = COVE.z;
    const nearPond = { ...input, position: [COVE.x + 0.1, 0, COVE.z] as const };
    for (let frame = 0; frame < 900; frame++) {
      state.time = frame / 30;
      advanceCowMotion(state, nearPond, 1 / 30);
      expect(shoreDistance(state.lastX, state.lastZ)).toBeGreaterThanOrEqual(
        1.19,
      );
      expect(Number.isFinite(state.heading)).toBe(true);
    }
  });
  it("walks the placed shoreline paths without crossing water or jumping banks", () => {
    for (const placement of SCENE_PLACEMENTS.filter(
      (p) => p.species === "cow",
    )) {
      const state = stateAt(0);
      for (let frame = 0; frame < 3600; frame++) {
        const x = state.lastX,
          z = state.lastZ;
        state.time = frame / 30;
        advanceCowMotion(
          state,
          {
            ...input,
            position: placement.position,
            seed: placement.seed,
            grazeRadius: 6.5,
          },
          1 / 30,
        );
        expect(shoreDistance(state.lastX, state.lastZ)).toBeGreaterThanOrEqual(
          1.19,
        );
        if (frame > 0)
          expect(Math.hypot(state.lastX - x, state.lastZ - z)).toBeLessThan(
            0.04,
          );
      }
    }
  });
});
