import { describe, expect, it } from "vitest";
import { buildGuildPlantParts } from "./guildPlantModel";
import { buildBirdParts } from "./species/birdModel";
import { type ScenePlacement } from "./layout";

const placement = (
  species: ScenePlacement["species"],
  seed: number,
): ScenePlacement => ({
  species,
  seed,
  hotspotId: null,
  position: [3, 0, 8],
  markerOffset: [0, 0, 0],
});

describe("rendering the supplied placement inventory", () => {
  it("builds a guild plant outside the original guild authoring group", () => {
    const taro = placement("taro", 901);
    const parts = buildGuildPlantParts([placement("cow", 902), taro]);
    expect(parts.length).toBeGreaterThan(0);
    expect(new Set(parts.map((part) => part.placement))).toEqual(
      new Set([taro]),
    );
  });
  it("builds birds outside the original animal authoring group in supplied order", () => {
    const duck = placement("muscovy_duck", 903);
    const chicken = placement("chicken", 904);
    const parts = buildBirdParts([duck, placement("taro", 905), chicken]);
    expect([...new Set(parts.map((part) => part.placement))]).toEqual([
      duck,
      chicken,
    ]);
  });
  it("does not create bodies when the supplied inventory is empty", () => {
    expect(buildGuildPlantParts([])).toEqual([]);
    expect(buildBirdParts([])).toEqual([]);
  });
});
