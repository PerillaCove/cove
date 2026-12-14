import { describe, expect, it } from "vitest";
import { closeStoreTurn, openStoreTurn } from "./storage";
const POND = { maxStock: 1, intake: 0.8, releaseShare: 0.25 };
describe("persistent stores", () => {
  it("releases only stock carried from an earlier round", () => {
    const empty = openStoreTurn(0, POND);
    expect(empty.released).toBe(0);
    const stocked = closeStoreTurn(empty, 0.6, POND);
    expect(stocked).toBeCloseTo(0.6);
    const next = openStoreTurn(stocked, POND);
    expect(next.released).toBeCloseTo(0.15);
    expect(next.stockAfterRelease + next.released).toBeCloseTo(stocked);
  });
  it("limits reception by intake and room, without creating received water", () => {
    const open = openStoreTurn(0.98, POND);
    expect(open.receivingCapacity).toBeLessThanOrEqual(POND.intake);
    expect(closeStoreTurn(open, 100, POND)).toBeLessThanOrEqual(1);
    expect(closeStoreTurn(open, 0, POND)).toBe(open.stockAfterRelease);
  });
});
