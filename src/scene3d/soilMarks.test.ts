// @vitest-environment node
import { expect, it } from "vitest";
import { createSoilTrail } from "./soilMarks";

it("leaves marks only after travelling, holds them on the ground, and lets them fade", () => {
  const trail = createSoilTrail({
    capacity: 4,
    spacing: 0.3,
    radius: 0.2,
    lifetime: 3,
  });
  trail.advance(0, 0, 0.1);
  for (let frame = 0; frame < 30; frame++) trail.advance(0, 0, 0.1);
  expect(trail.mesh.geometry.attributes.strength.array.some((v) => v > 0)).toBe(
    false,
  );
  trail.advance(0.4, 0, 0.1);
  expect(trail.mesh.geometry.attributes.strength.array.some((v) => v > 0)).toBe(
    true,
  );
  const ground = trail.mesh.geometry.attributes.position.array.slice();
  trail.advance(0.5, 0, 0.1);
  expect(trail.mesh.geometry.attributes.position.array).toEqual(ground);
  for (let frame = 0; frame < 31; frame++) trail.advance(0.5, 0, 0.1);
  expect(trail.mesh.geometry.attributes.strength.array.some((v) => v > 0)).toBe(
    false,
  );
  trail.dispose();
});

it("bounds a long walk and does not draw a trail across a discontinuous jump", () => {
  const trail = createSoilTrail({
    capacity: 4,
    spacing: 0.3,
    radius: 0.2,
    lifetime: 3,
  });
  const capacity = trail.mesh.geometry.attributes.position.count;
  for (let step = 0; step < 100; step++) trail.advance(step * 0.4, 0, 0.1);
  expect(trail.mesh.geometry.attributes.position.count).toBe(capacity);
  for (let frame = 0; frame < 31; frame++) trail.advance(39.6, 0, 0.1);
  trail.advance(100, 100, 0.1);
  expect(trail.mesh.geometry.attributes.strength.array.some((v) => v > 0)).toBe(
    false,
  );
  trail.dispose();
});
