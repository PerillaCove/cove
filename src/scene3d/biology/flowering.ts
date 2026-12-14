import { pearBlossomAnchors } from "../species/pear";
import { terrainHeight } from "../terrain";
import { renewalPhase } from "../../integration/renewal";
import { smoothstep } from "../species/curves";
import { GOLDEN_ANGLE, hash01 } from "../determinism";
import { placementKey, type ScenePlacement } from "../layout";

export interface FlowerSlot {
  id: string;
  placementKey: string;
  species: "cove_pear";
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

export function buildFlowerSlots(
  placements: readonly ScenePlacement[],
): FlowerSlot[] {
  const slots: FlowerSlot[] = [];

  for (const placement of placements) {
    if (placement.species !== "cove_pear") continue;
    const placementScale = placement.scale ?? 1;
    const key = placementKey(placement);

    const spurs = pearBlossomAnchors(placement.seed);
    for (const [index, spur] of spurs.entries()) {
      const angle =
        index * GOLDEN_ANGLE + hash01(placement.seed + index * 7.1) * 0.75;
      const radialHash = hash01(placement.seed + index * 11.3);
      const scale = (0.2 + 0.06 * radialHash) * placementScale;
      const x = placement.position[0] + spur[0] * placementScale;
      const z = placement.position[2] + spur[2] * placementScale;
      const height =
        spur[1] * placementScale +
        terrainHeight(placement.position[0], placement.position[2]) -
        terrainHeight(x, z);
      slots.push({
        id: `${key}:flower:${index}`,
        placementKey: key,
        species: placement.species,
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

export function flowerStageAt(phase: number, pollinationFill = 0): FlowerStage {
  const p = phase - Math.floor(phase);
  const bud = smoothstep(0, 0.12, p) * (1 - smoothstep(0.25, 0.38, p));
  const flower = smoothstep(0.14, 0.32, p) * (1 - smoothstep(0.58, 0.82, p));
  const receptive = smoothstep(0.18, 0.3, p) * (1 - smoothstep(0.54, 0.72, p));
  const fruit =
    smoothstep(0.62, 0.7, p) *
    (1 - smoothstep(0.98, 1, p)) *
    clamp01(pollinationFill);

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
