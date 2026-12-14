import { PerformanceMonitor } from "@react-three/drei/core/PerformanceMonitor";
import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { createPacerState, paceFrame } from "./pacer";
import {
  initialRenderBudget,
  promoteBudget,
  declineBudget,
  renderTargetFor,
  monitorBoundsFor,
  raiseTier,
  type QualityTier,
} from "./quality";

const frame = vi.hoisted(() => ({ run: () => {} }));
vi.mock("@react-three/fiber", () => ({
  useFrame: (callback: () => void) => {
    frame.run = callback;
  },
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// Exercise Drei's real sampling and fallback against our paced frames.
function runMonitor(
  initialTier: QualityTier,
  phases: { seconds: number; displayFps: number }[],
  refreshFps: 60 | 90 | 120 = 60,
) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  let now = 0;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  const tiers: QualityTier[] = [];
  const incline = vi.fn();
  const decline = vi.fn();
  const fallback = vi.fn();
  let currentTarget = 60;
  const rates: number[] = [];

  function Controller() {
    const [budget, setBudget] = useState(() =>
      promoteBudget(initialRenderBudget(initialTier), refreshFps),
    );
    const { tier } = budget;
    currentTarget = renderTargetFor(budget, "immersive", false);
    if (rates.at(-1) !== currentTarget) rates.push(currentTarget);
    if (tiers[tiers.length - 1] !== tier) tiers.push(tier);
    return (
      <PerformanceMonitor
        key={currentTarget}
        bounds={() => monitorBoundsFor(tier, currentTarget)}
        onIncline={() => {
          incline();
          setBudget((previous) => ({
            ...previous,
            tier: raiseTier(previous.tier),
          }));
        }}
        onDecline={() => {
          decline();
          setBudget(declineBudget);
        }}
        flipflops={3}
        onFallback={() => {
          fallback();
          setBudget((previous) =>
            previous.refreshFps > 60
              ? declineBudget(previous)
              : { ...previous, tier: "low" },
          );
        }}
      />
    );
  }

  const root = createRoot(document.createElement("div"));
  const pacer = createPacerState();
  try {
    act(() => root.render(<Controller />));
    for (const { seconds, displayFps } of phases) {
      for (let index = 0; index < seconds * displayFps; index += 1) {
        now += 1000 / displayFps;
        const interval = 1000 / currentTarget;
        if (paceFrame(pacer, now, interval) !== null) act(() => frame.run());
      }
    }
  } finally {
    act(() => root.unmount());
  }
  return { tiers, rates, incline, decline, fallback };
}

it.each([60, 120])(
  "keeps healthy high quality on a %i Hz display without exhausting fallback",
  (displayFps) => {
    const result = runMonitor("high", [{ seconds: 30, displayFps }]);
    expect(result.tiers).toEqual(["high"]);
    expect(result.incline).not.toHaveBeenCalled();
    expect(result.decline).not.toHaveBeenCalled();
    expect(result.fallback).not.toHaveBeenCalled();
  },
);

it("still steps down under sustained slow rendering", () => {
  const result = runMonitor("high", [{ seconds: 8, displayFps: 20 }]);
  expect(result.tiers).toEqual(["high", "medium", "low"]);
  expect(result.decline).toHaveBeenCalledTimes(2);
  expect(result.incline).not.toHaveBeenCalled();
  expect(result.fallback).not.toHaveBeenCalled();
});

it("recovers low quality to medium without mistaking paced frames for further headroom", () => {
  const result = runMonitor("low", [{ seconds: 30, displayFps: 60 }]);
  expect(result.tiers).toEqual(["low", "medium"]);
  expect(result.incline).toHaveBeenCalledTimes(1);
  expect(result.decline).not.toHaveBeenCalled();
  expect(result.fallback).not.toHaveBeenCalled();
});

it("keeps high quality through a brief slowdown", () => {
  const result = runMonitor("high", [
    { seconds: 1, displayFps: 20 },
    { seconds: 29, displayFps: 60 },
  ]);
  expect(result.tiers).toEqual(["high"]);
  expect(result.decline).not.toHaveBeenCalled();
  expect(result.fallback).not.toHaveBeenCalled();
});

it("drops an unsustainable 120 FPS promotion to 60 before spending visual quality", () => {
  const result = runMonitor("high", [{ seconds: 30, displayFps: 60 }], 120);
  expect(result.tiers).toEqual(["high"]);
  expect(result.rates).toEqual([120, 60]);
  expect(result.decline).toHaveBeenCalledTimes(1);
  expect(result.fallback).not.toHaveBeenCalled();
});

it("retains high quality and 120 FPS when the actual renderer sustains it", () => {
  const result = runMonitor("high", [{ seconds: 30, displayFps: 120 }], 120);
  expect(result.tiers).toEqual(["high"]);
  expect(result.rates).toEqual([120]);
  expect(result.decline).not.toHaveBeenCalled();
  expect(result.incline).not.toHaveBeenCalled();
});
