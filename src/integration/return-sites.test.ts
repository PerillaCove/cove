import { expect, it } from "vitest";
import { SCENE_PLACEMENTS } from "../scene3d/layout";
import { buildReturnSites } from "./return-sites";

it("gives every material account a finite ground anchor", () => {
  const sites = buildReturnSites(SCENE_PLACEMENTS, []);
  expect(sites.length).toBeGreaterThan(0);
  expect(sites.filter((site) => !site.position.every(Number.isFinite))).toEqual(
    [],
  );
});
