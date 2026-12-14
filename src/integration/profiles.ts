import { speciesTraits } from "./traits";
import type { ScenePlacement, SceneSpecies } from "../scene3d/layout";
import { getSceneCapability } from "../scene3d/species/capabilities";
import type { ElementId } from "./math";

type RelativeLevel = "low" | "medium" | "high";

const RELATIVE_LEVEL: Record<RelativeLevel, number> = {
  low: 0.45,
  medium: 0.72,
  high: 1,
};

const LIGHT_CAPACITY = {
  full_sun: 1,
  partial_sun: 0.78,
  filtered_light: 0.58,
  shade_tolerant: 0.46,
  shade_loving: 0.36,
} as const;

const HUMIDITY_CAPACITY = {
  arid_air: 0.35,
  semi_arid_air: 0.48,
  moderate_humidity: 0.62,
  humid_air: 0.82,
  saturated_air: 1,
} as const;

/** Translate ecological preferences to the common elemental reference unit. */
export function matureCapacityDensity(
  species: SceneSpecies,
): Record<ElementId, number> {
  const traits = speciesTraits[species];
  if ("capacity" in traits) return { ...traits.capacity };
  return {
    fire: Math.max(...traits.light.map((value) => LIGHT_CAPACITY[value])),
    water: RELATIVE_LEVEL[traits.water],
    air: Math.max(...traits.humidity.map((value) => HUMIDITY_CAPACITY[value])),
    earth: RELATIVE_LEVEL[traits.nutrients],
  };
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
  const matureDensity = matureCapacityDensity(placement.species);

  return {
    radius,
    density: {
      fire: matureDensity.fire,
      water: matureDensity.water,
      air: matureDensity.air,
      earth: matureDensity.earth,
    },
  };
}

export function capacityFootprintAt(
  placement: ScenePlacement,
  element: ElementId,
): CapacityFootprint {
  const capacity = elementalCapacityAt(placement);
  return { radius: capacity.radius, density: capacity.density[element] };
}
