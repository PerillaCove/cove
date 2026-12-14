import { describe, expect, it } from "vitest";
import { SCENE_PLACEMENTS } from "./layout";
import { COVE, shoreDistance } from "./coast";
import { terrainHeight } from "./terrain";
import { buildGuildPlantParts } from "./guildPlantModel";
import { buildFlowerSlots } from "./biology/flowering";
import { chickenPoseAt, duckPoseAt } from "./species/birdMotion";

describe("the coastal habitat", () => {
  it("keeps rooted participants and their ground-level organs on land", () => {
    for (const placement of SCENE_PLACEMENTS) {
      if (placement.species === "muscovy_duck") continue;
      const [x, , z] = placement.position;
      expect(terrainHeight(x, z), String(placement.seed)).toBeGreaterThan(
        COVE.waterLevel,
      );
    }
    for (const part of buildGuildPlantParts()) {
      for (const dx of [-part.scale[0], part.scale[0]]) {
        for (const dz of [-part.scale[2], part.scale[2]]) {
          expect(
            terrainHeight(part.position[0] + dx, part.position[2] + dz),
            String(part.placement.seed),
          ).toBeGreaterThan(COVE.waterLevel);
        }
      }
    }
    for (const slot of buildFlowerSlots(SCENE_PLACEMENTS)) {
      expect(
        terrainHeight(slot.position[0], slot.position[2]),
        slot.id,
      ).toBeGreaterThan(COVE.waterLevel);
    }
  });

  it("carries each duck between open water and the planted shallows", () => {
    for (const duck of SCENE_PLACEMENTS.filter(
      (p) => p.species === "muscovy_duck",
    )) {
      const depths = Array.from({ length: 240 }, (_, t) => {
        const { x, z } = duckPoseAt(duck, t);
        return shoreDistance(x, z);
      });
      expect(Math.min(...depths)).toBeLessThan(-5);
      expect(Math.max(...depths)).toBeGreaterThan(-1.8);
    }
  });

  it("keeps swimming ducks over water and roaming chickens above it", () => {
    for (const placement of SCENE_PLACEMENTS) {
      if (!["muscovy_duck", "chicken"].includes(placement.species)) continue;
      for (let time = 0; time < 180; time += 0.5) {
        if (placement.species === "muscovy_duck") {
          const pose = duckPoseAt(placement, time);
          expect(terrainHeight(pose.x, pose.z)).toBeLessThan(COVE.waterLevel);
          expect(Math.abs(pose.y - COVE.waterLevel)).toBeLessThan(0.1);
        } else {
          const pose = chickenPoseAt(placement, time, false);
          expect(terrainHeight(pose.x, pose.z)).toBeGreaterThan(
            COVE.waterLevel,
          );
        }
      }
    }
  });
});
