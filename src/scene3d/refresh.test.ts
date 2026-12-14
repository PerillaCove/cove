import { expect, it } from "vitest";
import { createDisplayCadence, sampleDisplayCadence } from "./pacer";
import {
  declineBudget,
  initialRenderBudget,
  promoteBudget,
  renderTargetFor,
} from "./quality";

it.each([60, 90, 120, 144])(
  "measures unpaced %i Hz only after warming and a sustained window",
  (hz) => {
    const sample = createDisplayCadence();
    let observed: number | null = null;
    for (let i = 0; i < hz * 7; i++) {
      const next = sampleDisplayCadence(sample, (i * 1000) / hz);
      if (i < hz * 5) expect(next).toBeNull();
      if (next !== null) observed = next;
    }
    expect(observed).toBe(Math.min(hz, 120));
  },
);

it("discards a hidden-tab gap instead of treating it as sustained capacity", () => {
  const sample = createDisplayCadence();
  for (let i = 0; i < 480; i++) sampleDisplayCadence(sample, (i * 1000) / 120);
  expect(sampleDisplayCadence(sample, 60_000)).toBeNull();
  for (let i = 1; i < 480; i++)
    expect(sampleDisplayCadence(sample, 60_000 + (i * 1000) / 120)).toBeNull();
});

it("reserves fast cadence for immersive high quality, never inline or reduced motion", () => {
  const fast = promoteBudget(initialRenderBudget("high"), 120);
  expect(renderTargetFor(fast, "immersive", false)).toBe(120);
  expect(renderTargetFor(fast, "inline", false)).toBe(60);
  expect(renderTargetFor(fast, "immersive", true)).toBe(60);
  expect(
    renderTargetFor(
      promoteBudget(initialRenderBudget("medium"), 120),
      "immersive",
      false,
    ),
  ).toBe(60);
  expect(renderTargetFor(initialRenderBudget("low"), "immersive", false)).toBe(
    30,
  );
});

it("gives up extra frames before pixels, and never retries a failed promotion", () => {
  const fast = promoteBudget(initialRenderBudget("high"), 120);
  const recovered = declineBudget(fast);
  expect(recovered.tier).toBe("high");
  expect(renderTargetFor(recovered, "immersive", false)).toBe(60);
  expect(promoteBudget(recovered, 120)).toBe(recovered);
  expect(declineBudget(recovered).tier).toBe("medium");
});
