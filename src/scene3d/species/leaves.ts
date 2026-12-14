import { renewalPhase, renewalSize, RENEWAL } from "../../integration/renewal";
import { clamp, lerp, smoothstep } from "./curves";
import { GOLDEN_ANGLE, type Rng } from "./rng";
import { woodTaper } from "./wood";
import {
  axisFrame,
  axisPoint,
  type AxisKind,
  type AxisPose,
  type Skeleton,
} from "./skeleton";
import { add, rotateAround, scale, type Vec3 } from "./vec";

/**
 * Leaf slots are fixed positions along the mature skeleton; a slot holds a
 * leaf while it lies on the leafy outer part of its axis's *current* length,
 * so a young branch is leafy end to end and old inner wood goes bare. The
 * slots are kept in hash order, so the modeled population spans every axis
 * rather than losing its top. Rendering selects a prefix of that established
 * inventory without changing it. Pure: the writer
 * fills instance matrices and colours for three.js.
 */

export interface LeafFlush {
  /** Share of tip leaves in flush at any moment. */
  share: number;
  /** Fresh colour and the bronze it passes through before green. */
  colors: [Vec3, Vec3];
  /** Extra droop (rad) while the leaf is fresh. */
  droop: number;
  sizeScale: number;
}

export interface LeafParams {
  hostKinds: readonly AxisKind[];
  cardsPerMetre: number;
  /** Leafy fraction of an axis's current length, from the tip. */
  terminalFraction: number;
  terminalFractionByKind?: Partial<Record<AxisKind, number>>;
  /** Upper bound on the modeled leaf population, independent of GPU storage. */
  populationLimit: number;
  /** Card length in metres, width = size × aspect. */
  size: number;
  aspect: number;
  sizeJitter: number;
  /** Bare blades clear the bark; modeled petioles can meet its surface. */
  barkClearance?: number;
  /** Blade tilt from the horizontal (rad); negative droops. */
  holdElevation: number;
  elevationJitter: number;
  /** Rotation around the axis from straight up (rad). */
  sideAngle: number;
  sideJitter: number;
  rollJitter: number;
  /** How much the blade follows the axis direction (0 outward, 1 along). */
  forwardLean: number;
  minVitality: number;
  color: Vec3;
  colorJitter: number;
  youngColor: Vec3;
  flush: LeafFlush | null;
}

export interface LeafSlot {
  axisId: number;
  atMetres: number;
  side: 1 | -1;
  sideAngle: number;
  elevation: number;
  roll: number;
  sizeScale: number;
  hash: number;
  phaseOffset: number;
}

export function buildLeafSlots(
  skeleton: Pick<Skeleton, "axes">,
  params: LeafParams,
  rng: Rng,
): LeafSlot[] {
  const slots: LeafSlot[] = [];
  // Renewal must stay staggered after the budget selects by a different hash.
  const phases = rng.fork(3);
  for (const axis of skeleton.axes) {
    if (!params.hostKinds.includes(axis.kind)) continue;
    const count = Math.max(
      1,
      Math.round(axis.maxLength * params.cardsPerMetre),
    );
    for (let j = 0; j < count; j += 1) {
      const fraction = (j + rng.range(0.1, 0.9)) / count;
      const side: 1 | -1 = j % 2 === 0 ? 1 : -1;
      const angleJitter = rng.range(-1, 1) * params.sideJitter;
      const spur = axis.kind === "spur";
      slots.push({
        axisId: axis.id,
        atMetres: fraction * axis.maxLength,
        side,
        sideAngle: spur
          ? side * (j * GOLDEN_ANGLE + angleJitter * 0.4)
          : params.sideAngle + angleJitter,
        elevation:
          params.holdElevation + rng.range(-1, 1) * params.elevationJitter,
        roll: rng.range(-1, 1) * params.rollJitter,
        sizeScale: 1 + rng.range(-1, 1) * params.sizeJitter,
        hash: rng.next(),
        phaseOffset: phases.next(),
      });
    }
  }
  return slots.sort((a, b) => a.hash - b.hash);
}

export interface PreparedLeaf {
  slot: LeafSlot;
  anchor: Vec3;
  out: Vec3;
  tangent: Vec3;
  normal: Vec3;
  basis: Float64Array;
  size: number;
  elevation: number;
  flush: LeafFlush | null;
}

/** Cache the modeled population and established host geometry once per tree. */
export function prepareLeafInstances(
  skeleton: Pick<Skeleton, "axes">,
  poses: AxisPose[],
  slots: LeafSlot[],
  params: LeafParams,
): PreparedLeaf[] {
  const prepared: PreparedLeaf[] = [];
  for (const slot of slots) {
    if (prepared.length >= params.populationLimit) break;
    const axis = skeleton.axes[slot.axisId];
    const pose = poses[slot.axisId];
    if (pose.length <= 0 || pose.vitality < params.minVitality) continue;
    if (slot.atMetres > pose.length) continue;
    const fraction =
      params.terminalFractionByKind?.[axis.kind] ?? params.terminalFraction;
    if (slot.atMetres < (1 - fraction) * pose.length) continue;
    // The same living slots cluster behind the terminal bud on a fruiting spur.
    const attachment =
      axis.kind === "spur"
        ? 0.55 * pose.length + 0.36 * slot.atMetres
        : slot.atMetres;
    const { position, tangent } = axisPoint(axis, pose, attachment);
    const { normal, binormal } = axisFrame(tangent);
    const out = rotateAround(binormal, tangent, slot.side * slot.sideAngle);
    const radius = pose.radius * woodTaper(axis.kind, attachment / pose.length);
    const anchor = add(
      position,
      scale(out, radius + (params.barkClearance ?? 0.01)),
    );
    const holding = smoothstep(params.minVitality, 1, pose.vitality);
    anchor[1] = Math.max(0.03, anchor[1] - (1 - holding) * params.size * 2);
    const leaf: PreparedLeaf = {
      slot,
      anchor,
      out,
      tangent,
      normal,
      basis: new Float64Array(9),
      size: params.size * slot.sizeScale * holding,
      elevation: slot.elevation - (1 - holding) * 0.7,
      flush: slot.atMetres >= 0.8 * pose.length ? params.flush : null,
    };
    writeBasis(leaf, leaf.elevation, params.forwardLean, leaf.basis);
    prepared.push(leaf);
  }
  return prepared;
}

/** A reusable orthonormal basis; only flushing tips change their orientation. */
function writeBasis(
  leaf: PreparedLeaf,
  elevation: number,
  lean: number,
  out: Float64Array,
) {
  const c = Math.cos(elevation);
  let x = leaf.out[0] * c;
  let y = leaf.out[1] * c + Math.sin(elevation);
  let z = leaf.out[2] * c;
  const tiltedLength = Math.hypot(x, y, z) || 1;
  x = (x / tiltedLength) * (1 - lean) + leaf.tangent[0] * lean;
  y = (y / tiltedLength) * (1 - lean) + leaf.tangent[1] * lean;
  z = (z / tiltedLength) * (1 - lean) + leaf.tangent[2] * lean;
  const length = Math.hypot(x, y, z) || 1;
  x /= length;
  y /= length;
  z /= length;
  const acrossLength = Math.hypot(x, z);
  const wx = acrossLength > 1e-9 ? z / acrossLength : leaf.normal[0];
  const wy = acrossLength > 1e-9 ? 0 : leaf.normal[1];
  const wz = acrossLength > 1e-9 ? -x / acrossLength : leaf.normal[2];
  const nx = y * wz - z * wy;
  const ny = z * wx - x * wz;
  const nz = x * wy - y * wx;
  const rc = Math.cos(leaf.slot.roll),
    rs = Math.sin(leaf.slot.roll);
  out[0] = wx * rc + nx * rs;
  out[1] = wy * rc + ny * rs;
  out[2] = wz * rc + nz * rs;
  out[3] = nx * rc - wx * rs;
  out[4] = ny * rc - wy * rs;
  out[5] = nz * rc - wz * rs;
  out[6] = x;
  out[7] = y;
  out[8] = z;
}

export function writePreparedLeafInstances(
  leaves: PreparedLeaf[],
  rotations: number,
  params: LeafParams,
  matrices: Float32Array,
  colors: Float32Array,
  detail = 1,
  scratch = new Float64Array(9),
): number {
  const capacity = Math.min(
    Math.floor(matrices.length / 16),
    Math.floor(colors.length / 3),
  );
  let count = 0;
  for (const leaf of leaves) {
    const { slot, flush } = leaf;
    if (count >= capacity || slot.hash > detail) break;
    const phase = renewalPhase(rotations, slot.phaseOffset);
    let size = leaf.size * renewalSize(phase);
    let basis = leaf.basis;
    let from = params.youngColor,
      to = params.color;
    let progress = smoothstep(0, RENEWAL.developed, phase);
    if (flush) {
      const f = Math.min(1, phase / flush.share);
      from = f < 0.5 ? flush.colors[0] : flush.colors[1];
      to = f < 0.5 ? flush.colors[1] : params.color;
      progress = f < 0.5 ? f * 2 : f * 2 - 1;
      if (f < 1) {
        size *= lerp(flush.sizeScale, 1, f);
        writeBasis(
          leaf,
          leaf.elevation - flush.droop * (1 - f),
          params.forwardLean,
          scratch,
        );
        basis = scratch;
      }
    }
    const m = count * 16;
    for (let column = 0; column < 3; column++) {
      const scale = size * (column === 0 ? params.aspect : 1);
      for (let row = 0; row < 3; row++)
        matrices[m + column * 4 + row] = basis[column * 3 + row] * scale;
      matrices[m + column * 4 + 3] = 0;
    }
    matrices[m + 12] = leaf.anchor[0];
    matrices[m + 13] = leaf.anchor[1];
    matrices[m + 14] = leaf.anchor[2];
    matrices[m + 15] = 1;
    const jitter = (slot.hash - 0.5) * 2 * params.colorJitter;
    for (let channel = 0; channel < 3; channel++)
      colors[count * 3 + channel] = clamp(
        lerp(from[channel], to[channel], progress) +
          jitter * (channel === 2 ? 0.5 : 1),
        0,
        1,
      );
    count++;
  }
  return count;
}

/** Pure convenience writer; live trees retain their prepared hosts and scratch buffer. */
export function writeLeafInstances(
  skeleton: Skeleton,
  poses: AxisPose[],
  slots: LeafSlot[],
  rotations: number,
  params: LeafParams,
  matrices: Float32Array,
  colors: Float32Array,
  detail = 1,
): number {
  return writePreparedLeafInstances(
    prepareLeafInstances(skeleton, poses, slots, params),
    rotations,
    params,
    matrices,
    colors,
    detail,
  );
}
