import * as THREE from "three";
import { seaBreeze, bendStem, windClock } from "./breeze";

interface FoliageStyle {
  rooted?: boolean;
  rolledBlade?: boolean;
  roughness?: number;
  backColor?: THREE.Color;
  backMix?: number;
  flutter?: number;
  vertexColors?: boolean;
}

type FoliageShader = Parameters<THREE.Material["onBeforeCompile"]>[0];

function bendLeaves(
  shader: FoliageShader,
  renderer: THREE.WebGLRenderer,
  flutter: number,
  rolledBlade: boolean,
) {
  shader.uniforms.uWindTime = windClock(renderer);
  shader.uniforms.uFlutter = { value: flutter };
  const source = shader.vertexShader;
  shader.vertexShader = source
    .replace(
      "#include <common>",
      `#include <common>
        ${seaBreeze}
        uniform float uWindTime;
        uniform float uFlutter;
        ${rolledBlade ? "attribute float bladeAge; attribute vec4 bladeStrip;" : ""}`,
    )
    .replace(
      "#include <begin_vertex>",
      /* glsl */ `#include <begin_vertex>
        #ifdef USE_INSTANCING
          ${
            rolledBlade
              ? `
          float stretch = length(instanceMatrix[0].xyz) / max(0.00001, length(instanceMatrix[2].xyz));
          float roll = 1.0 - smoothstep(0.20, 1.0, stretch);
          float arc = position.x * 20.0 * roll;
          transformed.x = mix(position.x, sin(arc) * 0.058, roll);
          transformed.y = mix(position.y, (1.0 - cos(arc)) * 0.058, roll);
          vec2 exposure = fract(bladeStrip.xy + float(gl_InstanceID) * 0.618034);
          vec2 onset = 0.40 + 1.05 * exposure;
          vec2 tear = smoothstep(onset, onset + 0.28, vec2(bladeAge));
          float freeEdge = bladeStrip.z * mix(tear.x, tear.y, bladeStrip.w);
          float gust = sin(uWindTime * 1.3 + exposure.x * 11.0);
          transformed.y -= freeEdge * (0.045 + 0.085 * exposure.x + 0.035 * gust);
          transformed.z += bladeStrip.z * mix(tear.x, -tear.y, bladeStrip.w) * 0.039;
          `
              : ""
          }
          vec3 worldAnchor = (modelMatrix * instanceMatrix[3]).xyz;
          float front = seaBreeze(worldAnchor.xz, uWindTime - 0.18);
          float flutter = sin(uWindTime * 2.1 + worldAnchor.y * 1.7 + worldAnchor.x);
          float breeze = 0.042 * front + 0.014 * flutter * (0.7 + 0.3 * front);
          transformed.y += breeze * uFlutter * min(position.z * position.z, 1.0);
        #endif`,
    );
}

const canopyDepths = new Map<string, THREE.MeshDepthMaterial>();

/** The shadow silhouette follows the same wind and unfurling as the visible blade. */
export function canopyDepth(flutter: number, rolledBlade: boolean) {
  const key = String(flutter) + ":" + rolledBlade;
  let depth = canopyDepths.get(key);
  if (!depth) {
    depth = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
    });
    depth.onBeforeCompile = (shader, renderer) =>
      bendLeaves(shader, renderer, flutter, rolledBlade);
    depth.customProgramCacheKey = () =>
      rolledBlade ? "rolled-canopy-depth" : "canopy-depth";
    canopyDepths.set(key, depth);
  }
  return depth;
}

/** Shared thin-leaf light and breeze; every blade remains an opaque polygon. */
export function createFoliageMaterial({
  rooted = false,
  roughness = 0.8,
  backColor = new THREE.Color("#86a85c"),
  backMix = 0.2,
  rolledBlade = false,
  flutter = 0,
  vertexColors = false,
}: FoliageStyle = {}): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    roughness,
    side: THREE.DoubleSide,
    vertexColors,
  });
  material.onBeforeCompile = (shader, renderer) => {
    if (rooted) bendStem(shader, renderer);
    else bendLeaves(shader, renderer, flutter, rolledBlade);
    shader.uniforms.uBackColor = { value: backColor };
    shader.uniforms.uBackMix = { value: backMix };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec3 uBackColor;
        uniform float uBackMix;`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        if (!gl_FrontFacing) diffuseColor.rgb = mix(diffuseColor.rgb, uBackColor, uBackMix);`,
      )
      .replace(
        "#include <lights_fragment_end>",
        /* glsl */ `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          // The shadow-casting sun is the first directional light in Three.
          // A little light through the blade keeps backlit foliage from
          // reading as opaque metal, without another render pass.
          vec3 sun = directionalLights[0].direction;
          float throughLeaf = max(dot(-normal, sun), 0.0);
          float towardSun = pow(max(dot(normalize(vViewPosition), -sun), 0.0), 3.0);
          float rim = 1.0 - abs(dot(normal, normalize(vViewPosition)));
          float transmission = throughLeaf * (0.13 + 0.52 * towardSun + 0.24 * rim * rim);
          vec3 transmitted = mix(diffuseColor.rgb, uBackColor, uBackMix) * vec3(1.08, 1.0, 0.79);
          reflectedLight.directDiffuse += transmitted * directionalLights[0].color * transmission;
        #endif`,
      );
  };
  material.customProgramCacheKey = () =>
    rooted
      ? "scene3d-rooted"
      : rolledBlade
        ? "scene3d-banana-blade"
        : "scene3d-foliage";
  return material;
}
