import { createExchangeView } from "./exchangePresentation";
import ElementalFlow from "./ElementalFlow";
import { useLayoutEffect, useMemo } from "react";
import type { MutableRefObject } from "react";
import type { ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import type {
  CoveIntegrationState,
  CoveSession,
} from "../integration/simulation";
import BackgroundForest from "./BackgroundForest";
import BeeColony from "./BeeColony";
import { buildFlowerSlots } from "./biology/flowering";
import FloweringGuild from "./FloweringGuild";
import Ground from "./Ground";
import { markerHeight } from "./growth";
import LightShafts from "./LightShafts";
import {
  SCENE_PLACEMENTS,
  anchorKey,
  placementKey,
  type ScenePlacement,
} from "./layout";
import type { ReflectionBudget } from "./shoreReflection";
import { terrainHeight } from "./terrain";
import Pond from "./Pond";
import { QUALITY_PRESETS, type QualityPreset } from "./quality";
import SceneLighting, { SUN_DIRECTION } from "./SceneLighting";
import Cow from "./species/Cow";
import BirdFlock from "./species/BirdFlock";
import { durianCrop } from "./species/durianLanding";
import SpeciesTree from "./species/SpeciesTree";
import { getSceneCapability, hasSceneRenderKind } from "./species/capabilities";

const shelteringCrowns = new Set(
  SCENE_PLACEMENTS.flatMap((p) => (p.shelteredBy ? [p.shelteredBy] : [])),
);

const onGround = (x: number, z: number): [number, number, number] => [
  x,
  terrainHeight(x, z),
  z,
];

interface PlantAnchorProps {
  placement: ScenePlacement;
  groundY: number;
  dynamicAnchors: Map<string, THREE.Vector3>;
}

/** Keeps the locator above its established plant. */
function PlantAnchor({ placement, groundY, dynamicAnchors }: PlantAnchorProps) {
  const key = anchorKey(placement.hotspotId as string, 0);

  useLayoutEffect(() => {
    let anchor = dynamicAnchors.get(key);
    if (!anchor) {
      anchor = new THREE.Vector3();
      dynamicAnchors.set(key, anchor);
    }
    anchor.set(
      placement.position[0],
      groundY + markerHeight(placement),
      placement.position[2],
    );
  }, [dynamicAnchors, groundY, key, placement]);

  useLayoutEffect(
    () => () => {
      dynamicAnchors.delete(key);
    },
    [dynamicAnchors, key],
  );

  return null;
}

interface CoveSceneProps {
  reflectShore?: boolean;
  reflectionBudget?: ReflectionBudget;
  session?: CoveSession;
  integration: CoveIntegrationState;
  smoothRotationsRef: MutableRefObject<Record<string, number>>;
  dynamicAnchors: Map<string, THREE.Vector3>;
  onSceneClick?: (event: ThreeEvent<MouseEvent>) => void;
  onPlacementClick?: (event: ThreeEvent<MouseEvent>, hotspotId: string) => void;
  onPlacementHover?: (key: string | null) => void;
  quality?: QualityPreset;
}

export default function CoveScene({
  reflectShore = false,
  reflectionBudget,
  session,
  integration,
  smoothRotationsRef,
  dynamicAnchors,
  onSceneClick,
  onPlacementClick,
  onPlacementHover,
  quality = QUALITY_PRESETS.high,
}: CoveSceneProps) {
  const placements = useMemo(
    () =>
      SCENE_PLACEMENTS.map((placement) => ({
        placement,
        key: placementKey(placement),
        ground: onGround(placement.position[0], placement.position[2]),
        phase:
          placement.swayPhase ??
          placement.position[0] * 0.7 + placement.position[2] * 1.3,
      })),
    [],
  );
  const exchange = useMemo(
    () => (session ? createExchangeView(session) : undefined),
    [session],
  );
  const receptions = exchange?.receptions;
  const refineFruit = quality !== QUALITY_PRESETS.low;
  const flowerSlots = useMemo(() => buildFlowerSlots(SCENE_PLACEMENTS), []);

  return (
    <>
      <SceneLighting
        shadowMapSize={quality.shadowMapSize}
        refineSurfaces={quality.landscapeDetail === "full"}
      />

      <group onClick={onSceneClick}>
        <Ground
          exchange={exchange}
          grassCount={quality.grassCount}
          flowerDetail={quality.leafDetail}
          landscapeDetail={quality.landscapeDetail}
        />
        <Pond
          reflectShore={reflectShore && quality.landscapeDetail === "full"}
          reflectionBudget={reflectionBudget}
          sunDirection={SUN_DIRECTION}
          integration={integration}
          receptions={receptions}
        />
        <BackgroundForest
          treeCount={quality.backdropTreeCount}
          detail={quality.landscapeDetail}
        />
      </group>

      <FloweringGuild
        refineFruit={refineFruit}
        onLanding={exchange?.fruitLanded}
        session={session}
        receptions={receptions}
        slots={flowerSlots}
        integration={integration}
        smoothRotationsRef={smoothRotationsRef}
      />
      <BirdFlock
        refine={quality.landscapeDetail === "full"}
        integration={integration}
        dynamicAnchors={dynamicAnchors}
        exchange={exchange}
      />

      {placements.map(({ placement, key, ground, phase }) => {
        const rotations = integration.placements[key]?.rotations ?? 0;
        const hotspotId = placement.hotspotId;
        const renderKind = getSceneCapability(placement.species).renderKind;
        const interactive = hotspotId
          ? {
              onClick: (event: ThreeEvent<MouseEvent>) =>
                onPlacementClick?.(event, hotspotId),
              onPointerOver: (event: ThreeEvent<PointerEvent>) => {
                event.stopPropagation();
                onPlacementHover?.(key);
              },
              onPointerOut: () => onPlacementHover?.(null),
            }
          : {};

        if (renderKind === "guild_plant") {
          return hotspotId ? (
            <PlantAnchor
              key={key}
              placement={placement}
              groundY={ground[1]}
              dynamicAnchors={dynamicAnchors}
            />
          ) : null;
        }

        if (renderKind === "flock") {
          return null;
        }

        if (renderKind === "mammal") {
          return (
            <group key={key} {...interactive}>
              <Cow
                refine={quality.landscapeDetail === "full"}
                position={placement.position}
                phase={phase}
                seed={placement.seed}
                tint={placement.coat}
                resting={placement.resting}
                anchorKey={key}
                dynamicAnchors={dynamicAnchors}
                exchange={exchange}
              />
            </group>
          );
        }

        if (hasSceneRenderKind(placement.species, "pollinator")) {
          return (
            <group key={key} {...interactive}>
              <BeeColony
                refine={quality.landscapeDetail === "full"}
                placement={placement}
                groundPosition={ground}
                integration={integration}
                session={session}
                exchange={exchange}
                dynamicAnchors={dynamicAnchors}
                beeCount={quality.beeCount}
              />
            </group>
          );
        }

        if (hasSceneRenderKind(placement.species, "tree"))
          return (
            <group key={key} {...interactive}>
              <group position={ground} scale={placement.scale ?? 1}>
                <SpeciesTree
                  crop={
                    session && placement.species === "durian"
                      ? durianCrop(session, key)
                      : undefined
                  }
                  onLanding={exchange?.fruitLanded}
                  reception={() => receptions?.get(key)}
                  species={placement.species}
                  seed={placement.seed}
                  rotations={rotations}
                  smoothRotation={() =>
                    smoothRotationsRef.current[key] ?? rotations
                  }
                  refineFruit={refineFruit}
                  leafDetail={quality.leafDetail}
                  leafShadows={
                    quality.leafShadows ||
                    (hotspotId !== null && shelteringCrowns.has(hotspotId))
                  }
                  terrainOrigin={ground}
                  terrainScale={placement.scale ?? 1}
                />
              </group>
              {hotspotId ? (
                <PlantAnchor
                  placement={placement}
                  groundY={ground[1]}
                  dynamicAnchors={dynamicAnchors}
                />
              ) : null}
            </group>
          );

        return null;
      })}

      {session && exchange ? (
        <ElementalFlow session={session} exchange={exchange} />
      ) : null}
      <LightShafts count={quality.lightShafts} />
    </>
  );
}
