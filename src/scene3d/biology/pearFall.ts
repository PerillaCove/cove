import { smoothstep } from "../species/curves";

interface PearPose {
  height: number;
  tilt: number;
  travel: number;
}

// The mesh hangs from its stem. Its belly is centred 0.65 units below that pivot.
export function pearFallPose(
  seconds: number,
  height: number,
  size: number,
  lean: number,
  slope: number,
  out: PearPose,
) {
  const support = (tilt: number) =>
    size *
    (0.65 * Math.cos(tilt) +
      Math.hypot(0.35 * Math.cos(tilt), 0.42 * Math.sin(tilt)));
  const distance = Math.max(0, height - support(lean));
  const hit = Math.sqrt((2 * distance) / 2.4);
  const flight = Math.min(1, seconds / Math.max(0.001, hit));
  // Ease the final approach into grass before the weight tips onto its side.
  const descent = flight * flight * (3 - 2 * flight);
  const settle = smoothstep(0, 0.82, seconds - hit);
  out.tilt = lean + (Math.PI * 0.5 - lean + Math.atan(slope)) * settle;
  out.travel = size * (0.12 + Math.min(0.38, slope)) * settle;
  out.height =
    seconds < hit
      ? height - distance * descent
      : support(out.tilt) - out.travel * slope;
  return out;
}
