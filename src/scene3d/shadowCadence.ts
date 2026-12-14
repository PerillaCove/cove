/**
 * The sun never moves, so the shadow map is redrawn on a cadence rather than
 * every frame: every nth render by tier, and always on the render after
 * something the shadows see has changed (a growth step, a tier change).
 * Pure; the renderer flag is set in the viewer.
 */
export const shadowRefreshDue = (
  frame: number,
  everyNth: number,
  dirty: boolean,
): boolean => dirty || frame % everyNth === 0;
