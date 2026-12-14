import {
  SCENE_PLACEMENTS,
  isBirdSpecies,
  type BirdSpecies,
  type ScenePlacement,
} from "../layout";

export type Primitive = "sphere" | "cylinder" | "cone";

export interface BirdPart {
  placement: ScenePlacement & { species: BirdSpecies };
  primitive: Primitive;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  color: string;
}

const addPart = (
  parts: BirdPart[],
  placement: BirdPart["placement"],
  primitive: Primitive,
  position: BirdPart["position"],
  scale: BirdPart["scale"],
  color: string,
  rotation: BirdPart["rotation"] = [0, 0, 0],
) => parts.push({ placement, primitive, position, scale, color, rotation });

const addChicken = (parts: BirdPart[], placement: BirdPart["placement"]) => {
  const plumage = placement.seed % 3 === 0 ? "#efe3c5" : "#9a5d32";
  const dark = placement.seed % 3 === 0 ? "#c7aa78" : "#663922";
  addPart(
    parts,
    placement,
    "sphere",
    [0, 0.42, 0],
    [0.32, 0.29, 0.43],
    plumage,
  );
  addPart(
    parts,
    placement,
    "sphere",
    [0, 0.5, 0.27],
    [0.25, 0.27, 0.25],
    plumage,
  );
  addPart(parts, placement, "sphere", [0, 0.7, 0.42], [0.18, 0.18, 0.18], dark);
  addPart(
    parts,
    placement,
    "sphere",
    [0.24, 0.46, -0.02],
    [0.1, 0.2, 0.29],
    dark,
    [0, 0, -0.2],
  );
  addPart(
    parts,
    placement,
    "sphere",
    [-0.24, 0.46, -0.02],
    [0.1, 0.2, 0.29],
    dark,
    [0, 0, 0.2],
  );
  addPart(
    parts,
    placement,
    "sphere",
    [0.1, 0.75, 0.56],
    [0.025, 0.025, 0.025],
    "#151611",
  );
  addPart(
    parts,
    placement,
    "sphere",
    [-0.1, 0.75, 0.56],
    [0.025, 0.025, 0.025],
    "#151611",
  );
  addPart(
    parts,
    placement,
    "sphere",
    [0, 0.85, 0.4],
    [0.07, 0.09, 0.06],
    "#b73d31",
  );
  addPart(
    parts,
    placement,
    "cylinder",
    [0.12, 0.17, 0.14],
    [0.025, 0.28, 0.025],
    "#b69a55",
  );
  addPart(
    parts,
    placement,
    "cylinder",
    [-0.12, 0.17, 0.14],
    [0.025, 0.28, 0.025],
    "#b69a55",
  );
  addPart(
    parts,
    placement,
    "cone",
    [0, 0.69, 0.62],
    [0.07, 0.16, 0.07],
    "#d9a638",
    [Math.PI / 2, 0, 0],
  );
  addPart(parts, placement, "cone", [0, 0.5, -0.48], [0.15, 0.28, 0.15], dark, [
    -Math.PI / 2,
    0,
    0,
  ]);
};

const addDuck = (parts: BirdPart[], placement: BirdPart["placement"]) => {
  const dark = placement.seed % 2 ? "#263c35" : "#304b3b";
  addPart(parts, placement, "sphere", [0, 0.3, 0], [0.4, 0.27, 0.58], dark);
  addPart(
    parts,
    placement,
    "sphere",
    [0, 0.32, 0.26],
    [0.3, 0.23, 0.34],
    "#e4ddd0",
  );
  addPart(
    parts,
    placement,
    "sphere",
    [0, 0.56, 0.38],
    [0.22, 0.22, 0.22],
    dark,
  );
  addPart(
    parts,
    placement,
    "sphere",
    [0.31, 0.34, -0.02],
    [0.11, 0.17, 0.38],
    "#f0ebe0",
    [0, 0, -0.13],
  );
  addPart(
    parts,
    placement,
    "sphere",
    [-0.31, 0.34, -0.02],
    [0.11, 0.17, 0.38],
    "#f0ebe0",
    [0, 0, 0.13],
  );
  addPart(
    parts,
    placement,
    "sphere",
    [0, 0.55, 0.61],
    [0.19, 0.07, 0.19],
    "#a54338",
  );
  addPart(
    parts,
    placement,
    "sphere",
    [0.12, 0.62, 0.51],
    [0.035, 0.035, 0.035],
    "#bd493a",
  );
  addPart(
    parts,
    placement,
    "sphere",
    [-0.12, 0.62, 0.51],
    [0.035, 0.035, 0.035],
    "#bd493a",
  );
  addPart(
    parts,
    placement,
    "sphere",
    [0.1, 0.63, 0.52],
    [0.024, 0.024, 0.024],
    "#151611",
  );
  addPart(
    parts,
    placement,
    "sphere",
    [-0.1, 0.63, 0.52],
    [0.024, 0.024, 0.024],
    "#151611",
  );
  addPart(
    parts,
    placement,
    "cylinder",
    [0, 0.43, 0.26],
    [0.13, 0.28, 0.13],
    dark,
    [0.22, 0, 0],
  );
  addPart(parts, placement, "cone", [0, 0.35, -0.6], [0.16, 0.3, 0.16], dark, [
    -Math.PI / 2,
    0,
    0,
  ]);
};

const BUILDERS: Record<BirdSpecies, typeof addChicken> = {
  chicken: addChicken,
  muscovy_duck: addDuck,
};

export const buildBirdParts = (
  placements: readonly ScenePlacement[] = SCENE_PLACEMENTS,
): BirdPart[] => {
  const parts: BirdPart[] = [];
  for (const placement of placements) {
    if (!isBirdSpecies(placement.species)) continue;
    BUILDERS[placement.species](parts, placement as BirdPart["placement"]);
  }
  return parts;
};
