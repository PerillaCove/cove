import { hash01 } from "../determinism";

export type Point3 = [number, number, number];

export interface BeeTarget {
  id: string;
  position: Point3;
}

export interface BeePose {
  position: Point3;
  tangent: Point3;
}

/** A target is held through flight; changing receipts never teleports a bee. */
export function createBeeFlight(nest: Point3, seed: number) {
  let from = nest,
    to = nest;
  let destination: string | null = null;
  let started = Number.NaN,
    duration = 0,
    trip = 0;
  const dwell = 0.9 + hash01(seed) * 0.6;
  return {
    sample(
      time: number,
      targets: readonly BeeTarget[],
    ): BeePose & { visit: string | null; airborne: number } {
      if (!Number.isFinite(started) || time > started + duration + dwell) {
        from = to;
        const choices = targets.filter((target) => target.id !== destination);
        const target = choices.length
          ? choices[Math.floor(hash01(seed + trip++ * 1.37) * choices.length)]
          : undefined;
        to = target?.position ?? nest;
        destination = target?.id ?? null;
        duration = Math.max(
          1.8,
          Math.hypot(...to.map((v, i) => v - from[i])) / 1.4,
        );
        started = time;
      }
      const t = Math.max(0, Math.min(1, (time - started) / duration));
      const eased = t * t * (3 - 2 * t);
      const lift = Math.sin(Math.PI * eased) * 0.24;
      const airborne =
        from === to ? 0 : Math.min(1, eased * 9, (1 - eased) * 9);
      return {
        airborne,
        position: [
          from[0] + (to[0] - from[0]) * eased,
          from[1] + (to[1] - from[1]) * eased + lift,
          from[2] + (to[2] - from[2]) * eased,
        ],
        tangent: [
          to[0] - from[0],
          to[1] - from[1] + Math.cos(Math.PI * eased) * 0.24,
          to[2] - from[2],
        ],
        visit:
          t === 1 && targets.some((target) => target.id === destination)
            ? destination
            : null,
      };
    },
  };
}
