import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { createLeafBladeGeometry } from "./organicGeometry";
import { GOLDEN_ANGLE } from "./determinism";

import { type GardenForm } from "./gardenModel";

const cache = new Map<string, THREE.BufferGeometry>();

// Only positions and normals are needed: stems and blades have different UVs.
const join = (parts: THREE.BufferGeometry[]) => {
  parts.forEach((part) => part.deleteAttribute("uv"));
  const geometry = mergeGeometries(parts, false)!;
  parts.forEach((part) => part.dispose());
  return geometry;
};

/** Three unscored flower silhouettes, each rooted at the same stem origin. */
export function gardenBloomGeometry(
  form: GardenForm,
  detail = 1,
): THREE.BufferGeometry {
  const level = detail < 0.5 ? 0.4 : detail < 1 ? 0.6 : 1;
  const key = `${form}:${level}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const parts: THREE.BufferGeometry[] = [];
  const petal = createLeafBladeGeometry([0, 0.85, 1, 0.25, 0], -0.15, 0.05);
  const blossom = (
    x: number,
    y: number,
    z: number,
    size: number,
    phase: number,
  ) => {
    for (let index = 0; index < 5; index += 1) {
      const blade = petal.clone();
      blade.scale(size * 0.8, size, size);
      blade.rotateY((index / 5) * Math.PI * 2 + phase);
      blade.translate(x, y, z);
      parts.push(blade);
    }
  };
  if (form === "open") {
    blossom(0, 0.85, 0, 0.34, 0);
  } else if (form === "cluster") {
    const florets = Math.max(3, Math.round(7 * level));
    for (let index = 0; index < florets; index += 1) {
      const angle = index * GOLDEN_ANGLE;
      const radius = Math.sqrt(index / florets) * 0.25;
      blossom(
        Math.cos(angle) * radius,
        0.9 - radius * 0.3,
        Math.sin(angle) * radius,
        0.14,
        angle,
      );
    }
  } else {
    const tiers = Math.max(3, Math.round(6 * level));
    for (let tier = 0; tier < tiers; tier += 1) {
      const height = tier / (tiers - 1);
      const angle = tier * GOLDEN_ANGLE;
      const size = 0.18 - height * 0.09;
      blossom(
        Math.cos(angle) * 0.025,
        0.58 + height * 0.525,
        Math.sin(angle) * 0.025,
        size,
        angle,
      );
    }
  }
  const geometry = join(parts);
  cache.set(key, geometry);
  return geometry;
}

/** Shared stems and leaves cost one draw across all three flower forms. */
export function gardenStemGeometry(): THREE.BufferGeometry {
  const cached = cache.get("stem");
  if (cached) return cached;
  const stem = new THREE.CylinderGeometry(0.012, 0.022, 0.85, 5, 1);
  stem.translate(0, 0.425, 0);
  const parts: THREE.BufferGeometry[] = [stem];
  for (let index = 0; index < 5; index += 1) {
    const leaf = createLeafBladeGeometry([0, 0.65, 0.8, 0], 0.35).clone();
    leaf.scale(0.24, 0.3, 0.36);
    leaf.rotateX(-0.4);
    leaf.rotateY(index * GOLDEN_ANGLE);
    leaf.translate(0, 0.15 + index * 0.105, 0);
    parts.push(leaf);
  }
  const geometry = join(parts);
  cache.set("stem", geometry);
  return geometry;
}
