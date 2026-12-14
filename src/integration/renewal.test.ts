import { describe, expect, it } from "vitest";
import { createCoveSession } from "./simulation";
import { rotationAdvance } from "./renewal";
import { SCENE_PLACEMENTS, placementKey } from "../scene3d/layout";

const durian = SCENE_PLACEMENTS.find((p) => p.species === "durian")!;
const key = placementKey(durian);

describe("earned renewal", () => {
  it("earns rotations from the limiting exchange and shared rhythm", () => {
    expect(rotationAdvance([1, 1, 1, 1], "quick")).toBeGreaterThan(0);
    expect(rotationAdvance([1, 0, 1, 1], "quick")).toBe(0);
    expect(rotationAdvance([1, 0.5, 1, 1], "quick")).toBe(
      rotationAdvance([1, 1, 1, 1], "quick") / 2,
    );
    expect(rotationAdvance([1, 1, 1, 1], "slow") * 4).toBe(
      rotationAdvance([1, 1, 1, 1], "quick"),
    );
  });
  it("starts established without claiming accumulated turnover", () => {
    const session = createCoveSession();
    expect(Object.keys(session.current.placements)).toHaveLength(
      SCENE_PLACEMENTS.length,
    );
    expect(session.current.accumulation.total).toBe(0);
    expect(
      session.current.placements[key].elements.fire.capacity,
    ).toBeGreaterThan(0);
  });
  it("cannot renew without successful exchange", () => {
    const session = createCoveSession({
      environmentScale: 0,
      placements: [durian],
      includePond: false,
    });
    const initial = session.current.placements[key].rotations;
    for (let i = 0; i < 10; i++) session.advance();
    expect(session.current.placements[key].rotations).toBe(initial);
    expect(session.current.accumulation.total).toBe(0);
  });
  it("accumulates exactly the exchanges completed and queues returns", () => {
    const session = createCoveSession({
      placements: [durian],
      includePond: false,
    });
    const initial = session.current;
    session.advance();
    expect(session.current.accumulation.total).toBeCloseTo(
      initial.total.matched,
    );
    expect(session.current.elements.earth.supply).toBeCloseTo(
      initial.elements.earth.supply,
    );
    expect(session.current.material.earned).toBeGreaterThan(0);
    expect(session.current.material.earned).toBeCloseTo(
      session.current.material.held + session.current.material.released,
    );
    expect(session.current.placements[key].rotations).toBeGreaterThan(
      initial.placements[key].rotations,
    );
  });
  it("interpolation does not execute exchanges or depend on presentation cadence", () => {
    const a = createCoveSession({ placements: [durian] });
    const b = createCoveSession({ placements: [durian] });
    for (let i = 0; i < 20; i++) {
      a.setFocus({
        owner: key,
        element: i % 2 ? "earth" : "water",
        role: "supply",
      });
      a.sample(0.2);
      a.sample(0.7);
      a.advance();
      b.advance();
    }
    expect(a.current).toEqual(b.current);
    expect(a.rotationsAt(0.5)[key]).toBe(
      a.sample(0.5).placements[key].rotations,
    );
  });
  it("partial supply advances renewal more slowly", () => {
    const a = createCoveSession({
      placements: [durian],
      environmentScale: 0.01,
      includePond: false,
    });
    const b = createCoveSession({ placements: [durian], includePond: false });
    for (let i = 0; i < 10; i++) {
      a.advance();
      b.advance();
    }
    expect(a.current.placements[key].rotations).toBeGreaterThan(0);
    expect(a.current.placements[key].rotations).toBeLessThan(
      b.current.placements[key].rotations,
    );
  });
  it("retains the previous flower cycle while displaying the start of an exchange", () => {
    const session = createCoveSession({
      placements: SCENE_PLACEMENTS.filter(
        (p) => p.species === "cove_pear" || p.species === "stingless_bee",
      ),
    });
    let changed = false;
    for (let round = 0; round < 16; round++) {
      const previous = session.current;
      session.advance();
      if (
        JSON.stringify(previous.flowers) ===
        JSON.stringify(session.current.flowers)
      )
        continue;
      changed = true;
      expect(session.sample(0).flowers).toEqual(previous.flowers);
    }
    expect(changed).toBe(true);
  });
});
