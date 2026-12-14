/** Shared interpolation and proportion functions. */

export const clamp = (x: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, x));

export const lerp = (a: number, b: number, t: number): number =>
  a + (b - a) * t;

export const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
};

/** r = k · h^exponent, the usual trunk-radius-from-height relation. */
export const allometricRadius = (
  height: number,
  k: number,
  exponent: number,
): number => k * Math.pow(Math.max(0, height), exponent);
