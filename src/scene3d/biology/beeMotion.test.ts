import { describe, expect, it } from "vitest";
import { createBeeFlight, type BeeTarget } from "./beeMotion";

const target: BeeTarget = { id: "credited-flower", position: [2, 1, 0] };
describe("bee visits follow existing exchanges", () => {
  it("travels continuously and acknowledges only a currently credited flower", () => {
    const flight = createBeeFlight([0, 1, 0], 4);
    expect(flight.sample(0, [target]).visit).toBeNull();
    const before = flight.sample(0.5, [target]);
    const after = flight.sample(0.501, []);
    expect(
      Math.hypot(...after.position.map((v, i) => v - before.position[i])),
    ).toBeLessThan(0.01);
    expect(flight.sample(2.5, []).visit).toBeNull();
    const credited = createBeeFlight([0, 1, 0], 4);
    credited.sample(0, [target]);
    expect(credited.sample(2.5, [target]).visit).toBe(target.id);
  });

  it("holds its pose while paused and returns no visit without supply", () => {
    const flight = createBeeFlight([0, 1, 0], 4);
    flight.sample(0, [target]);
    const pose = flight.sample(0.75, [target]);
    expect(flight.sample(0.75, [target])).toEqual(pose);
    const idle = createBeeFlight([0, 1, 0], 4);
    for (const time of [0, 1, 2, 6, 12]) {
      const sample = idle.sample(time, []);
      expect(sample.visit).toBeNull();
      expect(sample.position.every(Number.isFinite)).toBe(true);
      expect(Math.hypot(sample.position[0], sample.position[2])).toBeLessThan(
        1,
      );
    }
  });
});
