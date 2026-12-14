import * as THREE from "three";
import * as species from "./species/materials";
import { reliefNormal, type WorldTexture } from "./worldTexture";

// Poly Haven Bark Brown 02 (CC0). The scan's height is packed into its alpha channel.
// https://polyhaven.com/a/bark_brown_02
const barkSurface = /* glsl */ `
  vec2 wrap = vec2(p.x + 0.67 * p.z, p.y);
  vec4 bark = texture2D(uBark, wrap * vec2(0.91,0.68));
  float weathering = dot(bark.rgb, vec3(0.28,0.56,0.16));
  diffuseColor.rgb *= mix(1.0, clamp(0.52 + 2.8 * weathering, 0.53, 1.7), uBarkReady);
  diffuseColor.rgb += uBarkReady * bark.rgb * 0.075;
  float groove = smoothstep(0.12,0.63,bark.a);
  roughnessFactor = mix(roughnessFactor, 0.97 - 0.22 * groove, uBarkReady);
  float relief = bark.a * 0.056 * uBarkReady;`;

const leafSurface = /* glsl */ `
  float side = abs(p.x);
  float midrib = 1.0 - smoothstep(0.001, 0.009 + fwidth(p.x), side);
  float field = p.z * 11.0 - side * (6.5 - 1.7 * p.z) + 2.0 * side * side;
  float vein = 1.0 - smoothstep(0.005, 0.055 + fwidth(field), abs(fract(field) - 0.5));
  float resolved = 1.0 - smoothstep(0.025, 0.14, fwidth(field));
  diffuseColor.rgb *= 0.85 + 0.13 * p.z + (0.18 * midrib + 0.10 * vein) * resolved;
  diffuseColor.rgb += vec3(0.055,0.048,0.014) * midrib * resolved;
  float ribs = (0.0038 * midrib + 0.0009 * vein) * resolved;
  roughnessFactor = max(0.32,roughnessFactor - 26.0 * ribs);
  float relief = ribs;`;

const podSurface = /* glsl */ `
  float relief = 0.0025 * (skinTone - 1.0);
  roughnessFactor = clamp(roughnessFactor - 0.26 * (skinTone - 1.0),0.15,1.0);`;

/** Each variant retains the species' wind, renewal and color shaders. */
export function groveMaterials(
  bark: WorldTexture,
  surfaceDetail: { value: number },
) {
  const variants = new Map<
    THREE.MeshStandardMaterial,
    THREE.MeshStandardMaterial
  >();
  function surface(base: THREE.MeshStandardMaterial, detail: string) {
    const found = variants.get(base);
    if (found) return found;
    const material = base.clone();
    material.customProgramCacheKey = () =>
      base.customProgramCacheKey() + "-grove";
    material.onBeforeCompile = (shader, renderer) => {
      base.onBeforeCompile(shader, renderer);
      shader.uniforms.uSurfaceDetail = surfaceDetail;
      shader.uniforms.uBark = bark.map;
      shader.uniforms.uBarkReady = bark.blend;
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          uniform sampler2D uBark;
          uniform float uBarkReady;
          ${reliefNormal}`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
          vec3 p = vSurfacePoint;
          ${detail}
          normal = reliefNormal(normal, -vViewPosition, relief);`,
        );
    };
    variants.set(base, material);
    return material;
  }
  return {
    barkMaterial: (color: string) =>
      surface(species.barkMaterial(color), barkSurface),
    leafMaterial: (...args: Parameters<typeof species.leafMaterial>) =>
      surface(species.leafMaterial(...args), leafSurface),
    fruitMaterial: (...args: Parameters<typeof species.fruitMaterial>) =>
      surface(species.fruitMaterial(...args), podSurface),
    dispose: () => variants.forEach((material) => material.dispose()),
  };
}
