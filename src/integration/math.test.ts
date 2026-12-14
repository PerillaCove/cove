import { describe, expect, it } from "vitest";
import {
  aggregateTurnover,
  measureTurnover,
  interpolateTurnover,
} from "./math";

describe("integration turnover", () => {
  it("keeps integration scale-free while matched turnover preserves scale", () => {
    const tiny = measureTurnover(0.01, 0.01);
    const abundant = measureTurnover(100, 100);

    expect(tiny.integration).toBe(1);
    expect(abundant.integration).toBe(1);
    expect(tiny.matched).toBeCloseTo(0.01);
    expect(abundant.matched).toBeCloseTo(100);
  });

  it("treats supply and capacity mismatch symmetrically without hiding direction", () => {
    const supplyHeavy = measureTurnover(8, 2);
    const capacityHeavy = measureTurnover(2, 8);

    expect(supplyHeavy.integration).toBe(capacityHeavy.integration);
    expect(supplyHeavy.unreceivedSupply).toBe(6);
    expect(supplyHeavy.waitingCapacity).toBe(0);
    expect(capacityHeavy.unreceivedSupply).toBe(0);
    expect(capacityHeavy.waitingCapacity).toBe(6);
  });

  it("uses the same law after regrouping cells or time steps", () => {
    const leaves = [
      measureTurnover(4, 3),
      measureTurnover(1, 2),
      measureTurnover(5, 5),
    ];
    const direct = aggregateTurnover(leaves);
    const recursive = aggregateTurnover([
      aggregateTurnover(leaves.slice(0, 2)),
      leaves[2],
    ]);

    expect(recursive).toEqual(direct);
    expect(direct.integration).toBeCloseTo(
      direct.matched / (direct.matched + direct.remainder),
    );
  });

  it("lets inactive observations disappear from aggregation", () => {
    const inactive = measureTurnover(0, 0);
    const active = measureTurnover(2, 2);

    expect(inactive.active).toBe(false);
    expect(aggregateTurnover([inactive, active])).toEqual(active);
  });

  it("interpolates credited amounts without matching surplus across places or time", () => {
    const before = aggregateTurnover([
      measureTurnover(4, 0),
      measureTurnover(0, 4),
    ]);
    const after = aggregateTurnover([
      measureTurnover(2, 2),
      measureTurnover(1, 3),
    ]);
    const halfway = interpolateTurnover(before, after, 0.5);
    expect(halfway).toMatchObject({
      matched: 1.5,
      unreceivedSupply: 2,
      waitingCapacity: 3,
      supply: 3.5,
      capacity: 4.5,
      remainder: 5,
    });
    expect(halfway.integration).toBeCloseTo(1.5 / 6.5, 12);
    expect(interpolateTurnover(before, after, -1)).toEqual(before);
    expect(interpolateTurnover(before, after, 2)).toEqual(after);
    expect(
      interpolateTurnover(measureTurnover(0, 0), measureTurnover(0, 0), 0.5)
        .active,
    ).toBe(false);
  });
});
