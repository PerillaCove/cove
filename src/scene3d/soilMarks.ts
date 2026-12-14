import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { terrainHeight } from "./terrain";

export type GroundHeight = (x: number, z: number) => number;
export const FLAT_GROUND: GroundHeight = () => 0;
const PATCH = new THREE.PlaneGeometry(2, 2, 2, 2).rotateX(-Math.PI / 2);

const MATERIAL = new THREE.MeshStandardMaterial({
  color: "#455334",
  roughness: 1,
  transparent: true,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
});
MATERIAL.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      `#include <common>
      attribute float strength;
      varying float vStrength;
      varying vec2 vMarkUv;`,
    )
    .replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      vStrength = strength;
      vMarkUv = uv * 2.0 - 1.0;`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      `#include <common>
      varying float vStrength;
      varying vec2 vMarkUv;`,
    )
    .replace(
      "#include <alphamap_fragment>",
      `#include <alphamap_fragment>
      float grain = sin(vMarkUv.x * 17.0 + sin(vMarkUv.y * 11.0))
                  * sin(vMarkUv.y * 19.0 + vMarkUv.x * 7.0);
      float edge = length(vMarkUv) + grain * 0.045;
      diffuseColor.a *= vStrength * (1.0 - smoothstep(0.3, 1.0, edge))
                     * (0.85 + grain * 0.15);
      if (diffuseColor.a < 0.002) discard;`,
    );
};
MATERIAL.customProgramCacheKey = () => "scene3d-soil-marks";

/** Small terrain-following patches share one lit material and one draw per batch. */
export function createSoilMarks(capacity: number, heightAt = FLAT_GROUND) {
  const geometry = mergeGeometries(
    Array.from({ length: Math.max(1, capacity) }, () => PATCH),
  )!;
  geometry.setDrawRange(0, capacity * PATCH.index!.count);
  const positions = geometry.getAttribute("position") as THREE.BufferAttribute;
  const strength = new THREE.BufferAttribute(
    new Float32Array(positions.count),
    1,
  );
  positions.setUsage(THREE.DynamicDrawUsage);
  strength.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("strength", strength);
  const mesh = new THREE.Mesh(geometry, MATERIAL);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.raycast = () => {};

  const setStrength = (slot: number, value: number) => {
    strength.array.fill(value, slot * 9, (slot + 1) * 9);
    strength.needsUpdate = true;
  };
  return {
    mesh,
    setStrength,
    clear() {
      strength.array.fill(0);
      strength.needsUpdate = true;
    },
    write(
      slot: number,
      x: number,
      z: number,
      radius: number,
      opacity: number,
      aspect = 1,
      angle = 0,
    ) {
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          const u = (col - 1) * radius;
          const v = (row - 1) * radius * aspect;
          const px = x + u * cos + v * sin;
          const pz = z - u * sin + v * cos;
          positions.setXYZ(
            slot * 9 + row * 3 + col,
            px,
            heightAt(px, pz) + 0.018,
            pz,
          );
        }
      }
      positions.needsUpdate = true;
      setStrength(slot, opacity);
    },
    dispose() {
      geometry.dispose();
    },
  };
}

interface SoilTrailOptions {
  capacity: number;
  spacing: number;
  radius: number;
  lifetime: number;
  contactCount?: number;
  bodyRadius?: number;
}

/** Footfall scuffs stay where they were made; pauses produce no new marks. */
export function createSoilTrail({
  capacity,
  spacing,
  radius,
  lifetime,
  contactCount = 0,
  bodyRadius = 0,
}: SoilTrailOptions) {
  const body = capacity + contactCount;
  const marks = createSoilMarks(body + (bodyRadius ? 1 : 0), terrainHeight);
  const contacts = Array.from({ length: contactCount }, () => ({
    x: NaN,
    z: NaN,
    strength: 0,
  }));
  const ages = new Float32Array(capacity).fill(lifetime);
  let cursor = 0;
  let lastX = Number.NaN;
  let lastZ = Number.NaN;
  let side = 1;
  return {
    mesh: marks.mesh,
    dispose: marks.dispose,
    shade(x: number, z: number, heading: number) {
      if (bodyRadius) marks.write(body, x, z, bodyRadius, 0.48, 1.85, heading);
    },
    contact(index: number, position: THREE.Vector3, grounded: boolean) {
      const previous = contacts[index];
      const strength = grounded ? 0.48 : 0.14;
      if (previous.x !== position.x || previous.z !== position.z) {
        marks.write(
          capacity + index,
          position.x,
          position.z,
          0.16,
          strength,
          1.12,
        );
        previous.x = position.x;
        previous.z = position.z;
      } else if (previous.strength !== strength) {
        marks.setStrength(capacity + index, strength);
      }
      previous.strength = strength;
    },
    advance(x: number, z: number, delta: number) {
      for (let slot = 0; slot < capacity; slot++) {
        ages[slot] = Math.min(lifetime, ages[slot] + delta);
        const progress = ages[slot] / lifetime;
        marks.setStrength(slot, 0.2 * (1 - progress) ** 2);
      }
      const distance = Math.hypot(x - lastX, z - lastZ);
      if (!Number.isFinite(distance) || distance > spacing * 8) {
        lastX = x;
        lastZ = z;
        return;
      }
      if (distance < spacing) return;
      const heading = Math.atan2(x - lastX, z - lastZ);
      marks.write(
        cursor,
        x + Math.cos(heading) * radius * side,
        z - Math.sin(heading) * radius * side,
        radius,
        0.2,
        1.5,
        heading,
      );
      ages[cursor] = 0;
      cursor = (cursor + 1) % capacity;
      side *= -1;
      lastX = x;
      lastZ = z;
    },
  };
}
