export const GOLDEN_ANGLE = 2.399963229728653;

/** Deterministic pseudo-random in [0, 1), shared by pure models and renderers. */
export const hash01 = (n: number): number => {
  const s = Math.sin(n * 12.9898) * 43758.5453;
  return s - Math.floor(s);
};
