import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { GOLDEN_ANGLE, hash01 } from "./sharedAssets";
import { createLeafSprayGeometry } from "./organicGeometry";
import { terrainHeight } from "./terrain";
import { useFoliageSway } from "./motion";
import { createFoliageMaterial } from "./foliageMaterial";

const LEAF_MATERIAL = createFoliageMaterial({ vertexColors: true });
const LEAF = new THREE.Color("#54923a");
const LEAF_LIGHT = new THREE.Color("#6fae45");

const TUFT_COUNT = 10;
const PATCH_SPREAD = 2.6;

interface TuftSpec {
  offset: [number, number];
  rotationY: number;
  scale: number;
  light: boolean;
}

const buildTufts = (seed: number): TuftSpec[] =>
  Array.from({ length: TUFT_COUNT }, (_, i) => {
    const angle = i * GOLDEN_ANGLE + hash01(seed + i) * 0.6;
    const radius = PATCH_SPREAD * Math.sqrt((i + 0.4) / TUFT_COUNT);
    return {
      offset: [Math.cos(angle) * radius, Math.sin(angle) * radius],
      rotationY: hash01(seed + i + 5) * Math.PI * 2,
      scale: 0.55 + hash01(seed + i + 13) * 0.5,
      light: hash01(seed + i + 19) < 0.5,
    };
  });

interface PeanutPatchProps {
  position: [number, number, number];
  /** World-space base used while this patch sits inside a positioned growth group. */
  terrainOrigin?: [number, number, number];
  swayPhase?: number;
}

/** Dense low ground-cover patch; flowering is shared with the biological model. */
export default function PeanutPatch({
  position,
  terrainOrigin = position,
  swayPhase = 0,
}: PeanutPatchProps) {
  const patchRef = useRef<THREE.Group>(null);
  const leavesRef = useRef<THREE.InstancedMesh>(null);
  useFoliageSway(patchRef, swayPhase, 0.01);

  const seed = useMemo(() => Math.abs(swayPhase) * 3.1 + 5, [swayPhase]);
  const clumpGeometry = useMemo(() => createLeafSprayGeometry(seed), [seed]);
  const tufts = useMemo(() => buildTufts(seed), [seed]);

  useLayoutEffect(() => {
    const leaves = leavesRef.current;
    if (!leaves) return;

    const dummy = new THREE.Object3D();
    tufts.forEach((tuft, index) => {
      const worldX = terrainOrigin[0] + tuft.offset[0];
      const worldZ = terrainOrigin[2] + tuft.offset[1];
      const localY = terrainHeight(worldX, worldZ) - terrainOrigin[1];

      dummy.position.set(
        tuft.offset[0],
        localY + 0.14 * tuft.scale,
        tuft.offset[1],
      );
      dummy.rotation.set(0, tuft.rotationY, 0);
      dummy.scale.set(0.42 * tuft.scale, 0.2 * tuft.scale, 0.42 * tuft.scale);
      dummy.updateMatrix();
      leaves.setMatrixAt(index * 2, dummy.matrix);
      leaves.setColorAt(index * 2, tuft.light ? LEAF_LIGHT : LEAF);

      const lobe = new THREE.Vector3(0.24, -0.04, 0.12).applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        tuft.rotationY,
      );
      dummy.position.set(
        tuft.offset[0] + lobe.x * tuft.scale,
        localY + 0.1 * tuft.scale,
        tuft.offset[1] + lobe.z * tuft.scale,
      );
      dummy.rotation.set(0, tuft.rotationY + 2.4, 0);
      dummy.scale.set(0.28 * tuft.scale, 0.15 * tuft.scale, 0.28 * tuft.scale);
      dummy.updateMatrix();
      leaves.setMatrixAt(index * 2 + 1, dummy.matrix);
      leaves.setColorAt(index * 2 + 1, tuft.light ? LEAF : LEAF_LIGHT);
    });

    leaves.instanceMatrix.needsUpdate = true;
    if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
    leaves.boundingSphere = null;
  }, [terrainOrigin, tufts]);

  return (
    <group position={position}>
      <group ref={patchRef}>
        <instancedMesh
          ref={leavesRef}
          args={[clumpGeometry, LEAF_MATERIAL, TUFT_COUNT * 2]}
          castShadow
          frustumCulled={false}
        />
      </group>
    </group>
  );
}
