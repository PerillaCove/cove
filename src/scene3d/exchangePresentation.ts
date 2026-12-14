import {
  traceExchanges,
  matchedPort,
  type ExchangePool,
  type ExchangePort,
  type ExchangePosition,
  type ExchangeTrace,
} from "../integration/exchange";
import type { CoveSession } from "../integration/simulation";
import { receiveAppearance, type Receptions } from "./elementalAppearance";
import type { MaterialReturn } from "../integration/return-store";
import type { BeeTarget, Point3 } from "./biology/beeMotion";

export type SceneReceipt = Omit<ExchangeTrace, "source"> & {
  source?: ExchangePort;
};

/** Native responses need received totals, not every ambient source–receiver pair. */
export function ambientReceipts(
  pools: readonly ExchangePool[],
): SceneReceipt[] {
  const receipts = new Map<string, SceneReceipt>();
  for (const pool of pools) {
    if (pool.reading.matched <= 0) continue;
    const supply = pool.sources.reduce(
      (sum, source) =>
        sum + (source.mechanism === "exchange" ? source.amount : 0),
      0,
    );
    const share = (supply * pool.weight) / pool.reading.supply;
    if (share <= 0) continue;
    for (const receiver of pool.receivers) {
      const amount = matchedPort(pool, receiver, "capacity") * share;
      if (amount <= 0) continue;
      const id = `${pool.element}:${receiver.id}`;
      const existing = receipts.get(id);
      if (existing) existing.amount += amount;
      else receipts.set(id, { id, element: pool.element, receiver, amount });
    }
  }
  return [...receipts.values()];
}

export const CONTACT_LIMIT = 24;
const CONTACT_LIFETIME = 1.5;

interface GroundContact {
  x: number;
  y: number;
  z: number;
  radius: number;
  strength: number;
  /** Fraction of the contact's lifetime elapsed in simulation time. */
  age: number;
}

/** Shared by the scene's readers; none of these maps can write to the model. */
export function createExchangeView(session: CoveSession) {
  const contacts: (GroundContact & { time: number })[] = [];
  let contactTime = -1;
  function refreshContacts() {
    const now = session.current.round + session.progress;
    if (now !== contactTime) {
      contactTime = now;
      while (contacts.length && now - contacts[0].time >= CONTACT_LIFETIME)
        contacts.shift();
      for (const hit of contacts) hit.age = (now - hit.time) / CONTACT_LIFETIME;
    }
    return now;
  }
  function groundContact(
    kind: "fruit" | "forage",
    x: number,
    y: number,
    z: number,
    radius: number,
  ) {
    const time = refreshContacts();
    // Several hens can work one patch. Give an active mark room to fade.
    if (
      kind === "forage" &&
      contacts.some((hit) => (hit.x - x) ** 2 + (hit.z - z) ** 2 < 4)
    )
      return;
    if (contacts.length === CONTACT_LIMIT) contacts.shift();
    const strength = kind === "fruit" ? 0.85 : 0.36;
    contacts.push({ x, y, z, radius, strength, time, age: 0 });
  }
  let pools: CoveSession["current"]["exchanges"] | undefined;
  let traces: ExchangeTrace[] = [];
  let receipts: SceneReceipt[] = [];
  let pollination = new Map<string, ExchangeTrace>();
  const refresh = () => {
    if (pools === session.current.exchanges) return;
    pools = session.current.exchanges;
    traces = traceExchanges(pools);
    receipts = [...traces, ...ambientReceipts(pools)];
    pollination = new Map(
      traces
        .filter((trace) => trace.source.mechanism === "pollination")
        .map((trace) => [trace.id, trace]),
    );
  };
  return {
    get traces() {
      refresh();
      return traces;
    },
    get receipts() {
      refresh();
      return receipts;
    },
    get pollination() {
      refresh();
      return pollination;
    },
    get contacts(): readonly Readonly<GroundContact>[] {
      refreshContacts();
      return contacts;
    },
    fruitLanded(x: number, y: number, z: number, size: number) {
      groundContact("fruit", x, y, z, 0.36 + size);
    },
    forageContact(x: number, y: number, z: number, radius: number) {
      groundContact("forage", x, y, z, radius);
    },
    anchors: new Map<string, Point3>(),
    visits: new Map<string, number>(),
    receptions: new Map() as Receptions,
  };
}
export type ExchangeView = ReturnType<typeof createExchangeView>;

export function writeExchangeAnchor(
  view: ExchangeView | undefined,
  key: string,
  x: number,
  y: number,
  z: number,
) {
  if (!view) return;
  const anchor = view.anchors.get(key);
  if (anchor) {
    anchor[0] = x;
    anchor[1] = y;
    anchor[2] = z;
  } else view.anchors.set(key, [x, y, z]);
}

export function pollinationTargets(
  traces: readonly ExchangeTrace[],
  owner: string,
): BeeTarget[] {
  return traces
    .filter(
      (trace) =>
        trace.amount > 0 &&
        trace.element === "air" &&
        trace.source.mechanism === "pollination" &&
        trace.source.owner === owner,
    )
    .map((trace) => ({
      id: trace.id,
      position: [
        trace.receiver.position[0],
        trace.receiver.position[1] + 0.035,
        trace.receiver.position[2],
      ],
    }));
}

export const receptionKey = (port: ExchangePort) =>
  port.mechanism === "pollination" ? port.id : port.owner;

/** Only continuous exchanges follow a body. Deposits remain on the ground. */
export const exchangePosition = (
  port: ExchangePort,
  anchors: ReadonlyMap<string, ExchangePosition>,
): ExchangePosition =>
  port.mechanism === "exchange" && port.owner
    ? (anchors.get(port.owner) ?? port.position)
    : port.position;

/** Share a fixed budget among categories before taking more from any one. */
function selectBalanced<T>(
  values: readonly T[],
  limit: number,
  round: number,
  category: (value: T) => string,
  identity: (value: T) => string,
  priority: (value: T) => number,
): T[] {
  const groups = new Map<string, { value: T; score: number }[]>();
  for (const value of values) {
    const score = priority(value);
    if (score <= 0) continue;
    const key = category(value);
    const group = groups.get(key) ?? [];
    group.push({ value, score });
    groups.set(key, group);
  }
  const buckets = [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, group]) => group.sort((a, b) => b.score - a.score));
  const selected: T[] = [];
  const seen = new Set<string>();
  const cursors = buckets.map(() => 0);
  let remaining = true;
  while (selected.length < limit && remaining) {
    remaining = false;
    for (let i = 0; i < buckets.length && selected.length < limit; i++) {
      const index = (i + round) % buckets.length;
      const group = buckets[index];
      while (cursors[index] < group.length) {
        const { value } = group[cursors[index]++];
        const key = identity(value);
        if (seen.has(key)) continue;
        seen.add(key);
        selected.push(value);
        remaining = true;
        break;
      }
    }
  }
  return selected;
}

export function selectSceneExchanges<T extends SceneReceipt>(
  traces: readonly T[],
  limit: number,
  round: number,
  priority: (trace: T) => number,
) {
  return selectBalanced(
    traces,
    limit,
    round,
    (trace) => `${trace.element}:${trace.source?.mechanism ?? "exchange"}`,
    (trace) => `${trace.element}:${trace.receiver.id}`,
    (trace) => (trace.amount > 0 ? priority(trace) : 0),
  );
}

export function selectMaterialReturns(
  returns: readonly MaterialReturn[],
  limit: number,
  round: number,
) {
  return selectBalanced(
    returns,
    limit,
    round,
    (event) => `${event.site.element}:${event.site.kind}`,
    (event) => event.id,
    (event) => event.amount,
  );
}

/** Visit feedback cannot turn an unmatched flower into a receiving flower. */
export function showPollinationVisits(
  view: ExchangeView,
  strength: (trace: ExchangeTrace) => number,
) {
  for (const [id, presence] of view.visits) {
    const trace = view.pollination.get(id);
    if (trace)
      receiveAppearance(
        view.receptions,
        receptionKey(trace.receiver),
        trace.element,
        strength(trace) * Math.min(1, Math.max(0, presence)),
      );
  }
}
