import { describe, expect, it } from "vitest";
import { shadowRefreshDue } from "./shadowCadence";

describe("shadow cadence", () => {
  it("refreshes every nth frame and whenever the scene marks itself dirty", () => {
    const refreshed = [0, 1, 2, 3, 4, 5, 6].filter((frame) =>
      shadowRefreshDue(frame, 3, false),
    );
    expect(refreshed).toEqual([0, 3, 6]);
    expect(shadowRefreshDue(1, 3, true)).toBe(true);
    expect(shadowRefreshDue(1, 1, false)).toBe(true);
  });
});
