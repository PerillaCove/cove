import type { ScenePlacement } from "./layout";
import { getSceneCapability } from "./species/capabilities";

export function markerHeight(
  placement: Pick<
    ScenePlacement,
    "species" | "seed" | "markerOffset" | "scale"
  >,
): number {
  return (
    getSceneCapability(placement.species).markerHeight({
      seed: placement.seed,
    }) * (placement.scale ?? 1)
  );
}
