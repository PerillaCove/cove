import { fruitAttachment } from "../scene3d/species/fruit";
import { placementKey, type ScenePlacement } from "../scene3d/layout";
import { terrainHeight } from "../scene3d/terrain";
import { hash01 } from "../scene3d/determinism";
import {
  getSceneCapability,
  hasSceneRenderKind,
} from "../scene3d/species/capabilities";
import { TREE_DEFINITIONS } from "../scene3d/species/treePresets";
import { buildTreeOrgans } from "../scene3d/species/treeOrgans";
import { evaluateSkeleton } from "../scene3d/species/skeleton";
import { buildGuildPlantParts } from "../scene3d/guildPlantModel";
import type { FlowerSlot } from "../scene3d/biology/flowering";
import { RENEWAL } from "./renewal";
import type { ReturnSite } from "./return-store";
import type { ElementId } from "./math";

export function buildReturnSites(
  placements: readonly ScenePlacement[],
  flowers: readonly FlowerSlot[],
): ReturnSite[] {
  const sites: ReturnSite[] = [];
  for (const placement of placements) {
    const owner = placementKey(placement);
    const scale = placement.scale ?? 1;
    const add = (
      kind: ReturnSite["kind"],
      index: number,
      x: number,
      z: number,
      offset: number,
      element: ElementId = "earth",
    ) => {
      sites.push({
        id: `${owner}:${kind}:${index}:${element}`,
        owner,
        element,
        kind,
        mechanism: "material",
        position: [x, terrainHeight(x, z) + 0.025, z],
        offset,
        phase: RENEWAL.returned,
      });
    };
    if (hasSceneRenderKind(placement.species, "tree")) {
      const definition = TREE_DEFINITIONS[placement.species];
      const skeleton = definition.buildSkeleton(placement.seed);
      const organs = buildTreeOrgans(
        skeleton,
        definition.leaves,
        definition.fruit,
      );
      const maturePoses = new Map<
        number,
        ReturnType<typeof evaluateSkeleton>
      >();
      organs.fruit.forEach((fruit, index) => {
        const axis = skeleton.axes[fruit.axisId];
        // A renewing fruit host must finish growing before its anchor is fixed.
        // Evaluate its parents at the same rotation; reuse that pose per cohort.
        const rotation = axis.renewal
          ? axis.renewal.emergence + RENEWAL.developed - axis.renewal.offset
          : RENEWAL.developed;
        let poses = maturePoses.get(rotation);
        if (!poses) {
          poses = evaluateSkeleton(skeleton, rotation);
          maturePoses.set(rotation, poses);
        }
        const point = fruitAttachment(
          axis,
          poses[axis.id],
          fruit,
          definition.fruit,
        ).anchor;
        add(
          "fruit",
          index,
          placement.position[0] + point[0] * scale,
          placement.position[2] + point[2] * scale,
          axis.renewal?.offset ?? fruit.stagger,
        );
      });
      organs.leaves.forEach((leaf, index) => {
        add(
          "leaf",
          index,
          placement.position[0] + leaf.anchor[0] * scale,
          placement.position[2] + leaf.anchor[2] * scale,
          leaf.slot.phaseOffset,
        );
      });
      skeleton.axes
        .filter((axis) => axis.parent < 0 && axis.renewal)
        .forEach((axis) => {
          const [x, , z] = axis.offset ?? [0, 0, 0];
          for (const element of ["earth", "water"] as const)
            add(
              "stem",
              axis.id,
              placement.position[0] + x * scale,
              placement.position[2] + z * scale,
              axis.renewal!.offset,
              element,
            );
        });
    } else if (hasSceneRenderKind(placement.species, "guild_plant")) {
      buildGuildPlantParts([placement])
        .filter((part) => part.primitive === "leaf")
        .forEach((part, index) => {
          add(
            "leaf",
            index,
            part.position[0],
            part.position[2],
            part.renewalOffset ?? 0,
          );
        });
    } else if (!getSceneCapability(placement.species).pollinator) {
      add(
        "material",
        0,
        placement.position[0],
        placement.position[2],
        hash01(placement.seed * 0.37),
      );
    }
  }
  for (const slot of flowers) {
    if (!getSceneCapability(slot.species).flowering?.pollinatedEarthReturn)
      continue;
    sites.push({
      id: `${slot.id}:fruit`,
      owner: slot.placementKey,
      element: "earth",
      mechanism: "pollination",
      kind: "fruit",
      position: [
        slot.position[0],
        terrainHeight(slot.position[0], slot.position[2]) + 0.025,
        slot.position[2],
      ],
      offset: slot.phaseOffset,
      phase: 0.98,
    });
  }
  return sites;
}
