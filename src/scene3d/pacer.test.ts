import { describe, expect, it } from "vitest";
import { createPacerState, MAX_STEP_MS, paceFrame } from "./pacer";

/** Runs display frames at `hz` for `count` frames, returning the render times. */
const run = (hz: number, intervalMs: number, count: number) => {
  const state = createPacerState();
  const renders: { at: number; sceneTime: number }[] = [];
  for (let i = 0; i < count; i += 1) {
    const at = (i * 1000) / hz;
    const sceneTime = paceFrame(state, at, intervalMs);
    if (sceneTime !== null) renders.push({ at, sceneTime });
  }
  return renders;
};

describe("frame pacer", () => {
  it.each([60, 90, 120, 144])(
    "keeps wall-clock time on a %i Hz display at every target",
    (hz) => {
      for (const target of [30, 60, 90, 120]) {
        const renders = run(hz, 1000 / target, hz * 10);
        const first = renders[0],
          last = renders.at(-1)!;
        expect(last.sceneTime - first.sceneTime).toBeCloseTo(
          (last.at - first.at) / 1000,
          8,
        );
        expect(renders.length / 10).toBeCloseTo(Math.min(hz, target), 0);
      }
    },
  );

  it("keeps time through rate changes and resets only the suspended interval", () => {
    const state = createPacerState();
    const first = paceFrame(state, 0, 1000 / 60)!;
    for (let i = 1; i <= 1440; i++)
      paceFrame(
        state,
        (i * 1000) / 144,
        1000 / (i < 480 ? 60 : i < 960 ? 120 : 90),
      );
    expect(state.sceneTimeS - first).toBeCloseTo(10, 2);
    state.lastRenderMs = null;
    const before = state.sceneTimeS;
    expect(paceFrame(state, 60_000, 1000 / 60)! - before).toBeCloseTo(
      1 / 60,
      8,
    );
  });
  it("renders the first display frame it sees", () => {
    const state = createPacerState();
    expect(paceFrame(state, 1234, 1000 / 30)).not.toBeNull();
  });

  it("renders every display frame when the target matches the display", () => {
    expect(run(60, 1000 / 60, 60)).toHaveLength(60);
  });

  it("renders every second frame of a 60 Hz display for a 30 fps target", () => {
    const renders = run(60, 1000 / 30, 120);
    expect(renders).toHaveLength(60);
    expect(renders[1].at - renders[0].at).toBeCloseTo(1000 / 30, 5);
  });

  it("holds the target cadence on displays that do not divide it", () => {
    for (const hz of [90, 120, 144]) {
      const renders = run(hz, 1000 / 30, hz * 10);
      const seconds = (renders[renders.length - 1].at - renders[0].at) / 1000;
      const fps = (renders.length - 1) / seconds;
      expect(fps).toBeGreaterThan(29.5);
      expect(fps).toBeLessThan(30.5);
    }
  });

  it("advances scene time by the real time between renders", () => {
    const renders = run(60, 1000 / 30, 120);
    const steps = renders
      .slice(1)
      .map((r, i) => r.sceneTime - renders[i].sceneTime);
    for (const step of steps) expect(step).toBeCloseTo(1 / 30, 5);
  });

  it("resumes a long pause as one short step, never a leap", () => {
    const state = createPacerState();
    const before = paceFrame(state, 0, 1000 / 60)!;
    const after = paceFrame(state, 5000, 1000 / 60)!;
    expect(after - before).toBeCloseTo(MAX_STEP_MS / 1000, 5);
  });
});
