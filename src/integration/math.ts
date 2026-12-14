import type { Snapshot } from "./snapshot";

export const ELEMENT_IDS = ["fire", "water", "air", "earth"] as const;

export type ElementId = (typeof ELEMENT_IDS)[number];

export type TurnoverReading = Snapshot<{
  supply: number;
  capacity: number;
  matched: number;
  unreceivedSupply: number;
  waitingCapacity: number;
  remainder: number;
  integration: number;
  active: boolean;
}>;

const finiteNonNegative = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, value) : 0;

/** All readings preserve matched flow and its two distinct remainders. */
function readingFromParts(
  matched: number,
  unreceivedSupply: number,
  waitingCapacity: number,
): TurnoverReading {
  const remainder = unreceivedSupply + waitingCapacity;
  const total = matched + remainder;
  return {
    supply: matched + unreceivedSupply,
    capacity: matched + waitingCapacity,
    matched,
    unreceivedSupply,
    waitingCapacity,
    remainder,
    integration: total > 0 ? matched / total : 0,
    active: total > 0,
  };
}

/**
 * The one integration law. The two directional remainders preserve what the
 * symmetric score intentionally forgets: which side is waiting for the other.
 */
export function measureTurnover(
  rawSupply: number,
  rawCapacity: number,
): TurnoverReading {
  const supply = finiteNonNegative(rawSupply);
  const capacity = finiteNonNegative(rawCapacity);
  const matched = Math.min(supply, capacity);
  const unreceivedSupply = Math.max(0, supply - capacity);
  const waitingCapacity = Math.max(0, capacity - supply);
  return readingFromParts(matched, unreceivedSupply, waitingCapacity);
}

/**
 * Regions, elements, and time intervals compose by adding their extensive
 * quantities and applying the same ratio again. Inactive observations add
 * zero, so they need no special branch in callers.
 */
export function aggregateTurnover(
  readings: readonly TurnoverReading[],
): TurnoverReading {
  const matched = readings.reduce((sum, reading) => sum + reading.matched, 0);
  const unreceivedSupply = readings.reduce(
    (sum, reading) => sum + reading.unreceivedSupply,
    0,
  );
  const waitingCapacity = readings.reduce(
    (sum, reading) => sum + reading.waitingCapacity,
    0,
  );
  return readingFromParts(matched, unreceivedSupply, waitingCapacity);
}

/** Interpolate amounts, never ratios or a fresh match across distinct pools. */
export function interpolateTurnover(
  before: TurnoverReading,
  after: TurnoverReading,
  fraction: number,
): TurnoverReading {
  const t = Math.max(0, Math.min(1, fraction));
  const lerp = (a: number, b: number) => a + (b - a) * t;
  return readingFromParts(
    lerp(before.matched, after.matched),
    lerp(before.unreceivedSupply, after.unreceivedSupply),
    lerp(before.waitingCapacity, after.waitingCapacity),
  );
}

export const emptyElementRecord = <T>(create: (element: ElementId) => T) =>
  Object.fromEntries(
    ELEMENT_IDS.map((element) => [element, create(element)]),
  ) as Record<ElementId, T>;
