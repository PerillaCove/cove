import type { SpeciesId } from "./skeleton";
import { TREE_DEFINITIONS } from "./treePresets";
import { createTreeModel, type TreeModel } from "./treeModel";
import type { DurianCrop } from "./durianLanding";
import type { GroundHeight } from "../soilMarks";

/** Resolve a species' authored data before allocating its private tree state. */
export function createSpeciesTree(
  species: SpeciesId,
  seed: number,
  groundHeight?: GroundHeight,
  crop?: DurianCrop,
  materials?: typeof import("./materials"),
): TreeModel {
  const definition = TREE_DEFINITIONS[species];
  return createTreeModel(
    {
      skeleton: definition.buildSkeleton(seed),
      leaves: definition.leaves,
      fruit: definition.fruit,
      appearance: definition.appearance,
      fruitColors: definition.fruitColors(seed),
    },
    groundHeight,
    crop,
    materials,
  );
}
