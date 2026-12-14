import type { TreeDefinition } from "./treeDefinition";
import { createAxes, addLaterals } from "./branching";
import { allometricRadius, clamp } from "./curves";
import type { FruitParams } from "./fruit";
import type { LeafParams } from "./leaves";
import { makeRng } from "./rng";
import type { Skeleton } from "./skeleton";

export const DURIAN = {
  height: 14,
  trunkAllometry: { k: 0.016, exponent: 1.25 },
  firstTierHeight: 0.8,
  tierSpacing: 1.1,
  tierCount: 12,
  branchesPerTier: [3, 4],
  branchMaxLength: 4.95,
  branchMinLength: 0.6,
  branchConeSlope: 0.45,
  branchElevation: 0.17,
  branchSagPerMetre: 0.105,
  subBranchLengthRatio: 0.45,
  buttress: { count: 5, reach: 1.4, height: 0.9 },
};

export const durianTierHeight = (tier: number, form = DURIAN): number =>
  form.firstTierHeight + form.tierSpacing * tier;
const branchCap = (tier: number, form = DURIAN): number =>
  clamp(
    form.branchMinLength +
      form.branchConeSlope * (form.height - durianTierHeight(tier, form)),
    form.branchMinLength,
    form.branchMaxLength,
  );

export interface DurianVariant {
  branchesPerTier: number[];
  tierAzimuth: number[];
  branchLengthScale: number[][];
  branchAzimuthJitter: number[][];
  branchElevationJitter: number[][];
  subAttach: number[][][];
  buttressAzimuth: number[];
}

export function durianVariant(seed: number, form = DURIAN): DurianVariant {
  const rng = makeRng(seed);
  const tiers = Array.from({ length: form.tierCount }, (_, tier) => tier);
  const branchesPerTier = tiers.map(() =>
    rng.int(2) === 0 ? form.branchesPerTier[0] : form.branchesPerTier[1],
  );
  return {
    branchesPerTier,
    tierAzimuth: tiers.map(() => rng.range(0, Math.PI * 2)),
    branchLengthScale: branchesPerTier.map((count) =>
      Array.from({ length: count }, () => rng.range(0.73, 1)),
    ),
    branchAzimuthJitter: branchesPerTier.map((count) =>
      Array.from({ length: count }, () => rng.range(-0.3, 0.3)),
    ),
    branchElevationJitter: branchesPerTier.map((count) =>
      Array.from({ length: count }, () => rng.range(-0.06, 0.06)),
    ),
    subAttach: branchesPerTier.map((count) =>
      Array.from({ length: count }, () => [
        rng.range(0.35, 0.48),
        rng.range(0.62, 0.78),
      ]),
    ),
    buttressAzimuth: Array.from(
      { length: form.buttress.count },
      (_, i) => (i / form.buttress.count) * Math.PI * 2 + rng.range(-0.3, 0.3),
    ),
  };
}

export function buildDurianSkeleton(seed: number, form = DURIAN): Skeleton {
  const variant = durianVariant(seed, form);
  const { axes, add: push } = createAxes();

  push({
    parent: -1,
    kind: "trunk",
    storey: 0,
    attachAt: 0,
    azimuth: 0,
    elevation: Math.PI / 2,
    sagPerMetre: 0,

    maxLength: form.height,

    maxRadius:
      allometricRadius(
        form.height,
        form.trunkAllometry.k,
        form.trunkAllometry.exponent,
      ) + 0.05,
    flatten: [1, 1],
    rings: 16,
    sides: 14,
  });

  const b = form.buttress;
  const buttressLength = Math.hypot(b.height, b.reach);
  variant.buttressAzimuth.forEach((azimuth) => {
    push({
      parent: 0,
      kind: "buttress",
      storey: 0,
      attachAt: b.height,
      azimuth,
      elevation: -Math.atan2(b.height, b.reach),
      sagPerMetre: 0,

      maxLength: buttressLength,

      maxRadius: 0.45,
      flatten: [0.12, 1],
      rings: 4,
      sides: 6,
    });
  });

  for (let tier = 4; tier < form.tierCount; tier += 1) {
    const count = variant.branchesPerTier[tier];
    const tierY = durianTierHeight(tier, form);
    const cap = branchCap(tier, form);
    for (let j = 0; j < count; j += 1) {
      const maxLength = Math.min(
        form.branchMaxLength * variant.branchLengthScale[tier][j],
        cap,
      );
      const branch = push({
        parent: 0,
        kind: "tier",
        storey: tier,
        attachAt:
          tierY + 0.3 * Math.sin(variant.tierAzimuth[tier] + tier + j * 2.1),
        azimuth:
          variant.tierAzimuth[tier] +
          (j / count) * Math.PI * 2 +
          variant.branchAzimuthJitter[tier][j],
        elevation:
          form.branchElevation +
          0.1 * (tier / form.tierCount) +
          variant.branchElevationJitter[tier][j],
        sideBend: variant.branchAzimuthJitter[tier][j] * 0.6,
        sagPerMetre:
          form.branchSagPerMetre * (1 + 0.38 * Math.sin(j * 2.6 + tier + seed)),

        maxLength,

        maxRadius: 0.044 + 0.018 * maxLength,
        flatten: [1, 1],
        rings: 6,
        // The persistent, fruiting tiers sit where the tour looks.
        sides: tier >= 4 && tier <= 7 ? 8 : 6,
      });

      const subLength = maxLength * form.subBranchLengthRatio;
      addLaterals(
        push,
        branch,
        "sub",
        {
          attachments: variant.subAttach[tier][j],
          azimuth: 0.65,
          elevation: 0.1,
          sagPerMetre: 0.12,
          length: subLength,
          radiusRatio: 0.5,
          rings: 3,
          sides: 4,
        },
        (sub) =>
          addLaterals(push, sub, "twig", {
            attachments: [0.45, 0.8],
            azimuth: -0.7,
            elevation: 0.15,
            sagPerMetre: 0.15,
            length: Math.min(sub.maxLength * 0.5, cap * 0.25),
            radiusRatio: 0.4,
            rings: 2,
            sides: 3,
          }),
      );
    }
  }

  return { species: "durian", seed, axes, height: form.height };
}

export const DURIAN_LEAVES: LeafParams = {
  hostKinds: ["tier", "sub", "twig"],
  cardsPerMetre: 9,
  terminalFraction: 0.6,
  terminalFractionByKind: { twig: 1 },
  populationLimit: 2000,
  size: 0.68,
  aspect: 0.49,
  sizeJitter: 0.3,
  holdElevation: -0.08,
  elevationJitter: 0.45,
  sideAngle: 1.05,
  sideJitter: 0.5,
  rollJitter: 0.76,
  forwardLean: 0.3,

  minVitality: 0.66,
  color: [0.13, 0.3, 0.11],
  colorJitter: 0.05,
  youngColor: [0.3, 0.48, 0.18],
  flush: null,
};

export const DURIAN_FRUIT: FruitParams = {
  slots: 24,

  fate: "fall",
  hostKinds: ["tier"],

  hostMaxStorey: Infinity,

  atRange: [0.08, 0.45],
  size: 0.42,
  outwardTilt: 0.05,
};

/** The species' authored form, foliage, surfaces and decorative motion. */
export const DURIAN_DEFINITION: TreeDefinition = {
  buildSkeleton: buildDurianSkeleton,
  leaves: { kind: "slots", params: DURIAN_LEAVES },
  fruit: DURIAN_FRUIT,
  appearance: {
    bark: "#5a4128",
    leafShape: {
      kind: "blade",
      widths: [0, 0.61, 1, 0.88, 0.46, 0],
      droop: 0.14,
      fold: 0.07,
    },
    leafSurface: { back: "#8a6236", mix: 0.6, roughness: 0.6, flutter: 1 },
    fruitShape: "durian",
    fruitSurface: { skin: "durian", roughness: 0.85, flatShading: true },
  },
  fruitColors: () => ({ unripe: "#7f9a48", ripe: "#a89a4e" }),
};
