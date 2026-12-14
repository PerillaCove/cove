import { Vector3 } from "three";
import { expect, it } from "vitest";
import { createWorldGraphics } from "./worldGraphics";

it("returns to the opening position when the viewport turns during an orbit", () => {
  const world = createWorldGraphics();
  const { camera } = world;
  const home = new Vector3(...camera.position);
  const position = home.clone();
  const target = new Vector3(...camera.target(16 / 9));
  camera.orbit(position, 0.5, target);
  expect(position.distanceTo(home)).toBeGreaterThan(0);
  target.set(...camera.target(9 / 16));
  camera.orbit(position, 1, target);
  expect(position.distanceTo(home)).toBeCloseTo(0);
  world.dispose();
});
