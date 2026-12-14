import { MathUtils } from "three";
import { getGrazingMotionState } from "../animalMotion";
import { keepOnLand } from "../coast";

/**
 * A graze is a slow walk to a new patch, then a grazing pause. The period
 * must not change over a cow's life — the motion is a function of time,
 * and a changing period would jump it — so a wider range means a longer
 * stride, never a faster walk.
 */
const MOVE_SECONDS = 22;
const PAUSE_SECONDS: [number, number] = [10, 14];
/** How far from the water's edge a cow keeps. */
const SHORE_MARGIN = 1.2;

export interface CowMotionState {
  time: number;
  stridePhase: number;
  moveBlend: number;
  graze: number;
  lastX: number;
  lastZ: number;
  heading: number;
  strideLength: number;
  initialized: boolean;
}

export interface CowMotionInput {
  position: readonly [number, number, number];
  phase: number;
  seed: number;
  grazeRadius: number;
}

export function advanceCowMotion(
  state: CowMotionState,
  input: CowMotionInput,
  dt: number,
): void {
  const { position, phase, seed, grazeRadius } = input;
  const motion = getGrazingMotionState(
    state.time + phase * 3,
    seed,
    grazeRadius,
    MOVE_SECONDS,
    PAUSE_SECONDS,
    seed,
    2,
  );
  // Keep the muzzle down for one bout, then lift before turning to leave.
  const dip =
    MathUtils.smootherstep(motion.pauseProgress, 0.03, 0.29) *
    (1 - MathUtils.smootherstep(motion.pauseProgress, 0.64, 0.85));
  state.graze = 0.06 + 0.93 * dip;
  const home = [position[0], position[2]] as const;
  const [targetX, targetZ] = keepOnLand(
    position[0] + motion.offset.x,
    position[2] + motion.offset.z,
    SHORE_MARGIN,
    home,
  );
  const [aheadX, aheadZ] = keepOnLand(
    position[0] + motion.nextOffset.x,
    position[2] + motion.nextOffset.z,
    SHORE_MARGIN,
    home,
  );
  // Read direction along the path, not from growth-induced displacement.
  // This also gives the first visible frame a settled heading.
  const hasDirection = Math.hypot(aheadX - targetX, aheadZ - targetZ) > 1e-4;
  const heading = hasDirection
    ? Math.atan2(aheadX - targetX, aheadZ - targetZ)
    : state.heading;
  if (!state.initialized) {
    state.lastX = targetX;
    state.lastZ = targetZ;
    state.heading = heading;
    state.initialized = true;
  }
  const dx = targetX - state.lastX;
  const dz = targetZ - state.lastZ;
  const stepped = Math.hypot(dx, dz);
  state.lastX = targetX;
  state.lastZ = targetZ;

  if (hasDirection) {
    let turn = heading - state.heading;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const easedTurn = turn * (1 - Math.exp(-dt * 2.8));
    state.heading += MathUtils.clamp(easedTurn, -dt, dt);
  }
  state.stridePhase = (state.stridePhase + stepped / state.strideLength) % 1;

  const speed = dt > 0 ? stepped / dt : 0;
  const wanted = Math.min(1, speed / (state.strideLength * 0.8));
  state.moveBlend += (wanted - state.moveBlend) * (1 - Math.exp(-dt * 5));
}
