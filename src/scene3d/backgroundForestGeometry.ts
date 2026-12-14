import * as THREE from "three";
import {
  BACKDROP_FORMS,
  BACKDROP_ARCHETYPES,
  type BackdropArchetype,
} from "./backgroundForestModel";
import { createAxes, addLaterals } from "./species/branching";
import { evaluateSkeleton } from "./species/skeleton";
import { buildWoodLayout, writeWood } from "./species/wood";
import {
  buildLeafSlots,
  prepareLeafInstances,
  writePreparedLeafInstances,
  type LeafParams,
} from "./species/leaves";
import { makeRng, GOLDEN_ANGLE } from "./species/rng";
import { createLeafBladeGeometry } from "./organicGeometry";
import type { LandscapeDetail } from "./quality";

function buildSkeleton(archetype: BackdropArchetype, detail: LandscapeDetail) {
  const form = BACKDROP_FORMS[archetype];
  const rng = makeRng(701 + BACKDROP_ARCHETYPES.indexOf(archetype) * 37);
  const { axes, add } = createAxes();
  const trunk = add({
    parent: -1,
    kind: "trunk",
    storey: 0,
    attachAt: 0,
    azimuth: 0,
    elevation: Math.PI / 2,
    sagPerMetre: 0,
    maxLength: form.height * 0.9,
    maxRadius: form.height * 0.022,
    flatten: [1, 1],
    rings: detail === "full" ? 10 : 5,
    sides: detail === "full" ? 10 : 6,
  });
  for (let tier = 0; tier < form.tiers; tier++) {
    const crownFraction = tier / form.tiers;
    const height =
      form.height *
      (form.crownStart + crownFraction * (0.94 - form.crownStart));
    for (let limb = 0; limb < form.limbs; limb++) {
      const bearing = tier * GOLDEN_ANGLE + (limb * Math.PI * 2) / form.limbs;
      // A windward shoulder and a sheltered shoulder give each rotated crown a silhouette.
      const shelter = 0.5 + 0.5 * Math.cos(bearing - 0.5);
      const reach =
        (0.71 + 0.54 * shelter) *
        form.reach *
        Math.sqrt(Math.sin((0.2 + crownFraction * 0.75) * Math.PI)) *
        rng.range(0.69, 1.04);
      const branch = add({
        parent: trunk.id,
        kind: "limb",
        storey: tier,
        attachAt: height + rng.range(-0.035, 0.035) * form.height,
        azimuth: bearing + rng.range(-0.39, 0.39),
        elevation:
          0.15 +
          crownFraction * 0.49 +
          (1 - shelter) * 0.16 +
          rng.range(-0.17, 0.17),
        sagPerMetre: 0.055,
        maxLength: reach,
        maxRadius: 0.055 + reach * 0.018,
        flatten: [1, 1],
        rings: detail === "full" ? 5 : 3,
        sides: detail === "full" ? 6 : 4,
      });
      addLaterals(
        add,
        branch,
        "sub",
        {
          attachments: [0.34, 0.58, 0.82],
          azimuth: 0.8,
          elevation: 0.15,
          sagPerMetre: 0.08,
          length: reach * 0.4,
          radiusRatio: 0.44,
          rings: 3,
          sides: 4,
        },
        (sub) =>
          addLaterals(add, sub, "twig", {
            attachments: [0.42, 0.83],
            azimuth: -0.8,
            elevation: 0.12,
            sagPerMetre: 0.1,
            length: reach * 0.21,
            radiusRatio: 0.4,
            rings: 2,
            sides: 3,
          }),
      );
    }
  }
  return { axes };
}

/** Bake the species kit's leaf poses directly into typed arrays, once per template. */
function bakeLeaves(
  blade: THREE.BufferGeometry,
  matrices: Float32Array,
  colors: Float32Array,
  count: number,
) {
  const source = blade.getAttribute("position"),
    normals = blade.getAttribute("normal");
  const vertices = source.count;
  const positions = new Float32Array(count * vertices * 3),
    normal = positions.slice(),
    color = positions.slice();
  const indices = new Uint32Array(count * blade.index!.count);
  const matrix = new THREE.Matrix4(),
    normalMatrix = new THREE.Matrix3(),
    point = new THREE.Vector3();
  for (let leaf = 0; leaf < count; leaf++) {
    matrix.fromArray(matrices, leaf * 16);
    // Interior leaf clusters receive less sky; preserve the gradient in both meshes.
    const height = matrices[leaf * 16 + 13];
    const reach = Math.hypot(
      matrices[leaf * 16 + 12],
      matrices[leaf * 16 + 14],
    );
    const skylight =
      0.28 + 0.72 * THREE.MathUtils.smoothstep(height + reach * 1.25, 1, 12);
    normalMatrix.getNormalMatrix(matrix);
    for (let v = 0; v < vertices; v++) {
      const offset = (leaf * vertices + v) * 3;
      point
        .fromBufferAttribute(source, v)
        .applyMatrix4(matrix)
        .toArray(positions, offset);
      point
        .fromBufferAttribute(normals, v)
        .applyMatrix3(normalMatrix)
        .normalize()
        .toArray(normal, offset);
      for (let channel = 0; channel < 3; channel++)
        color[offset + channel] = colors[leaf * 3 + channel] * skylight;
    }
    for (let i = 0; i < blade.index!.count; i++)
      indices[leaf * blade.index!.count + i] =
        leaf * vertices + blade.index!.getX(i);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

const cache = new Map<
  string,
  { wood: THREE.BufferGeometry; foliage: THREE.BufferGeometry }
>();
export function backdropGeometry(
  archetype: BackdropArchetype,
  detail: LandscapeDetail,
) {
  const key = `${archetype}:${detail}`;
  const existing = cache.get(key);
  if (existing) return existing;
  const form = BACKDROP_FORMS[archetype],
    skeleton = buildSkeleton(archetype, detail);
  const poses = evaluateSkeleton(skeleton),
    layout = buildWoodLayout(skeleton);
  const positions = new Float32Array(layout.vertexCount * 3),
    normals = positions.slice();
  writeWood(skeleton, poses, layout, positions, normals);
  const wood = new THREE.BufferGeometry();
  wood.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  wood.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  wood.setIndex(new THREE.BufferAttribute(layout.index, 1));
  wood.computeBoundingSphere();
  const leaves: LeafParams = {
    hostKinds: ["limb", "sub", "twig"],
    cardsPerMetre: 16,
    terminalFraction: 0.65,
    terminalFractionByKind: { twig: 1 },
    populationLimit: 1250,
    size: form.leafSize,
    aspect: 0.68,
    sizeJitter: 0.35,
    holdElevation: -0.08,
    elevationJitter: 0.45,
    sideAngle: 1.1,
    sideJitter: 0.4,
    rollJitter: 0.6,
    forwardLean: 0.25,
    minVitality: 0.5,
    color: [0.76, 0.96, 0.74],
    youngColor: [0.94, 1, 0.66],
    colorJitter: 0.18,
    flush: null,
  };
  const slots = buildLeafSlots(skeleton, leaves, makeRng(173));
  // Established, unscored trees, not 84 additional renewal simulations.
  slots.forEach((slot) => {
    slot.phaseOffset = 0.6;
  });
  const prepared = prepareLeafInstances(skeleton, poses, slots, leaves);
  const matrices = new Float32Array(prepared.length * 16),
    colors = new Float32Array(prepared.length * 3);
  const count = writePreparedLeafInstances(
    prepared,
    0,
    leaves,
    matrices,
    colors,
  );
  const blade =
    detail === "full"
      ? createLeafBladeGeometry([0, 0.85, 0.7, 0], 0.08, 0.09)
      : createLeafBladeGeometry([0, 1, 0], 0.08, 0);
  const geometry = {
    wood,
    foliage: bakeLeaves(blade, matrices, colors, count),
  };
  cache.set(key, geometry);
  return geometry;
}
