import { describe, expect, it } from "vitest";
import { clamp, smoothstep } from "./curves";

describe("interpolation", () => {
  it("keeps clamp and smoothstep inside their edges", () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(smoothstep(0, 1, -1)).toBe(0);
    expect(smoothstep(0, 1, 2)).toBe(1);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5, 6);
  });
});
