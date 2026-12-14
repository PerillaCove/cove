import * as THREE from "three";

import { worldTexture } from "./worldTexture";

// Grayscale relief from Poly Haven's CC0 Forest Ground 04 scan.
// https://polyhaven.com/a/forest_ground_04
export function createTerrainSurface() {
  const soil = worldTexture(
    "/cove/forest-floor.webp",
    true,
    THREE.NoColorSpace,
  );
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
  });
  const relief = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSoil = soil.map;
    shader.uniforms.uRelief = relief;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vSoil;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvSoil = position.xz / 3.2;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform sampler2D uSoil;\nuniform float uRelief;\nvarying vec2 vSoil;",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        if (uRelief > 0.001) {
          float grain = texture2D(uSoil, vSoil).r;
          vec3 litter = mix(vec3(0.58,0.42,0.29), vec3(1.26,1.18,0.89),smoothstep(0.2,0.68,grain));
          diffuseColor.rgb *= mix(vec3(1.0),litter * (1.0 + (grain - 0.5) * 1.7),uRelief);
        }`,
      );
  };
  return {
    material,
    prepare: soil.request,
    dispose() {
      material.dispose();
      soil.release();
    },
    advance(delta: number, full: boolean) {
      relief.value = THREE.MathUtils.damp(
        relief.value,
        full && soil.ready.value ? 1 : 0,
        2,
        delta,
      );
    },
  };
}
