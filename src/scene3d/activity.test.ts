import { describe, expect, it } from "vitest";
import { renderIntervalFor } from "./activity";

describe("scene activity", () => {
  it("renders at the tier's rate only while on screen, in a visible tab, and not suspended", () => {
    const active = { onScreen: true, tabVisible: true, suspended: false };
    expect(renderIntervalFor(active, 60)).toBeCloseTo(1000 / 60);
    expect(renderIntervalFor(active, 30)).toBeCloseTo(1000 / 30);
    expect(renderIntervalFor({ ...active, onScreen: false }, 60)).toBeNull();
    expect(renderIntervalFor({ ...active, tabVisible: false }, 60)).toBeNull();
    expect(renderIntervalFor({ ...active, suspended: true }, 60)).toBeNull();
  });
});
