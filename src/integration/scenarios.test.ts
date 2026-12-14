import { describe, expect, it } from "vitest";
import { ELEMENT_IDS } from "./math";
import { buildCoveScenarios } from "./scenarios";
import { SCENE_PLACEMENTS, placementKey } from "../scene3d/layout";

const scenarios = buildCoveScenarios();
for (const session of Object.values(scenarios))
  for (let round = 0; round < 20; round++) session.advance();

describe("candidate cove guilds", () => {
  for (const [name, trajectory] of Object.entries(scenarios)) {
    it(`keeps the ${name} audition elementally legible`, () => {
      const state = trajectory.current;
      expect(Number.isFinite(state.total.integration)).toBe(true);
      expect(Number.isFinite(state.total.matched)).toBe(true);
      for (const element of ELEMENT_IDS) {
        expect(Number.isFinite(state.elements[element].integration)).toBe(true);
      }
    });
  }

  it("includes every living participant and reports the unscaled exchange ratio", () => {
    const mixed = scenarios.mixed.current;
    expect(Object.keys(mixed.placements).sort()).toEqual(
      SCENE_PLACEMENTS.map(placementKey).sort(),
    );
    const { matched, unreceivedSupply, waitingCapacity, integration } =
      mixed.total;
    expect(integration).toBeCloseTo(
      matched / (matched + unreceivedSupply + waitingCapacity),
      12,
    );
  });
});
