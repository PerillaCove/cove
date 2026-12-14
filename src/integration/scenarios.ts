import {
  ANIMAL_GUILD_PLACEMENTS,
  CORE_SCENE_PLACEMENTS,
  FOREST_INFILL_PLACEMENTS,
  PLANT_GUILD_PLACEMENTS,
} from "../scene3d/layout";
import { createCoveSession } from "./simulation";

const scenarioPlacements = {
  baseline: CORE_SCENE_PLACEMENTS,
  infill: [...CORE_SCENE_PLACEMENTS, ...FOREST_INFILL_PLACEMENTS],
  plants: [
    ...CORE_SCENE_PLACEMENTS,
    ...FOREST_INFILL_PLACEMENTS,
    ...PLANT_GUILD_PLACEMENTS,
  ],
  animals: [
    ...CORE_SCENE_PLACEMENTS,
    ...FOREST_INFILL_PLACEMENTS,
    ...ANIMAL_GUILD_PLACEMENTS,
  ],
  mixed: [
    ...CORE_SCENE_PLACEMENTS,
    ...FOREST_INFILL_PLACEMENTS,
    ...PLANT_GUILD_PLACEMENTS,
    ...ANIMAL_GUILD_PLACEMENTS,
  ],
} as const;

/** Build each candidate from the same clearing, climate, and pond. */
export const buildCoveScenarios = () =>
  Object.fromEntries(
    Object.entries(scenarioPlacements).map(([name, placements]) => [
      name,
      createCoveSession({ placements }),
    ]),
  ) as Record<
    keyof typeof scenarioPlacements,
    ReturnType<typeof createCoveSession>
  >;
