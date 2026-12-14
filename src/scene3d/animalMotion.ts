export interface AnimalMotionState {
  offset: { x: number; z: number };
  nextOffset: { x: number; z: number };
  isMoving: boolean;
  pauseProgress: number;
}

const TAU = Math.PI * 2;

const positiveModulo = (value: number, mod: number): number =>
  ((value % mod) + mod) % mod;

const smoothstep = (value: number): number => {
  const t = Math.min(1, Math.max(0, value));
  return t * t * (3 - 2 * t);
};

const targetNoise = (index: number, targetIndex: number, seed: number) => {
  const raw = Math.sin(
    (index + 1) * 12.9898 + (targetIndex + 1) * 78.233 + seed * 37.719,
  );
  return raw - Math.floor(raw);
};

const grazingTarget = (
  index: number,
  targetIndex: number,
  radius: number,
  seed: number,
) => {
  const angle = targetNoise(index, targetIndex, seed) * TAU;
  const distance =
    radius * (0.32 + targetNoise(index + 17, targetIndex, seed) * 0.56);
  return { x: Math.cos(angle) * distance, z: Math.sin(angle) * distance };
};

/** Deterministic grazing motion retained by the tour's procedural cow. */
export function getGrazingMotionState(
  elapsedSeconds: number,
  index: number,
  radius: number,
  moveDurationSeconds: number,
  pauseDurationSeconds: [number, number],
  seed = 0,
  turnLeadSeconds = 0,
): AnimalMotionState {
  const pauseMix = positiveModulo(index * 53 + Math.floor(seed * 97), 17) / 16;
  const pauseDuration =
    pauseDurationSeconds[0] +
    (pauseDurationSeconds[1] - pauseDurationSeconds[0]) * pauseMix;
  const phaseOffset = index * 2.37 + positiveModulo(seed, TAU) * 0.6;
  const period = Math.max(1, moveDurationSeconds + pauseDuration);
  const phasedTime = elapsedSeconds + phaseOffset;
  const cycleIndex = Math.floor(phasedTime / period);
  const localTime = positiveModulo(phasedTime, period);
  const from = grazingTarget(index, cycleIndex, radius, seed);
  const to = grazingTarget(index, cycleIndex + 1, radius, seed);

  if (localTime >= moveDurationSeconds) {
    const preparingToLeave = period - localTime < turnLeadSeconds;
    return {
      offset: to,
      nextOffset: preparingToLeave
        ? grazingTarget(index, cycleIndex + 2, radius, seed)
        : to,
      isMoving: false,
      pauseProgress: (localTime - moveDurationSeconds) / pauseDuration,
    };
  }

  const eased = smoothstep(localTime / Math.max(moveDurationSeconds, 0.1));
  const nextEased = smoothstep(
    Math.min(moveDurationSeconds, localTime + 0.25) /
      Math.max(moveDurationSeconds, 0.1),
  );
  return {
    offset: {
      x: from.x + (to.x - from.x) * eased,
      z: from.z + (to.z - from.z) * eased,
    },
    nextOffset: {
      x: from.x + (to.x - from.x) * nextEased,
      z: from.z + (to.z - from.z) * nextEased,
    },
    isMoving: true,
    pauseProgress: 0,
  };
}
