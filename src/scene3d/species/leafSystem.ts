import {
  buildLeafSlots,
  prepareLeafInstances,
  writePreparedLeafInstances,
  type LeafParams,
} from "./leaves";
import { writeCrownLeaves, type CrownLeafParams } from "./crownLeaves";
import type { Rng } from "./rng";
import { evaluateSkeleton, type AxisPose, type Skeleton } from "./skeleton";

/**
 * How a species grows its leaves. Trees hold slots along their wood; the
 * tree model only ever sees a writer with a capacity, so a species with
 * another habit (a whorl at each stem's crown) plugs in beside it. Pure.
 */
export type LeafSystemSpec =
  | { kind: "slots"; params: LeafParams }
  | { kind: "crown"; params: CrownLeafParams };

export interface LeafWriter {
  capacity: number;
  bladeAge?: Float32Array;
  /** Soft stems renew their host geometry alongside their leaves. */
  renewingStructure: boolean;
  /** Fills instance matrices and colours; returns the active count. */
  write(
    poses: AxisPose[],
    rotations: number,
    matrices: Float32Array,
    colors: Float32Array,
    detail?: number,
  ): number;
}

export function createLeafSystem(
  spec: LeafSystemSpec,
  skeleton: Skeleton,
  rng: Rng,
  preparedLeaves?: ReturnType<typeof prepareLeafInstances>,
): LeafWriter {
  if (spec.kind === "crown") {
    const { params } = spec;
    const bladeAge = new Float32Array(params.capacity);
    return {
      capacity: params.capacity,
      bladeAge,
      renewingStructure: true,
      // A few broad blades define the plant itself, unlike bulk canopy foliage.
      write: (poses, rotations, matrices, colors) =>
        writeCrownLeaves(
          skeleton,
          poses,
          rotations,
          params,
          matrices,
          colors,
          bladeAge,
        ),
    };
  }
  const { params } = spec;
  const prepared =
    preparedLeaves ??
    prepareLeafInstances(
      skeleton,
      evaluateSkeleton(skeleton),
      buildLeafSlots(skeleton, params, rng),
      params,
    );
  const scratch = new Float64Array(9);
  return {
    capacity: prepared.length,
    renewingStructure: false,
    write: (_poses, rotations, matrices, colors, detail = 1) =>
      writePreparedLeafInstances(
        prepared,
        rotations,
        params,
        matrices,
        colors,
        detail,
        scratch,
      ),
  };
}
