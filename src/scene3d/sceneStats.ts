/**
 * Running counters behind the tour route's `?stats` readout. Cheap enough
 * to keep in production; the readout that drains them is development-only.
 */
export const sceneStats = {
  /** Milliseconds spent rewriting tree geometry since the last drain. */
  growthMs: 0,
  shadowRefreshes: 0,
};

export const drainSceneStats = () => {
  const snapshot = { ...sceneStats };
  sceneStats.growthMs = 0;
  sceneStats.shadowRefreshes = 0;
  return snapshot;
};
