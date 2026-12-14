import { expect, it } from "vitest";
import { isWater } from "./coast";
import { rockCoverAt } from "./coastalRockModel";
import { bankTrees } from "./woodedBanks";

it("roots bank trees on land outside the buried rock footprints", () => {
  expect(bankTrees.length).toBeGreaterThan(0);
  for (const { x, z } of bankTrees) {
    expect(isWater(x, z) || rockCoverAt(x, z)).toBe(false);
  }
});
