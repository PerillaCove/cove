import { clamp } from "./curves";

const COW = { hipSwing: 0.35, kneeBend: 0.5 };

export interface CowProportions {
  withersHeight: number;
  bodyLength: number;
  barrelDepth: number;
  barrelWidth: number;
  upperLeg: number;
  lowerLeg: number;
  legRadius: number;
  neckLength: number;
  neckRadius: number;
  headLength: number;
  headHeight: number;
  earLength: number;
  hornLength: number;
  /** 0 to 1. */
  dewlap: number;
  udder: number;
  tailLength: number;
  strideLength: number;
}

export function cowProportions(): CowProportions {
  const withersHeight = 1.3;
  const legTotal = withersHeight * 0.52;
  const barrelDepth = withersHeight * 0.48;
  const bodyLength = withersHeight * 1.35;
  const headLength = bodyLength * 0.24;
  return {
    withersHeight,
    bodyLength,
    barrelDepth,
    barrelWidth: barrelDepth * 0.78,
    upperLeg: legTotal * 0.55,
    lowerLeg: legTotal * 0.45,
    legRadius: withersHeight * 0.062,
    neckLength: bodyLength * 0.3,
    neckRadius: barrelDepth * 0.28,
    headLength,
    headHeight: headLength * 0.6,
    earLength: headLength * 0.45,
    hornLength: 0.16,
    dewlap: 1,
    udder: 1,
    tailLength: withersHeight * 0.55,
    strideLength: legTotal * 0.9,
  };
}

export interface LegAngles {
  frontLeft: number;
  frontRight: number;
  backLeft: number;
  backRight: number;
}

export interface GaitPose {
  hip: LegAngles;
  knee: LegAngles;
  bodyBob: number;
  headBob: number;
}

/**
 * The preview follows the same hind-to-fore walking sequence as the planted rig.
 */
export function cowGaitAt(stridePhase: number, moveBlend: number): GaitPose {
  const blend = clamp(moveBlend, 0, 1);
  if (blend === 0) {
    const still = { frontLeft: 0, frontRight: 0, backLeft: 0, backRight: 0 };
    return { hip: still, knee: still, bodyBob: 0, headBob: 0 };
  }
  const phase = stridePhase * Math.PI * 2;
  const legs = (angle: (beat: number) => number): LegAngles => ({
    backLeft: angle(phase),
    frontLeft: angle(phase - Math.PI * 0.5),
    backRight: angle(phase - Math.PI),
    frontRight: angle(phase - Math.PI * 1.5),
  });
  return {
    hip: legs((beat) => Math.sin(beat) * COW.hipSwing * blend),
    knee: legs(
      (beat) => Math.max(0, -Math.cos(beat)) ** 2 * COW.kneeBend * blend,
    ),
    bodyBob: (1 - Math.cos(phase * 2)) * 0.004 * blend,
    headBob: Math.sin(phase * 2) * 0.05 * blend,
  };
}
