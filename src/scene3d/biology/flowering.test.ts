import { describe, expect, it } from "vitest";
import type { ScenePlacement } from "../layout";
import {
  buildFlowerSlots,
  flowerStageAt,
  receptiveFlowerCapacityAt,
  pollinationForCycle,
} from "./flowering";

const covePear: ScenePlacement = {
  hotspotId: "cove_pear",
  species: "cove_pear",
  seed: 127,
  position: [20, 0, -9],
  markerOffset: [0, 2, 0],
  scale: 0.85,
};

describe("flowering phenology", () => {
  it("builds stable flower slots from placement data alone", () => {
    const first = buildFlowerSlots([covePear]);
    const second = buildFlowerSlots([covePear]);

    expect(first).toEqual(second);
    expect(first.length).toBeGreaterThan(2);
    expect(new Set(first.map((slot) => slot.id)).size).toBe(first.length);
    expect(first.every((slot) => slot.placementKey === "cove_pear:0")).toBe(
      true,
    );
  });

  it("moves smoothly from bud to receptive flower to fruit", () => {
    const bud = flowerStageAt("cove_pear", 0.08, 1);
    const open = flowerStageAt("cove_pear", 0.3, 1);
    const fade = flowerStageAt("cove_pear", 0.58, 1);
    const fruit = flowerStageAt("cove_pear", 0.76, 1);

    expect(bud.bud).toBeGreaterThan(0);
    expect(open.receptive).toBeGreaterThan(0.8);
    expect(fade.flower).toBeGreaterThan(0);
    expect(fruit.fruit).toBeGreaterThan(0);
  });

  it("opens reception through its local rotation", () => {
    const slot = buildFlowerSlots([covePear])[0];
    expect(receptiveFlowerCapacityAt(slot, 1 - slot.phaseOffset)).toBe(0);
    expect(
      receptiveFlowerCapacityAt(slot, 1.3 - slot.phaseOffset),
    ).toBeGreaterThan(0.8);
  });
  it("never credits a fruit with pollen from another rotation", () => {
    const slot = buildFlowerSlots([covePear])[0];
    const memory = { cycle: 2, fill: 0.8 };
    expect(pollinationForCycle(slot, 2.7 - slot.phaseOffset, memory)).toBe(0.8);
    expect(pollinationForCycle(slot, 3.7 - slot.phaseOffset, memory)).toBe(0);
    expect(pollinationForCycle(slot, 1.7 - slot.phaseOffset, memory)).toBe(0);
  });
});
