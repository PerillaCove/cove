import { RENEWAL } from "../../integration/renewal";
import { clamp, lerp, smoothstep } from "./curves";
import { GOLDEN_ANGLE, hash01 } from "./rng";
import {
  axisPoint,
  axisPhase,
  type AxisKind,
  type AxisPose,
  type Skeleton,
} from "./skeleton";
import { cross, lerp3, normalize, type Vec3 } from "./vec";

export interface CrownLeafParams {
  hostKind: AxisKind;
  capacity: number;
  leavesPerCrown: number;
  length: readonly [number, number];
  sizeJitter: number;
  elevationKeys: readonly (readonly [number, number])[];
  colorKeys: readonly (readonly [number, Vec3])[];
  deadColor: Vec3;
}

const keyed = <T>(
  keys: readonly (readonly [number, T])[],
  t: number,
  mix: (a: T, b: T, u: number) => T,
): T => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i += 1) {
    if (t <= keys[i][0]) {
      const [t0, a] = keys[i - 1];
      const [t1, b] = keys[i];
      return mix(a, b, (t - t0) / (t1 - t0));
    }
  }
  return keys[keys.length - 1][1];
};

const UP: Vec3 = [0, 1, 0];

export function writeCrownLeaves(
  skeleton: Skeleton,
  poses: AxisPose[],
  rotations: number,
  params: CrownLeafParams,
  matrices: Float32Array,
  colors: Float32Array,
  bladeAge?: Float32Array,
): number {
  let count = 0;

  for (const axis of skeleton.axes) {
    if (axis.kind !== params.hostKind) continue;
    const pose = poses[axis.id];
    const stemPhase = axisPhase(axis, rotations);
    const crown = axisPoint(axis, pose, pose.length * 0.96);

    for (let index = 0; index < params.leavesPerCrown; index++) {
      if (count >= params.capacity) break;
      const hash = hash01(axis.id * 7.31 + index * 1.7 + 0.13);
      // Juvenile shoots put out leaves in succession. Mature stems renew the outer whorl.
      const birth = (index / params.leavesPerCrown) * RENEWAL.developed;
      const f = clamp((stemPhase - birth) / (1 - birth), 0, 1);
      if (bladeAge) bladeAge[count] = f;
      const unfurl = smoothstep(0, RENEWAL.emerge, f);
      // Spent blades hang from the folding crown until the dry tissue breaks down.
      const holding = 1 - smoothstep(RENEWAL.returned, 1, stemPhase);
      const length =
        lerp(
          params.length[0],
          params.length[1],
          smoothstep(0, RENEWAL.developed, stemPhase),
        ) *
        (1 + (hash - 0.5) * 2 * params.sizeJitter) *
        smoothstep(0, RENEWAL.emerge, stemPhase) *
        (holding > 0 ? unfurl : 0);
      const opening = smoothstep(0.035, 0.32, f);
      const width =
        length *
        holding *
        (0.12 + 0.88 * opening) *
        (0.56 + 0.44 * pose.vitality);
      const yaw = axis.azimuth + index * GOLDEN_ANGLE + (hash - 0.5) * 0.4;
      const droop = lerp(
        -1.36,
        keyed(params.elevationKeys, f, lerp),
        pose.vitality,
      );

      const bank = Math.atan(
        Math.tan(axis.groundInclination ?? 0) * Math.cos(yaw - axis.azimuth),
      );
      const elevation = lerp(droop, bank, (1 - pose.vitality) ** 3);
      const socket = pose.length * 0.075 * f;
      const out: Vec3 = [Math.cos(yaw), 0, Math.sin(yaw)];
      const anchor: Vec3 = [
        crown.position[0] -
          socket * crown.tangent[0] +
          out[0] * pose.radius * 0.8,
        crown.position[1] - socket * crown.tangent[1],
        crown.position[2] -
          socket * crown.tangent[2] +
          out[2] * pose.radius * 0.8,
      ];
      const direction = normalize([
        Math.cos(elevation) * out[0],
        Math.sin(elevation),
        Math.cos(elevation) * out[2],
      ]);
      const across = normalize(cross(UP, direction), [1, 0, 0]);
      const bladeNormal = cross(direction, across);

      const m = count * 16;
      matrices[m] = across[0] * width;
      matrices[m + 1] = across[1] * width;
      matrices[m + 2] = across[2] * width;
      matrices[m + 3] = 0;
      matrices[m + 4] = bladeNormal[0] * length * holding;
      matrices[m + 5] = bladeNormal[1] * length * holding;
      matrices[m + 6] = bladeNormal[2] * length * holding;
      matrices[m + 7] = 0;
      matrices[m + 8] = direction[0] * length;
      matrices[m + 9] = direction[1] * length;
      matrices[m + 10] = direction[2] * length;
      matrices[m + 11] = 0;
      matrices[m + 12] = anchor[0];
      matrices[m + 13] = anchor[1];
      matrices[m + 14] = anchor[2];
      matrices[m + 15] = 1;

      // A cut stem browns before it collapses.
      const color = lerp3(
        keyed(params.colorKeys, f, lerp3),
        params.deadColor,
        1 - pose.vitality,
      );
      const c = count * 3;
      colors[c] = clamp(color[0], 0, 1);
      colors[c + 1] = clamp(color[1], 0, 1);
      colors[c + 2] = clamp(color[2], 0, 1);
      count += 1;
    }
  }

  return count;
}
