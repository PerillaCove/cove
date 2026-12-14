import { describe, expect, it } from "vitest";
import { createReturnStore, type ReturnSite } from "./return-store";

const site = (id: string, offset = 0): ReturnSite => ({
  id,
  owner: "tree",
  element: "earth",
  mechanism: "material",
  position: [1, 0, 2],
  offset,
  phase: 0.95,
  kind: "fruit",
});

describe("earned material return", () => {
  it("retains earnings until return, releases each share once, and conserves stock", () => {
    const store = createReturnStore([site("one"), site("two", 0.5)]);
    store.earn("tree", "earth", 8);
    expect(store.advance({ tree: 0 }, { tree: 0.4 }, 1)).toEqual([]);
    expect(store.balance()).toEqual({ earned: 8, released: 0, held: 8 });
    const first = store.advance({ tree: 0.4 }, { tree: 0.6 }, 2);
    expect(first).toHaveLength(1);
    expect(first[0].site.id).toBe("two");
    expect(first[0].amount).toBe(4);
    expect(first[0].fraction).toBeCloseTo(0.25);
    expect(store.advance({ tree: 0.6 }, { tree: 0.6 }, 3)).toEqual([]);
    const second = store.advance({ tree: 0.6 }, { tree: 1.1 }, 4);
    expect(second[0].site.id).toBe("one");
    expect(second[0].amount).toBe(4);
    expect(store.balance()).toEqual({ earned: 8, released: 8, held: 0 });
    expect(store.advance({ tree: 1.1 }, { tree: 2.1 }, 5)).toEqual([]);
  });

  it("cannot return unearned material and does not let other elements fund Earth", () => {
    const store = createReturnStore([site("fruit")]);
    store.earn("tree", "fire", 100);
    expect(store.advance({ tree: 0 }, { tree: 10 }, 1)).toEqual([]);
    expect(store.balance()).toEqual({ earned: 0, released: 0, held: 0 });
  });

  it("holds a reproductive credit for its own site's return", () => {
    const pod = {
      ...site("pod"),
      kind: "pod" as const,
      mechanism: "pollination" as const,
    };
    const store = createReturnStore([site("leaf"), pod]);
    store.earn("tree", "earth", 2);
    store.credit("pod", 3);
    const released = store.advance({ tree: 0 }, { tree: 1 }, 1);
    expect(released.map((r) => [r.site.id, r.amount])).toEqual([
      ["leaf", 2],
      ["pod", 3],
    ]);
    expect(store.balance()).toEqual({ earned: 5, released: 5, held: 0 });
  });

  it("keeps fixed storage across many cycles", () => {
    const store = createReturnStore([site("fruit")]);
    for (let i = 0; i < 1000; i++) {
      store.earn("tree", "earth", 2);
      expect(store.advance({ tree: i }, { tree: i + 1 }, i)).toHaveLength(1);
    }
    expect(store.balance()).toEqual({ earned: 2000, released: 2000, held: 0 });
    expect(store.size).toBe(1);
  });
});
