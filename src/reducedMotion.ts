/**
 * Read once per decision: ambient motion is decorative, so no live
 * tracking. Kept free of three.js so the tour shell can read it without
 * pulling the scene chunk in.
 */
export const prefersReducedMotion = (): boolean =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;
