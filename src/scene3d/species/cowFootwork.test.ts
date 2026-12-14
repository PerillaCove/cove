import { expect, it } from "vitest";
import { createFootwork } from "./footwork";

it("walks forward in four successive beats, with each hind hoof followed by the fore hoof on its side", () => {
  const feet = createFootwork("cow");
  const lifted: string[] = [];
  for (let frame = 0; frame < 900; frame++) {
    const planted = feet.contacts.map((f) => f.grounded);
    feet.advance(0, frame * 0.005, 0, 1 / 60, () => 0);
    feet.contacts.forEach((f, i) => {
      if (planted[i] && !f.grounded) lifted.push(f.name);
    });
  }
  const cycle = ["hindL", "foreL", "hindR", "foreR"];
  const first = cycle.indexOf(lifted[0]);
  expect(lifted.length).toBeGreaterThan(12);
  expect(lifted).toEqual(lifted.map((_, i) => cycle[(first + i) % 4]));
});

it("keeps supporting hooves planted through slow translation, turns and stops", () => {
  const feet = createFootwork("cow");
  const ground = (x: number, z: number) => x * 0.025 + z * 0.065;
  let travel = 0,
    heading = 0,
    steps = 0,
    plantedFrames = 0;
  for (let i = 0; i < 600; i++) {
    if (i < 420) {
      travel += 0.004;
      heading += 0.001;
    }
    const before = feet.contacts.map((f) => ({
      grounded: f.grounded,
      x: f.position.x,
      z: f.position.z,
    }));
    feet.advance(0, travel, heading, 1 / 60, ground);
    for (const [n, f] of feet.contacts.entries()) {
      if (i && before[n].grounded && f.grounded) {
        expect(f.position.x).toBe(before[n].x);
        expect(f.position.z).toBe(before[n].z);
        expect(f.position.y).toBeCloseTo(
          ground(f.position.x, f.position.z) + 0.06,
        );
        plantedFrames++;
      }
      if (!before[n].grounded && f.grounded) steps++;
    }
    expect(
      feet.contacts.filter((f) => f.grounded).length,
    ).toBeGreaterThanOrEqual(2);
  }
  expect(steps).toBeGreaterThan(8);
  expect(plantedFrames).toBeGreaterThan(1000);
  expect(feet.contacts.every((f) => f.grounded)).toBe(true);
});
