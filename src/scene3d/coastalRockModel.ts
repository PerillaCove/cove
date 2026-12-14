import {
  innerShorePoint,
  shingleFan,
  shoreDistance,
  shoreRockiness,
} from "./coast";
import { hash01 } from "./determinism";
import { terrainHeight } from "./terrain";

export const ROCK_FORMS = ["block", "ledge", "slab", "spur"] as const;
export type RockForm = (typeof ROCK_FORMS)[number];
interface CoastalRock {
  form: RockForm;
  x: number;
  y: number;
  z: number;
  rotation: number;
  seed: number;
  scale: readonly [number, number, number];
}

function covers(rock: CoastalRock, x: number, z: number, margin: number) {
  const dx = x - rock.x,
    dz = z - rock.z;
  const c = Math.cos(rock.rotation),
    s = Math.sin(rock.rotation);
  return (
    Math.abs(dx * c - dz * s) < rock.scale[0] * 1.2 + margin &&
    Math.abs(dx * s + dz * c) < rock.scale[2] * 1.1 + margin
  );
}

function buildCoastalRocks() {
  const [spurX, spurZ] = innerShorePoint(-2.71, 1.65);
  const spur: CoastalRock = {
    form: "spur",
    x: spurX,
    y: terrainHeight(spurX, spurZ) - 0.68,
    z: spurZ,
    seed: 84,
    rotation: -2.45,
    scale: [3.75, 1.85, 2.35],
  };
  const rocks = [spur];
  for (let z = -43; z < 7; z += 2.4) {
    for (let x = -17; x < 36; x += 2.4) {
      const seed = x * 7.3 + z * 11.9;
      const px = x + (hash01(seed) - 0.5) * 1.6;
      const pz = z + (hash01(seed + 1) - 0.5) * 1.6;
      const shore = shoreDistance(px, pz);
      const gravel = shingleFan(px, pz);
      if (shore < -1.4 || shore > 2.8 || shoreRockiness(px, pz) < 0.16)
        continue;
      // Exposed beds follow the bank. Smaller, detached stones gather at their foot.
      const bedding = Math.sin(pz * 0.43 + px * 0.17);
      const atSpur = covers(spur, px, pz, 1);
      const outcrop =
        !atSpur && shore > -0.35 && bedding > -0.3 + 1.37 * gravel;
      const size = outcrop
        ? 1.3 + 0.62 * bedding
        : (0.29 + hash01(seed + 2) * 0.68) * (1 - gravel * 0.34);
      const form: RockForm = outcrop
        ? bedding > 0.35
          ? "ledge"
          : "slab"
        : "block";
      // Long axes follow the bank; bedding remains nearly horizontal.
      const dx = shoreDistance(px + 0.1, pz) - shoreDistance(px - 0.1, pz);
      const dz = shoreDistance(px, pz + 0.1) - shoreDistance(px, pz - 0.1);
      rocks.push({
        x: px,
        z: pz,
        seed,
        form,
        y:
          terrainHeight(px, pz) -
          size * (outcrop ? 0.26 : 0.14 + 0.19 * gravel),
        rotation: Math.atan2(dx, dz) + (hash01(seed + 4) - 0.5) * 0.45,
        scale: [
          size * (form === "ledge" ? 1.8 : 1.35),
          size * (form === "block" ? 1.15 : 0.65),
          size,
        ],
      });
    }
  }
  return rocks;
}

/** Rendering and all decorative planting share these fixed, buried footprints. */
export const coastalRocks = buildCoastalRocks();
export function rockCoverAt(x: number, z: number, margin = 0): boolean {
  return coastalRocks.some((rock) => covers(rock, x, z, margin));
}
