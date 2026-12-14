import { Vector3 } from "three";
import { refineVisibleFruit } from "./fruitDetail";
import { visibleDiameter } from "../screenDetail";
import { createFruitGeometry } from "./treeGeometry";
import { cacaoPodGeometry } from "./cacaoPod";
import type { Reception } from "../elementalAppearance";
import { WorldGraphicsContext } from "../worldGraphicsContext";
import { useContext, useEffect, useLayoutEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { breezeAt } from "../breeze";
import { useReducedMotionPref } from "../motion";
import { sceneStats } from "../sceneStats";
import type { SpeciesId } from "./skeleton";
import { createSpeciesTree } from "./speciesSpecs";
import { terrainHeight } from "../terrain";
import { FLAT_GROUND } from "../soilMarks";

import type { DurianCrop } from "./durianLanding";

export interface SpeciesTreeProps {
  crop?: DurianCrop;
  onLanding?: (x: number, y: number, z: number, size: number) => void;
  reception?: () => Reception | undefined;
  species: SpeciesId;
  seed: number;
  rotations: number;
  position?: [number, number, number];
  leafDetail?: number;
  refineFruit?: boolean;
  leafShadows?: boolean;
  smoothRotation?: () => number;
  terrainOrigin?: [number, number, number];
  terrainScale?: number;
}

/** Established wood and organs posed at their earned local rotation. */
export default function SpeciesTree({
  crop,
  reception,
  onLanding,
  species,
  seed,
  rotations,
  position = [0, 0, 0],
  leafDetail = 1,
  refineFruit = false,
  leafShadows = true,
  smoothRotation,
  terrainOrigin,
  terrainScale = 1,
}: SpeciesTreeProps) {
  const groundHeight = useMemo(
    () =>
      terrainOrigin
        ? (x: number, z: number) =>
            (terrainHeight(
              terrainOrigin[0] + x * terrainScale,
              terrainOrigin[2] + z * terrainScale,
            ) -
              terrainOrigin[1]) /
            terrainScale
        : FLAT_GROUND,
    [terrainOrigin, terrainScale],
  );
  const world = useContext(WorldGraphicsContext);
  const model = useMemo(
    () => createSpeciesTree(species, seed, groundHeight, crop, world?.grove),
    [species, seed, groundHeight, crop, world],
  );
  useEffect(() => {
    if (!terrainOrigin || !onLanding) return;
    model.onLanding = (x, z, size) => {
      const worldX = terrainOrigin[0] + x * terrainScale,
        worldZ = terrainOrigin[2] + z * terrainScale;
      onLanding(
        worldX,
        terrainHeight(worldX, worldZ),
        worldZ,
        size * terrainScale,
      );
    };
    return () => {
      model.onLanding = undefined;
    };
  }, [model, onLanding, terrainOrigin, terrainScale]);
  const reduced = useReducedMotionPref();
  useEffect(() => {
    if (!world) return;
    const trunk = new Vector3();
    let nextCheck = 0;
    model.wood.onAfterRender = (renderer, _scene, camera) => {
      if (renderer.getRenderTarget() || performance.now() < nextCheck) return;
      nextCheck = performance.now() + 200;
      trunk.set(0, 1, 0).applyMatrix4(model.wood.matrixWorld);
      if (
        visibleDiameter(
          camera,
          trunk,
          0.18 * model.wood.matrixWorld.getMaxScaleOnAxis(),
          renderer.domElement.clientHeight,
        ) > 27
      )
        world.refineGrove();
    };
    return () => {
      model.wood.onAfterRender = () => {};
    };
  }, [world, model]);

  useEffect(() => {
    if (
      (species !== "cacao" && species !== "durian" && species !== "banana") ||
      !refineFruit
    )
      return;
    return refineVisibleFruit(model.fruit, () =>
      species === "cacao"
        ? cacaoPodGeometry(seed)
        : createFruitGeometry(species, seed, true),
    );
  }, [model, refineFruit, species, seed]);

  useEffect(() => () => model.dispose(), [model]);

  useLayoutEffect(() => {
    model.setQuality(leafDetail, leafShadows);
  }, [model, leafDetail, leafShadows]);

  useLayoutEffect(() => {
    const startedAt = performance.now();
    model.applyRotation(smoothRotation?.() ?? rotations, true);
    sceneStats.growthMs += performance.now() - startedAt;
  }, [model, rotations, smoothRotation]);

  useFrame(({ clock }, delta) => {
    if (!reduced && species !== "cove_pear") {
      const anchor = terrainOrigin ?? position;
      const swell = breezeAt(anchor[0], anchor[2], clock.elapsedTime - 0.45);
      model.group.rotation.z =
        swell * 0.003 + Math.sin(clock.elapsedTime * 0.34 + seed) * 0.0016;
      model.group.rotation.x = swell * (species === "cacao" ? 0.002 : 0.005);
    }
    const nextRotation = smoothRotation?.();
    const startedAt = performance.now();
    model.tick(Math.min(delta, 0.1), reduced, nextRotation, reception?.());
    sceneStats.growthMs += performance.now() - startedAt;
  });

  return (
    <group position={position}>
      <primitive object={model.group} />
    </group>
  );
}
