import { normalize, rotateAround, type Vec3 } from "./vec";
import { woodTaper } from "./wood";
import { renewalPhase, RENEWAL } from "../../integration/renewal";
import { smoothstep } from "./curves";
import type { Rng } from "./rng";
import {
  axisFrame,
  axisPoint,
  type AxisPose,
  axisPhase,
  axisVitality,
  type Axis,
  type AxisKind,
  type Skeleton,
} from "./skeleton";

export type FruitStage =
  "none" | "growing" | "ripe" | "dropping" | "fallen" | "drying";

export interface FruitParams {
  slots: number;
  slotsPerHost?: number;
  hostShareByKind?: Partial<Record<AxisKind, number>>;
  fate: "fall" | "wither" | "dryOnTree";
  hostKinds: readonly AxisKind[];
  hostMaxStorey: number;
  atRange: readonly [number, number];
  atRangeByKind?: Partial<Record<AxisKind, readonly [number, number]>>;
  size: number;
  outwardTilt: number;
  outwardTiltByKind?: Partial<Record<AxisKind, number>>;
}

export interface FruitSlot {
  axisId: number;
  atMetres: number;
  yaw: number;
  stagger: number;
  sizeJitter: number;
}

export interface FruitState {
  stage: FruitStage;
  t: number;
  size: number;
  ripeness: number;
}

export function buildFruitSlots(
  skeleton: Skeleton,
  params: FruitParams,
  rng: Rng,
): FruitSlot[] {
  const hosts = skeleton.axes
    .filter(
      (axis) =>
        params.hostKinds.includes(axis.kind) &&
        axis.storey <= params.hostMaxStorey,
    )
    .sort((a, b) => a.id - b.id);
  if (hosts.length === 0) return [];

  const slots = assignHosts(hosts, params).map((host): FruitSlot => {
    const range = params.atRangeByKind?.[host.kind] ?? params.atRange;
    return {
      axisId: host.id,
      atMetres: rng.range(range[0], range[1]) * host.maxLength,
      yaw: rng.range(0, Math.PI * 2),
      stagger: rng.next(),
      sizeJitter: rng.range(0.85, 1.15),
    };
  });
  return slots.sort((a, b) => a.axisId - b.axisId || a.atMetres - b.atMetres);
}

const assignHosts = (hosts: Axis[], params: FruitParams): Axis[] => {
  if (params.slotsPerHost !== undefined) {
    return hosts.flatMap((host) =>
      Array.from({ length: params.slotsPerHost ?? 0 }, () => host),
    );
  }
  const shares = params.hostShareByKind;
  if (shares) {
    const kinds = params.hostKinds.filter((kind) => (shares[kind] ?? 0) > 0);
    const total = kinds.reduce((sum, kind) => sum + (shares[kind] ?? 0), 0);
    return kinds.flatMap((kind) => {
      const kindHosts = hosts.filter((host) => host.kind === kind);
      if (kindHosts.length === 0) return [];
      const count = Math.round((params.slots * (shares[kind] ?? 0)) / total);
      return Array.from(
        { length: count },
        (_, i) => kindHosts[i % kindHosts.length],
      );
    });
  }
  return Array.from(
    { length: params.slots },
    (_, i) => hosts[i % hosts.length],
  );
};

const NONE: FruitState = { stage: "none", t: 0, size: 0, ripeness: 0 };

export function fruitStateAt(
  skeleton: Skeleton,
  slot: FruitSlot,
  rotations: number,
  params: FruitParams,
): FruitState {
  const host = skeleton.axes[slot.axisId];
  if (axisVitality(host, rotations) <= 0) return NONE;
  const phase = host.renewal
    ? axisPhase(host, rotations)
    : renewalPhase(rotations, slot.stagger);
  if (phase < RENEWAL.emerge) return NONE;
  if (phase < RENEWAL.developed) {
    const t = (phase - RENEWAL.emerge) / (RENEWAL.developed - RENEWAL.emerge);
    return {
      stage: "growing",
      t,
      size: smoothstep(0, 1, t),
      ripeness: 0.3 * t,
    };
  }
  if (phase < RENEWAL.returning) {
    const t =
      (phase - RENEWAL.developed) / (RENEWAL.returning - RENEWAL.developed);
    return { stage: "ripe", t, size: 1, ripeness: 0.3 + 0.7 * t };
  }
  if (params.fate === "dryOnTree") {
    const t = smoothstep(RENEWAL.returning, RENEWAL.returned, phase);
    return { stage: "drying", t, size: 1 - 0.08 * t, ripeness: 1 };
  }
  if (phase < RENEWAL.returned) {
    const t =
      (phase - RENEWAL.returning) / (RENEWAL.returned - RENEWAL.returning);
    return params.fate === "fall"
      ? { stage: "dropping", t, size: 1, ripeness: 1 }
      : { stage: "ripe", t: 1, size: 1 - t, ripeness: 1 };
  }
  if (params.fate === "fall" && phase < 1) {
    const t = (phase - RENEWAL.returned) / (1 - RENEWAL.returned);
    return { stage: "fallen", t, size: 1 - t, ripeness: 1 };
  }
  return NONE;
}

/** The hanging anchor is also the material return's ground projection. */
export function fruitAttachment(
  axis: Axis,
  pose: AxisPose,
  slot: FruitSlot,
  params: FruitParams,
): { anchor: Vec3; hang: Vec3 } {
  const at = axis.renewal
    ? (pose.length * slot.atMetres) / axis.maxLength
    : slot.atMetres;
  const { position, tangent } = axisPoint(axis, pose, at);
  const { binormal } = axisFrame(tangent);
  const radius = pose.radius * woodTaper(axis.kind, at / pose.length);
  const out = rotateAround(binormal, tangent, slot.yaw);
  const tilt = params.outwardTiltByKind?.[axis.kind] ?? params.outwardTilt;
  // A chupon carries its pods around its circumference, even on a vertical
  // trunk. Gravity turns the pod below the socket, not the socket itself.
  if (axis.kind === "chupon") {
    return {
      anchor: [
        position[0] + out[0] * radius,
        position[1] + out[1] * radius,
        position[2] + out[2] * radius,
      ],
      hang: normalize([out[0] * tilt, out[1] * tilt - 1, out[2] * tilt]),
    };
  }
  return {
    anchor: [
      position[0] + out[0] * radius * tilt,
      position[1] + out[1] * radius * tilt - radius * (1 - tilt),
      position[2] + out[2] * radius * tilt,
    ],
    hang: normalize([out[0] * tilt, -(1 - tilt * 0.5), out[2] * tilt]),
  };
}
