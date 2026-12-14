import { hash01 } from "./rng";
import {
  axisFrame,
  axisPoint,
  evaluateSkeleton,
  type Axis,
  type AxisKind,
  type AxisPose,
  type Skeleton,
} from "./skeleton";
import { cross, normalize, type Vec3 } from "./vec";

/**
 * The wood of a whole tree is one mesh with a fixed layout: every axis owns
 * `rings × sides + 1` vertices through every rotation, so growth is a rewrite of
 * the position and normal arrays, never a reallocation. Pure: the caller
 * owns the typed arrays and hands them to three.js.
 */

export interface WoodLayout {
  vertexCount: number;
  index: Uint32Array;
  /** First vertex of each axis. */
  axisVertexOffset: number[];
}

export const axisVertexCount = (axis: Axis): number =>
  axis.rings * axis.sides + 1;

export function buildWoodLayout(skeleton: Pick<Skeleton, "axes">): WoodLayout {
  const axisVertexOffset: number[] = [];
  const index: number[] = [];
  let vertexCount = 0;

  for (const axis of skeleton.axes) {
    axisVertexOffset.push(vertexCount);
    const base = vertexCount;
    const { rings, sides } = axis;
    const ring = (r: number, k: number) => base + r * sides + (k % sides);
    for (let r = 0; r < rings - 1; r += 1) {
      for (let k = 0; k < sides; k += 1) {
        // Outward-facing winding for a right-handed (normal, binormal,
        // tangent) ring frame.
        index.push(ring(r, k), ring(r + 1, k + 1), ring(r + 1, k));
        index.push(ring(r, k), ring(r, k + 1), ring(r + 1, k + 1));
      }
    }
    const tip = base + rings * sides;
    for (let k = 0; k < sides; k += 1) {
      index.push(ring(rings - 1, k), ring(rings - 1, k + 1), tip);
    }
    vertexCount += axisVertexCount(axis);
  }

  return { vertexCount, index: Uint32Array.from(index), axisVertexOffset };
}

/** Radius along an axis as a fraction of its base radius. */
export const woodTaper = (kind: AxisKind, u: number): number => {
  switch (kind) {
    case "trunk":
      return (1 + 0.22 * (1 - u) ** 7) * (1 - 0.91 * u) ** 0.9;
    case "chupon":
      // The next storey and its fan branches share this fork.
      return (1 + 0.18 * (1 - u) ** 5) * (1 - 0.55 * u);
    case "buttress":
      return 1 - 0.9 * u;
    // A banana's stem is rolled leaf sheaths: nearly a column to the crown.
    case "pseudostem":
      return (1 + 0.35 * (1 - u) ** 6) * (1 - 0.42 * u);
    case "bunchStalk":
      return 1 - 0.3 * u;
    case "limb":
    case "tier":
    case "fan":
      return (1 + 0.22 * (1 - u) ** 6) * (1 - 0.8 * u);
    default:
      return 1 - 0.8 * u;
  }
};

/** Radial bark noise: trunks read as bark, soft stems stay smooth. */
export const barkNoiseAmplitude = (kind: AxisKind): number => {
  switch (kind) {
    case "pseudostem":
      return 0.02;
    case "bunchStalk":
      return 0.03;
    default:
      return 0.16;
  }
};

export function writeWood(
  skeleton: Pick<Skeleton, "axes">,
  poses: AxisPose[],
  layout: WoodLayout,
  positions: Float32Array,
  normals: Float32Array,
): void {
  skeleton.axes.forEach((axis, axisIndex) => {
    const pose = poses[axisIndex];
    const { rings, sides } = axis;
    const [fx, fz] = axis.flatten;
    const noise =
      barkNoiseAmplitude(axis.kind) * Math.min(1, 0.24 + 9 * axis.maxRadius);
    const rooted = axis.parent < 0;
    const sheath = axis.kind === "pseudostem";
    // The same sheath edge faces outward for the whole fall, even as the
    // centreline crosses the vertical/horizontal frame boundary.
    const hingeNormal: Vec3 | undefined = sheath
      ? [Math.sin(axis.azimuth), 0, -Math.cos(axis.azimuth)]
      : undefined;
    const collar =
      axis.kind === "fan" || axis.kind === "tier" || axis.kind === "limb";
    let v = layout.axisVertexOffset[axisIndex];

    for (let r = 0; r < rings; r += 1) {
      const fraction = rings > 1 ? r / (rings - 1) : 0;
      // Spend the first rings on the flare and the socket of a load-bearing limb.
      const u = rooted || collar ? fraction * (0.4 + 0.6 * fraction) : fraction;
      const { position, tangent } = axisPoint(axis, pose, u * pose.length);
      const { normal, binormal } = hingeNormal
        ? { normal: hingeNormal, binormal: cross(tangent, hingeNormal) }
        : axisFrame(tangent);
      const radius = pose.radius * woodTaper(axis.kind, u);
      const basal =
        rooted && !sheath
          ? Math.exp((-u * pose.length) / Math.max(0.001, 2.3 * pose.radius))
          : 0;
      const collarWidth = collar ? 0.4 * (1 - u) ** 12 : 0;

      for (let k = 0; k < sides; k += 1) {
        const theta = (k / sides) * Math.PI * 2;
        const c = Math.cos(theta);
        const s = Math.sin(theta);
        // Static bark noise per vertex so trunks read as bark, not pipe.
        const bark = 1 + (hash01(axis.id * 131.3 + r * 17.1 + k) - 0.5) * noise;
        // Overlapping sheath edges wind around the banana pseudostem.
        const seam = sheath
          ? 1 +
            0.12 * Math.max(0, Math.cos(theta * 3 - u * 4 + axis.azimuth)) ** 4
          : 1 +
            collarWidth * (0.95 + 0.5 * Math.cos(theta - axis.azimuth)) +
            basal *
              (0.22 +
                0.88 *
                  (0.5 + 0.5 * Math.cos(theta * 3 + axis.azimuth + u)) ** 2);
        const rx = radius * fx * bark * seam;
        // The spent sheaths mat against the bank while their midrib stays put.
        const thickness = sheath ? 0.2 + 0.8 * pose.vitality : 1;
        const rz = radius * fz * bark * seam * thickness;
        positions[v * 3] =
          position[0] + normal[0] * c * rx + binormal[0] * s * rz;
        positions[v * 3 + 1] =
          position[1] +
          normal[1] * c * rx +
          binormal[1] * s * rz -
          (rooted && r === 0 ? 1.25 * pose.radius : 0);
        positions[v * 3 + 2] =
          position[2] + normal[2] * c * rx + binormal[2] * s * rz;
        const n = normalize(
          [
            (normal[0] * c) / fx + (binormal[0] * s) / (fz * thickness),
            (normal[1] * c) / fx + (binormal[1] * s) / (fz * thickness),
            (normal[2] * c) / fx + (binormal[2] * s) / (fz * thickness),
          ],
          tangent,
        );
        normals[v * 3] = n[0];
        normals[v * 3 + 1] = n[1];
        normals[v * 3 + 2] = n[2];
        v += 1;
      }
    }

    const tip = axisPoint(axis, pose, pose.length);
    positions[v * 3] = tip.position[0];
    positions[v * 3 + 1] = tip.position[1];
    positions[v * 3 + 2] = tip.position[2];
    normals[v * 3] = tip.tangent[0];
    normals[v * 3 + 1] = tip.tangent[1];
    normals[v * 3 + 2] = tip.tangent[2];
  });
}

/** Radius of a sphere at the base that contains the tree through every rotation. */
export function matureBoundingRadius(skeleton: Skeleton): number {
  if (skeleton.boundingRadius !== undefined) return skeleton.boundingRadius;
  let radius = 0;
  for (const rotation of [0, 0.2, 0.4, 0.6, 0.8]) {
    const poses = evaluateSkeleton(skeleton, rotation);
    skeleton.axes.forEach((axis, index) => {
      const pose = poses[index];
      for (const u of [0.5, 1]) {
        const { position } = axisPoint(axis, pose, u * pose.length);
        radius = Math.max(
          radius,
          Math.hypot(position[0], position[1], position[2]) + pose.radius,
        );
      }
    });
  }
  return radius * 1.15;
}
