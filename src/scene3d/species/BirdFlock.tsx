import {
  writeExchangeAnchor,
  type ExchangeView,
} from "../exchangePresentation";
import { tintReceptionColor } from "../elementalAppearance";
import { ModeledBird } from "./ModeledBird";
import { buildBirdParts, type Primitive } from "./birdModel";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { CoveIntegrationState } from "../../integration/simulation";
import { chickenPoseAt, duckPoseAt } from "./birdMotion";
import { createSoilTrail } from "../soilMarks";
import { markerHeight } from "../growth";
import { anchorKey, placementKey, type BirdSpecies } from "../layout";
import { useReducedMotionPref } from "../motion";
import { unitCone, unitCylinder, unitSphere } from "../sharedAssets";

const MATERIAL = new THREE.MeshStandardMaterial({ roughness: 0.92 });
const GEOMETRY: Record<Primitive, THREE.BufferGeometry> = {
  sphere: unitSphere,
  cylinder: unitCylinder,
  cone: unitCone,
};
const PRIMITIVES: Primitive[] = ["sphere", "cylinder", "cone"];
const ADULT_SCALE: Record<BirdSpecies, number> = {
  chicken: 0.55,
  muscovy_duck: 0.6,
};

export interface BirdPose {
  stride: number;
  paddle: number;
  feeding: number;
  speed: number;
  modeled: boolean;
  initialized: boolean;
  matrix: THREE.Matrix4;
  visible: boolean;
  heading: number;
  trail?: ReturnType<typeof createSoilTrail>;
}

interface BirdFlockProps {
  exchange?: ExchangeView;
  refine?: boolean;
  integration: CoveIntegrationState;
  dynamicAnchors: Map<string, THREE.Vector3>;
}

/** Independently moving birds rendered as three shared primitive calls. */
export default function BirdFlock({
  integration,
  refine = true,
  dynamicAnchors,
  exchange,
}: BirdFlockProps) {
  const reduced = useReducedMotionPref();
  const parts = useMemo(() => {
    const local = new THREE.Object3D();
    return buildBirdParts().map((part) => {
      local.position.set(...part.position);
      local.rotation.set(...part.rotation);
      local.scale.set(...part.scale);
      local.updateMatrix();
      return { ...part, matrix: local.matrix.clone() };
    });
  }, []);
  const byPrimitive = useMemo(
    () =>
      Object.fromEntries(
        PRIMITIVES.map((primitive) => [
          primitive,
          parts.filter((part) => part.primitive === primitive),
        ]),
      ) as Record<Primitive, typeof parts>,
    [parts],
  );
  const birdPlacements = useMemo(
    () => [...new Set(parts.map((part) => part.placement))],
    [parts],
  );
  const poses = useMemo(
    () =>
      new Map<number, BirdPose>(
        birdPlacements.map((placement) => [
          placement.seed,
          {
            matrix: new THREE.Matrix4(),
            visible: false,
            stride: 0,
            paddle: 0,
            feeding: 0,
            speed: 0,
            modeled: false,
            initialized: false,
            heading: placement.swayPhase ?? placement.seed * 0.37,
            trail:
              placement.species === "chicken"
                ? createSoilTrail({
                    capacity: 6,
                    spacing: 0.26,
                    radius: 0.12,
                    lifetime: 2.5,
                  })
                : undefined,
          },
        ]),
      ),
    [birdPlacements],
  );
  useEffect(
    () => () => {
      for (const pose of poses.values()) pose.trail?.dispose();
    },
    [poses],
  );
  const refs = useRef<Record<Primitive, THREE.InstancedMesh | null>>({
    sphere: null,
    cylinder: null,
    cone: null,
  });
  const scratch = useMemo(
    () => ({
      root: new THREE.Object3D(),
      color: new THREE.Color(),
      matrix: new THREE.Matrix4(),
      hidden: new THREE.Matrix4().makeScale(0, 0, 0),
    }),
    [],
  );

  useLayoutEffect(() => {
    const color = new THREE.Color();
    for (const primitive of PRIMITIVES) {
      const mesh = refs.current[primitive];
      if (!mesh) continue;
      byPrimitive[primitive].forEach((part, index) => {
        mesh.setColorAt(index, color.set(part.color));
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }, [byPrimitive]);

  useLayoutEffect(
    () => () => {
      for (const placement of birdPlacements) {
        exchange?.anchors.delete(placementKey(placement));
        if (placement.hotspotId) {
          dynamicAnchors.delete(anchorKey(placement.hotspotId, 0));
        }
      }
    },
    [birdPlacements, dynamicAnchors, exchange],
  );

  useFrame(({ clock }, delta) => {
    birdPlacements.forEach((placement) => {
      const pose = poses.get(placement.seed)!;
      const present =
        integration.placements[placementKey(placement)] !== undefined;
      if (!present) {
        pose.visible = false;
        if (pose.trail) pose.trail.mesh.visible = false;
        return;
      }

      const t = clock.elapsedTime;
      const swim =
        placement.species === "muscovy_duck"
          ? duckPoseAt(placement, reduced ? 0 : t)
          : undefined;
      const { x, y, z, heading } = swim ?? chickenPoseAt(placement, t, reduced);
      pose.paddle = reduced ? 0 : (swim?.paddle ?? 0);
      pose.feeding = reduced ? 0 : (swim?.feeding ?? 0);
      if (heading !== undefined) {
        const turn = heading - pose.heading;
        pose.heading = pose.initialized
          ? pose.heading +
            Math.atan2(Math.sin(turn), Math.cos(turn)) *
              (1 - Math.exp(-8 * delta))
          : heading;
      }
      if (!swim && pose.initialized && !reduced) {
        const travel = Math.hypot(
          x - pose.matrix.elements[12],
          z - pose.matrix.elements[14],
        );
        pose.stride = (pose.stride + travel / 0.26) % 1;
        pose.speed = THREE.MathUtils.damp(
          pose.speed,
          Math.min(1, travel / Math.max(delta, 0.001) / 0.35),
          7,
          delta,
        );
      }
      pose.initialized = true;
      writeExchangeAnchor(
        exchange,
        placementKey(placement),
        x,
        y + markerHeight(placement) * 0.65,
        z,
      );
      if (pose.trail) {
        pose.trail.mesh.visible = !reduced;
        if (!reduced) pose.trail.advance(x, z, Math.min(delta, 0.05));
      }

      const size = (placement.scale ?? 1) * ADULT_SCALE[placement.species];
      scratch.root.position.set(x, y, z);
      scratch.root.rotation.set(
        0.12 * pose.feeding,
        pose.heading,
        0.022 * pose.paddle,
        "YXZ",
      );
      scratch.root.scale.setScalar(size);
      scratch.root.updateMatrix();
      pose.matrix.copy(scratch.root.matrix);
      pose.visible = true;

      if (placement.hotspotId) {
        const key = anchorKey(placement.hotspotId, 0);
        let anchor = dynamicAnchors.get(key);
        if (!anchor) {
          anchor = new THREE.Vector3();
          dynamicAnchors.set(key, anchor);
        }
        anchor.set(x, y + markerHeight(placement), z);
      }
    });

    for (const primitive of PRIMITIVES) {
      const mesh = refs.current[primitive];
      if (!mesh) continue;
      byPrimitive[primitive].forEach((part, index) => {
        const pose = poses.get(part.placement.seed);
        if (!pose?.visible || pose.modeled) {
          mesh.setMatrixAt(index, scratch.hidden);
          return;
        }
        scratch.matrix.multiplyMatrices(pose.matrix, part.matrix);
        mesh.setMatrixAt(index, scratch.matrix);
        mesh.setColorAt(
          index,
          tintReceptionColor(
            scratch.color.set(part.color),
            exchange?.receptions.get(placementKey(part.placement)),
          ),
        );
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.boundingSphere = null;
    }
  }, -0.5);

  const meshRef =
    (primitive: Primitive) => (mesh: THREE.InstancedMesh | null) => {
      refs.current[primitive] = mesh;
    };

  return (
    <group>
      {birdPlacements.map((p) => (
        <ModeledBird
          species={p.species === "chicken" ? "hen" : "duck"}
          key={p.seed}
          seed={p.seed}
          pose={poses.get(p.seed)!}
          refine={refine}
          reception={() => exchange?.receptions.get(placementKey(p))}
          onForage={exchange?.forageContact}
          reduced={reduced}
        />
      ))}
      {[...poses.entries()].map(([seed, pose]) =>
        pose.trail ? <primitive key={seed} object={pose.trail.mesh} /> : null,
      )}
      {PRIMITIVES.map((primitive) => (
        <instancedMesh
          key={primitive}
          ref={meshRef(primitive)}
          args={[GEOMETRY[primitive], MATERIAL, byPrimitive[primitive].length]}
          frustumCulled={false}
          raycast={() => null}
        />
      ))}
    </group>
  );
}
