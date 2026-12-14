import { WorldGraphicsContext } from "./worldGraphicsContext";
import { useContext, useMemo, useEffect, useLayoutEffect, useRef } from "react";
import { visibleDiameter, showDetail } from "./screenDetail";
import { shoreStone } from "./shoreStone";
import * as THREE from "three";
import { COVE } from "./coast";
import { coastalRocks, type RockForm } from "./coastalRockModel";
import { coastalRockGeometry } from "./coastalRockGeometry";
import { hash01 } from "./determinism";
import type { LandscapeDetail } from "./quality";

const material = new THREE.MeshStandardMaterial({
  color: "#b9b6a6",
  roughness: 0.94,
});
material.onBeforeCompile = (shader) => {
  shader.uniforms.uSeaLevel = { value: COVE.waterLevel };
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      "#include <common>\nvarying vec3 vStonePosition;",
    )
    .replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      vStonePosition = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;`,
    );
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <roughnessmap_fragment>",
    `#include <roughnessmap_fragment>
    roughnessFactor = mix(0.38, roughnessFactor, smoothstep(uSeaLevel + 0.03, uSeaLevel + 0.48, vStonePosition.y));`,
  );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      `#include <common>
    varying vec3 vStonePosition;
    uniform float uSeaLevel;`,
    )
    .replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      float bedding = vStonePosition.y * 18.0 + sin(vStonePosition.x * 3.0) * 0.8 + sin(vStonePosition.z * 4.0) * 0.8;
      float grain = sin(dot(vStonePosition, vec3(83.1, 127.7, 91.3))) * sin(dot(vStonePosition, vec3(177.2, 67.1, 113.5)));
      float grainFade = 1.0 - smoothstep(0.015, 0.08, length(fwidth(vStonePosition)));
      float seam = pow(0.5 + 0.5 * sin(bedding), 32.0) * smoothstep(-0.2, 0.8, sin(vStonePosition.x * 5.0 + vStonePosition.z * 3.0));
      float mineral = sin(vStonePosition.x * 2.8 + vStonePosition.y * 1.3) * sin(vStonePosition.z * 3.1 - vStonePosition.y);
      float dry = smoothstep(uSeaLevel + 0.08, uSeaLevel + 0.65, vStonePosition.y);
      diffuseColor.rgb *= (0.94 - seam * 0.10 + mineral * 0.10 + grain * grainFade * 0.05) * mix(0.61, 1.0, dry);`,
    );
};
material.customProgramCacheKey = () => "scene3d-coastal-stone";
// Refine one stretch of bank at a time while keeping instanced draws.
const groups = new Map<string, typeof coastalRocks>();
for (const rock of coastalRocks) {
  const key = [
    rock.form,
    Math.floor(rock.x / 15),
    Math.floor(rock.z / 15),
  ].join("/");
  const batch = groups.get(key);
  if (batch) batch.push(rock);
  else groups.set(key, [rock]);
}

function RockBatch({
  form,
  surface,
  rocks,
  detail,
}: {
  form: RockForm;
  surface: THREE.MeshStandardMaterial;
  rocks: typeof coastalRocks;
  detail: LandscapeDetail;
}) {
  const world = useContext(WorldGraphicsContext);
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current!;
    const pose = new THREE.Object3D(),
      color = new THREE.Color();
    rocks.forEach((rock, index) => {
      pose.position.set(rock.x, rock.y, rock.z);
      pose.rotation.set(
        (hash01(rock.seed + 3.5) - 0.5) * 0.23,
        rock.rotation,
        (hash01(rock.seed + 5.8) - 0.5) * 0.29,
      );
      pose.scale.set(...rock.scale);
      pose.updateMatrix();
      mesh.setMatrixAt(index, pose.matrix);
      color.setScalar(0.9 + hash01(rock.seed + 7) * 0.1);
      mesh.setColorAt(index, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
    mesh.computeBoundingSphere();
    return () => mesh.dispose();
  }, [rocks]);
  useEffect(() => {
    const mesh = ref.current!;
    const base = coastalRockGeometry(form);
    let loaded: THREE.BufferGeometry | undefined;
    let requested = false,
      detailed = false,
      nextCheck = 0,
      active = true;
    const point = new THREE.Vector3();
    mesh.onAfterRender = (renderer, _scene, camera) => {
      if (renderer.getRenderTarget() || performance.now() < nextCheck) return;
      nextCheck = performance.now() + 150;
      const height = renderer.domElement.clientHeight;
      let largest = 0;
      for (const rock of rocks) {
        const pixels = visibleDiameter(
          camera,
          point.set(rock.x, rock.y, rock.z),
          Math.max(...rock.scale),
          height,
        );
        largest = Math.max(largest, pixels);
      }
      if (largest >= (detail === "full" ? 104 : 150)) world?.refineCoast();
      detailed = showDetail(largest, detail === "full" ? 160 : 210, detailed);
      if (detailed && !requested && !loaded) {
        requested = true;
        shoreStone().then(
          (forms) => {
            if (active) loaded = forms.get(form);
          },
          () => {},
        );
      }
      const geometry = detailed && loaded ? loaded : base;
      if (mesh.geometry !== geometry) {
        mesh.geometry = geometry;
        mesh.computeBoundingSphere();
      }
    };
    return () => {
      active = false;
      mesh.geometry = base;
      mesh.computeBoundingSphere();
      mesh.onAfterRender = () => {};
    };
  }, [form, rocks, detail, world]);
  return (
    <instancedMesh
      ref={ref}
      args={[undefined, surface, rocks.length]}
      geometry={coastalRockGeometry(form)}
      castShadow
      receiveShadow
    />
  );
}

export default function CoastalRocks({ detail }: { detail: LandscapeDetail }) {
  const world = useContext(WorldGraphicsContext);
  const surface = useMemo(() => {
    if (!world) return material;
    const stone = material.clone();
    stone.onBeforeCompile = material.onBeforeCompile;
    stone.customProgramCacheKey = material.customProgramCacheKey;
    world.surfaces.refine(stone, true);
    return stone;
  }, [world]);
  useEffect(
    () => () => {
      if (surface !== material) surface.dispose();
    },
    [surface],
  );
  return (
    <group dispose={null}>
      {Array.from(groups, ([key, rocks]) => (
        <RockBatch
          key={key}
          form={rocks[0].form}
          rocks={rocks}
          detail={detail}
          surface={surface}
        />
      ))}
    </group>
  );
}
