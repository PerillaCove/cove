import { speciesTraits } from "./traits";
import type { ScenePlacement, SceneSpecies } from "../scene3d/layout";
import { getSceneCapability } from "../scene3d/species/capabilities";
import type { ElementId } from "./math";

export function matureCapacityDensity(
  species: SceneSpecies,
): Record<ElementId, number> {
  return { ...speciesTraits[species].capacity };
}

export interface CapacityFootprint {
  radius: number;
  density: number;
}

export interface ElementalCapacityProfile {
  radius: number;
  density: Record<ElementId, number>;
}

/** Cell-independent capacity, computed once per participant and turn. */
export function elementalCapacityAt(
  placement: ScenePlacement,
): ElementalCapacityProfile {
  const scale = placement.scale ?? 1;
  const radius =
    getSceneCapability(placement.species).matureRadius(placement.seed) * scale;
  return { radius, density: matureCapacityDensity(placement.species) };
}

export function capacityFootprintAt(
  placement: ScenePlacement,
  element: ElementId,
): CapacityFootprint {
  const capacity = elementalCapacityAt(placement);
  return { radius: capacity.radius, density: capacity.density[element] };
}
