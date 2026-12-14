import { smoothstep } from "../scene3d/species/curves";

export type TurnoverRhythm = "quick" | "steady" | "slow";
/** Exchange requirements, not durations. One shared scale gives each role its character. */
const ROTATION_REQUIREMENT = { quick: 8, steady: 16, slow: 32 } as const;

export function rotationAdvance(
  fills: readonly number[],
  rhythm: TurnoverRhythm,
): number {
  if (!fills.length) return 0;
  return (
    Math.min(
      ...fills.map((fill) =>
        Number.isFinite(fill) ? Math.max(0, Math.min(1, fill)) : 0,
      ),
    ) / ROTATION_REQUIREMENT[rhythm]
  );
}

export const renewalPhase = (rotations: number, offset = 0): number => {
  const value = rotations + offset;
  return value - Math.floor(value);
};

/** Shared organ cycle. Species define form; matched exchange supplies progress. */
export const RENEWAL = {
  emerge: 0.15,
  developed: 0.55,
  returning: 0.8,
  returned: 0.95,
} as const;
export const renewalSize = (phase: number): number =>
  smoothstep(0, RENEWAL.emerge, phase) *
  (1 - smoothstep(RENEWAL.returning, 1, phase));
