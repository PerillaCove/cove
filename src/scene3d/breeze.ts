import type * as THREE from "three";
// Shared materials compile separately for each canvas, including its shadow pass.
const clocks = new WeakMap<THREE.WebGLRenderer, { value: number }>();
export function windClock(renderer: THREE.WebGLRenderer) {
  let clock = clocks.get(renderer);
  if (!clock) {
    clock = { value: 0 };
    clocks.set(renderer, clock);
  }
  return clock;
}

// One front travels inland from the inlet. Trunk motion and shader detail sample it in world space.
const rate = 0.83,
  across = -0.08,
  inland = 0.24;
export function breezeAt(x: number, z: number, seconds: number) {
  return Math.sin(seconds * rate - x * across - z * inland);
}
export const seaBreeze = /* glsl */ `
  float seaBreeze(vec2 point, float seconds) {
    return sin(seconds * ${rate} - dot(point, vec2(${across}, ${inland})));
  }
`;

// Instance origins differ between the centred reed cone and the ground-rooted garden.
export function bendStem(
  shader: Parameters<THREE.Material["onBeforeCompile"]>[0],
  renderer: THREE.WebGLRenderer,
  centred = false,
) {
  shader.uniforms.uWindTime = windClock(renderer);
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      `#include <common>
    uniform float uWindTime;
    ${seaBreeze}`,
    )
    .replace(
      "#include <project_vertex>",
      `#include <project_vertex>
    #ifdef USE_INSTANCING
      float rise = max(0.0, position.y ${centred ? "+ 0.5" : ""}) * length(instanceMatrix[1].xyz);
      float drift = seaBreeze(instanceMatrix[3].xz,uWindTime) * rise * rise * 0.07;
      gl_Position += projectionMatrix * viewMatrix * vec4(-0.32 * drift,0.0,drift,0.0);
    #endif`,
    );
}
