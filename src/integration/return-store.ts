import type { Snapshot } from "./snapshot";
import type { ElementId } from "./math";
import type { ExchangePosition } from "./exchange";

export type ReturnSite = Snapshot<{
  id: string;
  owner: string;
  element: ElementId;
  mechanism: "material" | "pollination";
  kind: "fruit" | "leaf" | "stem" | "material" | "pod";
  position: ExchangePosition;
  offset: number;
  phase: number;
}>;

export type MaterialReturn = Snapshot<{
  id: string;
  site: ReturnSite;
  amount: number;
  round: number;
  fraction: number;
}>;

/** Fixed organ accounts hold earned material until that organ's own return. */
export function createReturnStore(sites: readonly ReturnSite[]) {
  const stocks = new Float64Array(sites.length);
  const indices = new Map(sites.map((site, index) => [site.id, index]));
  const groups = new Map<string, number[]>();
  sites.forEach((site, index) => {
    if (site.mechanism !== "material") return;
    const key = `${site.owner}:${site.element}`;
    const group = groups.get(key) ?? [];
    group.push(index);
    groups.set(key, group);
  });
  let earned = 0,
    released = 0;
  return {
    size: sites.length,
    earn(owner: string, element: ElementId, amount: number) {
      const group = groups.get(`${owner}:${element}`);
      if (!group || amount <= 0) return;
      for (const index of group) stocks[index] += amount / group.length;
      earned += amount;
    },
    credit(id: string, amount: number) {
      const index = indices.get(id);
      if (index === undefined || amount <= 0) return;
      stocks[index] += amount;
      earned += amount;
    },
    advance(
      before: Readonly<Record<string, number>>,
      after: Readonly<Record<string, number>>,
      round: number,
    ): MaterialReturn[] {
      const returns: MaterialReturn[] = [];
      sites.forEach((site, index) => {
        if (stocks[index] <= 0) return;
        const a = before[site.owner] ?? 0,
          b = after[site.owner] ?? a;
        const cycle = Math.floor(a + site.offset - site.phase);
        if (Math.floor(b + site.offset - site.phase) <= cycle) return;
        const amount = stocks[index];
        stocks[index] = 0;
        released += amount;
        returns.push({
          id: `${site.id}@${round}`,
          site,
          amount,
          round,
          fraction: (cycle + 1 + site.phase - site.offset - a) / (b - a),
        });
      });
      return returns;
    },
    balance() {
      return {
        earned,
        released,
        held: stocks.reduce((sum, stock) => sum + stock, 0),
      };
    },
  };
}
