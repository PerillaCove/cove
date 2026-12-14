import { describe, expect, it } from "vitest";
import { SCENE_PLACEMENTS, SCENE_SPECIES } from "../scene3d/layout";
import { createCoveSession } from "./simulation";
import { ELEMENT_IDS } from "./math";
import { capacityFootprintAt, matureCapacityDensity } from "./profiles";

describe("living participant profiles", () => {
  it("includes every registered species in the clearing's exchange", () => {
    const participants = Object.values(createCoveSession().current.placements);
    const active = participants.filter((p) =>
      ELEMENT_IDS.some((element) => p.elements[element].capacity > 0),
    );
    expect(new Set(active.map((p) => p.species))).toEqual(
      new Set(SCENE_SPECIES),
    );
  });

  it("gives every designed participant finite elemental capacity and reach", () => {
    for (const placement of SCENE_PLACEMENTS) {
      const density = matureCapacityDensity(placement.species);
      for (const element of ELEMENT_IDS) {
        expect(density[element]).toBeGreaterThan(0);
        const footprint = capacityFootprintAt(placement, element);
        expect(footprint.radius).toBeGreaterThan(0);
        expect(footprint.density).toBeGreaterThan(0);
      }
    }
  });

  it("gives each participant one physical reach across all four ledgers", () => {
    for (const placement of SCENE_PLACEMENTS) {
      const radii = ELEMENT_IDS.map(
        (element) => capacityFootprintAt(placement, element).radius,
      );
      expect(new Set(radii).size).toBe(1);
    }
  });
});
