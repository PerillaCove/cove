import { BufferGeometry, Float32BufferAttribute } from "three";
import { terrainHeight } from "./terrain";
import type { BackdropTree } from "./backgroundForestModel";
import { COVE, shoreDistance } from "./coast";
import { rockCoverAt } from "./coastalRockModel";
import { hash01 } from "./determinism";

/** Small, windswept crowns follow the receding banks, with clearings between stands. */
function buildWoodedBanks(): BackdropTree[] {
  const trees: BackdropTree[] = [];
  for (const [side, centerZ, stature] of [
    [-1, -19, 0.84],
    [-1, -29, 0.91],
    [-1, -38, 0.68],
    [1, -16, 0.75],
    [1, -25, 0.97],
    [1, -35, 0.85],
  ]) {
    // A high, irregular spine with a low skirt leaning out towards the light.
    for (let i = 0; i < 10; i++) {
      const seed = 650 + centerZ * 12 + i + side * 97;
      const z = centerZ + (hash01(seed + 0.3) - 0.5) * 9;
      const sheltered = i % 2 === 0;
      const shelf = (sheltered ? 5.6 : 2.2) + 3.1 * hash01(seed + 1.6);
      let x: number = COVE.entrance.start[0];
      for (let step = 0; step < 60 && shoreDistance(x, z) < shelf; step++)
        x += side * 0.5;
      if (
        shoreDistance(x, z) < shelf ||
        rockCoverAt(x, z, 0.24) ||
        trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < 1.6)
      )
        continue;
      const rise = hash01(seed + 2.1);
      trees.push({
        x,
        z,
        height: stature * (sheltered ? 7.2 + 5.3 * rise : 2.85 + 2.55 * rise),
        crownScale: 1.12 + 0.42 * hash01(seed + 3.2),
        depth: Math.min(0.6, (-z - 10) / 52),
        depthBand: 0,
        seed,
        archetype: sheltered
          ? rise > 0.68
            ? "emergent"
            : "broad"
          : "spreading",
        lean: side * (0.06 + 0.14 * rise),
        rotation: hash01(seed + 4) * Math.PI * 2,
        hueShift: -0.004 + 0.057 * hash01(seed + 5.7),
      });
    }
  }
  return trees;
}

export const bankTrees: readonly BackdropTree[] = buildWoodedBanks();

/** Exposed root flares descend the local fall line, then bury their tips in the slope. */
export function bankRootGeometry(trees: BackdropTree[]) {
  const positions: number[] = [],
    indices: number[] = [];
  const section = [
    [-1, -0.24],
    [-0.64, 0.53],
    [-0.08, 1],
    [0.58, 0.63],
    [1, -0.24],
  ];
  for (const tree of trees) {
    const { x, z, seed } = tree;
    if (tree.depthBand !== 0 || z > -5 || shoreDistance(x, z) > 9) continue;
    const dx = terrainHeight(x - 0.5, z) - terrainHeight(x + 0.5, z);
    const dz = terrainHeight(x, z - 0.5) - terrainHeight(x, z + 0.5);
    if (Math.hypot(dx, dz) < 0.22) continue;
    const downhill = Math.atan2(dz, dx);
    const radius = tree.height * tree.crownScale * 0.022;
    for (let root = 0; root < 4; root++) {
      const seedRoot = seed + root * 19;
      const bearing =
        downhill + (root - 1.5) * 1.45 + (hash01(seedRoot) - 0.5) * 0.7;
      const reach = radius * (5 + 5 * hash01(seedRoot + 4));
      const curl = (hash01(seedRoot + 7) - 0.5) * 0.78;
      const start = positions.length / 3;
      for (let step = 0; step <= 8; step++) {
        const t = step / 8,
          angle = bearing + curl * t;
        const along = reach * t;
        const cx = x + Math.cos(angle) * along,
          cz = z + Math.sin(angle) * along;
        const width = radius * (0.08 + 0.95 * (1 - t) ** 1.4);
        const ridge = radius * (0.32 + 2.8 * (1 - t) ** 4);
        for (const [side, lift] of section) {
          const px = cx - Math.sin(angle) * side * width;
          const pz = cz + Math.cos(angle) * side * width;
          positions.push(
            px,
            terrainHeight(px, pz) + lift * ridge - 0.15 * t ** 3,
            pz,
          );
        }
        if (step === 0) continue;
        for (let j = 0; j < section.length - 1; j++) {
          const a = start + (step - 1) * section.length + j,
            b = a + section.length;
          indices.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
