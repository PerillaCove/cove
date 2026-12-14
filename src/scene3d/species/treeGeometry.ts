import type { LeafShape, TreeAppearance } from "./treeDefinition";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  createBananaLeafGeometry,
  createDurianGeometry,
  createLeafBladeGeometry,
  createPearLeafGeometry,
} from "../organicGeometry";
import { hash01 } from "./rng";
import { bananaBunch } from "./bananaFruit";
import { pearFruit } from "./pearFruit";
import type { AxisPose, Skeleton } from "./skeleton";
import {
  buildWoodLayout,
  matureBoundingRadius,
  writeWood,
  type WoodLayout,
} from "./wood";

/**
 * three.js side of the species kit: typed arrays the pure writers fill,
 * wrapped as geometries. Leaf cards and fruit are shared per species and
 * cached; each tree owns its wood, including the banana’s renewing stems.
 */

export interface WoodHandle {
  geometry: THREE.BufferGeometry;
  layout: WoodLayout;
  positions: Float32Array;
  normals: Float32Array;
  targetPositions: Float32Array;
  targetNormals: Float32Array;
  moving: boolean;
  boundingRadius: number;
}

export function createWoodGeometry(skeleton: Skeleton): WoodHandle {
  const layout = buildWoodLayout(skeleton);
  const positions = new Float32Array(layout.vertexCount * 3);
  const normals = new Float32Array(layout.vertexCount * 3);
  const geometry = new THREE.BufferGeometry();
  const positionAttribute = new THREE.BufferAttribute(positions, 3);
  positionAttribute.setUsage(THREE.DynamicDrawUsage);
  const normalAttribute = new THREE.BufferAttribute(normals, 3);
  normalAttribute.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", positionAttribute);
  geometry.setAttribute("normal", normalAttribute);
  const tones = new Uint8Array(layout.vertexCount * 3).fill(255);
  for (const axis of skeleton.axes) {
    if (axis.parent >= 0 && axis.maxRadius < 0.035) continue;
    const start = layout.axisVertexOffset[axis.id];
    for (let ring = 0; ring < axis.rings; ring++) {
      const height = ring / (axis.rings - 1);
      for (let side = 0; side < axis.sides; side++) {
        const angle = (side * 2 * Math.PI) / axis.sides;
        const offset = (start + ring * axis.sides + side) * 3;
        const phase = angle + axis.azimuth + skeleton.seed;
        if (axis.kind === "pseudostem") {
          const overlap =
            0.5 + 0.5 * Math.cos(3 * angle - 4 * height + axis.azimuth);
          const dry = (1 - height) ** 1.4 * overlap;
          tones[offset] = 233 + 20 * dry;
          tones[offset + 1] = 244 - 140 * dry - 42 * overlap ** 6;
          tones[offset + 2] = 210 - 106 * dry;
        } else {
          const flute =
            0.5 + 0.5 * Math.cos(3 * phase + 2 * height + Math.sin(phase));
          const socket =
            axis.parent >= 0
              ? 0.26 * (1 - height) ** 4
              : 0.08 * (1 - height) ** 2;
          const shade = (0.72 + 0.2 * flute + 0.08 * height) * (1 - socket);
          tones[offset] = 255 * shade;
          tones[offset + 1] = 249 * shade;
          tones[offset + 2] = 238 * shade;
        }
      }
    }
  }
  geometry.setAttribute(
    "color",
    new THREE.Uint8BufferAttribute(tones, 3, true),
  );
  geometry.setIndex(new THREE.BufferAttribute(layout.index, 1));
  // The fixed sphere contains the tree throughout renewal, so culling never
  // has to be recomputed after an update.
  const boundingRadius = matureBoundingRadius(skeleton);
  geometry.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(0, 0, 0),
    boundingRadius,
  );
  geometry.boundingBox = new THREE.Box3(
    new THREE.Vector3(-boundingRadius, -boundingRadius, -boundingRadius),
    new THREE.Vector3(boundingRadius, boundingRadius, boundingRadius),
  );
  return {
    geometry,
    layout,
    positions,
    normals,
    boundingRadius,
    targetPositions: positions.slice(),
    targetNormals: normals.slice(),
    moving: false,
  };
}

export function updateWood(
  handle: WoodHandle,
  skeleton: Skeleton,
  poses: AxisPose[],
  smooth = false,
): void {
  writeWood(
    skeleton,
    poses,
    handle.layout,
    handle.targetPositions,
    handle.targetNormals,
  );
  handle.moving = true;
  if (!smooth) advanceWood(handle, 0, true);
}

/** Blend only the buffers between queued targets; no skeleton evaluation per frame. */
export function advanceWood(
  handle: WoodHandle,
  deltaSeconds: number,
  immediate = false,
): void {
  if (!handle.moving) return;
  const blend = immediate ? 1 : 1 - Math.exp(-18 * Math.max(0, deltaSeconds));
  let remaining = 0;
  for (let index = 0; index < handle.positions.length; index += 1) {
    const distance = handle.targetPositions[index] - handle.positions[index];
    handle.positions[index] += distance * blend;
    handle.normals[index] +=
      (handle.targetNormals[index] - handle.normals[index]) * blend;
    remaining = Math.max(remaining, Math.abs(distance) * (1 - blend));
  }
  if (remaining < 1e-4) {
    handle.positions.set(handle.targetPositions);
    handle.normals.set(handle.targetNormals);
    handle.moving = false;
  }
  handle.geometry.attributes.position.needsUpdate = true;
  handle.geometry.attributes.normal.needsUpdate = true;
}

// Fixed representatives retain the clearing's authored shapes in any load order.
const JACKFRUIT_SHAPE_SEEDS = [0, 37, 83] as const;

const sharedGeometry = new Map<string, THREE.BufferGeometry>();

const cached = (
  key: string,
  build: () => THREE.BufferGeometry,
): THREE.BufferGeometry => {
  let geometry = sharedGeometry.get(key);
  if (!geometry) {
    geometry = build();
    sharedGeometry.set(key, geometry);
  }
  return geometry;
};

/**
 * Leaf cards in the instance frame: petiole at the origin, blade along +Z
 * for one unit, width one unit across X, normal +Y. Opaque polygons, so
 * no alpha sorting and correct shadows.
 */
export function createLeafCardGeometry(shape: LeafShape): THREE.BufferGeometry {
  if (shape.kind === "banana")
    return createBananaLeafGeometry(shape.seed, shape);
  if (shape.kind === "pear")
    return createPearLeafGeometry(shape.widths, shape.droop, shape.fold);
  return createLeafBladeGeometry(shape.widths, shape.droop, shape.fold);
}

/**
 * Fruit in the instance frame: stalk top at the origin, the fruit hanging
 * one unit along -Y.
 */
export function createFruitGeometry(
  species: TreeAppearance["fruitShape"],
  seed: number,
  fine = false,
): THREE.BufferGeometry {
  if (species === "pear") {
    return cached(`fruit:pear:${fine}`, () => pearFruit(fine));
  }
  if (species === "durian") {
    return cached(`fruit:durian:${seed % 5}:${fine}`, () => {
      const body = createDurianGeometry(seed % 5, fine).clone();
      body.scale(0.42, 0.42, 0.42);
      body.translate(0, -0.65, 0);
      // The spiky body is non-indexed and unmapped; the stalk must match
      // for the merge.
      const stalk = new THREE.LatheGeometry(
        [
          [0.079, -0.31],
          [0.061, -0.243],
          [0.042, -0.133],
          [0.047, -0.047],
          [0.066, -0.018],
          [0.045, 0],
          [0, 0],
        ].map(([r, y]) => new THREE.Vector2(r, y)),
        fine ? 14 : 7,
      ).toNonIndexed();
      stalk.deleteAttribute("uv");
      const positions = stalk.attributes.position;
      const tones = new Uint8Array(positions.count * 3);
      for (let i = 0; i < positions.count; i++) {
        const y = positions.getY(i);
        positions.setX(i, positions.getX(i) + 0.035 * Math.sin(-y * 11));
        tones.set([143, 106, 72], i * 3);
      }
      stalk.setAttribute(
        "color",
        new THREE.Uint8BufferAttribute(tones, 3, true),
      );
      stalk.computeVertexNormals();
      const merged = mergeGeometries([body, stalk]);
      body.dispose();
      stalk.dispose();
      return merged;
    });
  }

  if (species === "jackfruit") {
    const variant = ((seed % 3) + 3) % 3;
    const shapeSeed = JACKFRUIT_SHAPE_SEEDS[variant];
    return cached(`fruit:jackfruit:${variant}`, () => {
      // Knobbly ovoid on a short stout stalk.
      const body = new THREE.SphereGeometry(1, 8, 6);
      const positions = body.attributes.position;
      const v = new THREE.Vector3();
      for (let i = 0; i < positions.count; i += 1) {
        v.fromBufferAttribute(positions, i);
        v.multiplyScalar(1 + (hash01(shapeSeed * 3.7 + i * 1.3) - 0.5) * 0.1);
        positions.setXYZ(i, v.x * 0.62, v.y, v.z * 0.62);
      }
      body.scale(0.45, 0.45, 0.45);
      body.translate(0, -0.65, 0);
      body.computeVertexNormals();
      const stalk = new THREE.CylinderGeometry(0.05, 0.06, 0.25, 5);
      stalk.translate(0, -0.12, 0);
      const merged = mergeGeometries([body, stalk]);
      body.dispose();
      stalk.dispose();
      return merged;
    });
  }

  if (species === "banana")
    return cached(`fruit:banana:${fine}`, () => bananaBunch(fine));

  return cached("fruit:cacao", () => {
    // Ridged pod: a lathe profile blunt at the peduncle, pointed below.
    // Sample the authored pod's shoulder, stem socket and blossom tip at
    // fewer rings so the close-up resolves without changing its silhouette.
    const points = [
      [0.002, -1],
      [0.127, -0.89],
      [0.205, -0.78],
      [0.26, -0.66],
      [0.29, -0.53],
      [0.3, -0.4],
      [0.23, -0.19],
      [0.08, -0.1],
      [0.026, -0.06],
      [0.011, 0],
    ].map(([radius, height]) => new THREE.Vector2(radius, height));
    const pod = new THREE.LatheGeometry(points, 20);
    const positions = pod.attributes.position;
    for (let i = 0; i < positions.count; i += 1) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      const theta = Math.atan2(z, x);
      // Ten ridges, alternately deep and shallow.
      const ridge =
        1 + 0.06 * Math.cos(theta * 10) + 0.05 * Math.cos(theta * 5);
      positions.setX(i, x * ridge + 0.046 * (-positions.getY(i)) ** 3);
      positions.setZ(i, z * ridge * 0.94);
    }
    pod.computeVertexNormals();
    return pod;
  });
}
