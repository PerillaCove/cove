import { smoothstep } from "./species/curves";

/** One coastline for the mesh, planting, movement and bounded water ledger. */
export const COVE = {
  x: 8,
  z: -10,
  radiusX: 12.5,
  radiusZ: 17,
  waterLevel: -0.07,
  entrance: { start: [11, -22], end: [14, -48], radius: 4.1 },
  seaZ: -46,
} as const;

export const SEA_HORIZON_COLOR = "#829da9";

const smoothUnion = (a: number, b: number, width: number): number => {
  const h = Math.max(width - Math.abs(a - b), 0) / width;
  return Math.min(a, b) - h * h * width * 0.25;
};

/** Signed shore field, in approximate metres: positive on land, negative in water. */
export function shoreDistance(x: number, z: number): number {
  const dx = (x - COVE.x) / COVE.radiusX;
  const dz = (z - COVE.z) / COVE.radiusZ;
  const angle = Math.atan2(dz, dx);
  const basin =
    (Math.hypot(dx, dz) - 1) * COVE.radiusX +
    Math.sin(angle * 3 + 0.4) * 0.38 +
    Math.sin(angle * 5 - 0.8) * 0.18;
  const { start, end, radius } = COVE.entrance;
  const vx = end[0] - start[0],
    vz = end[1] - start[1];
  const t = Math.max(
    0,
    Math.min(
      1,
      ((x - start[0]) * vx + (z - start[1]) * vz) / (vx * vx + vz * vz),
    ),
  );
  const entrance =
    Math.hypot(x - start[0] - vx * t, z - start[1] - vz * t) - radius;
  const sea = z - COVE.seaZ + Math.sin(x * 0.09) * 1.6;
  return smoothUnion(smoothUnion(basin, entrance, 2.4), sea, 4);
}

export const isWater = (x: number, z: number, margin = 0): boolean =>
  shoreDistance(x, z) < margin;

/** Sheltered deposits spread across the eastern shoulder of the basin. */
export const shingleFan = (x: number, z: number): number =>
  Math.exp(-(((x - 21) / 9) ** 2 + ((z + 17) / 14) ** 2));

/** Exposed sides give way to a small sandy beach at the sheltered inner shore. */
export const shoreRockiness = (x: number, z: number): number =>
  (1 - smoothstep(2, 7, Math.abs(shoreDistance(x, z)))) *
  (1 - smoothstep(-9, 4, z)) *
  (1 - 0.77 * shingleFan(x, z));

function dryPoint(x: number, z: number, margin: number): [number, number] {
  for (let step = 0; step < 24; step++) {
    const distance = shoreDistance(x, z);
    if (distance >= margin) return [x, z];
    const dx = (shoreDistance(x + 0.05, z) - shoreDistance(x - 0.05, z)) / 0.1;
    const dz = (shoreDistance(x, z + 0.05) - shoreDistance(x, z - 0.05)) / 0.1;
    const length = Math.hypot(dx, dz);
    const move = Math.min(
      12,
      (margin - distance + 0.01) / Math.max(length, 0.25),
    );
    x += length > 0.01 ? (dx / length) * move : 0;
    z += length > 0.01 ? (dz / length) * move : move;
  }
  return [x, COVE.z + COVE.radiusZ + margin + 4];
}

/**
 * Clip a roaming offset along its path from home. A nearest-shore projection
 * alone can jump between opposite banks when a path crosses the inlet.
 */
export function keepOnLand(
  x: number,
  z: number,
  margin: number,
  home?: readonly [number, number],
): [number, number] {
  if (!home) return dryPoint(x, z, margin);
  const [hx, hz] = dryPoint(home[0], home[1], margin);
  const dx = x - hx,
    dz = z - hz;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz)));
  let safe = 0;
  for (let step = 1; step <= steps; step++) {
    let limit = step / steps;
    if (!isWater(hx + dx * limit, hz + dz * limit, margin)) {
      safe = limit;
      continue;
    }
    for (let iteration = 0; iteration < 12; iteration++) {
      const middle = (safe + limit) / 2;
      if (isWater(hx + dx * middle, hz + dz * middle, margin)) limit = middle;
      else safe = middle;
    }
    break;
  }
  return [hx + dx * safe, hz + dz * safe];
}

/** A radial sample of the inner bank; callers use its sheltered, landward arc. */
export function innerShorePoint(angle: number, inset = 0): [number, number] {
  let low = 0,
    high = 2;
  for (let step = 0; step < 18; step++) {
    const middle = (low + high) / 2;
    const x = COVE.x + Math.cos(angle) * COVE.radiusX * middle;
    const z = COVE.z + Math.sin(angle) * COVE.radiusZ * middle;
    if (shoreDistance(x, z) < inset) low = middle;
    else high = middle;
  }
  return [
    COVE.x + Math.cos(angle) * COVE.radiusX * high,
    COVE.z + Math.sin(angle) * COVE.radiusZ * high,
  ];
}
