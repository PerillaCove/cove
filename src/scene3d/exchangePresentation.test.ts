import { describe, expect, it } from "vitest";
import {
  measureExchange,
  type ExchangePort,
  type ExchangeTrace,
} from "../integration/exchange";
import { createCoveSession } from "../integration/simulation";
import {
  createExchangeView,
  selectSceneExchanges,
  receptionKey,
  exchangePosition,
  pollinationTargets,
  showPollinationVisits,
  selectMaterialReturns,
  ambientReceipts,
} from "./exchangePresentation";
import type { MaterialReturn } from "../integration/return-store";

const port = (id: string): ExchangePort => ({
  id,
  owner: id,
  mechanism: "exchange",
  amount: 1,
  position: [0, 1, 0],
});
const trace = (
  id: string,
  element: ExchangeTrace["element"],
): ExchangeTrace => ({
  id,
  element,
  source: { ...port(`source:${id}`), mechanism: "material" },
  receiver: port(id),
  amount: 1,
});

describe("exchange presentation", () => {
  it("lets a patch receive a fresh contact after the view missed the old one's expiry", () => {
    const session = createCoveSession();
    const view = createExchangeView(session);
    view.fruitLanded(2, 0, 3, 0.2);
    view.forageContact(2, 0, 3, 0.1);
    expect(view.contacts).toHaveLength(1);

    session.advance();
    session.advance();
    view.forageContact(2, 0, 3, 0.1);
    expect(view.contacts).toMatchObject([{ radius: 0.1, age: 0 }]);
    session.progress = 0.25;
    expect(view.contacts[0].age).toBeGreaterThan(0);
    session.advance();
    session.advance();
    expect(view.contacts).toHaveLength(0);
  });

  it("shows ambient receipts without manufacturing a source or consuming credit", () => {
    const session = createCoveSession();
    const before = structuredClone(session.current);
    const view = createExchangeView(session);
    expect(view.receipts.some((t) => !t.source && t.amount > 0)).toBe(true);
    session.setFocus({ owner: "durian:0", element: "fire" });
    selectSceneExchanges(view.traces, 18, 0, () => 1);
    expect(session.current).toEqual(before);
  });

  it("shows only the ambient share of actual receipt, preserving local mismatch", () => {
    const source = { ...port("sun"), owner: null, amount: 6 };
    const material = {
      ...port("fruit"),
      mechanism: "material" as const,
      amount: 2,
    };
    const leaf = { ...port("leaf"), amount: 2 };
    const other = { ...port("other"), amount: 6 };
    const pools = [
      measureExchange("fire", [source, material], [leaf, other], 0.25),
      measureExchange("fire", [source], [leaf], 0.5),
      measureExchange("fire", [], [other]),
    ];
    const receipts = ambientReceipts(pools);
    expect(receipts).toHaveLength(2);
    expect(receipts.find((r) => r.receiver.id === "leaf")?.amount).toBeCloseTo(
      1.375,
    );
    expect(receipts.find((r) => r.receiver.id === "other")?.amount).toBeCloseTo(
      1.125,
    );
    expect(ambientReceipts([measureExchange("air", [source], [])])).toEqual([]);
  });

  it("shares the bounded scene budget across elements instead of filling it with fruit", () => {
    const traces = [
      ...Array.from({ length: 40 }, (_, i) => trace(`fruit:${i}`, "earth")),
      trace("cow", "fire"),
      trace("duck", "water"),
      trace("flower", "air"),
    ];
    const selected = selectSceneExchanges(traces, 4, 0, () => 1);
    expect(selected).toHaveLength(4);
    expect(new Set(selected.map((t) => t.element)).size).toBe(4);
    expect(selectSceneExchanges(traces, 4, 0, () => 0)).toEqual([]);
  });

  it("keeps flower receipts separate from the rest of their plant", () => {
    const flower = {
      ...port("flower:1"),
      owner: "pea:0",
      mechanism: "pollination" as const,
    };
    expect(receptionKey(flower)).toBe("flower:1");
    expect(receptionKey({ ...flower, id: "flower:2" })).toBe("flower:2");
    expect(receptionKey(port("pea:0"))).toBe("pea:0");
  });

  it("offers bees only flowers with credited colony-specific pollination", () => {
    const pollen = {
      ...trace("flower", "air"),
      source: { ...port("bee"), mechanism: "pollination" as const },
    };
    expect(
      pollinationTargets(
        [
          pollen,
          trace("other", "earth"),
          { ...pollen, id: "empty", amount: 0 },
        ],
        "bee",
      ).map((t) => t.id),
    ).toEqual([pollen.id]);
    expect(pollinationTargets([pollen], "different-colony")).toEqual([]);
  });

  it("lights the visited recipient only, even when its trace misses the marker budget", () => {
    const session = createCoveSession();
    const view = createExchangeView(session);
    for (let round = 0; !view.pollination.size && round < 20; round++)
      session.advance();
    const credited = [...view.pollination.values()][0];
    expect(credited).toBeDefined();
    view.visits.set(credited.id, 1);
    view.visits.set("unmatched-flower", 1);
    const before = structuredClone(session.current);
    showPollinationVisits(view, () => 0.2);
    expect([...view.receptions.keys()]).toEqual([credited.receiver.id]);
    expect(view.receptions.get(credited.receiver.id)?.strength).toBe(0.2);
    expect(session.current).toEqual(before);
  });

  it("lets animal material and pods share the return budget with abundant fruit", () => {
    const release = (
      id: string,
      kind: MaterialReturn["site"]["kind"],
    ): MaterialReturn => ({
      id,
      amount: 1,
      round: 1,
      fraction: 0.5,
      site: {
        id,
        owner: id,
        element: "earth",
        mechanism: "material",
        kind,
        position: [0, 0, 0],
        offset: 0,
        phase: 0.5,
      },
    });
    const selected = selectMaterialReturns(
      [
        ...Array.from({ length: 40 }, (_, i) => release(`fruit:${i}`, "fruit")),
        release("cow", "material"),
        release("pea", "pod"),
      ],
      3,
      0,
    );
    expect(new Set(selected.map((event) => event.site.kind))).toEqual(
      new Set(["fruit", "material", "pod"]),
    );
  });

  it("follows a living animal without moving its released material or footprint", () => {
    const animal = port("cow:0");
    const anchors = new Map([[animal.owner!, [3, 2, 4] as const]]);
    expect(exchangePosition(animal, anchors)).toEqual([3, 2, 4]);
    expect(
      exchangePosition({ ...animal, mechanism: "material" }, anchors),
    ).toEqual([0, 1, 0]);
    expect(animal.position).toEqual([0, 1, 0]);
  });
});
