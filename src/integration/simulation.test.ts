import { describe, expect, it, vi } from "vitest";
import * as capabilities from "../scene3d/species/capabilities";
import { SCENE_PLACEMENTS, placementKey } from "../scene3d/layout";
import { createCoveSession } from "./simulation";
import { aggregateTurnover } from "./math";
import { attributedTurnover } from "./exchange";
const afterRounds = (rounds: number, options = {}) => {
  const session = createCoveSession(options);
  for (let round = 0; round < rounds; round++) session.advance();
  return session.current;
};

describe("the living cove integration model", () => {
  it("does not process elemental returns outside a participant's receiving footprint", () => {
    const original = capabilities.getSceneCapability;
    const spy = vi
      .spyOn(capabilities, "getSceneCapability")
      .mockImplementation((species) => ({
        ...original(species),
        get sameElementReturn(): ReturnType<
          typeof original
        >["sameElementReturn"] {
          throw new Error(
            "An out-of-bounds participant cannot return flow to this clearing",
          );
        },
      }));
    try {
      const remote = {
        ...SCENE_PLACEMENTS[0],
        position: [500, 0, 500] as [number, number, number],
      };
      const state = afterRounds(3, { placements: [remote] });
      expect(state.placements[placementKey(remote)].elements.fire.matched).toBe(
        0,
      );
      expect(state.placements[placementKey(remote)].rotations).toBe(0);
    } finally {
      spy.mockRestore();
    }
  });

  it("scores every designed living placement, including unmarked grove plants", () => {
    const state = afterRounds(12);

    expect(Object.keys(state.placements)).toHaveLength(SCENE_PLACEMENTS.length);
    for (const placement of SCENE_PLACEMENTS) {
      expect(state.placements[placementKey(placement)]?.species).toBe(
        placement.species,
      );
    }
  });

  it("keeps integration and matched turnover as separate readings", () => {
    const state = afterRounds(12);

    expect(state.total.integration).toBeGreaterThanOrEqual(0);
    expect(state.total.integration).toBeLessThanOrEqual(1);
    expect(state.total.matched).toBeGreaterThan(0);
    expect(state.total.matched).not.toBe(state.total.integration);
  });

  it("lets the pond receive and return water instead of removing its cells", () => {
    const withPond = afterRounds(12, { includePond: true });
    const withoutPond = afterRounds(12, { includePond: false });

    expect(withPond.elements.water.matched).toBeGreaterThan(
      withoutPond.elements.water.matched,
    );
    expect(withPond.pond.storedWater).toBeGreaterThan(0);
    expect(withPond.pond.releasedWater).toBeGreaterThan(0);
  });

  it("gives rendering the same local rotations as the ledger", () => {
    const session = createCoveSession();
    session.advance();
    const state = session.sample(0.37);
    const rotations = session.rotationsAt(0.37);
    for (const [key, reading] of Object.entries(state.placements)) {
      expect(rotations[key]).toBe(reading.rotations);
    }
  });

  it("lets bee-carried Air become pear fruit and later Earth return", () => {
    const withoutBeePlacements = SCENE_PLACEMENTS.filter(
      (placement) => placement.species !== "stingless_bee",
    );
    const withBee = afterRounds(12);
    const withoutBee = afterRounds(12, { placements: withoutBeePlacements });
    const covePear = SCENE_PLACEMENTS.find(
      (placement) => placement.hotspotId === "cove_pear",
    )!;
    const key = placementKey(covePear);

    expect(
      withBee.placements[key].reproduction?.pollinationFill,
    ).toBeGreaterThan(0);
    expect(withBee.placements[key].reproduction?.fruitSet).toBeGreaterThan(0);
    expect(withoutBee.placements[key].reproduction?.pollinationFill).toBe(0);
    expect(withoutBee.placements[key].reproduction?.fruitSet).toBe(0);
    // Removing bees also changes competing capacity and renewal timing. Isolate
    // fruit return with the same participants instead of comparing a fixed round's totals.
    const returnedEarth = () => {
      const session = createCoveSession();
      let supplied = 0;
      for (let round = 0; round < 24; round++) {
        session.advance();
        supplied += session.current.elements.earth.supply;
      }
      return supplied;
    };
    const withFruitReturn = returnedEarth();
    const original = capabilities.getSceneCapability;
    const spy = vi
      .spyOn(capabilities, "getSceneCapability")
      .mockImplementation((species) => {
        const capability = original(species);
        return capability.flowering
          ? {
              ...capability,
              flowering: { ...capability.flowering, pollinatedEarthReturn: 0 },
            }
          : capability;
      });
    try {
      expect(withFruitReturn).toBeGreaterThan(returnedEarth() + 0.0001);
    } finally {
      spy.mockRestore();
    }
  });
});

it("makes the score and every receiver read the same local exchanges", () => {
  const placements = SCENE_PLACEMENTS.filter((p) =>
    ["durian", "cacao"].includes(p.species),
  ).slice(0, 2);
  const session = createCoveSession({ placements, includePond: false });
  for (let i = 0; i < 8; i++) session.advance();
  const state = session.current;
  expect(
    aggregateTurnover(state.exchanges.map((pool) => pool.reading)).integration,
  ).toBeCloseTo(state.total.integration, 12);
  for (const reading of Object.values(state.placements)) {
    for (const element of ["fire", "water", "air", "earth"] as const) {
      let received = 0;
      for (const pool of state.exchanges) {
        if (pool.element !== element) continue;
        for (const receiver of pool.receivers) {
          if (receiver.owner !== reading.key) continue;
          for (const source of pool.sources)
            received += attributedTurnover(pool, source, receiver);
        }
      }
      expect(received).toBeCloseTo(reading.elements[element].matched, 12);
    }
  }
});

it("offers a visible material return on the following exchange, exactly once", () => {
  const durian = SCENE_PLACEMENTS.find((p) => p.species === "durian")!;
  const session = createCoveSession({
    placements: [durian],
    includePond: false,
  });
  let observed = false;
  for (let i = 0; i < 40; i++) {
    session.advance();
    const release = session.current.returns.find(
      (r) => r.site.kind === "fruit",
    );
    const balance = session.current.material;
    expect(balance.earned).toBeCloseTo(balance.held + balance.released, 10);
    if (!release) continue;
    observed = true;
    expect(
      session.current.exchanges
        .flatMap((p) => p.sources)
        .some((s) => s.id === release.id),
    ).toBe(false);
    session.advance();
    const offered = session.current.exchanges.reduce(
      (sum, pool) =>
        sum +
        pool.sources
          .filter((s) => s.id === release.id)
          .reduce((n, s) => n + s.amount * pool.weight, 0),
      0,
    );
    expect(offered).toBeCloseTo(release.amount, 12);
    session.advance();
    expect(
      session.current.exchanges
        .flatMap((p) => p.sources)
        .some((s) => s.id === release.id),
    ).toBe(false);
    break;
  }
  expect(observed).toBe(true);
});

it("has no material or credited response in an empty dry session", () => {
  const session = createCoveSession({
    environmentScale: 0,
    includePond: false,
  });
  for (let i = 0; i < 4; i++) session.advance();
  expect(session.current.returns).toEqual([]);
  expect(session.current.material).toEqual({ earned: 0, released: 0, held: 0 });
  expect(session.current.exchanges.every((p) => p.reading.matched === 0)).toBe(
    true,
  );
});

it("samples accumulated flow into reusable render buffers without advancing the ledger", () => {
  for (const environmentScale of [0, 1]) {
    const session = createCoveSession({ environmentScale });
    session.advance();
    session.advance();
    const current = session.current;
    const target = {
      total: -1,
      elements: { fire: -1, earth: -1, water: -1, air: -1 },
    };
    const elements = target.elements;
    for (const fraction of [-1, 0, 0.37, 1, 2]) {
      expect(session.accumulationAt(fraction, target)).toBe(target);
      expect(target.elements).toBe(elements);
      expect(target).toEqual(session.sample(fraction).accumulation);
      if (environmentScale === 0) expect(target.total).toBe(0);
    }
    expect(session.current).toBe(current);
  }
});
