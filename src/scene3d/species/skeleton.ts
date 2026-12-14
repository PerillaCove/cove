import { renewalPhase, RENEWAL } from "../../integration/renewal";
import { clamp, smoothstep } from "./curves";
import { cross, normalize, type Vec3 } from "./vec";

export type SpeciesId =
  "durian" | "cacao" | "banana" | "jackfruit" | "cove_pear";

export type AxisKind =
  | "trunk"
  | "buttress"
  | "tier"
  | "limb"
  | "spur"
  | "sub"
  | "twig"
  | "chupon"
  | "fan"
  | "fan2"
  | "fan3"
  | "pseudostem"
  | "bunchStalk";

export interface Axis {
  id: number;
  parent: number;
  kind: AxisKind;
  storey: number;
  attachAt: number;
  offset?: Vec3;
  azimuth: number;
  elevation: number;
  sagPerMetre: number;
  sideBend?: number;
  groundInclination?: number;
  maxLength: number;
  /** Soft stems reuse this axis through a local rotation. Wood has no cycle. */
  renewal?: { offset: number; emergence: number };
  maxRadius: number;
  flatten: readonly [number, number];
  rings: number;
  sides: number;
}

export interface Skeleton {
  species: SpeciesId;
  seed: number;
  axes: Axis[];
  height: number;
  boundingRadius?: number;
}

export interface AxisPose {
  length: number;
  radius: number;
  vitality: number;
  origin: Vec3;
}

export const axisPhase = (axis: Axis, rotations: number): number =>
  renewalPhase(rotations, axis.renewal?.offset ?? 0);

export function axisVitality(axis: Axis, rotations: number): number {
  if (!axis.renewal) return 1;
  const end = axis.kind === "pseudostem" ? RENEWAL.returned : 1;
  return 1 - smoothstep(RENEWAL.returning, end, axisPhase(axis, rotations));
}

export function axisLengthAt(axis: Axis, rotations: number): number {
  if (!axis.renewal) return axis.maxLength;
  const phase = axisPhase(axis, rotations);
  const grown = smoothstep(
    axis.renewal.emergence,
    axis.renewal.emergence + RENEWAL.developed,
    phase,
  );
  const remaining =
    axis.kind === "pseudostem" ? 1 : axisVitality(axis, rotations);
  return axis.maxLength * grown * remaining;
}

export function axisRadiusAt(
  axis: Axis,
  rotations: number,
  length: number,
): number {
  const tissue =
    axis.kind === "pseudostem"
      ? 1 - smoothstep(RENEWAL.returned, 1, axisPhase(axis, rotations))
      : 1;
  return (
    axis.maxRadius *
    (axis.renewal ? Math.sqrt(length / axis.maxLength) : 1) *
    tissue
  );
}

const birthDirection = (axis: Axis): Vec3 => {
  const ce = Math.cos(axis.elevation);
  return [
    ce * Math.cos(axis.azimuth),
    Math.sin(axis.elevation),
    ce * Math.sin(axis.azimuth),
  ];
};

export function axisPoint(
  axis: Axis,
  pose: AxisPose,
  metres: number,
): { position: Vec3; tangent: Vec3 } {
  const s = clamp(metres, 0, Math.max(pose.length, 0));
  const dir = birthDirection(axis);
  if (axis.kind === "pseudostem" && pose.vitality < 1) {
    // A spent shoot folds under its crown before its sheaths decay on the mat.
    // A short basal hinge takes the bend. The distal stem keeps its reach
    // and settles along the bank as its already-grounded sheaths weather.
    const hinge = axis.maxRadius * 1.7;
    const arc = Math.min(s, hinge);
    const bend =
      (1 - pose.vitality) * (axis.elevation - (axis.groundInclination ?? 0));
    const halfArc = (bend * arc) / (2 * hinge);
    const mid = axis.elevation - halfArc;
    const chord = arc * (halfArc > 1e-6 ? Math.sin(halfArc) / halfArc : 1);
    const elevation = mid - halfArc;
    const reach = chord * Math.cos(mid) + (s - arc) * Math.cos(elevation);
    const rise = chord * Math.sin(mid) + (s - arc) * Math.sin(elevation);
    const settle = (1 - pose.vitality) ** 3 * smoothstep(hinge, 3 * hinge, s);
    const bank =
      reach * Math.tan(axis.groundInclination ?? 0) + 0.2 * pose.radius;
    const x = Math.cos(axis.azimuth),
      z = Math.sin(axis.azimuth);
    return {
      position: [
        pose.origin[0] + x * reach,
        pose.origin[1] + (1 - settle) * rise + settle * bank,
        pose.origin[2] + z * reach,
      ],
      tangent: [
        x * Math.cos(elevation),
        Math.sin(elevation),
        z * Math.cos(elevation),
      ],
    };
  }
  const sag = axis.sagPerMetre;
  const curve = axis.sideBend ?? 0;
  const lateral = (curve * s * s) / axis.maxLength;
  return {
    position: [
      pose.origin[0] + dir[0] * s - dir[2] * lateral,
      pose.origin[1] + dir[1] * s - 0.5 * sag * s * s,
      pose.origin[2] + dir[2] * s + dir[0] * lateral,
    ],
    tangent: normalize(
      [
        dir[0] - (dir[2] * 2 * curve * s) / axis.maxLength,
        dir[1] - sag * s,
        dir[2] + (dir[0] * 2 * curve * s) / axis.maxLength,
      ],
      dir,
    ),
  };
}

export function axisFrame(tangent: Vec3): { normal: Vec3; binormal: Vec3 } {
  const reference: Vec3 = Math.abs(tangent[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const normal = normalize(cross(reference, tangent), [1, 0, 0]);
  const binormal = cross(tangent, normal);
  return { normal, binormal };
}

export function evaluateSkeleton(
  skeleton: Pick<Skeleton, "axes">,
  rotations = 0,
  out?: AxisPose[],
): AxisPose[] {
  const poses = out ?? [];
  skeleton.axes.forEach((axis, index) => {
    const len = axisLengthAt(axis, rotations);
    let origin: Vec3 = axis.offset ?? [0, 0, 0];
    if (axis.parent >= 0) {
      const parentPose = poses[axis.parent];
      origin = axisPoint(
        skeleton.axes[axis.parent],
        parentPose,
        Math.min(axis.attachAt, parentPose.length),
      ).position;
    }
    const pose = poses[index] ?? {
      length: 0,
      radius: 0,
      vitality: 0,
      origin: [0, 0, 0],
    };
    pose.length = len;
    pose.radius = axisRadiusAt(axis, rotations, len);
    pose.vitality = axisVitality(axis, rotations);
    pose.origin = origin;
    poses[index] = pose;
  });
  poses.length = skeleton.axes.length;
  return poses;
}
