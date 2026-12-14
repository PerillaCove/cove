/**
 * Rendering budget tiers. A cheap device heuristic picks the start; the
 * performance monitor adjusts the budget using observed frame times.
 */
export const QUALITY_TIERS = ["high", "medium", "low"] as const;

export type QualityTier = (typeof QUALITY_TIERS)[number];
export const limitQuality = (
  tier: QualityTier,
  ceiling: QualityTier,
): QualityTier =>
  QUALITY_TIERS[
    Math.max(QUALITY_TIERS.indexOf(tier), QUALITY_TIERS.indexOf(ceiling))
  ];
export type LandscapeDetail = "full" | "reduced";
export type CovePresentation = "inline" | "immersive";
export interface RenderBudget {
  tier: QualityTier;
  refreshFps: 60 | 90 | 120;
  refreshBlocked: boolean;
}
export const initialRenderBudget = (tier: QualityTier): RenderBudget => ({
  tier,
  refreshFps: 60,
  refreshBlocked: false,
});
export const promoteBudget = (
  budget: RenderBudget,
  refreshFps: 60 | 90 | 120,
): RenderBudget =>
  budget.tier === "high" &&
  !budget.refreshBlocked &&
  refreshFps > budget.refreshFps
    ? { ...budget, refreshFps }
    : budget;
export const declineBudget = (budget: RenderBudget): RenderBudget =>
  budget.refreshFps > 60
    ? { ...budget, refreshFps: 60, refreshBlocked: true }
    : { ...budget, tier: lowerTier(budget.tier), refreshBlocked: true };
export const renderTargetFor = (
  budget: RenderBudget,
  presentation: CovePresentation,
  reducedMotion: boolean,
): number =>
  budget.tier === "high" && presentation === "immersive" && !reducedMotion
    ? budget.refreshFps
    : QUALITY_PRESETS[budget.tier].targetFps;

export interface QualityPreset {
  maxDpr: number;
  shadowMapSize: number;
  grassCount: number;
  backdropTreeCount: number;
  /** Shared form, simpler surface tessellation on constrained devices. */
  landscapeDetail: LandscapeDetail;
  beeCount: number;
  lightShafts: number;
  /** Canopy density stays intact across tiers; renewal alone changes leaves. */
  leafDetail: number;
  leafShadows: boolean;
  /** Base budget; only immersive high quality may try a faster measured cadence. */
  targetFps: 60 | 30;
  /** The shadow map is redrawn on every nth render. */
  shadowEveryNthFrame: number;
  /** Presentation intervals between text readings; organ poses are sampled every frame. */
  displayStep: number;
}

export const QUALITY_PRESETS: Record<QualityTier, QualityPreset> = {
  high: {
    maxDpr: 1.75,
    shadowMapSize: 2048,
    grassCount: 6200,
    backdropTreeCount: 84,
    landscapeDetail: "full",
    beeCount: 4,
    lightShafts: 6,
    leafDetail: 1,
    leafShadows: true,
    targetFps: 60,
    // Leaves cast shadows here and move every frame; a stale map shimmers.
    shadowEveryNthFrame: 1,
    displayStep: 0.15,
  },
  medium: {
    maxDpr: 1.25,
    shadowMapSize: 1024,
    grassCount: 3200,
    backdropTreeCount: 84,
    landscapeDetail: "reduced",
    beeCount: 2,
    lightShafts: 3,
    leafDetail: 1,
    leafShadows: false,
    // A laptop demoted by a hiccup lands here; motion must stay smooth.
    targetFps: 60,
    shadowEveryNthFrame: 3,
    displayStep: 0.2,
  },
  low: {
    maxDpr: 1,
    shadowMapSize: 512,
    grassCount: 1400,
    backdropTreeCount: 84,
    landscapeDetail: "reduced",
    beeCount: 1,
    lightShafts: 0,
    leafDetail: 1,
    leafShadows: false,
    targetFps: 30,
    shadowEveryNthFrame: 4,
    displayStep: 0.2,
  },
};

export interface DeviceHints {
  coarsePointer: boolean;
  cores: number | undefined;
  memoryGb: number | undefined;
}

/** A touch device with few cores or little memory starts one tier down. */
export function initialQualityTier({
  coarsePointer,
  cores,
  memoryGb,
}: DeviceHints): QualityTier {
  const small = (cores ?? 8) <= 4 || (memoryGb ?? 8) <= 4;
  return coarsePointer && small ? "medium" : "high";
}

export const lowerTier = (tier: QualityTier): QualityTier =>
  QUALITY_TIERS[
    Math.min(QUALITY_TIERS.length - 1, QUALITY_TIERS.indexOf(tier) + 1)
  ];

export const raiseTier = (tier: QualityTier): QualityTier =>
  QUALITY_TIERS[Math.max(0, QUALITY_TIERS.indexOf(tier) - 1)];

/**
 * The frame-rate window the performance monitor judges a tier by: below it
 * the tier steps down, above it up. Frames are paced to the tier's target,
 * so they cannot demonstrate headroom beyond that target. Disable inclines
 * for high and medium: Drei's short sampling windows can overestimate FPS,
 * and even a no-op incline counts toward its low-quality fallback. Low is
 * the one tier allowed to recover, to medium, when it holds its paced 30.
 */
export const monitorBoundsFor = (
  tier: QualityTier,
  target: number = QUALITY_PRESETS[tier].targetFps,
): [number, number] => {
  return [
    (target > 60 ? 0.9 : 0.75) * target,
    tier === "low" ? 0.95 * target : Infinity,
  ];
};

/** Reads the device hints the heuristic needs; safe without a window. */
export function detectDeviceHints(): DeviceHints {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return { coarsePointer: false, cores: undefined, memoryGb: undefined };
  }
  const memory = (navigator as Navigator & { deviceMemory?: number })
    .deviceMemory;
  return {
    coarsePointer: window.matchMedia("(pointer: coarse)").matches,
    cores: navigator.hardwareConcurrency || undefined,
    memoryGb: typeof memory === "number" ? memory : undefined,
  };
}
