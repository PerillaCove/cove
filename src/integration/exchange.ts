import type { Snapshot } from "./snapshot";
import { measureTurnover, type ElementId, type TurnoverReading } from "./math";

export type ExchangeMechanism =
  "exchange" | "material" | "pollination" | "nitrogen" | "storage";
export type ExchangeRole = "supply" | "capacity";
export type ExchangePosition = readonly [number, number, number];

export type ExchangePort = Snapshot<{
  id: string;
  owner: string | null;
  mechanism: ExchangeMechanism;
  position: ExchangePosition;
  amount: number;
}>;

/** A local pool retains its two sets of contributions, never a matrix of pairs. */
export type ExchangePool = Snapshot<{
  element: ElementId;
  sources: readonly ExchangePort[];
  receivers: readonly ExchangePort[];
  weight: number;
  reading: TurnoverReading;
}>;

export type ExchangeFocus = Snapshot<{
  owner: string;
  element?: ElementId;
  role?: ExchangeRole;
  mechanism?: ExchangeMechanism;
}>;

export interface ExchangeTrace {
  id: string;
  element: ElementId;
  source: ExchangePort;
  receiver: ExchangePort;
  amount: number;
}

export function measureExchange(
  element: ElementId,
  sources: readonly ExchangePort[],
  receivers: readonly ExchangePort[],
  weight = 1,
): ExchangePool {
  return {
    element,
    sources,
    receivers,
    weight,
    reading: measureTurnover(
      sources.reduce((sum, port) => sum + port.amount, 0) * weight,
      receivers.reduce((sum, port) => sum + port.amount, 0) * weight,
    ),
  };
}

export function matchedPort(
  pool: ExchangePool,
  port: ExchangePort,
  role: ExchangeRole,
): number {
  const available = pool.reading[role];
  return available > 0
    ? (pool.reading.matched * port.amount * pool.weight) / available
    : 0;
}

/** Attribution distributes the match already calculated by the integration law. */
export function attributedTurnover(
  pool: ExchangePool,
  source: ExchangePort,
  receiver: ExchangePort,
): number {
  return pool.reading.capacity > 0
    ? (matchedPort(pool, source, "supply") * receiver.amount * pool.weight) /
        pool.reading.capacity
    : 0;
}

export function portInFocus(
  port: ExchangePort,
  role: ExchangeRole,
  element: ElementId,
  focus: ExchangeFocus,
): boolean {
  return (
    port.owner === focus.owner &&
    (!focus.element || focus.element === element) &&
    (!focus.role || focus.role === role) &&
    (!focus.mechanism || focus.mechanism === port.mechanism)
  );
}

/** Resolve only inspected relationships, or the returns that carry the ordinary view. */
export function traceExchanges(
  pools: readonly ExchangePool[],
  focus: ExchangeFocus | null = null,
): ExchangeTrace[] {
  const traces = new Map<string, ExchangeTrace>();
  for (const pool of pools) {
    if (
      pool.reading.matched <= 0 ||
      (focus?.element && focus.element !== pool.element)
    )
      continue;
    for (const source of pool.sources) {
      if (source.amount <= 0 || (!focus && source.mechanism === "exchange"))
        continue;
      for (const receiver of pool.receivers) {
        if (receiver.amount <= 0) continue;
        if (
          focus &&
          !portInFocus(source, "supply", pool.element, focus) &&
          !portInFocus(receiver, "capacity", pool.element, focus)
        )
          continue;
        const amount = attributedTurnover(pool, source, receiver);
        if (amount <= 0) continue;
        const id = `${pool.element}:${source.id}>${receiver.id}`;
        const existing = traces.get(id);
        if (existing) existing.amount += amount;
        else
          traces.set(id, {
            id,
            element: pool.element,
            source,
            receiver,
            amount,
          });
      }
    }
  }
  return [...traces.values()].sort(
    (a, b) => b.amount - a.amount || a.id.localeCompare(b.id),
  );
}

export interface PortReading {
  element: ElementId;
  role: ExchangeRole;
  port: ExchangePort;
  amount: number;
  matched: number;
}

/** Unmatched roles remain observable without inventing a transfer. */
export function inspectExchange(
  pools: readonly ExchangePool[],
  focus: ExchangeFocus,
): PortReading[] {
  const readings = new Map<string, PortReading>();
  for (const pool of pools) {
    for (const role of ["supply", "capacity"] as const) {
      for (const port of role === "supply" ? pool.sources : pool.receivers) {
        if (!portInFocus(port, role, pool.element, focus) || port.amount <= 0)
          continue;
        const key = `${pool.element}:${role}:${port.id}`;
        let reading = readings.get(key);
        if (!reading) {
          reading = {
            element: pool.element,
            role,
            port,
            amount: 0,
            matched: 0,
          };
          readings.set(key, reading);
        }
        reading.amount += port.amount * pool.weight;
        reading.matched += matchedPort(pool, port, role);
      }
    }
  }
  return [...readings.values()];
}
