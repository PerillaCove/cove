import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type {
  CoveIntegrationState,
  CoveSession,
} from "../integration/simulation";
import {
  createBeeFlight,
  type BeeTarget,
  type Point3,
} from "./biology/beeMotion";
import { pollinationTargets, type ExchangeView } from "./exchangePresentation";
import { tintReceptionColor } from "./elementalAppearance";
import { placementKey, type ScenePlacement } from "./layout";
import { useReducedMotionPref } from "./motion";
import { workerBody, closeWorkerBody, beeWing } from "./species/beeGeometry";
import { showDetail, visibleDiameter } from "./screenDetail";

const BODY_MATERIAL = new THREE.MeshStandardMaterial({
  color: "#ffffff",
  roughness: 0.76,
  vertexColors: true,
});
const WING_MATERIAL = new THREE.MeshStandardMaterial({
  color: "#ffffff",
  vertexColors: true,
  transparent: true,
  opacity: 0.58,
  depthWrite: false,
  roughness: 0.35,
  side: THREE.DoubleSide,
});
const WING_GEOMETRY = beeWing();
const FORWARD = new THREE.Vector3(0, 0, 1);
const VISUAL_SCALE = 0.28;

interface BeeColonyProps {
  refine?: boolean;
  placement: ScenePlacement;
  groundPosition: Point3;
  integration: CoveIntegrationState;
  session?: CoveSession;
  exchange?: ExchangeView;
  beeCount: number;
  dynamicAnchors: Map<string, THREE.Vector3>;
}

/** A readable colony representative; motion is kinematic and never drives biology. */
export default function BeeColony({
  refine = false,
  placement,
  groundPosition,
  integration,
  session,
  exchange,
  beeCount,
  dynamicAnchors,
}: BeeColonyProps) {
  const bodyRef = useRef<THREE.InstancedMesh>(null);
  const wingsRef = useRef<THREE.InstancedMesh>(null);
  const reducedMotion = useReducedMotionPref();
  const owner = placementKey(placement);
  const reading = integration.placements[owner];
  const active = Boolean(reading);
  const nest = useMemo<Point3>(
    () => [groundPosition[0], groundPosition[1] + 1.05, groundPosition[2]],
    [groundPosition],
  );
  const flights = useMemo(
    () =>
      Array.from({ length: beeCount }, (_, bee) =>
        createBeeFlight(nest, placement.seed + bee * 2.71),
      ),
    [beeCount, nest, placement.seed],
  );
  const targetCache = useMemo(
    () => ({ round: -1, targets: [] as BeeTarget[] }),
    [],
  );
  const scratch = useMemo(
    () => ({
      dummy: new THREE.Object3D(),
      color: new THREE.Color(),
      position: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      forward: new THREE.Quaternion(),
      local: new THREE.Vector3(),
      flap: new THREE.Quaternion(),
      angles: new THREE.Euler(0, 0, 0, "YXZ"),
    }),
    [],
  );

  const focusPoint = useMemo(() => new THREE.Vector3(...nest), [nest]);
  useEffect(() => {
    if (!placement.hotspotId || !active) return;
    dynamicAnchors.set(owner, focusPoint);
    return () => {
      dynamicAnchors.delete(owner);
    };
  }, [owner, dynamicAnchors, placement.hotspotId, active, focusPoint]);
  useFrame(({ camera, size }) => {
    const bodies = bodyRef.current;
    const wings = wingsRef.current;
    if (!bodies || !wings) return;
    if (!active) {
      bodies.count = 0;
      wings.count = 0;
      return;
    }

    const time = session ? session.current.round + session.progress : 0;
    if (exchange && targetCache.round !== session?.current.round) {
      targetCache.round = session?.current.round ?? 0;
      targetCache.targets = pollinationTargets(exchange.traces, owner);
    }
    const targets = targetCache.targets;
    let diameter = 0;
    let wingIndex = 0;
    for (let bee = 0; bee < beeCount; bee += 1) {
      const stationary =
        reducedMotion && targets.length
          ? targets[bee % targets.length]
          : undefined;
      const pose = stationary
        ? {
            position: stationary.position,
            tangent: [0, 0, 1] as Point3,
            visit: stationary.id,
            airborne: 0,
          }
        : flights[bee].sample(time, targets);
      if (pose.visit && exchange)
        exchange.visits.set(pose.visit, reducedMotion ? 0.5 : 1);
      scratch.position.set(...pose.position);
      if (!reducedMotion)
        scratch.position.y +=
          Math.sin(bee * 2.7 + time * 1.4) * 0.015 * pose.airborne;
      const nestDistance = Math.hypot(
        scratch.position.x - nest[0],
        scratch.position.y - nest[1],
        scratch.position.z - nest[2],
      );
      const perch = (1 - pose.airborne) * Math.max(0, 1 - 5 * nestDistance);
      if (perch > 0) {
        const heading = bee * 2.4 + placement.seed;
        scratch.position.x += perch * Math.cos(heading) * 0.074;
        scratch.position.z += perch * Math.sin(heading) * 0.074;
      }
      if (bee === 0) focusPoint.copy(scratch.position);
      if (refine)
        diameter = Math.max(
          diameter,
          visibleDiameter(
            camera,
            scratch.position,
            0.31 * VISUAL_SCALE,
            size.height,
          ),
        );
      scratch.tangent.set(...pose.tangent);
      scratch.tangent.y *= pose.airborne;
      if (scratch.tangent.lengthSq() < 1e-6) scratch.tangent.copy(FORWARD);
      scratch.tangent.normalize();
      const heading = Math.atan2(scratch.tangent.x, scratch.tangent.z);
      scratch.forward.setFromEuler(
        scratch.angles.set(-Math.asin(scratch.tangent.y), heading, 0),
      );
      scratch.dummy.position.copy(scratch.position);
      scratch.dummy.quaternion.copy(scratch.forward);
      scratch.dummy.scale.setScalar(VISUAL_SCALE);
      scratch.dummy.updateMatrix();
      bodies.setMatrixAt(bee, scratch.dummy.matrix);
      bodies.setColorAt(
        bee,
        tintReceptionColor(
          scratch.color.setRGB(1, 1, 1),
          exchange?.receptions.get(owner),
        ),
      );

      for (const side of [-1, 1]) {
        const wingPhase = reducedMotion
          ? 0.16
          : 0.16 * (1 - pose.airborne) +
            Math.sin(time * 18 + bee * 1.7) * 0.48 * pose.airborne;
        scratch.local
          .set(
            side * 0.053 * VISUAL_SCALE,
            0.088 * VISUAL_SCALE,
            -0.01 * VISUAL_SCALE,
          )
          .applyQuaternion(scratch.forward);
        scratch.dummy.position.copy(scratch.position).add(scratch.local);
        scratch.flap.setFromEuler(
          scratch.angles.set(
            0,
            side * (1.05 - 0.83 * pose.airborne),
            side < 0 ? Math.PI - wingPhase : wingPhase,
          ),
        );
        scratch.dummy.quaternion.copy(scratch.forward).multiply(scratch.flap);
        scratch.dummy.scale.setScalar(VISUAL_SCALE);
        scratch.dummy.updateMatrix();
        wings.setMatrixAt(wingIndex, scratch.dummy.matrix);
        wingIndex += 1;
      }
    }

    bodies.geometry =
      refine && showDetail(diameter, 17, bodies.geometry !== workerBody)
        ? closeWorkerBody()
        : workerBody;
    bodies.count = beeCount;
    wings.count = wingIndex;
    bodies.instanceMatrix.needsUpdate = true;
    wings.instanceMatrix.needsUpdate = true;
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    bodies.boundingSphere = null;
    wings.boundingSphere = null;
  }, -0.5);

  return (
    <group>
      <instancedMesh
        ref={bodyRef}
        args={[workerBody, BODY_MATERIAL, beeCount]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={wingsRef}
        args={[WING_GEOMETRY, WING_MATERIAL, beeCount * 2]}
        frustumCulled={false}
      />
    </group>
  );
}
