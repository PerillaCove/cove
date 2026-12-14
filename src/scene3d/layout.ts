/**
 * Handcrafted layout for the sample-tropical from-scratch 3D cove scene.
 *
 * The grove frames the left shore; bananas and flowering guilds occupy the
 * sunnier right bank. Low planting and grazing ground wrap the inner beach,
 * keeping a clear view through the headlands to the sea.
 *
 * Pure data + pure anchor resolution — no three.js imports so the matching
 * logic stays trivially testable.
 */

import {
  SCENE_SPECIES,
  hasSceneRenderKind,
  getSceneCapability,
  type SceneSpecies,
  type SceneSpeciesFor,
} from "./species/capabilities";
import type { CowTint } from "./species/cowRig";
import { COVE } from "./coast";

export { SCENE_SPECIES, type SceneSpecies };

export type GuildPlantSpecies = SceneSpeciesFor<"guild_plant">;
export const GUILD_PLANT_SPECIES = SCENE_SPECIES.filter((species) =>
  hasSceneRenderKind(species, "guild_plant"),
);

export type BirdSpecies = SceneSpeciesFor<"flock">;
export const BIRD_SPECIES = SCENE_SPECIES.filter((species) =>
  hasSceneRenderKind(species, "flock"),
);

export const isGuildPlantSpecies = (
  species: SceneSpecies,
): species is GuildPlantSpecies => hasSceneRenderKind(species, "guild_plant");

export const isBirdSpecies = (species: SceneSpecies): species is BirdSpecies =>
  hasSceneRenderKind(species, "flock");

export interface ScenePlacement {
  /** Hotspot id this placement anchors; unique per tour, so one placement each. */
  hotspotId: string | null;
  /** What renders here and participates in turnover. */
  species: SceneSpecies;
  /** Deterministic variation: unique across placed and decorative elements. */
  seed: number;
  /** Ground position of the element (y = 0 plane). */
  position: [number, number, number];
  /** Offset from position to the hotspot dot anchor (e.g. mid-canopy). */
  markerOffset: [number, number, number];
  /** Camera distance when the tour focuses this anchor. */
  focusDistance?: number;
  /** Hand-authored size variation shared by rendering and integration. */
  scale?: number;
  /** Stable motion phase for unmarked planting. */
  swayPhase?: number;
  /** A cow that rests rather than grazes. */
  resting?: boolean;
  coat?: CowTint;
  /** Marked canopy that shelters this planting. */
  shelteredBy?: string;
}

/**
 * Every living participant inside the designed clearing. A hotspot is only
 * an interaction affordance; it does not decide whether a participant is
 * part of the system. The backdrop forest and ground dressing live elsewhere
 * and therefore cannot silently enter the score.
 */
export const CORE_SCENE_PLACEMENTS: ScenePlacement[] = [
  {
    hotspotId: "durian",
    species: "durian",
    seed: 11,
    position: [-8.5, 0, -9.6],
    markerOffset: [0, 9.4, 0],
    focusDistance: 24,
  },
  {
    hotspotId: "cacao",
    species: "cacao",
    seed: 23,
    position: [-9, 0, -5.3],
    shelteredBy: "durian",
    markerOffset: [0, 3.1, 0],
    focusDistance: 11,
  },
  {
    hotspotId: "jackfruit",
    species: "jackfruit",
    seed: 37,
    position: [-14.6, 0, -13.5],
    markerOffset: [0, 7.2, 0],
    focusDistance: 22,
  },
  {
    hotspotId: "banana",
    species: "banana",
    seed: 41,
    position: [22, 0, 1],
    markerOffset: [0, 3.8, 0],
    focusDistance: 12,
  },
  {
    hotspotId: "cow",
    species: "cow",
    coat: "spotted",
    seed: 61,
    position: [3, 0, 13],
    // Low enough that the dot sits on the cow's back, not above it.
    markerOffset: [0, 1.3, 0],
    focusDistance: 6.5,
  },
  {
    hotspotId: null,
    species: "cow",
    coat: "white",
    seed: 67,
    position: [17, 0, 12],
    markerOffset: [0, 1.3, 0],
    focusDistance: 11,
  },
  {
    hotspotId: null,
    species: "durian",
    seed: 71,
    position: [-21, 0, -10],
    markerOffset: [0, 0, 0],
    scale: 1.15,
    swayPhase: 2.4,
  },
  {
    hotspotId: null,
    species: "jackfruit",
    seed: 73,
    position: [-16, 0, -18],
    markerOffset: [0, 0, 0],
    scale: 1.05,
    swayPhase: 4.8,
  },
  {
    hotspotId: null,
    species: "durian",
    seed: 79,
    position: [-17, 0, 3],
    markerOffset: [0, 0, 0],
    scale: 0.9,
    swayPhase: 7.1,
  },
  {
    hotspotId: null,
    species: "jackfruit",
    seed: 83,
    position: [-25, 0, -2],
    markerOffset: [0, 0, 0],
    scale: 0.95,
    swayPhase: 9.7,
  },
  {
    hotspotId: null,
    species: "durian",
    seed: 89,
    position: [-16, 0, -7],
    markerOffset: [0, 0, 0],
    scale: 1.1,
    swayPhase: 12.3,
  },
  {
    hotspotId: null,
    species: "banana",
    seed: 97,
    position: [-6, 0, 2],
    markerOffset: [0, 0, 0],
    scale: 0.85,
    swayPhase: 6.2,
  },
  {
    hotspotId: null,
    species: "cow",
    coat: "black",
    seed: 101,
    position: [-7, 0, 7],
    markerOffset: [0, 0, 0],
    scale: 1,
    swayPhase: 5.3,
  },
];

/** Shoreline canopy and understory infill, kept off the open-water sightline. */
export const FOREST_INFILL_PLACEMENTS: ScenePlacement[] = [
  {
    hotspotId: null,
    species: "cacao",
    seed: 109,
    position: [-10.5, 0, 5],
    markerOffset: [0, 0, 0],
    scale: 0.95,
    swayPhase: 10.9,
  },
  {
    hotspotId: null,
    species: "jackfruit",
    seed: 113,
    position: [24, 0, -13],
    markerOffset: [0, 0, 0],
    scale: 0.9,
    swayPhase: 13.4,
  },
  {
    hotspotId: null,
    species: "durian",
    seed: 117,
    position: [26, 0, -5],
    markerOffset: [0, 0, 0],
    scale: 0.85,
    swayPhase: 15.2,
  },
];

export const PLANT_GUILD_PLACEMENTS: ScenePlacement[] = [
  {
    hotspotId: "cove_pear",
    species: "cove_pear",
    seed: 127,
    position: [17, 0, 7],
    markerOffset: [0, 3.9, 0],
    focusDistance: 9,
    scale: 0.85,
  },
  {
    hotspotId: null,
    species: "cove_pear",
    seed: 131,
    position: [22, 0, 6],
    markerOffset: [0, 0, 0],
    scale: 0.95,
  },
  {
    hotspotId: null,
    species: "cove_pear",
    seed: 137,
    position: [26, 0, 2],
    markerOffset: [0, 0, 0],
    scale: 0.8,
  },
];

/** Managed animals whose movement spreads their receiving footprint. */
export const ANIMAL_GUILD_PLACEMENTS: ScenePlacement[] = [
  {
    hotspotId: "chicken",
    species: "chicken",
    seed: 167,
    position: [-10, 0, 5.5],
    markerOffset: [0, 0.65, 0],
    focusDistance: 3.8,
  },
  {
    hotspotId: null,
    species: "chicken",
    seed: 173,
    position: [-3, 0, 10],
    markerOffset: [0, 0, 0],
    scale: 0.9,
  },
  {
    hotspotId: null,
    species: "chicken",
    seed: 179,
    position: [15, 0, 7],
    markerOffset: [0, 0, 0],
    scale: 1.05,
  },
  {
    hotspotId: null,
    species: "chicken",
    seed: 181,
    position: [25, 0, -4],
    markerOffset: [0, 0, 0],
    scale: 0.95,
  },
  {
    hotspotId: null,
    species: "chicken",
    seed: 251,
    position: [-5, 0, 4],
    markerOffset: [0, 0, 0],
    scale: 0.92,
  },
  {
    hotspotId: null,
    species: "chicken",
    seed: 257,
    position: [4, 0, 12],
    markerOffset: [0, 0, 0],
    scale: 1.02,
  },
  {
    hotspotId: null,
    species: "chicken",
    seed: 263,
    position: [20, 0, 6],
    markerOffset: [0, 0, 0],
    scale: 0.88,
  },
  {
    hotspotId: "muscovy_duck",
    species: "muscovy_duck",
    seed: 191,
    position: [7, 0, 2],
    markerOffset: [0, 0.7, 0],
    focusDistance: 3.1,
  },
  {
    hotspotId: null,
    species: "muscovy_duck",
    seed: 193,
    position: [10.5, 0, 1],
    markerOffset: [0, 0, 0],
    scale: 0.95,
  },
  {
    hotspotId: "stingless_bee",
    species: "stingless_bee",
    seed: 197,
    position: [23, 0, -3],
    markerOffset: [0, 1.8, 0],
    focusDistance: 5,
  },
];

export const SCENE_PLACEMENTS: ScenePlacement[] = [
  ...CORE_SCENE_PLACEMENTS,
  ...FOREST_INFILL_PLACEMENTS,
  ...PLANT_GUILD_PLACEMENTS,
  ...ANIMAL_GUILD_PLACEMENTS,
];

/** Stable identity shared by rendering, growth, and integration. */
export const placementKey = (placement: ScenePlacement): string =>
  placement.hotspotId
    ? anchorKey(placement.hotspotId, 0)
    : `${placement.species}:${placement.seed}`;

const SYSTEM_HOTSPOT_ANCHORS: Record<
  string,
  { position: [number, number, number]; focusDistance?: number }
> = {
  pond: {
    position: [COVE.x, COVE.waterLevel + 0.45, -3],
    focusDistance: 22,
  },
};

export const SCENE_CAMERA = {
  // A raised inner shore reveals both the sheltered basin and its entrance.
  position: [6, 12, 28] as [number, number, number],
  target: [8, 1, -12] as [number, number, number],
  fov: 50,
  minDistance: 3,
  maxDistance: 45,
  minPolarAngle: Math.PI / 6,
  maxPolarAngle: Math.PI * 0.48,
  defaultFocusDistance: 14,
  // The participant index frames a role in its clearing; the drawer, not a
  // close camera move, carries the detail.
  contextFocusDistance: 20,
};

export interface HotspotAnchor {
  crownRadius?: number;
  shelter?: ScenePlacement;
  hotspotId: string;
  /** Index among hotspots sharing the same id, in declaration order. */
  occurrenceIndex: number;
  /** World-space marker anchor = placement position + marker offset. */
  position: [number, number, number];
  focusDistance?: number;
}

/** Stable key shared by markers and dynamic (cow) anchor lookups. */
export const anchorKey = (hotspotId: string, occurrenceIndex: number): string =>
  `${hotspotId}:${occurrenceIndex}`;

/**
 * Maps hotspots to scene anchors by id. Tour ids are unique, so the
 * occurrence index is 0 in practice; repeated ids still match placements in
 * declaration order. The result is aligned index-for-index with the input
 * hotspot list; entries without a matching placement are null.
 */
export function resolveHotspotAnchors(
  hotspots: readonly { id: string }[],
  placements: readonly ScenePlacement[] = SCENE_PLACEMENTS,
): (HotspotAnchor | null)[] {
  const seenCounts = new Map<string, number>();

  return hotspots.map((hotspot) => {
    const occurrenceIndex = seenCounts.get(hotspot.id) ?? 0;
    seenCounts.set(hotspot.id, occurrenceIndex + 1);

    const systemAnchor = SYSTEM_HOTSPOT_ANCHORS[hotspot.id];
    if (systemAnchor && occurrenceIndex === 0) {
      return {
        hotspotId: hotspot.id,
        occurrenceIndex,
        ...systemAnchor,
      };
    }

    let matchedOccurrence = -1;
    for (const placement of placements) {
      if (placement.hotspotId !== hotspot.id) continue;
      matchedOccurrence += 1;
      if (matchedOccurrence !== occurrenceIndex) continue;

      return {
        hotspotId: hotspot.id,
        occurrenceIndex,
        position: [
          placement.position[0] + placement.markerOffset[0],
          placement.position[1] + placement.markerOffset[1],
          placement.position[2] + placement.markerOffset[2],
        ],
        shelter: placement.shelteredBy
          ? placements.find((p) => p.hotspotId === placement.shelteredBy)
          : undefined,
        crownRadius: hasSceneRenderKind(placement.species, "tree")
          ? getSceneCapability(placement.species).matureRadius(placement.seed) *
            (placement.scale ?? 1)
          : undefined,
        focusDistance: placement.focusDistance,
      };
    }

    return null;
  });
}
