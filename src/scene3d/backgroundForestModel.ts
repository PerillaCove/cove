import { GOLDEN_ANGLE, hash01 } from "./determinism";
import { isWater } from "./coast";
import { SCENE_CAMERA } from "./layout";
import { TERRAIN_HALF_EXTENT } from "./sceneBounds";

export const BACKDROP_GAP = {
  center: Math.atan2(20, 60),
  halfWidth: 0.45,
} as const;

export const BACKDROP_ARCHETYPES = ["broad", "emergent", "spreading"] as const;
export type BackdropArchetype = (typeof BACKDROP_ARCHETYPES)[number];

/** Dimensions are metres: leaves never inherit a unit crown's huge scale. */
export const BACKDROP_FORMS = {
  broad: {
    height: 13,
    reach: 4.2,
    crownStart: 0.29,
    tiers: 5,
    limbs: 4,
    leafSize: 0.76,
  },
  emergent: {
    height: 20,
    reach: 4.1,
    crownStart: 0.41,
    tiers: 5,
    limbs: 4,
    leafSize: 0.81,
  },
  spreading: {
    height: 7.8,
    reach: 3.7,
    crownStart: 0.19,
    tiers: 4,
    limbs: 5,
    leafSize: 0.68,
  },
} as const;

export interface BackdropTree {
  x: number;
  z: number;
  height: number;
  crownScale: number;
  depth: number;
  depthBand: 0 | 1 | 2;
  seed: number;
  archetype: BackdropArchetype;
  lean: number;
  rotation: number;
  hueShift: number;
}

// Low, wide edge crowns overlap beneath the taller forest without entering the clearing.
const BANDS = [
  {
    radius: 27,
    heightMin: 5.5,
    heightMax: 9,
    crownScale: 1.1,
    archetype: "spreading",
    depth: 0,
  },
  {
    radius: 51,
    heightMin: 11,
    heightMax: 16,
    crownScale: 1,
    archetype: "broad",
    depth: 0.5,
  },
  {
    radius: 61,
    heightMin: 13.5,
    heightMax: 24.8,
    crownScale: 1,
    archetype: "emergent",
    depth: 1,
  },
] as const;

export function backdropCrownRadius(
  tree: Pick<BackdropTree, "archetype" | "height" | "crownScale">,
) {
  const form = BACKDROP_FORMS[tree.archetype];
  return (
    (((form.reach * 1.5 + form.leafSize * 1.3) * tree.height) / form.height) *
      tree.crownScale +
    tree.height * 0.07
  );
}

const orbitRadius = Math.hypot(
  SCENE_CAMERA.position[0] - SCENE_CAMERA.target[0],
  SCENE_CAMERA.position[2] - SCENE_CAMERA.target[2],
);

/**
 * Each prefix fills all depths and the arc outside the sunset opening.
 * Density changes reveal or hide trees; a surviving tree never moves.
 */
export function buildBackdropTrees(count: number): BackdropTree[] {
  const requested = Math.max(0, Math.floor(count));
  const trees: BackdropTree[] = [];

  for (let index = 0; index < requested; index += 1) {
    const bandIndex = (index % BANDS.length) as 0 | 1 | 2;
    const band = BANDS[bandIndex];
    const ordinal = Math.floor(index / BANDS.length);
    const seed = bandIndex * 10_000 + ordinal + 1;
    const fraction =
      ((ordinal * GOLDEN_ANGLE) / (Math.PI * 2) + bandIndex * 0.31 + 0.17) % 1;
    const radius = band.radius + (hash01(seed + 1.3) - 0.5) * 10;
    const tree: BackdropTree = {
      x: 0,
      z: 0,
      height:
        band.heightMin + hash01(seed + 2.9) * (band.heightMax - band.heightMin),
      crownScale: band.crownScale * (0.81 + hash01(seed + 4.1) * 0.44),
      depth: band.depth,
      depthBand: bandIndex,
      seed,
      archetype: band.archetype,
      lean: (hash01(seed + 5.3) - 0.5) * 0.12,
      rotation: hash01(seed + 7.7) * Math.PI * 2,
      hueShift: (hash01(seed + 9.1) - 0.5) * 0.08,
    };
    // Each identity searches independently: population prefixes stay stable.
    for (let attempt = 0; attempt < 256; attempt++) {
      const theta =
        BACKDROP_GAP.center +
        BACKDROP_GAP.halfWidth +
        ((fraction + attempt * 0.037) % 1) *
          (Math.PI * 2 - BACKDROP_GAP.halfWidth * 2);
      tree.x = Math.sin(theta) * radius;
      tree.z = -Math.cos(theta) * radius;
      const clearance = Math.abs(
        Math.hypot(
          tree.x - SCENE_CAMERA.target[0],
          tree.z - SCENE_CAMERA.target[2],
        ) - orbitRadius,
      );
      if (
        !isWater(tree.x, tree.z, 3) &&
        Math.abs(tree.x) < TERRAIN_HALF_EXTENT &&
        Math.abs(tree.z) < TERRAIN_HALF_EXTENT &&
        clearance > backdropCrownRadius(tree) + 2
      )
        break;
      if (attempt === 255)
        throw new Error(`No dry, camera-clear backdrop placement for ${seed}`);
    }
    trees.push(tree);
  }

  return trees;
}
