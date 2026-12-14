import { describe, expect, it } from "vitest";
import { aggregateTurnover, measureTurnover } from "./math";
import { turnoverPercentages } from "./presentation";

describe("turnover percentages", () => {
  it("compares the same local exchanges with what was offered and what could be received", () => {
    const reading = aggregateTurnover([
      measureTurnover(98, 32),
      measureTurnover(0, 2),
    ]);
    expect(turnoverPercentages(reading)).toEqual({
      harmony: 32,
      offeringReceived: 33,
      capacityFilled: 94,
    });
  });

  it("distinguishes zero reception from an absent offering or capacity", () => {
    expect(turnoverPercentages(measureTurnover(0, 4))).toEqual({
      harmony: 0,
      offeringReceived: null,
      capacityFilled: 0,
    });
    expect(turnoverPercentages(measureTurnover(4, 0))).toEqual({
      harmony: 0,
      offeringReceived: 0,
      capacityFilled: null,
    });
    expect(turnoverPercentages(measureTurnover(0, 0))).toEqual({
      harmony: null,
      offeringReceived: null,
      capacityFilled: null,
    });
  });
});
