import { createAxes, addLaterals } from "./branching";
import { GOLDEN_ANGLE } from "../determinism";
import { makeRng } from "./rng";
import { axisPoint, evaluateSkeleton, type Skeleton } from "./skeleton";
import type { TreeDefinition } from "./treeDefinition";

const SCAFFOLDS = 6;
export const PEAR_SPURS = SCAFFOLDS * 2;
export const PEAR_RADIUS = 2.3;

// A central leader carries an upward spiral of fruiting limbs. Higher limbs
// are shorter, leaving a tapered crown and open space beneath the first tier.
export function buildPearSkeleton(seed: number): Skeleton {
  const rng = makeRng(seed);
  const { axes, add } = createAxes();
  const height = rng.range(4.1, 4.8);
  const leader = add({
    parent: -1,
    kind: "trunk",
    storey: 0,
    attachAt: 0,
    azimuth: rng.range(0, 2 * Math.PI),
    elevation: Math.PI / 2 - rng.range(0.07, 0.16),
    sagPerMetre: 0,
    maxLength: height,
    maxRadius: 0.118,
    flatten: [1, 1],
    rings: 7,
    sides: 8,
  });
  const spin = rng.range(0, 2 * Math.PI);
  const openSide = rng.fork(17).range(0, 2 * Math.PI);
  for (let i = 0; i < SCAFFOLDS; i++) {
    const tier = i / (SCAFFOLDS - 1);
    const exposure = Math.cos(spin + i * GOLDEN_ANGLE - openSide);
    const limb = add({
      parent: leader.id,
      kind: "limb",
      storey: 0,
      attachAt: height * (0.24 + 0.61 * tier + rng.range(-0.024, 0.024)),
      azimuth: spin + i * GOLDEN_ANGLE + rng.range(-0.49, 0.49),
      elevation: rng.range(0.6, 0.9) + tier * 0.15 - 0.19 * exposure,
      sagPerMetre: rng.range(0.09, 0.23) * (1 + 0.32 * exposure),
      maxLength: PEAR_RADIUS * (1 - 0.65 * tier) * rng.range(0.83, 1),
      maxRadius: 0.067 * (1 - 0.66 * tier),
      flatten: [1, 1],
      sideBend: rng.range(-0.24, 0.24),
      rings: 7,
      sides: 9,
    });
    // Each scaffold forks into two older arms. Short fruiting spurs sit among
    // sprays of younger extension shoots, whose tips turn back toward the light.
    for (const side of [-1, 1]) {
      const arm = add({
        parent: limb.id,
        kind: "sub",
        storey: i,
        attachAt:
          limb.maxLength *
          rng.range(side < 0 ? 0.34 : 0.65, side < 0 ? 0.53 : 0.86),
        azimuth: limb.azimuth + side * rng.range(0.48, 1.05),
        elevation: rng.range(0.24, 0.7),
        sagPerMetre: 0.17,
        sideBend: side * rng.range(0.08, 0.2),
        maxLength: rng.range(0.77, 1.18) * (1 - 0.36 * tier),
        maxRadius: limb.maxRadius * 0.44,
        flatten: [1, 0.93],
        rings: 5,
        sides: 7,
      });
      addLaterals(add, arm, "spur", {
        attachments: [rng.range(0.45, 0.84)],
        azimuth: side * 0.74,
        elevation: 0.22,
        sagPerMetre: 2.8,
        length: rng.range(0.1, 0.17),
        radiusRatio: 0.28,
        rings: 3,
        sides: 5,
      });
      addLaterals(
        add,
        arm,
        "twig",
        {
          attachments: [0.28, 0.54, 0.78, 0.96],
          azimuth: rng.range(0.65, 1.12),
          elevation: rng.range(0.25, 0.62),
          sagPerMetre: 0.23,
          length: rng.range(0.31, 0.58),
          radiusRatio: 0.29,
          rings: 4,
          sides: 5,
        },
        (shoot) => {
          addLaterals(add, shoot, "twig", {
            attachments: [0.63, 0.94],
            azimuth: 0.85,
            elevation: 0.12,
            sagPerMetre: 0.05,
            length: 0.19,
            radiusRatio: 0.42,
            rings: 3,
            sides: 4,
          });
        },
      );
    }
  }
  // Upright vegetative shoots fill the spaces between the older fruiting limbs.
  // Keep them separate from crop-bearing spurs so a denser crown has the same crop.
  const limbs = axes.filter((axis) => axis.kind === "limb");
  for (const limb of limbs) {
    addLaterals(
      add,
      limb,
      "sub",
      {
        attachments: [0.22, 0.59, 0.93],
        azimuth: rng.range(0.6, 1.4),
        elevation: rng.range(0.15, 0.45),
        sagPerMetre: 0.13,
        length: 0.38 + 0.56 * limb.maxLength,
        radiusRatio: 0.34,
        rings: 5,
        sides: 6,
      },
      (shoot) => {
        addLaterals(add, shoot, "twig", {
          attachments: [0.22, 0.39, 0.6, 0.78, 0.96],
          azimuth: rng.range(0.7, 1.4),
          elevation: rng.range(-0.5, 0.1),
          sagPerMetre: 0.1,
          length: rng.range(0.14, 0.38),
          radiusRatio: 0.35,
          rings: 3,
          sides: 4,
        });
      },
    );
  }
  // Vary the sweep and headings of vegetative twigs without moving the spurs.
  const tips = rng.fork(11);
  for (const axis of axes) {
    if (axis.kind !== "twig") continue;
    axis.azimuth += tips.range(-0.26, 0.26);
    axis.elevation += tips.range(-0.16, 0.24);
    axis.sideBend = tips.range(-0.21, 0.21);
    axis.sagPerMetre *= tips.range(0.7, 1.35);
  }
  return { species: "cove_pear", seed, height, axes };
}

export function pearBlossomAnchors(seed: number) {
  const skeleton = buildPearSkeleton(seed);
  const poses = evaluateSkeleton(skeleton);
  return skeleton.axes
    .filter((axis) => axis.kind === "spur")
    .map((axis) => axisPoint(axis, poses[axis.id], axis.maxLength).position);
}

export const PEAR_DEFINITION: TreeDefinition = {
  buildSkeleton: buildPearSkeleton,
  leaves: {
    kind: "slots",
    params: {
      hostKinds: ["sub", "twig", "spur"],
      cardsPerMetre: 21,
      terminalFraction: 0.92,
      terminalFractionByKind: { sub: 0.38 },
      populationLimit: 1350,
      barkClearance: 0,
      size: 0.135,
      aspect: 0.52,
      sizeJitter: 0.17,
      holdElevation: 0.12,
      elevationJitter: 0.35,
      sideAngle: 0.95,
      sideJitter: 0.68,
      rollJitter: 0.75,
      forwardLean: 0.4,
      minVitality: 0.65,
      color: [0.115, 0.335, 0.105],
      colorJitter: 0.045,
      youngColor: [0.33, 0.52, 0.16],
      flush: null,
    },
  },
  // FloweringGuild owns the pollinated crop and its return sites.
  fruit: {
    slots: 0,
    fate: "fall",
    hostKinds: [],
    hostMaxStorey: 0,
    atRange: [0, 1],
    size: 0.35,
    outwardTilt: 0,
  },
  appearance: {
    bark: "#655142",
    leafShape: {
      kind: "pear",
      widths: [0.022, 0.025, 0.034, 0.54, 0.88, 1, 0.92, 0.72, 0.44, 0.2, 0],
      droop: 0.12,
      fold: 0.085,
    },
    leafSurface: { back: "#92b57b", mix: 0.36, roughness: 0.49, flutter: 0.64 },
    fruitShape: "pear",
    fruitSurface: { skin: "pear", roughness: 0.58, flatShading: false },
  },
  fruitColors: () => ({ unripe: "#80a94f", ripe: "#bdd475" }),
};
