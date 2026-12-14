import type { TreeDefinition } from "./treeDefinition";
import { createAxes, addLaterals } from "./branching";
import { allometricRadius, clamp } from "./curves";
import type { FruitParams } from "./fruit";
import type { LeafParams } from "./leaves";
import { GOLDEN_ANGLE, makeRng } from "./rng";
import type { Skeleton } from "./skeleton";

export const JACKFRUIT = {
  height: 13.2,
  trunkAllometry: { k: 0.018, exponent: 1.25 },
  firstLimbHeight: 1.3,
  limbSpacing: 0.8,
  limbLevels: 13,
  limbsPerLevel: 2,
  crownRadiusShare: 0.45,
  crownRadiusMax: 6,
  limbMinLength: 0.6,
  limbConeSlope: 0.5,
  limbElevation: [0.35, 0.75],
  limbSagPerMetre: 0.1,
  subsPerLimb: 4,
  subLengthRatio: 0.55,
  twigLengthRatio: 0.6,
  twigAttach: [0.35, 0.6, 0.85],
};

export const jackfruitLimbLevel = (limb: number, form = JACKFRUIT): number =>
  Math.floor(limb / form.limbsPerLevel);

export const jackfruitLimbHeight = (limb: number, form = JACKFRUIT): number =>
  form.firstLimbHeight + form.limbSpacing * jackfruitLimbLevel(limb, form);

export const jackfruitDomeProfile = (u: number): number =>
  1 - 0.9 * ((u - 0.5) / 0.5) ** 2;

export const jackfruitLimbMaxLength = (
  limb: number,
  form = JACKFRUIT,
): number =>
  Math.min(form.crownRadiusMax, form.crownRadiusShare * form.height) *
  jackfruitDomeProfile(jackfruitLimbHeight(limb, form) / form.height);

export interface JackfruitVariant {
  limbAzimuth: number[];
  limbLengthScale: number[];
  limbElevationJitter: number[];
  subAttach: number[][];
}

export function jackfruitVariant(
  seed: number,
  form = JACKFRUIT,
): JackfruitVariant {
  const rng = makeRng(seed);
  const limbs = Array.from(
    { length: form.limbLevels * form.limbsPerLevel },
    (_, i) => i,
  );
  return {
    limbAzimuth: limbs.map(
      (i) =>
        jackfruitLimbLevel(i, form) * GOLDEN_ANGLE +
        (i % form.limbsPerLevel) * ((Math.PI * 2) / form.limbsPerLevel) +
        rng.range(-0.45, 0.45),
    ),
    limbLengthScale: limbs.map(() => rng.range(0.85, 1)),
    limbElevationJitter: limbs.map(() => rng.range(-0.08, 0.08)),
    subAttach: limbs.map(() =>
      Array.from({ length: form.subsPerLimb }, () =>
        rng.range(0.25, 0.85),
      ).sort(),
    ),
  };
}

export function buildJackfruitSkeleton(
  seed: number,
  form = JACKFRUIT,
): Skeleton {
  const variant = jackfruitVariant(seed, form);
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

    maxRadius: allometricRadius(
      form.height,
      form.trunkAllometry.k,
      form.trunkAllometry.exponent,
    ),
    flatten: [1, 1],
    rings: 12,
    sides: 12,
  });

  for (let limb = 0; limb < form.limbLevels * form.limbsPerLevel; limb += 1) {
    const maxLength =
      jackfruitLimbMaxLength(limb, form) * variant.limbLengthScale[limb];
    const cap = clamp(
      form.limbMinLength +
        form.limbConeSlope * (form.height - jackfruitLimbHeight(limb, form)),
      form.limbMinLength,
      jackfruitLimbMaxLength(limb, form),
    );
    const u = jackfruitLimbHeight(limb, form) / form.height;
    const dome = jackfruitDomeProfile(u);
    const limbAxis = push({
      parent: 0,
      kind: "limb",
      storey: jackfruitLimbLevel(limb, form),
      attachAt: jackfruitLimbHeight(limb, form),
      azimuth: variant.limbAzimuth[limb],
      elevation:
        form.limbElevation[0] +
        (form.limbElevation[1] - form.limbElevation[0]) * u +
        variant.limbElevationJitter[limb],
      sagPerMetre:
        form.limbSagPerMetre *
        (0.8 + 0.4 * Math.abs(Math.sin(variant.limbAzimuth[limb]))),

      maxLength: Math.min(maxLength, cap),

      maxRadius: 0.06 + 0.06 * dome,
      flatten: [1, 1],
      rings: 6,
      sides: 6,
    });

    const subLength = Math.min(maxLength * form.subLengthRatio, cap * 0.5);
    addLaterals(
      push,
      limbAxis,
      "sub",
      {
        attachments: variant.subAttach[limb],
        azimuth: 0.6,
        elevation: 0.15,
        sagPerMetre: 0.12,
        length: subLength,
        radiusRatio: 0.45,
        rings: 3,
        sides: 4,
      },
      (sub) =>
        addLaterals(push, sub, "twig", {
          attachments: form.twigAttach,
          azimuth: -0.7,
          elevation: 0.3,
          sagPerMetre: 0.15,
          length: Math.min(sub.maxLength * form.twigLengthRatio, cap * 0.25),
          radiusRatio: 0.4,
          rings: 2,
          sides: 3,
        }),
    );
  }

  return { species: "jackfruit", seed, axes, height: form.height };
}

export const JACKFRUIT_LEAVES: LeafParams = {
  hostKinds: ["limb", "sub", "twig"],
  cardsPerMetre: 6,
  terminalFraction: 0.55,
  terminalFractionByKind: { trunk: 0.7, limb: 0.35, twig: 1 },
  populationLimit: 1500,
  size: 0.9,
  aspect: 0.55,
  sizeJitter: 0.2,
  holdElevation: -0.15,
  elevationJitter: 0.3,
  sideAngle: 1.0,
  sideJitter: 0.5,
  rollJitter: 0.4,
  forwardLean: 0.35,

  minVitality: 0.66,
  color: [0.15, 0.33, 0.12],
  colorJitter: 0.03,
  youngColor: [0.3, 0.5, 0.2],
  flush: null,
};

export const JACKFRUIT_FRUIT: FruitParams = {
  slots: 12,

  fate: "wither",
  hostKinds: ["trunk", "limb"],
  hostShareByKind: { trunk: 0.5, limb: 0.5 },

  hostMaxStorey: 2,
  atRange: [0.12, 0.45],
  atRangeByKind: { limb: [0.05, 0.3] },
  size: 0.55,
  outwardTilt: 0.15,
  outwardTiltByKind: { trunk: 0.9 },
};

/** The species' authored form, foliage, surfaces and decorative motion. */
export const JACKFRUIT_DEFINITION: TreeDefinition = {
  buildSkeleton: buildJackfruitSkeleton,
  leaves: { kind: "slots", params: JACKFRUIT_LEAVES },
  fruit: JACKFRUIT_FRUIT,
  appearance: {
    bark: "#6b4f33",
    leafShape: {
      kind: "blade",
      widths: [0, 0.9, 1, 0],
      droop: 0.15,
      fold: 0.05,
    },
    leafSurface: { back: "#7fa35a", mix: 0.45, roughness: 0.45, flutter: 0.8 },
    fruitShape: "jackfruit",
    fruitSurface: { roughness: 0.9, flatShading: false },
  },
  fruitColors: () => ({ unripe: "#6f8f3e", ripe: "#b1a94e" }),
};
