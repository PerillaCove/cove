import {
  buildGardenPlants,
  MAX_PLANTS,
  GARDEN_FORMS,
  type GardenForm,
} from "./gardenModel";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { hash01 } from "./determinism";
import { terrainHeight } from "./terrain";
import { createFoliageMaterial } from "./foliageMaterial";
import { gardenBloomGeometry, gardenStemGeometry } from "./gardenGeometry";

const PALETTES = [
  ["#f16972", "#ffb49c"],
  ["#ae64d4", "#df9ade"],
  ["#f4bd3f", "#fff1b5"],
  ["#e9539c", "#ffb4d0"],
  ["#fff3d9", "#f3c96b"],
  ["#9765d4", "#ceacf0"],
].map((pair) => pair.map((value) => new THREE.Color(value)));
const LEAF_GREEN = new THREE.Color("#57864a");
const LEAF_LIGHT = new THREE.Color("#8fa55b");
const LEAF_BURGUNDY = new THREE.Color("#83485d");
const BLOOM_MATERIAL = createFoliageMaterial({
  rooted: true,
  roughness: 0.75,
  backColor: new THREE.Color("#fff1dd"),
  backMix: 0.12,
});
const STEM_MATERIAL = createFoliageMaterial({
  rooted: true,
  roughness: 0.9,
});

export default function Garden({ detail = 1 }: { detail?: number }) {
  const bloomRefs = useRef<Record<GardenForm, THREE.InstancedMesh | null>>({
    open: null,
    cluster: null,
    spire: null,
  });
  const stemsRef = useRef<THREE.InstancedMesh>(null);
  const plants = useMemo(buildGardenPlants, []);

  useLayoutEffect(() => {
    const pose = new THREE.Object3D();
    const color = new THREE.Color();
    const nextCounts = { open: 0, cluster: 0, spire: 0, stems: 0 };
    for (const { x, z, seed, patch, form } of plants) {
      const blooms = bloomRefs.current[form];
      const stems = stemsRef.current;
      if (!blooms || !stems) continue;
      pose.position.set(x, terrainHeight(x, z), z);
      pose.rotation.set(
        (hash01(seed + 1) - 0.5) * 0.18,
        hash01(seed + 2) * Math.PI * 2,
        (hash01(seed + 3) - 0.5) * 0.18,
      );
      const size = 0.8 + hash01(seed + 4) * 0.65;
      pose.scale.setScalar(size);
      pose.updateMatrix();
      blooms.setMatrixAt(nextCounts[form], pose.matrix);
      const palette = PALETTES[patch % PALETTES.length];
      color.copy(palette[0]).lerp(palette[1], hash01(seed + 5) * 0.65);
      blooms.setColorAt(nextCounts[form]++, color);

      if (form === "spire") {
        pose.scale.y *= 1.3;
        pose.updateMatrix();
      }
      stems.setMatrixAt(nextCounts.stems, pose.matrix);
      color
        .copy(patch % 7 === 0 ? LEAF_BURGUNDY : LEAF_GREEN)
        .lerp(LEAF_LIGHT, hash01(seed + 6) * 0.25);
      stems.setColorAt(nextCounts.stems++, color);
    }
    for (const form of GARDEN_FORMS) {
      const mesh = bloomRefs.current[form];
      if (mesh) mesh.count = nextCounts[form];
    }
    if (stemsRef.current) stemsRef.current.count = nextCounts.stems;
    for (const mesh of [
      ...Object.values(bloomRefs.current),
      stemsRef.current,
    ]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }, [plants]);

  useEffect(() => {
    const meshes = [...Object.values(bloomRefs.current), stemsRef.current];
    return () => meshes.forEach((mesh) => mesh?.dispose());
  }, []);

  return (
    <group dispose={null}>
      {GARDEN_FORMS.map((form) => (
        <instancedMesh
          key={form}
          ref={(mesh) => {
            bloomRefs.current[form] = mesh;
          }}
          args={[undefined, BLOOM_MATERIAL, MAX_PLANTS / 3]}
          geometry={gardenBloomGeometry(form, detail)}
          frustumCulled={false}
          receiveShadow
          raycast={() => null}
        />
      ))}
      <instancedMesh
        ref={stemsRef}
        args={[gardenStemGeometry(), STEM_MATERIAL, MAX_PLANTS]}
        frustumCulled={false}
        receiveShadow
        raycast={() => null}
      />
    </group>
  );
}
