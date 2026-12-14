import { PEAR_RADIUS, PEAR_SPURS } from "./pear";
import type { TurnoverRhythm } from "../../integration/renewal";
import { speciesTraits } from "../../integration/traits";
import { emptyElementRecord, type ElementId } from "../../integration/math";
import type { ExchangeMechanism } from "../../integration/exchange";
import { BANANA } from "./banana";
import { cacaoHeight, CACAO } from "./cacao";
import { cowProportions } from "./cowGrowth";
import { DURIAN } from "./durian";
import { JACKFRUIT } from "./jackfruit";

export type SceneRenderKind =
  "tree" | "ground_patch" | "guild_plant" | "mammal" | "flock" | "pollinator";

export type FlowerMorphology = "pear_blossom" | "trumpet" | "peanut_bloom";

export interface FloweringCapability {
  morphology: FlowerMorphology;
  slotCount: number;
  pollinatedEarthReturn?: number;
}

export interface PollinatorCapability {
  visitationRate: number;
  foragingRadius: number;
}

interface CapabilityContext {
  seed: number;
}

export interface SceneSpeciesCapability {
  renderKind: SceneRenderKind;
  rhythm: TurnoverRhythm;
  matureRadius: (seed: number) => number;
  markerHeight: (context: CapabilityContext) => number;
  sameElementReturn: Record<
    ElementId,
    {
      share: number;
      mechanism: Extract<ExchangeMechanism, "exchange" | "material">;
    }
  >;
  fixesNitrogen?: boolean;
  flowering?: FloweringCapability;
  pollinator?: PollinatorCapability;
}

const elementalReturns = (
  shares: Record<ElementId, number>,
  material: readonly ElementId[] = [],
): SceneSpeciesCapability["sameElementReturn"] =>
  emptyElementRecord((element) => ({
    share: shares[element],
    mechanism: material.includes(element) ? "material" : "exchange",
  }));

const PLANT_RETURNS = elementalReturns(
  {
    fire: 0.05,
    water: 0.24,
    air: 0.12,
    earth: 0.22,
  },
  ["earth"],
);

const managedAnimalReturns = (species: "cow" | "chicken" | "muscovy_duck") => {
  const profile = speciesTraits[species];
  return elementalReturns(
    {
      fire: 0.04,
      water: 0.12,
      air: 0.06,
      earth: Math.min(0.5, 0.1 + profile.manureRate),
    },
    ["earth"],
  );
};

export const SCENE_CAPABILITIES = {
  durian: {
    renderKind: "tree",
    rhythm: "slow",
    matureRadius: () => DURIAN.branchMaxLength,
    markerHeight: () => DURIAN.height * 0.82,
    sameElementReturn: PLANT_RETURNS,
  },
  cacao: {
    renderKind: "tree",
    rhythm: "steady",
    matureRadius: () => CACAO.fanMaxLength[1],
    markerHeight: ({ seed }) => cacaoHeight(seed) * 0.9,
    sameElementReturn: PLANT_RETURNS,
  },
  jackfruit: {
    renderKind: "tree",
    rhythm: "slow",
    matureRadius: () =>
      Math.min(
        JACKFRUIT.crownRadiusMax,
        JACKFRUIT.crownRadiusShare * JACKFRUIT.height,
      ),
    markerHeight: () => JACKFRUIT.height * 0.8,
    sameElementReturn: PLANT_RETURNS,
  },
  banana: {
    renderKind: "tree",
    rhythm: "slow",
    matureRadius: () => BANANA.matRadius,
    markerHeight: () => BANANA.stemHeight[1] * 0.95,
    sameElementReturn: {
      ...PLANT_RETURNS,
      water: { ...PLANT_RETURNS.water, mechanism: "material" },
    },
  },
  peanut: {
    renderKind: "ground_patch",
    rhythm: "quick",
    matureRadius: () => 2.4,
    markerHeight: () => 1,
    sameElementReturn: PLANT_RETURNS,
    fixesNitrogen: true,
    flowering: {
      morphology: "peanut_bloom",
      slotCount: 6,
    },
  },
  cove_pear: {
    renderKind: "tree",
    rhythm: "steady",
    matureRadius: () => PEAR_RADIUS,
    markerHeight: () => 3.9,
    sameElementReturn: PLANT_RETURNS,
    flowering: {
      morphology: "pear_blossom",
      slotCount: PEAR_SPURS,
      pollinatedEarthReturn: 0.18,
    },
  },
  sweet_potato__purple: {
    renderKind: "guild_plant",
    rhythm: "quick",
    matureRadius: () => 3.2,
    markerHeight: () => 0.35,
    sameElementReturn: PLANT_RETURNS,
    flowering: {
      morphology: "trumpet",
      slotCount: 3,
    },
  },
  taro: {
    renderKind: "guild_plant",
    rhythm: "steady",
    matureRadius: () => 1.7,
    markerHeight: () => 1,
    sameElementReturn: PLANT_RETURNS,
  },
  cow: {
    renderKind: "mammal",
    rhythm: "steady",
    matureRadius: () => 3.2,
    markerHeight: () => cowProportions().withersHeight + 0.15,
    sameElementReturn: managedAnimalReturns("cow"),
  },
  chicken: {
    renderKind: "flock",
    rhythm: "quick",
    matureRadius: () => 5,
    markerHeight: () => 0.55,
    sameElementReturn: managedAnimalReturns("chicken"),
  },
  muscovy_duck: {
    renderKind: "flock",
    rhythm: "steady",
    matureRadius: () => 3.2,
    markerHeight: () => 0.62,
    sameElementReturn: managedAnimalReturns("muscovy_duck"),
  },
  stingless_bee: {
    renderKind: "pollinator",
    rhythm: "quick",
    matureRadius: () => 12,
    markerHeight: () => 1.8,
    sameElementReturn: elementalReturns({
      fire: 0.05,
      water: 0.08,
      air: 0.18,
      earth: 0.12,
    }),
    pollinator: {
      visitationRate: 0.72,
      foragingRadius: 12,
    },
  },
} satisfies Record<string, SceneSpeciesCapability>;

export type SceneSpecies = keyof typeof SCENE_CAPABILITIES;

export type SceneSpeciesFor<Kind extends SceneRenderKind> = {
  [
    Species in SceneSpecies
  ]: (typeof SCENE_CAPABILITIES)[Species]["renderKind"] extends Kind
    ? Species
    : never;
}[SceneSpecies];

export const SCENE_SPECIES = Object.freeze(
  Object.keys(SCENE_CAPABILITIES) as SceneSpecies[],
);

export const getSceneCapability = (
  species: SceneSpecies,
): SceneSpeciesCapability => SCENE_CAPABILITIES[species];

export const isSceneSpecies = (id: string): id is SceneSpecies =>
  Object.prototype.hasOwnProperty.call(SCENE_CAPABILITIES, id);

export const hasSceneRenderKind = <Kind extends SceneRenderKind>(
  species: SceneSpecies,
  kind: Kind,
): species is SceneSpeciesFor<Kind> =>
  SCENE_CAPABILITIES[species].renderKind === kind;
