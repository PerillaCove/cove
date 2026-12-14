import type { Snapshot } from "./snapshot";
import {
  SCENE_PLACEMENTS,
  placementKey,
  type ScenePlacement,
  type SceneSpecies,
} from "../scene3d/layout";
import { COVE, isWater } from "../scene3d/coast";
import {
  buildFlowerSlots,
  flowerStateAt,
  type FlowerSlot,
} from "../scene3d/biology/flowering";
import { getSceneCapability } from "../scene3d/species/capabilities";
import { rotationAdvance } from "./renewal";
import { elementalCapacityAt } from "./profiles";
import {
  ELEMENT_IDS,
  aggregateTurnover,
  emptyElementRecord,
  interpolateTurnover,
  type ElementId,
  type TurnoverReading,
} from "./math";
import { closeStoreTurn, openStoreTurn } from "./storage";

import { terrainHeight } from "../scene3d/terrain";
import {
  measureExchange,
  matchedPort,
  type ExchangePort,
  type ExchangePool,
  type ExchangeFocus,
  type ExchangePosition,
} from "./exchange";
import { createReturnStore, type MaterialReturn } from "./return-store";
import { buildReturnSites } from "./return-sites";

const CLEARING = {
  x: -2,
  z: -2,
  radiusX: 31,
  radiusZ: 18,
  cellSize: 2,
} as const;
const POND_STORE = {
  maxStock: 1,
  intake: 1.15,
  releaseShare: 0.25,
} as const;

interface GridCell {
  x: number;
  z: number;
}

/**
 * The score is an area integral. Sampling only at a cell's centre can make a
 * small plant disappear until its footprint happens to reach that point, so
 * each cell uses a small symmetric quadrature instead.
 */
const CELL_SAMPLE_OFFSETS = [
  [-0.25, -0.25],
  [-0.25, 0.25],
  [0.25, -0.25],
  [0.25, 0.25],
] as const;

const GRID: GridCell[] = (() => {
  const cells: GridCell[] = [];
  for (
    let x = CLEARING.x - CLEARING.radiusX + CLEARING.cellSize / 2;
    x < CLEARING.x + CLEARING.radiusX;
    x += CLEARING.cellSize
  ) {
    for (
      let z = CLEARING.z - CLEARING.radiusZ + CLEARING.cellSize / 2;
      z < CLEARING.z + CLEARING.radiusZ;
      z += CLEARING.cellSize
    ) {
      const dx = (x - CLEARING.x) / CLEARING.radiusX;
      const dz = (z - CLEARING.z) / CLEARING.radiusZ;
      if (dx * dx + dz * dz <= 1) cells.push({ x, z });
    }
  }
  return cells;
})();

const cellWeight = 1 / GRID.length;

const capacityKernelInCell = (
  sampleDistancesSquared: readonly number[],
  radius: number,
): number => {
  let capacity = 0;
  const radiusSquared = radius * radius;
  for (const distanceSquared of sampleDistancesSquared) {
    if (distanceSquared >= radiusSquared) continue;
    capacity += 1 - distanceSquared / radiusSquared;
  }
  return capacity / CELL_SAMPLE_OFFSETS.length;
};

export type PlacementIntegrationReading = Snapshot<{
  key: string;
  species: SceneSpecies;
  rotations: number;
  harnessing: Record<ElementId, number>;
  elements: Record<
    ElementId,
    { capacity: number; matched: number; fill: number }
  >;
  reproduction?: {
    bloom: number;
    pollinationFill: number;
    fruitSet: number;
  };
}>;

interface AccumulationBuffer {
  elements: Record<ElementId, number>;
  total: number;
}

interface FlowerMemory {
  cycle: number;
  fill: number;
  returned: boolean;
}

export type CoveIntegrationState = Snapshot<{
  exchanges: readonly ExchangePool[];
  returns: readonly MaterialReturn[];
  material: { earned: number; released: number; held: number };
  round: number;
  elements: Record<ElementId, TurnoverReading>;
  total: TurnoverReading;
  accumulation: AccumulationBuffer;
  flowers: Record<string, FlowerMemory>;
  placements: Record<string, PlacementIntegrationReading>;
  pond: {
    storedWater: number;
    releasedWater: number;
  };
}>;

export interface CoveSession {
  readonly current: CoveIntegrationState;
  readonly focus: ExchangeFocus | null;
  subscribe: (listener: () => void) => () => void;
  setFocus: (focus: ExchangeFocus | null) => void;
  /** Presentation state survives inline/expanded handoff; it creates no exchange. */
  progress: number;
  playing: boolean;
  advance: () => void;
  sample: (fraction?: number) => CoveIntegrationState;
  accumulationAt: (
    fraction?: number,
    target?: AccumulationBuffer,
  ) => AccumulationBuffer;
  rotationsAt: (
    fraction?: number,
    target?: Record<string, number>,
  ) => Record<string, number>;
}

/** Shared lazy ownership lets both reader surfaces mount in the same commit. */
export interface CoveSessionRef {
  /** Present only for a writing side panel that carries an inspection between views. */
  inspection?: { hotspotId: string | null; ingredientId?: string };

  current: CoveSession | null;
}

export interface SampleCoveOptions {
  /** Scales the four ambient reference flows together; zero is a dry harness test. */
  environmentScale?: number;
  includePond?: boolean;
  placements?: readonly ScenePlacement[];
}

function interpolateState(
  before: CoveIntegrationState,
  after: CoveIntegrationState,
  fraction: number,
  placementsInPlay: readonly ScenePlacement[],
  flowerSlots: readonly FlowerSlot[],
): CoveIntegrationState {
  if (before === after) return before;
  const t = Math.max(0, Math.min(1, fraction));
  if (t === 0) return before;
  if (t === 1) return after;
  const elements = emptyElementRecord((element) =>
    interpolateTurnover(before.elements[element], after.elements[element], t),
  );
  const placements = Object.fromEntries(
    placementsInPlay.map((placement) => {
      const key = placementKey(placement);
      const a = before.placements[key];
      const b = after.placements[key];
      return [
        key,
        {
          key,
          species: placement.species,
          rotations: a.rotations + (b.rotations - a.rotations) * t,
          harnessing: emptyElementRecord(
            (element) =>
              a.harnessing[element] +
              (b.harnessing[element] - a.harnessing[element]) * t,
          ),
          elements: emptyElementRecord((element) => {
            const capacity =
              a.elements[element].capacity +
              (b.elements[element].capacity - a.elements[element].capacity) * t;
            const matched =
              a.elements[element].matched +
              (b.elements[element].matched - a.elements[element].matched) * t;
            return {
              capacity,
              matched,
              fill: capacity > 0 ? matched / capacity : 0,
            };
          }),
          reproduction:
            a.reproduction && b.reproduction
              ? {
                  bloom:
                    a.reproduction.bloom +
                    (b.reproduction.bloom - a.reproduction.bloom) * t,
                  pollinationFill:
                    a.reproduction.pollinationFill +
                    (b.reproduction.pollinationFill -
                      a.reproduction.pollinationFill) *
                      t,
                  fruitSet:
                    a.reproduction.fruitSet +
                    (b.reproduction.fruitSet - a.reproduction.fruitSet) * t,
                }
              : undefined,
        },
      ];
    }),
  );

  return {
    round: after.round,
    exchanges: after.exchanges,
    returns: after.returns,
    material: after.material,
    elements,
    total: aggregateTurnover(ELEMENT_IDS.map((element) => elements[element])),
    accumulation: {
      elements: emptyElementRecord(
        (element) =>
          before.accumulation.elements[element] +
          (after.accumulation.elements[element] -
            before.accumulation.elements[element]) *
            t,
      ),
      total:
        before.accumulation.total +
        (after.accumulation.total - before.accumulation.total) * t,
    },
    flowers: Object.fromEntries(
      flowerSlots.map((slot) => {
        const cycle = Math.floor(
          placements[slot.placementKey].rotations + slot.phaseOffset,
        );
        const next = after.flowers[slot.id];
        return [slot.id, next.cycle === cycle ? next : before.flowers[slot.id]];
      }),
    ),
    placements,
    pond: {
      storedWater:
        before.pond.storedWater +
        (after.pond.storedWater - before.pond.storedWater) * t,
      releasedWater:
        before.pond.releasedWater +
        (after.pond.releasedWater - before.pond.releasedWater) * t,
    },
  };
}

export function createCoveSession(
  options: SampleCoveOptions = {},
): CoveSession {
  const environmentScale = Math.max(0, options.environmentScale ?? 1);
  const includePond = options.includePond ?? true;
  const placementsInPlay = options.placements ?? SCENE_PLACEMENTS;
  const keys = placementsInPlay.map(placementKey);
  const placementIndexByKey = new Map(keys.map((key, index) => [key, index]));
  const capabilities = placementsInPlay.map((p) =>
    getSceneCapability(p.species),
  );
  const flowerSlots = buildFlowerSlots(placementsInPlay);
  const returns = createReturnStore(
    buildReturnSites(placementsInPlay, flowerSlots),
  );
  const rotations = Object.fromEntries(keys.map((key) => [key, 0]));
  const sampleDistancesSquared = placementsInPlay.map((placement) =>
    GRID.map((cell) =>
      CELL_SAMPLE_OFFSETS.map(
        ([dx, dz]) =>
          (cell.x + dx * CLEARING.cellSize - placement.position[0]) ** 2 +
          (cell.z + dz * CLEARING.cellSize - placement.position[2]) ** 2,
      ),
    ),
  );
  // Geometry and receiving footprints are independent of exchange progress.
  const footprints = placementsInPlay.map((placement, index) => {
    const capacity = elementalCapacityAt(placement);
    const kernel = sampleDistancesSquared[index].map((distances) =>
      capacityKernelInCell(distances, capacity.radius),
    );
    return {
      capacity,
      kernel,
      weight: kernel.reduce((sum, weight) => sum + weight, 0) * cellWeight,
    };
  });
  const positions = placementsInPlay.map((placement) =>
    emptyElementRecord((element) => receivingPosition(placement, element)),
  );
  const ambientPorts = emptyElementRecord((element) =>
    GRID.map((cell, cellIndex): ExchangePort => ({
      id: `ambient:${cellIndex}`,
      owner: null,
      mechanism: "exchange",
      position: [
        cell.x,
        element === "earth" ? terrainHeight(cell.x, cell.z) + 0.03 : 7,
        cell.z,
      ],
      amount: environmentScale,
    })),
  );
  const participantPorts = emptyElementRecord((element) =>
    GRID.map((_cell, cellIndex) =>
      placementsInPlay.flatMap((_placement, index): ExchangePort[] => {
        const amount =
          footprints[index].kernel[cellIndex] *
          footprints[index].capacity.density[element];
        return amount > 0
          ? [
              {
                id: keys[index],
                owner: keys[index],
                mechanism: "exchange",
                position: positions[index][element],
                amount,
              },
            ]
          : [];
      }),
    ),
  );
  const flowerCellKernels = flowerSlots.map((slot) =>
    GRID.flatMap((cell, cellIndex) => {
      const weight = capacityKernelInCell(
        CELL_SAMPLE_OFFSETS.map(
          ([dx, dz]) =>
            (cell.x + dx * CLEARING.cellSize - slot.position[0]) ** 2 +
            (cell.z + dz * CLEARING.cellSize - slot.position[2]) ** 2,
        ),
        1.8,
      );
      return weight > 0 ? [{ cellIndex, weight }] : [];
    }),
  );
  const emptySources = () =>
    emptyElementRecord(() => GRID.map((): ExchangePort[] => []));
  let returnedSources = emptySources();
  let pondStocks = Array<number>(GRID.length).fill(0);
  const flowerMemory: Record<string, FlowerMemory> = {};
  let pendingSources = returnedSources;
  let pendingStocks = pondStocks;
  let releases: MaterialReturn[] = [];
  let current: CoveIntegrationState;
  let previous: CoveIntegrationState;
  let round = 0;
  const accumulated = emptyElementRecord(() => 0);

  const exchange = (): CoveIntegrationState => {
    const pools: ExchangePool[] = [];
    const pondTurns = GRID.map((cell, cellIndex) =>
      includePond && isWater(cell.x, cell.z)
        ? openStoreTurn(pondStocks[cellIndex], POND_STORE)
        : null,
    );
    const matched = keys.map(() => emptyElementRecord(() => 0));
    const capacity = keys.map(() => emptyElementRecord(() => 0));
    const nextSources = emptySources();
    const nextPondStocks = pondStocks.slice();
    const flowerReceivers = GRID.map((): ExchangePort[] => []);
    const bloom = keys.map(() => 0);
    const flowerCount = keys.map(() => 0);
    const pollinationCapacity = keys.map(() => 0);
    const pollinationMatched = keys.map(() => 0);

    flowerSlots.forEach((slot, slotIndex) => {
      const index = placementIndexByKey.get(slot.placementKey)!;
      const progress = rotations[slot.placementKey];
      const cycle = Math.floor(progress + slot.phaseOffset);
      if (flowerMemory[slot.id]?.cycle !== cycle)
        flowerMemory[slot.id] = { cycle, fill: 0, returned: false };
      const state = flowerStateAt(slot, progress, flowerMemory[slot.id].fill);
      bloom[index] += state.flower;
      flowerCount[index]++;
      for (const { cellIndex, weight } of flowerCellKernels[slotIndex]) {
        const amount = weight * state.receptive * 0.16;
        if (amount > 0)
          flowerReceivers[cellIndex].push({
            id: slot.id,
            owner: slot.placementKey,
            mechanism: "pollination",
            position: [
              slot.position[0],
              terrainHeight(slot.position[0], slot.position[2]) +
                slot.position[1],
              slot.position[2],
            ],
            amount,
          });
      }
    });
    const pollinatorSources = GRID.map((): ExchangePort[] => []);
    placementsInPlay.forEach((_placement, index) => {
      const pollinator = capabilities[index].pollinator;
      if (!pollinator) return;
      const preceding = current?.placements[keys[index]];
      const activity = preceding
        ? Math.min(...ELEMENT_IDS.map((e) => preceding.harnessing[e]))
        : Math.min(1, environmentScale);
      sampleDistancesSquared[index].forEach((distances, cellIndex) => {
        if (!flowerReceivers[cellIndex].length) return;
        const amount =
          capacityKernelInCell(distances, pollinator.foragingRadius) *
          pollinator.visitationRate *
          activity;
        if (amount > 0)
          pollinatorSources[cellIndex].push({
            id: keys[index],
            owner: keys[index],
            mechanism: "pollination",
            position: positions[index].air,
            amount,
          });
      });
    });
    const pollinationPools = GRID.map((_cell, cellIndex) => {
      const pool = measureExchange(
        "air",
        pollinatorSources[cellIndex],
        flowerReceivers[cellIndex],
        cellWeight,
      );
      pools.push(pool);
      for (const port of pool.receivers) {
        const index = placementIndexByKey.get(port.owner!)!;
        const received = matchedPort(pool, port, "capacity");
        pollinationCapacity[index] += port.amount * cellWeight;
        pollinationMatched[index] += received;
        capacity[index].air += port.amount * cellWeight;
        matched[index].air += received;
      }
      return pool;
    });
    flowerSlots.forEach((slot, slotIndex) => {
      const memory = flowerMemory[slot.id];
      const state = flowerStateAt(
        slot,
        rotations[slot.placementKey],
        memory.fill,
      );
      let offered = 0,
        received = 0;
      for (const { cellIndex, weight } of flowerCellKernels[slotIndex]) {
        const own = weight * state.receptive * 0.16;
        const reading = pollinationPools[cellIndex].reading;
        offered += own;
        received +=
          own * (reading.capacity > 0 ? reading.matched / reading.capacity : 0);
      }
      if (offered > 0) memory.fill = Math.max(memory.fill, received / offered);
      if (state.fruit > 0 && !memory.returned) {
        const earthReturn =
          getSceneCapability(slot.species).flowering?.pollinatedEarthReturn ??
          0;
        returns.credit(
          `${slot.id}:fruit`,
          flowerCellKernels[slotIndex].reduce(
            (sum, cell) => sum + cell.weight,
            0,
          ) *
            cellWeight *
            memory.fill *
            earthReturn,
        );
        memory.returned = true;
      }
    });

    for (const element of ELEMENT_IDS) {
      GRID.forEach((cell, cellIndex) => {
        const pondTurn = element === "water" ? pondTurns[cellIndex] : null;
        const pondPosition: ExchangePosition = [
          cell.x,
          COVE.waterLevel + 0.03,
          cell.z,
        ];
        const sources: ExchangePort[] = [
          ambientPorts[element][cellIndex],
          ...returnedSources[element][cellIndex],
        ];
        const receivers = [...participantPorts[element][cellIndex]];
        if (pondTurn) {
          sources.push({
            id: `pond:${cellIndex}`,
            owner: "pond:0",
            mechanism: "storage",
            position: pondPosition,
            amount: pondTurn.released,
          });
          receivers.push({
            id: `pond:${cellIndex}`,
            owner: "pond:0",
            mechanism: "storage",
            position: pondPosition,
            amount: pondTurn.receivingCapacity,
          });
        }
        const pool = measureExchange(element, sources, receivers, cellWeight);
        pools.push(pool);
        for (const port of pool.receivers) {
          const received = matchedPort(pool, port, "capacity");
          if (port.mechanism === "storage") {
            nextPondStocks[cellIndex] = closeStoreTurn(
              pondTurn!,
              received / cellWeight,
              POND_STORE,
            );
            continue;
          }
          const index = placementIndexByKey.get(port.owner!)!;
          capacity[index][element] += port.amount * cellWeight;
          matched[index][element] += received;
          const capability = capabilities[index];
          if (received <= 0) continue;
          if (capability.sameElementReturn[element].mechanism === "exchange")
            nextSources[element][cellIndex].push({
              ...port,
              position:
                element === "water" &&
                capability.renderKind !== "mammal" &&
                capability.renderKind !== "flock"
                  ? positions[index].air
                  : port.position,
              amount:
                (received / cellWeight) *
                capability.sameElementReturn[element].share,
            });
          if (capability.fixesNitrogen && element === "air")
            nextSources.earth[cellIndex].push({
              ...port,
              id: `${port.id}:nitrogen`,
              mechanism: "nitrogen",
              position: positions[index].earth,
              amount: (received / cellWeight) * 0.35,
            });
        }
      });
    }
    const elements = emptyElementRecord((element) =>
      aggregateTurnover(
        pools
          .filter((pool) => pool.element === element)
          .map((pool) => pool.reading),
      ),
    );
    const placements = Object.fromEntries(
      placementsInPlay.map((placement, index) => {
        const key = keys[index];
        return [
          key,
          {
            key,
            species: placement.species,
            rotations: rotations[key],
            harnessing: emptyElementRecord((e) =>
              capacity[index][e] > 0
                ? matched[index][e] / capacity[index][e]
                : 0,
            ),
            elements: emptyElementRecord((e) => ({
              capacity: capacity[index][e],
              matched: matched[index][e],
              fill:
                capacity[index][e] > 0
                  ? matched[index][e] / capacity[index][e]
                  : 0,
            })),
            reproduction: capabilities[index].flowering
              ? {
                  bloom:
                    flowerCount[index] > 0
                      ? bloom[index] / flowerCount[index]
                      : 0,
                  pollinationFill:
                    pollinationCapacity[index] > 0
                      ? pollinationMatched[index] / pollinationCapacity[index]
                      : 0,
                  fruitSet: flowerSlots
                    .filter((slot) => slot.placementKey === key)
                    .reduce(
                      (sum, slot) =>
                        sum +
                        flowerStateAt(
                          slot,
                          rotations[key],
                          flowerMemory[slot.id].fill,
                        ).fruit,
                      0,
                    ),
                }
              : undefined,
          },
        ];
      }),
    );
    pendingSources = nextSources;
    pendingStocks = nextPondStocks;
    return {
      round,
      elements,
      total: aggregateTurnover(ELEMENT_IDS.map((e) => elements[e])),
      accumulation: {
        elements: { ...accumulated },
        total: ELEMENT_IDS.reduce((sum, e) => sum + accumulated[e], 0),
      },
      flowers: Object.fromEntries(
        Object.entries(flowerMemory).map(([id, value]) => [id, { ...value }]),
      ),
      placements,
      exchanges: pools,
      returns: releases,
      material: returns.balance(),
      pond: {
        storedWater: pondStocks.reduce(
          (sum, stock) => sum + stock * cellWeight,
          0,
        ),
        releasedWater: pondTurns.reduce(
          (sum, turn) => sum + (turn?.released ?? 0) * cellWeight,
          0,
        ),
      },
    };
  };

  current = exchange();
  previous = current;
  let focus: ExchangeFocus | null = null;
  const listeners = new Set<() => void>();
  const session: CoveSession = {
    get current() {
      return current;
    },
    get focus() {
      return focus;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setFocus(next) {
      if (
        focus?.owner === next?.owner &&
        focus?.element === next?.element &&
        focus?.role === next?.role &&
        focus?.mechanism === next?.mechanism
      )
        return;
      focus = next;
      listeners.forEach((listener) => listener());
    },
    progress: 0,
    playing: true,
    advance() {
      previous = current;
      const before = { ...rotations };
      placementsInPlay.forEach((_placement, index) => {
        const key = keys[index],
          reading = current.placements[key];
        for (const element of ELEMENT_IDS) {
          const received = reading.elements[element].matched;
          if (
            received > 0 &&
            capabilities[index].sameElementReturn[element].mechanism ===
              "material"
          )
            returns.earn(
              key,
              element,
              received * capabilities[index].sameElementReturn[element].share,
            );
        }
        rotations[key] += rotationAdvance(
          ELEMENT_IDS.filter((e) => reading.elements[e].capacity > 0).map(
            (e) => reading.harnessing[e],
          ),
          capabilities[index].rhythm,
        );
      });
      for (const element of ELEMENT_IDS)
        accumulated[element] += current.elements[element].matched;
      returnedSources = pendingSources;
      // A visible release is offered on the next exchange, through its owner's
      // established footprint. Attribution redistributes it without creating flow.
      for (const release of current.returns) {
        const index = placementIndexByKey.get(release.site.owner)!;
        const footprint = footprints[index];
        if (footprint.weight <= 0) continue;
        footprint.kernel.forEach((weight, cellIndex) => {
          if (weight <= 0) return;
          returnedSources[release.site.element][cellIndex].push({
            id: release.id,
            owner: release.site.owner,
            mechanism: release.site.mechanism,
            position: release.site.position,
            amount: (release.amount * weight) / footprint.weight,
          });
        });
      }
      releases = returns.advance(before, rotations, round + 1);
      pondStocks = pendingStocks;
      round++;
      current = exchange();
    },
    sample(fraction = session.progress) {
      return interpolateState(
        previous,
        current,
        fraction,
        placementsInPlay,
        flowerSlots,
      );
    },
    accumulationAt(
      fraction = session.progress,
      target = { total: 0, elements: emptyElementRecord(() => 0) },
    ) {
      const t = Math.max(0, Math.min(1, fraction)),
        a = previous.accumulation,
        b = current.accumulation;
      target.total = a.total + (b.total - a.total) * t;
      for (const element of ELEMENT_IDS)
        target.elements[element] =
          a.elements[element] + (b.elements[element] - a.elements[element]) * t;
      return target;
    },
    rotationsAt(fraction = session.progress, target = {}) {
      const t = Math.max(0, Math.min(1, fraction));
      for (const key of keys)
        target[key] =
          previous.placements[key].rotations +
          (current.placements[key].rotations -
            previous.placements[key].rotations) *
            t;
      return target;
    },
  };
  return session;
}

function receivingPosition(
  placement: ScenePlacement,
  element: ElementId,
): ExchangePosition {
  const [x, , z] = placement.position;
  const height =
    element === "fire" || element === "air"
      ? getSceneCapability(placement.species).markerHeight({
          seed: placement.seed,
        }) *
        (placement.scale ?? 1) *
        0.65
      : 0.03;
  return [x, terrainHeight(x, z) + height, z];
}
