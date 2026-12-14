import { describe, expect, it } from "vitest";
import { makeRng } from "./rng";

describe("seeded random stream", () => {
  it("yields the same sequence for the same seed and a different one otherwise", () => {
    const draw = (seed: number) => {
      const rng = makeRng(seed);
      return Array.from({ length: 8 }, () => rng.next());
    };

    expect(draw(3)).toEqual(draw(3));
    expect(draw(3)).not.toEqual(draw(4));
  });

  it("stays inside the requested bounds", () => {
    const rng = makeRng(11);
    for (let i = 0; i < 1000; i += 1) {
      const value = rng.range(2, 5);
      expect(value).toBeGreaterThanOrEqual(2);
      expect(value).toBeLessThan(5);
      const whole = rng.int(4);
      expect([0, 1, 2, 3]).toContain(whole);
    }
    expect(["a", "b"]).toContain(rng.pick(["a", "b"]));
  });

  it("forks streams that do not depend on the parent's draw order", () => {
    const first = makeRng(5);
    first.next();
    first.next();
    const forkedLate = first.fork(2);

    const second = makeRng(5);
    const forkedEarly = second.fork(2);

    expect(forkedLate.next()).toBe(forkedEarly.next());
    expect(makeRng(5).fork(2).next()).not.toBe(makeRng(5).fork(3).next());
  });
});
