import type { GroundHeight } from "../soilMarks";
import { smoothstep } from "./curves";
import { lerp3, normalize, type Vec3 } from "./vec";

import type { CoveSession } from "../../integration/simulation";

export interface DurianCrop {
  view?: symbol;
  releases: Map<number, { turn: number; seconds: number }>;
}
export const createDurianCrop = (): DurianCrop => ({ releases: new Map() });
const crops = new WeakMap<CoveSession, Map<string, DurianCrop>>();
export function durianCrop(
  session: CoveSession,
  placement: string,
): DurianCrop {
  let trees = crops.get(session);
  if (!trees) {
    trees = new Map();
    crops.set(session, trees);
  }
  let crop = trees.get(placement);
  if (!crop) {
    crop = createDurianCrop();
    trees.set(placement, crop);
  }
  return crop;
}

// The stem is the mesh pivot. The husk's centre hangs below it.
const HUSK_CENTER = 0.65;
const GRAVITY = 9.81;
const SETTLE_SECONDS = 0.6;

export function durianLanding(
  anchor: Vec3,
  hangingUp: Vec3,
  yaw: number,
  fullSize: number,
  radius: number,
  depth: number,
  groundHeight: GroundHeight,
) {
  const [x, releaseY, z] = anchor;
  const step = radius * fullSize;
  const ground = groundHeight(x, z);
  const dx =
    (groundHeight(x + step, z) - groundHeight(x - step, z)) / (2 * step);
  const dz =
    (groundHeight(x, z + step) - groundHeight(x, z - step)) / (2 * step);
  const slope = Math.hypot(dx, dz);
  const alongX = slope > 0.025 ? dx / slope : Math.cos(yaw);
  const alongZ = slope > 0.025 ? dz / slope : Math.sin(yaw);
  const axisAt = (angle: number): Vec3 => [
    alongX * Math.sin(angle),
    Math.cos(angle),
    alongZ * Math.sin(angle),
  ];
  const strikeAngle = 0.2;
  const strikeUp = axisAt(strikeAngle);
  const halfHeight = depth - HUSK_CENTER;
  // Support of the ellipsoidal husk against the tangent plane of the bank.
  const restingY = (up: Vec3, size: number) => {
    const normalDot = up[1] - dx * up[0] - dz * up[2];
    const reach = Math.sqrt(
      radius * radius * (1 + slope * slope) +
        (halfHeight * halfHeight - radius * radius) * normalDot * normalDot,
    );
    return ground + size * (HUSK_CENTER * normalDot + reach);
  };
  const impactY = restingY(strikeUp, fullSize);
  const distance = Math.max(0, releaseY - impactY);
  const flight = Math.sqrt((2 * distance) / GRAVITY);
  const duration = flight + SETTLE_SECONDS;
  const restAngle = Math.PI / 2 - Math.atan(dx * alongX + dz * alongZ);
  let age = 0;
  let playing = false;
  return {
    get elapsed() {
      return playing ? age : undefined;
    },
    reset() {
      playing = false;
    },
    contactX: x - strikeUp[0] * HUSK_CENTER * fullSize,
    contactZ: z - strikeUp[2] * HUSK_CENTER * fullSize,
    pose(
      progress: number,
      size: number,
      frameSeconds: number,
      advancing: boolean,
      resumeAt?: number,
    ) {
      const previous = age;
      const wasPlaying = playing;
      playing =
        progress < 1 &&
        (resumeAt !== undefined ||
          (frameSeconds > 0 && (playing || advancing)));
      age =
        resumeAt !== undefined && playing
          ? resumeAt
          : wasPlaying && playing
            ? Math.min(duration, age + frameSeconds)
            : progress * duration;
      const hit =
        resumeAt === undefined &&
        wasPlaying &&
        previous < flight &&
        age >= flight;
      const moving = playing && age < duration;
      if (age < flight) {
        const t = age / flight;
        return {
          hit,
          moving,
          y: releaseY - distance * t * t,
          up: normalize(lerp3(hangingUp, strikeUp, t)),
        };
      }
      // The first edge bites into the bank. Weight carries the husk over,
      // then one small reverse rock dies out with the spikes still in contact.
      const t = Math.min(1, (age - flight) / SETTLE_SECONDS);
      const tip =
        smoothstep(0, 0.78, t) +
        0.09 * Math.sin(Math.PI * smoothstep(0.42, 1, t));
      const up = axisAt(strikeAngle + (restAngle - strikeAngle) * tip);
      return { hit, moving, y: restingY(up, size), up };
    },
  };
}
