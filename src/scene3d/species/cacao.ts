import type { TreeDefinition } from "./treeDefinition";
import { createAxes } from "./branching";
import type { FruitParams } from "./fruit";
import type { LeafParams } from "./leaves";
import { makeRng } from "./rng";
import type { Axis, Skeleton } from "./skeleton";

export const CACAO = {
  jorquetteHeight: [1.0, 1.5],
  storeyRise: [0.8, 1.05],
  storeyDrop: 0.08,
  maxStoreys: 3,
  fansPerJorquette: [3, 5],
  fanMaxLength: [2.2, 2.9],
  laterFanMaxLength: [1.65, 2.15],
  fanElevation: 0.35,
  fanSagPerMetre: 0.12,
  fan2PerFan: [2, 3],
  fan2Ratio: 0.5,
  fan2AttachRange: [0.35, 0.75],
  fan3PerFan2: 2,
  fan3Ratio: 0.5,
};

export interface CacaoVariant {
  jorquetteHeight: number;
  storeyRises: number[];
  fansPerStorey: number[];
  fanLengths: number[][];
  fanAzimuthJitter: number[][];
  fan2Count: number[][];
  fan2Attach: number[][][];
  genotype: "yellow" | "red";
}

export function cacaoVariant(seed: number, form = CACAO): CacaoVariant {
  const rng = makeRng(seed);
  const jorquetteHeight = rng.range(
    form.jorquetteHeight[0],
    form.jorquetteHeight[1],
  );
  const storeyRises = Array.from({ length: form.maxStoreys }, () =>
    rng.range(form.storeyRise[0], form.storeyRise[1]),
  );
  const fansPerStorey = Array.from(
    { length: form.maxStoreys },
    () =>
      form.fansPerJorquette[0] +
      rng.int(form.fansPerJorquette[1] - form.fansPerJorquette[0] + 1),
  );
  const fanLengths = fansPerStorey.map((count, k) =>
    Array.from({ length: count }, () =>
      k === 0
        ? rng.range(form.fanMaxLength[0], form.fanMaxLength[1])
        : rng.range(form.laterFanMaxLength[0], form.laterFanMaxLength[1]),
    ),
  );
  const fanAzimuthJitter = fansPerStorey.map((count) =>
    Array.from({ length: count }, () => rng.range(-0.25, 0.25)),
  );
  const fan2Count = fansPerStorey.map((count) =>
    Array.from(
      { length: count },
      () =>
        form.fan2PerFan[0] +
        rng.int(form.fan2PerFan[1] - form.fan2PerFan[0] + 1),
    ),
  );
  const fan2Attach = fan2Count.map((counts) =>
    counts.map((count) =>
      Array.from({ length: count }, () =>
        rng.range(form.fan2AttachRange[0], form.fan2AttachRange[1]),
      ).sort(),
    ),
  );
  return {
    jorquetteHeight,
    storeyRises,
    fansPerStorey,
    fanLengths,
    fanAzimuthJitter,
    fan2Count,
    fan2Attach,
    genotype: rng.next() < 0.6 ? "yellow" : "red",
  };
}

const jorquetteHeights = (variant: CacaoVariant, form = CACAO): number[] => {
  const heights: number[] = [];
  let base = 0;
  for (let k = 0; k < form.maxStoreys; k += 1) {
    const rise = k === 0 ? variant.jorquetteHeight : variant.storeyRises[k];
    heights.push(base + rise);
    base = heights[k] - form.storeyDrop;
  }
  return heights;
};

export const cacaoHeight = (seed: number, form = CACAO): number =>
  Math.max(...jorquetteHeights(cacaoVariant(seed, form), form));

export function buildCacaoSkeleton(seed: number, form = CACAO): Skeleton {
  const variant = cacaoVariant(seed, form);
  const { axes, add: push } = createAxes();
  const tops = jorquetteHeights(variant, form);
  let previousChupon: Axis | null = null;

  for (let storey = 0; storey < form.maxStoreys; storey += 1) {
    const rise =
      storey === 0 ? variant.jorquetteHeight : variant.storeyRises[storey];
    const chupon = push({
      parent: previousChupon ? previousChupon.id : -1,
      kind: "chupon",
      storey,
      attachAt: previousChupon ? previousChupon.maxLength - form.storeyDrop : 0,
      azimuth: seed * 2.4 + storey * 1.9,
      elevation: Math.PI / 2 - (storey === 0 ? 0.055 : 0.12),
      sagPerMetre: 0,

      maxLength: rise,

      maxRadius: storey === 0 ? 0.11 : 0.05,
      flatten: [1, 1],
      rings: 6,
      sides: 8,
    });

    const fanCount = variant.fansPerStorey[storey];
    for (let j = 0; j < fanCount; j += 1) {
      const maxLength = variant.fanLengths[storey][j];
      const fan = push({
        parent: chupon.id,
        kind: "fan",
        storey,
        attachAt: chupon.maxLength,
        azimuth:
          storey * 0.7 +
          (j / fanCount) * Math.PI * 2 +
          variant.fanAzimuthJitter[storey][j],
        sideBend: variant.fanAzimuthJitter[storey][j] * 0.72,
        elevation: form.fanElevation + 0.07 * Math.sin(seed + j + storey),
        sagPerMetre:
          form.fanSagPerMetre *
          (0.82 + 0.38 * Math.abs(Math.sin(storey + j + seed))),

        maxLength,

        maxRadius: 0.03,
        flatten: [1, 1],
        rings: 7,
        sides: 6,
      });

      variant.fan2Attach[storey][j].forEach((fraction, k) => {
        const fan2 = push({
          parent: fan.id,
          kind: "fan2",
          storey,
          attachAt: fraction * maxLength,
          azimuth: fan.azimuth + (k % 2 === 0 ? 0.7 : -0.7),
          sideBend: (k % 2 === 0 ? 1 : -1) * (0.06 + 0.08 * fraction),
          elevation: form.fanElevation - 0.1,
          sagPerMetre: 0.14,

          maxLength: maxLength * form.fan2Ratio * (0.67 + 0.45 * fraction),

          maxRadius: 0.015,
          flatten: [1, 1],
          rings: 4,
          sides: 5,
        });

        for (let m = 0; m < form.fan3PerFan2; m += 1) {
          const at = m === 0 ? 0.45 : 0.8;
          push({
            parent: fan2.id,
            kind: "fan3",
            storey,
            attachAt: at * fan2.maxLength,
            azimuth: fan2.azimuth + (m % 2 === 0 ? -0.6 : 0.6),
            elevation: fan2.elevation - 0.1,
            sagPerMetre: 0.16,

            maxLength: fan2.maxLength * form.fan3Ratio,

            maxRadius: 0.008,
            flatten: [1, 1],
            rings: 3,
            sides: 4,
          });
        }
      });
    }

    previousChupon = chupon;
  }

  return {
    species: "cacao",
    seed,
    axes,
    height: Math.max(...tops),
  };
}

export const CACAO_LEAVES: LeafParams = {
  hostKinds: ["fan", "fan2", "fan3"],
  cardsPerMetre: 6,
  terminalFraction: 0.6,
  terminalFractionByKind: { chupon: 1, fan: 0.4 },
  populationLimit: 600,
  size: 0.36,
  aspect: 0.34,
  sizeJitter: 0.31,
  holdElevation: -0.59,
  elevationJitter: 0.34,
  sideAngle: 1.2,
  sideJitter: 0.35,
  rollJitter: 0.44,
  forwardLean: 0.25,

  minVitality: 0.5,
  color: [0.19, 0.4, 0.15],
  colorJitter: 0.05,
  youngColor: [0.38, 0.54, 0.22],
  flush: {
    share: 0.45,

    colors: [
      [0.79, 0.48, 0.42],
      [0.66, 0.45, 0.25],
    ],
    droop: 0.45,
    sizeScale: 0.6,
  },
};

export const CACAO_FRUIT: FruitParams = {
  slots: 30,

  fate: "dryOnTree",
  hostKinds: ["chupon", "fan"],

  hostMaxStorey: 0,
  atRange: [0.05, 0.34],
  atRangeByKind: { chupon: [0.2, 0.9] },
  size: 0.26,
  outwardTilt: 0.55,
};

/** The species' authored form, foliage, surfaces and decorative motion. */
export const CACAO_DEFINITION: TreeDefinition = {
  buildSkeleton: buildCacaoSkeleton,
  leaves: { kind: "slots", params: CACAO_LEAVES },
  fruit: CACAO_FRUIT,
  appearance: {
    bark: "#5b4630",
    leafShape: {
      kind: "blade",
      widths: [0, 0.48, 0.83, 0.99, 1, 0.86, 0.53, 0.17, 0],
      droop: 0.44,
      fold: 0.15,
    },
    leafSurface: { back: "#5f8a48", mix: 0.5, roughness: 0.7, flutter: 1 },
    fruitShape: "cacao",
    fruitSurface: { skin: "cacao", roughness: 0.5, flatShading: false },
  },
  fruitColors: (seed) =>
    cacaoVariant(seed).genotype === "yellow"
      ? { unripe: "#5f8f3a", ripe: "#d8b23c" }
      : { unripe: "#7a3a3a", ripe: "#c85a24" },
};
