import { expect, it } from "vitest";
import { pearFallPose } from "./pearFall";

it("starts at the hanging stem and supports the fruit on the bank after landing", () => {
  const position = { height: 2.5, tilt: 0.18, travel: 0 };
  expect(pearFallPose(0, 2.5, 0.4, 0.18, 0, position)).toEqual(position);
  expect(position.height).toBe(2.5);
  const early = pearFallPose(0.1, 2.5, 0.4, 0.18, 0, position).height;
  expect(early).toBeLessThan(2.5);
  expect(early).toBeGreaterThan(2.4);
  pearFallPose(4, 2.5, 0.4, 0.18, 0.12, position);
  expect(position.travel).toBeGreaterThan(0);
  expect(position.height).toBeGreaterThan(0);
  const settled = { ...position };
  expect(pearFallPose(6, 2.5, 0.4, 0.18, 0.12, position)).toEqual(settled);
});
