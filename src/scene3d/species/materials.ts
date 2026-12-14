import * as THREE from "three";
import { createFoliageMaterial } from "../foliageMaterial";
import type { FruitSurface, LeafSurface } from "./treeDefinition";

import { addSurfaceDetail } from "./surfaceDetail";

const barkMaterials = new Map<string, THREE.MeshStandardMaterial>();

export function barkMaterial(color: string) {
  let material = barkMaterials.get(color);
  if (!material) {
    material = addSurfaceDetail(
      new THREE.MeshStandardMaterial({
        color,
        roughness: 1,
        vertexColors: true,
      }),
      "bark",
    );
    barkMaterials.set(color, material);
  }
  return material;
}

// Explicit value keys let equal presets share resources, regardless of identity.
const leafMaterials = new Map<string, THREE.MeshStandardMaterial>();

/**
 * Two-colour leaf: the back face takes the species' underside colour (the
 * coppery flash of a durian leaf) and every card flutters on the shared
 * wind clock. Instance colour carries the per-leaf green.
 */
export function leafMaterial(
  style: LeafSurface,
  rolledBlade = false,
): THREE.MeshStandardMaterial {
  const key = JSON.stringify([
    style.back,
    style.mix,
    style.roughness,
    style.flutter,
    rolledBlade,
  ]);
  const existing = leafMaterials.get(key);
  if (existing) return existing;

  const material = createFoliageMaterial({
    roughness: style.roughness,
    backColor: new THREE.Color(style.back),
    backMix: style.mix,
    flutter: style.flutter,
    rolledBlade,
  });
  addSurfaceDetail(material, rolledBlade ? "bananaLeaf" : "leaf");
  leafMaterials.set(key, material);
  return material;
}

const fruitMaterials = new Map<string, THREE.MeshStandardMaterial>();

export function fruitMaterial(
  style: FruitSurface,
  driesOnTree = false,
): THREE.MeshStandardMaterial {
  const key = JSON.stringify([
    style.roughness,
    style.flatShading,
    style.bellColor,
    style.skin,
    driesOnTree,
  ]);
  const existing = fruitMaterials.get(key);
  if (existing) return existing;
  const material = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    roughness: style.roughness,
    flatShading: style.flatShading,
    vertexColors: style.skin === "durian" || style.skin === "pear",
  });
  const { bellColor } = style;
  if (bellColor !== undefined) {
    // The bunch geometry tags its bell; the bell keeps its own colour while
    // the instance colour ripens the fruit around it.
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uBellColor = { value: new THREE.Color(bellColor) };
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nattribute float part;\nvarying float vPart;",
        )
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvPart = part;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform vec3 uBellColor;\nvarying float vPart;",
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
          if (vPart > 1.5) diffuseColor.rgb = vec3(0.19, 0.26, 0.055);
          else if (vPart > 0.5) diffuseColor.rgb = uBellColor;
          else diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.086, 0.053, 0.026), -min(vPart, 0.0));`,
        );
    };
    material.customProgramCacheKey = () => "scene3d-fruit-banana";
  }
  if (driesOnTree) {
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float drying = clamp((1.0 - length(instanceMatrix[2].xyz) /
            max(0.00001, length(instanceMatrix[0].xyz))) / 0.27, 0.0, 1.0);
          float groove = cos(atan(position.z, position.x + 0.000001) * 10.0 + sin(position.y * 18.0));
          transformed.xz *= 1.0 - drying * (0.07 + 0.06 * groove) * smoothstep(0.08, 0.35, -position.y);
        #endif`,
      );
    };
    material.customProgramCacheKey = () => "cacao-husk";
  }
  addSurfaceDetail(material, style.skin ?? "fruit");
  fruitMaterials.set(key, material);
  return material;
}
