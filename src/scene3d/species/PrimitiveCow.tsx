import { tintReceptionColor } from "../elementalAppearance";
import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { CowMotionState } from "./cowMotion";
import type { Reception } from "../elementalAppearance";
import { useReducedMotionPref } from "../motion";
import { unitCone } from "../sharedAssets";
import { cowGaitAt, cowProportions } from "./cowGrowth";
import {
  COW_LEGS,
  COW_PARTS,
  cowInstanceSlot,
  cowPaintColor,
  cowPartCount,
  type CowLeg,
  type CowPartName,
  type CowPrimitive,
  type CowTint,
} from "./cowRig";

/** One material for every part; the paint is per instance. */
const RIG_MATERIAL = new THREE.MeshStandardMaterial({ roughness: 0.95 });
const LIMB_GEOMETRY = new THREE.CapsuleGeometry(1, 2, 2, 10);
LIMB_GEOMETRY.scale(1, 0.25, 1);
const RIG_GEOMETRY: Record<CowPrimitive, THREE.BufferGeometry> = {
  sphere: new THREE.SphereGeometry(1, 18, 12),
  cylinder: LIMB_GEOMETRY,
  cone: unitCone,
};
const PRIMITIVES: CowPrimitive[] = ["sphere", "cylinder", "cone"];

type PartNodes = Record<CowPartName, THREE.Object3D | null>;
const emptyPartNodes = (): PartNodes =>
  Object.fromEntries(COW_PARTS.map((entry) => [entry.name, null])) as PartNodes;

interface LegJoints {
  hip: THREE.Group | null;
  knee: THREE.Group | null;
}

/** A part hidden by any ancestor below the root leaves the rig. */
const isShown = (node: THREE.Object3D, root: THREE.Object3D): boolean => {
  for (let o: THREE.Object3D | null = node; o && o !== root; o = o.parent) {
    if (!o.visible) return false;
  }
  return true;
};

/**
 * Procedural cow posed from the proportion table: a calf is long-legged and
 * big-headed, the cow deep-barrelled with a dewlap and udder. Walks with a
 * four-beat gait whose stride scales with leg length, grazes head-down while
 * paused, flicks ears and swats its tail.
 *
 * The parts are invisible nodes in a joint hierarchy; each frame their
 * matrices are copied into three instanced meshes under the root
 * (cowRig.ts), which is what renders, casts shadows and takes clicks.
 */
export default function PrimitiveCow({
  motion,
  phase,
  tint,
  resting,
  reception,
}: {
  motion: CowMotionState;
  phase: number;
  tint: CowTint;
  resting: boolean;
  reception: () => Reception | undefined;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Group>(null);
  const neckRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const tailRef = useRef<THREE.Group>(null);
  const partsRef = useRef<PartNodes>(emptyPartNodes());
  const legsRef = useRef<Record<CowLeg, LegJoints>>({
    frontLeft: { hip: null, knee: null },
    frontRight: { hip: null, knee: null },
    backLeft: { hip: null, knee: null },
    backRight: { hip: null, knee: null },
  });
  const rigRef = useRef<Record<CowPrimitive, THREE.InstancedMesh | null>>({
    sphere: null,
    cylinder: null,
    cone: null,
  });
  // The raycast bounds are recomputed after the next pose is written.
  const boundsDirtyRef = useRef(true);

  const reduced = useReducedMotionPref();
  const scratch = useMemo(
    () => ({
      inverse: new THREE.Matrix4(),
      matrix: new THREE.Matrix4(),
      color: new THREE.Color(),
    }),
    [],
  );
  const proportions = useMemo(() => cowProportions(), []);

  // Initialize the paint before the first frame poses and tints the parts.
  useLayoutEffect(() => {
    const color = new THREE.Color();
    const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const entry of COW_PARTS) {
      const mesh = rigRef.current[entry.primitive];
      if (!mesh) continue;
      const slot = cowInstanceSlot(entry.name);
      mesh.setMatrixAt(slot, hidden);
      mesh.setColorAt(
        slot,
        color.set(cowPaintColor(tint, entry.paint, entry.name)),
      );
    }
    for (const primitive of PRIMITIVES) {
      const mesh = rigRef.current[primitive];
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }, [tint]);

  // Pose every part from the proportion table once at its established size.
  useLayoutEffect(() => {
    const p = proportions;
    const parts = partsRef.current;
    const hipHeight = p.upperLeg + p.lowerLeg;
    boundsDirtyRef.current = true;

    const setPose = (
      node: THREE.Object3D | null,
      pos: [number, number, number],
      scale: [number, number, number],
    ) => {
      if (!node) return;
      node.position.set(...pos);
      node.scale.set(...scale);
    };

    bodyRef.current?.position.setY(resting ? hipHeight * 0.3 : hipHeight);
    setPose(
      parts.chest,
      [0, p.barrelDepth * 0.05, p.bodyLength * 0.28],
      [p.barrelWidth * 0.5, p.barrelDepth * 0.5, p.bodyLength * 0.28],
    );
    setPose(
      parts.belly,
      [0, -p.barrelDepth * 0.02, 0],
      [p.barrelWidth * 0.55, p.barrelDepth * 0.52, p.bodyLength * 0.38],
    );
    setPose(
      parts.hip,
      [0, p.barrelDepth * 0.06, -p.bodyLength * 0.3],
      [p.barrelWidth * 0.48, p.barrelDepth * 0.48, p.bodyLength * 0.26],
    );
    setPose(
      parts.topline,
      [0, p.barrelDepth * 0.35, -p.bodyLength * 0.05],
      [p.barrelWidth * 0.4, p.barrelDepth * 0.22, p.bodyLength * 0.36],
    );

    neckRef.current?.position.set(0, p.barrelDepth * 0.3, p.bodyLength * 0.42);
    setPose(
      parts.neck,
      [0, p.neckLength * 0.32, p.neckLength * 0.32],
      [p.neckRadius, p.neckLength, p.neckRadius * 1.1],
    );
    headRef.current?.position.set(0, p.neckLength * 0.62, p.neckLength * 0.68);
    setPose(
      parts.skull,
      [0, 0, 0],
      [p.headLength * 0.42, p.headHeight * 0.5, p.headLength * 0.55],
    );
    setPose(
      parts.muzzle,
      [0, -p.headHeight * 0.25, p.headLength * 0.45],
      [p.headLength * 0.3, p.headHeight * 0.28, p.headLength * 0.32],
    );
    const eye = p.headLength * 0.05;
    setPose(
      parts.eyeLeft,
      [p.headLength * 0.3, p.headHeight * 0.12, p.headLength * 0.3],
      [eye, eye, eye],
    );
    setPose(
      parts.eyeRight,
      [-p.headLength * 0.3, p.headHeight * 0.12, p.headLength * 0.3],
      [eye, eye, eye],
    );
    setPose(
      parts.earLeft,
      [p.headLength * 0.45, p.headHeight * 0.3, -p.headLength * 0.05],
      [p.earLength * 0.5, p.earLength * 0.18, p.earLength * 0.28],
    );
    setPose(
      parts.earRight,
      [-p.headLength * 0.45, p.headHeight * 0.3, -p.headLength * 0.05],
      [p.earLength * 0.5, p.earLength * 0.18, p.earLength * 0.28],
    );
    const hornVisible = p.hornLength > 0;
    for (const horn of [parts.hornLeft, parts.hornRight]) {
      if (horn) horn.visible = hornVisible;
    }
    setPose(
      parts.hornLeft,
      [p.headLength * 0.22, p.headHeight * 0.65, -p.headLength * 0.12],
      [p.hornLength * 0.2, Math.max(p.hornLength, 1e-3), p.hornLength * 0.2],
    );
    setPose(
      parts.hornRight,
      [-p.headLength * 0.22, p.headHeight * 0.65, -p.headLength * 0.12],
      [p.hornLength * 0.2, Math.max(p.hornLength, 1e-3), p.hornLength * 0.2],
    );

    if (parts.dewlap) parts.dewlap.visible = p.dewlap > 0;
    setPose(
      parts.dewlap,
      [0, -p.barrelDepth * 0.12, p.bodyLength * 0.44],
      [
        p.barrelWidth * 0.2,
        Math.max(p.barrelDepth * 0.36 * p.dewlap, 1e-3),
        p.bodyLength * 0.14,
      ],
    );
    if (parts.udder) parts.udder.visible = p.udder > 0 && !resting;
    setPose(
      parts.udder,
      [0, -p.barrelDepth * 0.5, -p.bodyLength * 0.2],
      [
        Math.max(p.barrelWidth * 0.32 * p.udder, 1e-3),
        Math.max(p.barrelDepth * 0.28 * p.udder, 1e-3),
        Math.max(p.bodyLength * 0.16 * p.udder, 1e-3),
      ],
    );

    tailRef.current?.position.set(
      0,
      p.barrelDepth * 0.35,
      -p.bodyLength * 0.42,
    );
    setPose(
      parts.tail,
      [0, -p.tailLength * 0.5, -0.03],
      [p.legRadius * 0.4, p.tailLength, p.legRadius * 0.4],
    );
    setPose(
      parts.tuft,
      [0, -p.tailLength, -0.05],
      [p.legRadius * 0.7, p.legRadius * 1.4, p.legRadius * 0.7],
    );

    const legX = p.barrelWidth * 0.38;
    const legZ = p.bodyLength * 0.32;
    const legPositions: Record<CowLeg, [number, number]> = {
      frontLeft: [legX, legZ],
      frontRight: [-legX, legZ],
      backLeft: [legX, -legZ],
      backRight: [-legX, -legZ],
    };
    for (const key of COW_LEGS) {
      const leg = legsRef.current[key];
      const [x, z] = legPositions[key];
      leg.hip?.position.set(x, 0, z);
      if (leg.hip) leg.hip.visible = !resting;
      setPose(
        parts[`${key}Upper`],
        [0, -p.upperLeg * 0.5, 0],
        [p.legRadius, p.upperLeg, p.legRadius],
      );
      leg.knee?.position.set(0, -p.upperLeg, 0);
      setPose(
        parts[`${key}Lower`],
        [0, -p.lowerLeg * 0.5, 0],
        [p.legRadius * 0.85, p.lowerLeg, p.legRadius * 0.85],
      );
      setPose(
        parts[`${key}Hoof`],
        [0, -p.lowerLeg + p.legRadius * 0.5, 0],
        [p.legRadius * 1.15, p.legRadius * 1.1, p.legRadius * 1.2],
      );
    }
  }, [proportions, resting]);

  // Copies every posed part into its instance slot, in the root's space so
  // the instanced meshes ride the root's wander and heading.
  const writeRig = (root: THREE.Group) => {
    root.updateMatrixWorld(true);
    scratch.inverse.copy(root.matrixWorld).invert();
    for (const entry of COW_PARTS) {
      const node = partsRef.current[entry.name];
      const mesh = rigRef.current[entry.primitive];
      if (!node || !mesh) continue;
      if (isShown(node, root)) {
        scratch.matrix.multiplyMatrices(scratch.inverse, node.matrixWorld);
      } else {
        scratch.matrix.makeScale(0, 0, 0);
      }
      mesh.setMatrixAt(cowInstanceSlot(entry.name), scratch.matrix);
      mesh.setColorAt(
        cowInstanceSlot(entry.name),
        tintReceptionColor(
          scratch.color.set(cowPaintColor(tint, entry.paint, entry.name)),
          reception(),
        ),
      );
    }
    for (const primitive of PRIMITIVES) {
      const mesh = rigRef.current[primitive];
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      if (boundsDirtyRef.current) mesh.boundingSphere = null;
    }
    boundsDirtyRef.current = false;
  };

  useFrame(() => {
    const root = rootRef.current;
    if (!root) return;
    const state = motion;
    const t = state.time;
    if (reduced || resting) {
      if (resting && !reduced) {
        if (bodyRef.current) {
          bodyRef.current.scale.setScalar(
            1 + Math.sin(t * 0.9 + phase) * 0.012,
          );
        }
        if (neckRef.current) {
          neckRef.current.rotation.x = Math.sin(t * 0.18 + phase) * 0.08 - 0.1;
        }
      }
      writeRig(root);
      return;
    }

    const gait = cowGaitAt(state.stridePhase, state.moveBlend);
    for (const key of COW_LEGS) {
      const leg = legsRef.current[key];
      if (leg.hip) leg.hip.rotation.x = gait.hip[key];
      if (leg.knee) leg.knee.rotation.x = gait.knee[key];
    }
    if (bodyRef.current) {
      bodyRef.current.position.y =
        proportions.upperLeg + proportions.lowerLeg + gait.bodyBob;
    }

    // Head down to graze while paused, up while walking.
    if (neckRef.current) {
      neckRef.current.rotation.x = state.graze * 1.05 + gait.headBob;
    }

    // Ear flicks + tail swats in bursts.
    const parts = partsRef.current;
    const earFlick =
      Math.sin(t * 3.4 + phase) *
      Math.max(0, Math.sin(t * 0.31 + phase * 4.1)) ** 4;
    if (parts.earLeft) parts.earLeft.rotation.z = -0.45 - earFlick * 0.4;
    if (parts.earRight) parts.earRight.rotation.z = 0.45 + earFlick * 0.4;
    if (tailRef.current) {
      const envelope = Math.max(0, Math.sin(t * 0.45 + phase * 3.1));
      tailRef.current.rotation.z = Math.sin(t * 1.8 + phase) * envelope * 0.4;
    }

    writeRig(root);
  }, -0.4);

  const partRef = (name: CowPartName) => (node: THREE.Object3D | null) => {
    partsRef.current[name] = node;
  };
  const legRef =
    (key: CowLeg, joint: keyof LegJoints) => (node: THREE.Group | null) => {
      legsRef.current[key][joint] = node;
    };
  const rigMeshRef =
    (primitive: CowPrimitive) => (mesh: THREE.InstancedMesh | null) => {
      rigRef.current[primitive] = mesh;
    };

  return (
    <>
      <group ref={rootRef}>
        {PRIMITIVES.map((primitive) => (
          <instancedMesh
            key={primitive}
            ref={rigMeshRef(primitive)}
            args={[
              RIG_GEOMETRY[primitive],
              RIG_MATERIAL,
              cowPartCount(primitive),
            ]}
            castShadow
          />
        ))}

        <group ref={bodyRef}>
          <object3D ref={partRef("chest")} />
          <object3D ref={partRef("belly")} />
          <object3D ref={partRef("hip")} />
          <object3D ref={partRef("topline")} />
          <object3D ref={partRef("dewlap")} />
          <object3D ref={partRef("udder")} />

          <group ref={neckRef}>
            <object3D ref={partRef("neck")} rotation={[0.85, 0, 0]} />
            <group ref={headRef}>
              <object3D ref={partRef("skull")} />
              <object3D ref={partRef("muzzle")} />
              <object3D ref={partRef("eyeLeft")} />
              <object3D ref={partRef("eyeRight")} />
              <object3D ref={partRef("earLeft")} rotation={[0, 0, -0.45]} />
              <object3D ref={partRef("earRight")} rotation={[0, 0, 0.45]} />
              <object3D ref={partRef("hornLeft")} rotation={[0, 0, -0.5]} />
              <object3D ref={partRef("hornRight")} rotation={[0, 0, 0.5]} />
            </group>
          </group>

          {COW_LEGS.map((key) => (
            <group key={key} ref={legRef(key, "hip")}>
              <object3D ref={partRef(`${key}Upper`)} />
              <group ref={legRef(key, "knee")}>
                <object3D ref={partRef(`${key}Lower`)} />
                <object3D ref={partRef(`${key}Hoof`)} />
              </group>
            </group>
          ))}

          <group ref={tailRef}>
            <object3D ref={partRef("tail")} rotation={[0.14, 0, 0]} />
            <object3D ref={partRef("tuft")} />
          </group>
        </group>
      </group>
    </>
  );
}
