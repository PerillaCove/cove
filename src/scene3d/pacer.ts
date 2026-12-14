/**
 * Paces rendering to a target interval on top of the display's own frame
 * callbacks, and keeps the scene's clock. A render's step is the real time
 * since the previous render, capped: a pause of any length resumes as one
 * short step, so nothing in the scene leaps. Pure; the frame callbacks live
 * in the viewer.
 */
export interface PacerState {
  lastRenderMs: number | null;
  /** Scheduled cadence, separate from the actual timestamp used by the clock. */
  cadenceMs: number;
  /** Seconds of scene time handed to the renderer so far. */
  sceneTimeS: number;
}

export const createPacerState = (): PacerState => ({
  lastRenderMs: null,
  cadenceMs: 0,
  sceneTimeS: 0,
});

/** The most scene time one render may advance, whatever the wall clock says. */
export const MAX_STEP_MS = 100;

/** Half of a 120 Hz frame: a display frame landing just short still counts. */
const SLACK_MS = 4;

/**
 * Decides whether the display frame at `nowMs` renders. Returns the scene
 * time to render at, or null to skip the frame.
 */
export function paceFrame(
  state: PacerState,
  nowMs: number,
  intervalMs: number,
): number | null {
  if (state.lastRenderMs === null) {
    state.lastRenderMs = nowMs;
    state.cadenceMs = nowMs;
    state.sceneTimeS += intervalMs / 1000;
    return state.sceneTimeS;
  }
  const elapsed = nowMs - state.cadenceMs;
  if (elapsed < intervalMs - SLACK_MS) return null;
  // Carry the overshoot so the cadence locks to the interval instead of
  // drifting a display frame late each render; a pause carries nothing.
  const overshoot = elapsed - intervalMs;
  state.cadenceMs = nowMs - (overshoot < intervalMs ? overshoot : 0);
  state.sceneTimeS += Math.min(nowMs - state.lastRenderMs, MAX_STEP_MS) / 1000;
  state.lastRenderMs = nowMs;
  return state.sceneTimeS;
}

export const createDisplayCadence = () => ({
  startedMs: null as number | null,
  lastMs: null as number | null,
  intervals: [] as number[],
  complete: false,
});

/** Sample unpaced callbacks after warmup, once. A pause invalidates the window. */
export function sampleDisplayCadence(
  state: ReturnType<typeof createDisplayCadence>,
  nowMs: number,
): 60 | 90 | 120 | null {
  if (state.complete) return null;
  const interval = state.lastMs === null ? 0 : nowMs - state.lastMs;
  if (state.startedMs === null || interval > MAX_STEP_MS) {
    state.startedMs = nowMs;
    state.intervals.length = 0;
  }
  state.lastMs = nowMs;
  const elapsed = nowMs - state.startedMs;
  if (elapsed < 3000) return null;
  if (interval > 0) state.intervals.push(interval);
  if (elapsed < 5000) return null;
  state.complete = true;
  const intervals = state.intervals.sort((a, b) => a - b);
  const median = intervals[Math.floor(intervals.length / 2)];
  const p90 = intervals[Math.floor(intervals.length * 0.9)];
  const mean = intervals.reduce((sum, n) => sum + n, 0) / intervals.length;
  state.intervals = [];
  for (const fps of [120, 90] as const) {
    const target = 1000 / fps;
    if (median <= target + 0.4 && mean <= target * 1.06 && p90 <= target * 1.25)
      return fps;
  }
  return 60;
}
