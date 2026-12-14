import type { TreeDefinition } from "./treeDefinition";
import type { CrownLeafParams } from "./crownLeaves";
import type { FruitParams } from "./fruit";
import { makeRng } from "./rng";
import type { Axis, Skeleton } from "./skeleton";
import { RENEWAL } from "../../integration/renewal";

export const BANANA = {
  stemHeight: [2.4, 3.4] as [number, number],
  stemRadius: [0.11, 0.16] as [number, number],
  maxLiveStems: 4,
  matRadius: 0.9,
  leafLength: [0.9, 2.6] as [number, number],
  bunchLength: 0.9,
};

export function buildBananaSkeleton(seed: number, form = BANANA): Skeleton {
  const rng = makeRng(seed);
  const axes: Axis[] = [];
  for (let slot = 0; slot < form.maxLiveStems; slot++) {
    const angle = rng.range(0, Math.PI * 2);
    const distance = slot === 0 ? 0 : rng.range(0.45, form.matRadius);
    const stem: Axis = {
      id: axes.length,
      parent: -1,
      kind: "pseudostem",
      storey: slot,
      attachAt: 0,
      offset: [Math.cos(angle) * distance, 0, Math.sin(angle) * distance],
      azimuth: angle,
      elevation: Math.PI / 2 - rng.range(0.02, 0.08),
      sagPerMetre: 0,
      renewal: { offset: slot / form.maxLiveStems, emergence: 0 },
      maxLength: rng.range(...form.stemHeight),
      maxRadius: rng.range(...form.stemRadius),
      flatten: [1, 0.94],
      rings: 12,
      sides: 14,
    };
    axes.push(stem, {
      id: axes.length + 1,
      parent: stem.id,
      kind: "bunchStalk",
      storey: slot,
      attachAt: stem.maxLength * 0.97,
      azimuth: angle,
      elevation: 0.7,
      sagPerMetre: 1.8,
      renewal: {
        offset: slot / form.maxLiveStems,
        emergence: RENEWAL.emerge,
      },
      maxLength: 1,
      maxRadius: 0.035,
      flatten: [1, 1],
      rings: 3,
      sides: 4,
    });
  }
  return {
    species: "banana",
    seed,
    axes,
    height: form.stemHeight[1],
    boundingRadius: form.matRadius + form.leafLength[1] + 0.5,
  };
}

export const BANANA_LEAVES: CrownLeafParams = {
  hostKind: "pseudostem",
  capacity: 64,
  leavesPerCrown: 8,
  length: BANANA.leafLength,
  sizeJitter: 0.12,
  elevationKeys: [
    [0, 1.35],
    [0.4, 0.75],
    [0.85, 0.35],
    [1, -0.5],
  ],
  colorKeys: [
    [0, [0.62, 0.78, 0.38]],
    [0.15, [0.28, 0.56, 0.2]],
    [0.8, [0.22, 0.48, 0.17]],
    [0.92, [0.62, 0.6, 0.25]],
    [1, [0.45, 0.33, 0.15]],
  ],
  deadColor: [0.42, 0.3, 0.14],
};
export const BANANA_FRUIT: FruitParams = {
  slots: 4,
  slotsPerHost: 1,
  fate: "wither",
  hostKinds: ["bunchStalk"],
  hostMaxStorey: Infinity,
  atRange: [0.9, 0.9],
  size: BANANA.bunchLength,
  outwardTilt: 0,
};

/** The species' authored form, foliage, surfaces and decorative motion. */
export const BANANA_DEFINITION: TreeDefinition = {
  buildSkeleton: buildBananaSkeleton,
  leaves: { kind: "crown", params: BANANA_LEAVES },
  fruit: BANANA_FRUIT,
  appearance: {
    bark: "#8aa353",
    leafShape: {
      kind: "banana",
      seed: 5,
      droop: 0.85,
      fold: 0.085,
      width: 0.3,
    },
    leafSurface: { back: "#79b545", mix: 0.5, roughness: 0.8, flutter: 0.25 },
    fruitShape: "banana",
    fruitSurface: { roughness: 0.6, flatShading: false, bellColor: "#7d2e3f" },
  },
  fruitColors: () => ({ unripe: "#7da24a", ripe: "#e3c94f" }),
};
