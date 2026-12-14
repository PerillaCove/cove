import { getGrazingMotionState } from "../animalMotion";
import type { ScenePlacement } from "../layout";
import { COVE, innerShorePoint, keepOnLand } from "../coast";
import { terrainHeight } from "../terrain";

type DuckCrossing = {
  west: [number, number];
  east: [number, number];
  bow: number;
};
const crossings = new WeakMap<ScenePlacement, DuckCrossing>();

function duckCrossing(placement: ScenePlacement) {
  let crossing = crossings.get(placement);
  if (!crossing) {
    const bearing = Math.atan2(
      placement.position[2] - COVE.z,
      placement.position[0] - COVE.x,
    );
    crossing = {
      west: innerShorePoint(bearing + 0.99, -1.15),
      east: innerShorePoint(bearing - 0.91, -1.15),
      bow: 2.4 + Math.sin(placement.seed) * 0.5,
    };
    crossings.set(placement, crossing);
  }
  return crossing;
}

/** Hull, paddles and wake sample one crossing. Slow turns give the bird time to feed at either bank. */
export function duckPoseAt(placement: ScenePlacement, time: number) {
  const { west, east, bow } = duckCrossing(placement);
  const phase = placement.swayPhase ?? placement.seed * 0.37;
  const rate = 0.054 + 0.003 * Math.sin(placement.seed);
  const beat = phase + time * rate;
  const angle = beat - 0.43 * Math.sin(2 * beat);
  const sin = Math.sin(angle),
    cos = Math.cos(angle);
  const across = (1 - cos) * 0.5;
  const dx = (east[0] - west[0]) * sin * 0.5;
  const dz = (east[1] - west[1]) * sin * 0.5 + bow * cos;
  const speed = Math.hypot(dx, dz) * rate * (1 - 0.86 * Math.cos(2 * beat));
  const wake = Math.min(1, speed / 0.65);
  const dip = Math.max(0, Math.cos(time * 1.75 + phase));
  return {
    x: west[0] + (east[0] - west[0]) * across,
    z: west[1] + (east[1] - west[1]) * across + bow * sin,
    y: COVE.waterLevel + 0.05 + 0.012 * Math.sin(time * 1.1 + phase),
    heading: Math.atan2(dx, dz),
    wake,
    // Short bouts of paddling alternate with coasting, even mid-crossing.
    paddle:
      wake *
      (0.55 + 0.45 * Math.cos(time * 0.83 + phase)) *
      Math.sin(time * 5.2 + phase),
    feeding: (1 - wake) ** 3 * dip ** 2,
  };
}
export function chickenPoseAt(
  placement: ScenePlacement,
  time: number,
  reduced: boolean,
) {
  const phase = placement.swayPhase ?? placement.seed * 0.37;
  const motion = getGrazingMotionState(
    time + phase,
    placement.seed,
    reduced ? 0 : 3.2,
    7,
    [1, 2.2],
    placement.seed,
  );
  const home = [placement.position[0], placement.position[2]] as const;
  const [x, z] = keepOnLand(
    placement.position[0] + motion.offset.x,
    placement.position[2] + motion.offset.z,
    0.55,
    home,
  );
  const [nextX, nextZ] = keepOnLand(
    placement.position[0] + motion.nextOffset.x,
    placement.position[2] + motion.nextOffset.z,
    0.55,
    home,
  );
  const dx = nextX - x;
  const dz = nextZ - z;
  return {
    x,
    z,
    y:
      terrainHeight(x, z) +
      (reduced || !motion.isMoving
        ? 0
        : Math.abs(Math.sin(time * 7 + phase)) * 0.025),
    heading: Math.hypot(dx, dz) > 1e-4 ? Math.atan2(dx, dz) : undefined,
  };
}
