import {
  SCENE_PLACEMENTS,
  isGuildPlantSpecies,
  type GuildPlantSpecies,
  type ScenePlacement,
} from "./layout";
import { terrainHeight } from "./terrain";
import { GOLDEN_ANGLE, hash01 } from "./determinism";

export type Primitive = "stem" | "leaf";

export interface PlantPart {
  placement: ScenePlacement & { species: GuildPlantSpecies };
  primitive: Primitive;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  color: string;
  renewalOffset?: number;
}

const atGround = (
  placement: ScenePlacement,
  xOffset: number,
  height: number,
  zOffset: number,
): [number, number, number] => {
  const x = placement.position[0] + xOffset;
  const z = placement.position[2] + zOffset;
  return [x, terrainHeight(x, z) + height, z];
};

const addSweetPotato = (
  parts: PlantPart[],
  placement: PlantPart["placement"],
) => {
  const scale = placement.scale ?? 1;
  const leafCount = Math.round(13 * Math.min(scale, 2));
  const leafScale = Math.sqrt(scale);
  for (let index = 0; index < leafCount; index += 1) {
    const angle = index * GOLDEN_ANGLE + placement.seed * 0.05;
    const radius = Math.sqrt((index + 0.3) / leafCount) * 1.35 * scale;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    parts.push({
      placement,
      primitive: "leaf",
      position: atGround(
        placement,
        x,
        (0.14 + hash01(placement.seed + index) * 0.12) * scale,
        z,
      ),
      rotation: [0.08, angle, (hash01(index + placement.seed) - 0.5) * 0.18],
      scale: [0.28 * leafScale, 0.28 * leafScale, 0.34 * leafScale],
      color: index % 4 === 0 ? "#56864a" : "#3f7339",
    });
  }
};

const addTaro = (parts: PlantPart[], placement: PlantPart["placement"]) => {
  const scale = placement.scale ?? 1;
  for (let index = 0; index < 7; index += 1) {
    const angle = index * GOLDEN_ANGLE + placement.seed * 0.04;
    const radius = (0.12 + (index % 3) * 0.16) * scale;
    const height = (0.75 + (index % 4) * 0.18) * scale;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    parts.push({
      placement,
      primitive: "stem",
      position: atGround(placement, x, height / 2, z),
      rotation: [Math.sin(angle) * 0.14, 0, Math.cos(angle) * 0.14],
      scale: [0.026 * scale, height, 0.026 * scale],
      color: "#789b52",
    });
    parts.push({
      placement,
      primitive: "leaf",
      position: atGround(placement, x, height, z),
      rotation: [-0.18, angle, 0.15 * Math.cos(angle)],
      scale: [0.42 * scale, 0.42 * scale, 0.52 * scale],
      color: index % 3 === 0 ? "#75aa65" : "#4e8c52",
    });
  }
};

const BUILDERS: Record<GuildPlantSpecies, typeof addTaro> = {
  sweet_potato__purple: addSweetPotato,
  taro: addTaro,
};

export const buildGuildPlantParts = (
  placements: readonly ScenePlacement[] = SCENE_PLACEMENTS,
): PlantPart[] => {
  const parts: PlantPart[] = [];
  for (const placement of placements) {
    if (!isGuildPlantSpecies(placement.species)) continue;
    const start = parts.length;
    BUILDERS[placement.species](parts, placement as PlantPart["placement"]);
    let leaf = 0;
    for (let index = start; index < parts.length; index++) {
      if (parts[index].primitive === "leaf")
        parts[index].renewalOffset = hash01(
          placement.seed * 0.37 + leaf++ * 23.9,
        );
    }
  }
  return parts;
};
