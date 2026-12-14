import { describe, expect, it } from "vitest";
import {
  measureExchange,
  attributedTurnover,
  type ExchangePort,
} from "./exchange";
import { aggregateTurnover } from "./math";

const port = (id: string, amount: number): ExchangePort => ({
  id,
  owner: id,
  mechanism: "exchange",
  amount,
  position: [0, 0, 0],
});

describe("attributed exchange", () => {
  it("distributes exactly the match without overdrawing a source or receiver", () => {
    for (const [s, c] of [
      [12, 8],
      [8, 12],
      [0, 8],
      [8, 0],
      [0, 0],
    ]) {
      const sources = [port("a", s / 4), port("b", (s * 3) / 4)];
      const receivers = [port("x", c / 3), port("y", (c * 2) / 3)];
      const pool = measureExchange("earth", sources, receivers, 0.25);
      let sum = 0;
      for (const source of sources) {
        let supplied = 0;
        for (const receiver of receivers) {
          const amount = attributedTurnover(pool, source, receiver);
          expect(Number.isFinite(amount)).toBe(true);
          supplied += amount;
        }
        expect(supplied).toBeLessThanOrEqual(
          source.amount * pool.weight + 1e-12,
        );
        sum += supplied;
      }
      for (const receiver of receivers) {
        const received = sources.reduce(
          (n, source) => n + attributedTurnover(pool, source, receiver),
          0,
        );
        expect(received).toBeLessThanOrEqual(
          receiver.amount * pool.weight + 1e-12,
        );
      }
      expect(sum).toBeCloseTo(Math.min(s, c) * pool.weight, 12);
      expect(sum).toBeCloseTo(pool.reading.matched, 12);
    }
  });

  it("preserves spatial mismatch when pools compose", () => {
    const a = measureExchange("water", [port("source", 4)], [], 0.5);
    const b = measureExchange("water", [], [port("receiver", 4)], 0.5);
    const total = aggregateTurnover([a.reading, b.reading]);
    expect(total.supply).toBe(total.capacity);
    expect(total.matched).toBe(0);
    expect(total.integration).toBe(0);
  });
});

it("keeps offered and waiting roles inspectable when nothing can match", async () => {
  const { inspectExchange, traceExchanges } = await import("./exchange");
  const pools = [
    measureExchange("earth", [port("a", 4)], [], 0.5),
    measureExchange("earth", [], [port("b", 3)], 0.5),
  ];
  expect(traceExchanges(pools, { owner: "a" })).toEqual([]);
  expect(
    inspectExchange(pools, { owner: "a", role: "supply" }).map((p) => [
      p.amount,
      p.matched,
    ]),
  ).toEqual([[2, 0]]);
  expect(
    inspectExchange(pools, { owner: "b", role: "capacity" }).map((p) => [
      p.amount,
      p.matched,
    ]),
  ).toEqual([[1.5, 0]]);
});
