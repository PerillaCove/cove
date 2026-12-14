import { visibleDiameter, showDetail } from "./screenDetail";
import { bankRootGeometry, bankTrees } from "./woodedBanks";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  buildBackdropTrees,
  BACKDROP_ARCHETYPES,
  BACKDROP_FORMS,
  type BackdropArchetype,
  type BackdropTree,
} from "./backgroundForestModel";
import { backdropGeometry } from "./backgroundForestGeometry";
import { createSoilMarks } from "./soilMarks";
import { terrainHeight } from "./terrain";
import { createFoliageMaterial } from "./foliageMaterial";
import type { LandscapeDetail } from "./quality";

const WOOD_MATERIAL = new THREE.MeshStandardMaterial({ roughness: 1 });
const FOLIAGE_MATERIAL = createFoliageMaterial({
  roughness: 0.85,
  vertexColors: true,
  flutter: 0.32,
  backMix: 0.07,
  backColor: new THREE.Color("#4c8955"),
});
const TRUNK_NEAR = new THREE.Color("#574736"),
  TRUNK_FAR = new THREE.Color("#726c59");
const ROOT_BARK = new THREE.MeshStandardMaterial({
  color: TRUNK_NEAR,
  roughness: 1,
});
const CANOPY_NEAR = new THREE.Color("#3f7349"),
  CANOPY_FAR = new THREE.Color("#719580");

function BackdropBatch({
  trees,
  archetype,
  detail,
}: {
  trees: BackdropTree[];
  archetype: BackdropArchetype;
  detail: LandscapeDetail;
}) {
  const woodRef = useRef<THREE.InstancedMesh>(null),
    foliageRef = useRef<THREE.InstancedMesh>(null);
  const geometry = backdropGeometry(archetype, "reduced");
  useLayoutEffect(() => {
    const wood = woodRef.current!,
      foliage = foliageRef.current!;
    const pose = new THREE.Object3D(),
      color = new THREE.Color();
    trees.forEach((tree, index) => {
      const scale = tree.height / BACKDROP_FORMS[archetype].height;
      pose.position.set(tree.x, terrainHeight(tree.x, tree.z), tree.z);
      pose.rotation.set(tree.lean, tree.rotation, tree.lean * 0.45);
      pose.scale.set(scale * tree.crownScale, scale, scale * tree.crownScale);
      pose.updateMatrix();
      wood.setMatrixAt(index, pose.matrix);
      foliage.setMatrixAt(index, pose.matrix);
      color
        .copy(TRUNK_NEAR)
        .lerp(TRUNK_FAR, tree.depth * 0.7)
        .offsetHSL(tree.hueShift * 0.35, 0, 0);
      wood.setColorAt(index, color);
      color
        .copy(CANOPY_NEAR)
        .lerp(CANOPY_FAR, tree.depth * 0.65)
        .offsetHSL(tree.hueShift, 0, 0);
      foliage.setColorAt(index, color);
    });
    for (const mesh of [wood, foliage]) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
    }
    return () => {
      wood.dispose();
      foliage.dispose();
    };
  }, [trees, archetype]);
  useLayoutEffect(() => {
    // Refit each spatial batch after a tier switch; the geometry is shared.
    for (const mesh of [woodRef.current!, foliageRef.current!]) {
      mesh.computeBoundingSphere();
      mesh.boundingSphere!.radius += 0.2;
    }
  }, [geometry, trees]);
  useLayoutEffect(() => {
    const wood = woodRef.current!,
      foliage = foliageRef.current!;
    let near = false,
      nextCheck = 0;
    const centers = trees.map(
      (tree) =>
        new THREE.Vector3(
          tree.x,
          terrainHeight(tree.x, tree.z) + tree.height * 0.65,
          tree.z,
        ),
    );
    foliage.onAfterRender = (renderer, _scene, camera) => {
      if (renderer.getRenderTarget() || performance.now() < nextCheck) return;
      nextCheck = performance.now() + 200;
      const refine = trees.some((tree, i) =>
        showDetail(
          visibleDiameter(
            camera,
            centers[i],
            tree.height * 0.35,
            renderer.domElement.clientHeight,
          ),
          detail === "full" ? 170 : 300,
          near,
        ),
      );
      if (near === refine) return;
      near = refine;
      const forms = backdropGeometry(archetype, near ? "full" : "reduced");
      wood.geometry = forms.wood;
      foliage.geometry = forms.foliage;
      wood.computeBoundingSphere();
      foliage.computeBoundingSphere();
    };
    return () => {
      foliage.onAfterRender = () => {};
      wood.geometry = geometry.wood;
      foliage.geometry = geometry.foliage;
    };
  }, [trees, detail, archetype, geometry]);
  return (
    <group>
      <instancedMesh
        ref={woodRef}
        receiveShadow
        args={[undefined, WOOD_MATERIAL, trees.length]}
        geometry={geometry.wood}
        raycast={() => null}
      />
      <instancedMesh
        ref={foliageRef}
        receiveShadow
        args={[undefined, FOLIAGE_MATERIAL, trees.length]}
        geometry={geometry.foliage}
        raycast={() => null}
      />
    </group>
  );
}

/** Three shared crown forms batched by sector and refined together. */
export default function BackgroundForest({
  treeCount,
  detail,
}: {
  treeCount: number;
  detail: LandscapeDetail;
}) {
  const { groups, roots, shadows } = useMemo(() => {
    const trees = buildBackdropTrees(treeCount);
    trees.push(...bankTrees);
    const groups = BACKDROP_ARCHETYPES.flatMap((archetype) =>
      Array.from({ length: 4 }, (_, sector) => ({
        key: `${archetype}:${sector}`,
        archetype,
        trees: trees.filter(
          (tree) =>
            tree.archetype === archetype &&
            (tree.x >= 0 ? 1 : 0) + (tree.z >= 0 ? 2 : 0) === sector,
        ),
      })),
    ).filter((group) => group.trees.length);
    const bank = trees.filter((tree) => tree.depthBand === 0);
    const shadows = createSoilMarks(bank.length, terrainHeight);
    bank.forEach(({ x, z, height }, i) =>
      shadows.write(i, x, z, height * 0.22, 0.58),
    );
    return { groups, roots: bankRootGeometry(trees), shadows };
  }, [treeCount]);
  useEffect(
    () => () => {
      roots.dispose();
      shadows.dispose();
    },
    [roots, shadows],
  );
  return (
    <group dispose={null}>
      <primitive object={shadows.mesh} />
      <mesh
        geometry={roots}
        material={ROOT_BARK}
        receiveShadow
        raycast={() => null}
      />
      {groups.map((group) => (
        <BackdropBatch {...group} key={group.key} detail={detail} />
      ))}
    </group>
  );
}
