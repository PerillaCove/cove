import { pearBlossomAnchors } from "../species/pear";
import { terrainHeight } from "../terrain";
import { renewalPhase } from "../../integration/renewal";
import { smoothstep } from "../species/curves";
import {
  getSceneCapability,
  type FlowerMorphology,
} from "../species/capabilities";
import { GOLDEN_ANGLE, hash01 } from "../determinism";
import {
  placementKey,
  type ScenePlacement,
  type SceneSpecies,
} from "../layout";

export type FloweringSpecies = Extract<
  SceneSpecies,
  "cove_pear" | "sweet_potato__purple" | "peanut"
>;

export interface FlowerSlot {
  id: string;
  placementKey: string;
  species: FloweringSpecies;
  morphology: FlowerMorphology;
  /** X/Z are world coordinates; Y is height above the sampled terrain. */
  position: [number, number, number];
  rotation: [number, number, number];
  scale: number;
  phaseOffset: number;
}

export interface FlowerStage {
  bud: number;
  flower: number;
  receptive: number;
  fruit: number;
}

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

const floweringPlacement = (
  placement: ScenePlacement,
): placement is ScenePlacement & { species: FloweringSpecies } =>
  Boolean(getSceneCapability(placement.species).flowering);

export function buildFlowerSlots(
  placements: readonly ScenePlacement[],
): FlowerSlot[] {
  const slots: FlowerSlot[] = [];

  for (const placement of placements) {
    if (!floweringPlacement(placement)) continue;
    const flowering = getSceneCapability(placement.species).flowering!;
    const placementScale = placement.scale ?? 1;
    const key = placementKey(placement);

    const spurs =
      placement.species === "cove_pear"
        ? pearBlossomAnchors(placement.seed)
        : undefined;
    for (let index = 0; index < flowering.slotCount; index += 1) {
      const angle =
        index * GOLDEN_ANGLE + hash01(placement.seed + index * 7.1) * 0.75;
      const radialHash = hash01(placement.seed + index * 11.3);
      const verticalHash = hash01(placement.seed + index * 13.7);
      let radius = 0;
      let height = 0;
      let scale = 1;

      const spur = spurs?.[index];
      if (spur) {
        scale = (0.2 + 0.06 * radialHash) * placementScale;
      } else if (placement.species === "sweet_potato__purple") {
        radius = (0.28 + radialHash * 1.02) * placementScale;
        height = (0.24 + verticalHash * 0.12) * placementScale;
        scale = 0.17 * Math.sqrt(placementScale);
      } else {
        radius = (0.25 + radialHash * 1.45) * placementScale;
        height = (0.22 + verticalHash * 0.12) * placementScale;
        scale = 0.11 * placementScale;
      }

      const x =
        placement.position[0] +
        (spur ? spur[0] * placementScale : Math.cos(angle) * radius);
      const z =
        placement.position[2] +
        (spur ? spur[2] * placementScale : Math.sin(angle) * radius);
      if (spur)
        height =
          spur[1] * placementScale +
          terrainHeight(placement.position[0], placement.position[2]) -
          terrainHeight(x, z);
      slots.push({
        id: `${key}:flower:${index}`,
        placementKey: key,
        species: placement.species,
        morphology: flowering.morphology,
        position: [x, height, z],
        rotation: [
          (hash01(placement.seed + index * 17.1) - 0.5) * 0.4,
          angle,
          (hash01(placement.seed + index * 19.7) - 0.5) * 0.45,
        ],
        scale,
        phaseOffset: hash01(placement.seed * 0.37 + index * 23.9),
      });
    }
  }

  return slots;
}

export function flowerStageAt(
  species: FloweringSpecies,
  phase: number,
  pollinationFill = 0,
): FlowerStage {
  const p = phase - Math.floor(phase);
  const bud = smoothstep(0, 0.12, p) * (1 - smoothstep(0.25, 0.38, p));
  const flower = smoothstep(0.14, 0.32, p) * (1 - smoothstep(0.58, 0.82, p));
  const receptive = smoothstep(0.18, 0.3, p) * (1 - smoothstep(0.54, 0.72, p));
  const fruit =
    species === "cove_pear"
      ? smoothstep(0.62, 0.7, p) *
        (1 - smoothstep(0.98, 1, p)) *
        clamp01(pollinationFill)
      : 0;

  return {
    bud,
    flower,
    receptive,
    fruit,
  };
}

export function flowerStateAt(
  slot: FlowerSlot,
  rotations: number,
  pollinationFill = 0,
): FlowerStage {
  return flowerStageAt(
    slot.species,
    renewalPhase(rotations, slot.phaseOffset),
    pollinationFill,
  );
}

export const receptiveFlowerCapacityAt = (
  slot: FlowerSlot,
  rotations: number,
): number => flowerStateAt(slot, rotations).receptive;

export function pollinationForCycle(
  slot: FlowerSlot,
  rotations: number,
  memory?: { cycle: number; fill: number },
): number {
  return memory?.cycle === Math.floor(rotations + slot.phaseOffset)
    ? memory.fill
    : 0;
}
