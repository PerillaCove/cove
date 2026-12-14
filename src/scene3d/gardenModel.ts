import { GOLDEN_ANGLE, hash01 } from "./determinism";
import { isWater } from "./coast";
import { rockCoverAt } from "./coastalRockModel";
import { smoothstep } from "./species/curves";

export const GARDEN_FORMS = ["open", "cluster", "spire"] as const;
export type GardenForm = (typeof GARDEN_FORMS)[number];

// Pockets along the grove and clearing edges leave the grazing centre open.
const PATCHES = [
  [-20, 8, 2.5],
  [-13, 12, 2.4],
  [-6, 15, 2.8],
  [2, 14, 2.2],
  [11, 15, 2.6],
  [19, 12, 2.5],
  [24, 6, 2.8],
  [21, -1, 2.2],
  [25, -5, 1.8],
  [24, -12, 1.7],
  [-9, -10, 1.6],
  [-4, 6, 1.5],
  [-17, -14, 2.5],
  [-25, -8, 2.8],
  [-26, 1, 2.2],
  [-8, -6, 1.7],
  [-20, 18, 3],
  [-10, 24, 2.8],
  [4, 23, 2.6],
  [19, 23, 3],
  [29, -5, 3],
  [21, -19, 3],
  [-7, -24, 2.8],
  [-10, -23, 2.5],
] as const;
const PLANTS_PER_PATCH = 18;
export const MAX_PLANTS = PATCHES.length * PLANTS_PER_PATCH;

/** The same patch envelope lowers surrounding grass and excludes shrub scatter. */
export function gardenCoverAt(x: number, z: number): number {
  let cover = 0;
  for (const [cx, cz, radius] of PATCHES) {
    const distance = Math.hypot((x - cx) / radius, (z - cz) / (radius * 0.65));
    cover = Math.max(cover, 1 - smoothstep(0.65, 1.3, distance));
  }
  return cover;
}

export function buildGardenPlants() {
  const result = [];
  // Stable order shared by the bloom and stem instance buffers.
  for (let ordinal = 0; ordinal < PLANTS_PER_PATCH; ordinal += 1) {
    for (const [patch, [cx, cz, radius]] of PATCHES.entries()) {
      const seed = patch * 97 + ordinal * 13 + 811;
      const angle = ordinal * GOLDEN_ANGLE + hash01(patch + 7) * Math.PI * 2;
      const reach = Math.sqrt((ordinal + 0.5) / PLANTS_PER_PATCH) * radius;
      const x = cx + Math.cos(angle) * reach;
      const z = cz + Math.sin(angle) * reach * 0.65;
      if (isWater(x, z, 1.2) || rockCoverAt(x, z, 0.3)) continue;
      result.push({
        x,
        z,
        seed,
        patch,
        form: GARDEN_FORMS[patch % 3],
      });
    }
  }
  return result;
}
