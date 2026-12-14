import { tintReception, type Receptions } from "./elementalAppearance";
import {
  buildGuildPlantParts,
  type PlantPart,
  type Primitive,
} from "./guildPlantModel";
import { useLayoutEffect, useMemo, useRef, type MutableRefObject } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { renewalPhase, renewalSize } from "../integration/renewal";
import { placementKey } from "./layout";
import { createLeafBladeGeometry } from "./organicGeometry";
import { terrainHeight } from "./terrain";
import { unitCylinder } from "./sharedAssets";
import { createFoliageMaterial } from "./foliageMaterial";

const STEM_MATERIAL = new THREE.MeshStandardMaterial({ roughness: 0.9 });
const LEAF_MATERIAL = createFoliageMaterial({ flutter: 0.25 });
const LEAF_GEOMETRY = createLeafBladeGeometry(
  [0.2, 1, 0.8, 0],
  0.22,
  0.12,
).clone();
// Guild parts use centred, half-extent scales; the kit blade starts at its petiole.
LEAF_GEOMETRY.translate(0, 0, -0.5);
LEAF_GEOMETRY.scale(2, 2, 2);
const GEOMETRY: Record<Primitive, THREE.BufferGeometry> = {
  stem: unitCylinder,
  leaf: LEAF_GEOMETRY,
};
const PRIMITIVES: Primitive[] = ["stem", "leaf"];

interface GuildPlantingsProps {
  receptions?: Receptions;
  smoothRotationsRef: MutableRefObject<Record<string, number>>;
}

/** One two-draw-call planting layer for the clearing's productive guild. */
export default function GuildPlantings({
  receptions,
  smoothRotationsRef,
}: GuildPlantingsProps) {
  const parts = useMemo(buildGuildPlantParts, []);
  const byPrimitive = useMemo(
    () =>
      Object.fromEntries(
        PRIMITIVES.map((primitive) => [
          primitive,
          parts.filter((part) => part.primitive === primitive),
        ]),
      ) as Record<Primitive, PlantPart[]>,
    [parts],
  );
  const refs = useRef<Record<Primitive, THREE.InstancedMesh | null>>({
    stem: null,
    leaf: null,
  });

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (const primitive of PRIMITIVES) {
      const mesh = refs.current[primitive];
      if (!mesh) continue;
      byPrimitive[primitive].forEach((part, index) => {
        const growth = 1;
        const groundY = terrainHeight(part.position[0], part.position[2]);
        dummy.position.set(
          part.position[0],
          groundY + (part.position[1] - groundY) * growth,
          part.position[2],
        );
        dummy.rotation.set(...part.rotation);
        dummy.scale.set(
          part.scale[0] * Math.max(growth, 1e-4),
          part.scale[1] * Math.max(growth, 1e-4),
          part.scale[2] * Math.max(growth, 1e-4),
        );
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
        mesh.setColorAt(index, color.set(part.color));
      });
      mesh.count = byPrimitive[primitive].length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.boundingSphere = null;
    }
  }, [byPrimitive]);

  const leafPoses = useMemo(
    () =>
      byPrimitive.leaf.map((part) => {
        const dummy = new THREE.Object3D();
        dummy.position.set(...part.position);
        dummy.rotation.set(...part.rotation);
        dummy.scale.set(...part.scale);
        dummy.updateMatrix();
        return {
          key: placementKey(part.placement),
          ground: terrainHeight(part.position[0], part.position[2]),
          matrix: dummy.matrix.elements.slice(),
          rotation: Number.NaN,
          color: new THREE.Color(part.color).toArray(),
          tint: 0,
          element: "",

          offset: part.renewalOffset ?? 0,
        };
      }),
    [byPrimitive],
  );

  useFrame(() => {
    const mesh = refs.current.leaf;
    if (!mesh) return;
    const matrices = mesh.instanceMatrix.array;
    let changed = false;
    let colorsChanged = false;
    const colors = mesh.instanceColor!.array as Float32Array;
    leafPoses.forEach((pose, index) => {
      const rotation = smoothRotationsRef.current[pose.key] ?? 0;
      const receipt = receptions?.get(pose.key);
      const tint = receipt?.strength ?? 0;
      const element = receipt?.element ?? "";
      if (tint !== pose.tint || element !== pose.element) {
        pose.tint = tint;
        pose.element = element;
        colors.set(pose.color, index * 3);
        tintReception(colors, index * 3, 1, receipt);
        colorsChanged = true;
      }
      if (rotation === pose.rotation) return;
      pose.rotation = rotation;
      const growth =
        0.65 + 0.35 * renewalSize(renewalPhase(rotation, pose.offset));
      const offset = index * 16;
      for (let i = 0; i < 12; i++)
        matrices[offset + i] = pose.matrix[i] * growth;
      matrices[offset + 13] =
        pose.ground + (pose.matrix[13] - pose.ground) * growth;
      changed = true;
    });
    if (changed) mesh.instanceMatrix.needsUpdate = true;
    if (colorsChanged) mesh.instanceColor!.needsUpdate = true;
  });

  const meshRef =
    (primitive: Primitive) => (mesh: THREE.InstancedMesh | null) => {
      refs.current[primitive] = mesh;
    };

  return (
    <group>
      {PRIMITIVES.map((primitive) => (
        <instancedMesh
          key={primitive}
          ref={meshRef(primitive)}
          args={[
            GEOMETRY[primitive],
            primitive === "leaf" ? LEAF_MATERIAL : STEM_MATERIAL,
            byPrimitive[primitive].length,
          ]}
          frustumCulled={false}
          receiveShadow
          raycast={() => null}
        />
      ))}
    </group>
  );
}
