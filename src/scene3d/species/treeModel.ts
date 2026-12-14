import { canopyDepth } from "../foliageMaterial";
import { tintReception, type Reception } from "../elementalAppearance";
import { FLAT_GROUND, type GroundHeight } from "../soilMarks";
import type { TreeAppearance } from "./treeDefinition";
import * as THREE from "three";
import { getSceneCapability } from "./capabilities";
import { durianLanding, type DurianCrop } from "./durianLanding";
import { rotationAdvance } from "../../integration/renewal";
import { fruitStateAt, fruitAttachment } from "./fruit";
import { buildTreeOrgans } from "./treeOrgans";
import type { FruitParams, FruitSlot } from "./fruit";
import { createLeafSystem, type LeafSystemSpec } from "./leafSystem";
import * as speciesMaterials from "./materials";
import { makeRng } from "./rng";
import { evaluateSkeleton, type AxisPose, type Skeleton } from "./skeleton";
import {
  createFruitGeometry,
  createLeafCardGeometry,
  createWoodGeometry,
  advanceWood,
  updateWood,
} from "./treeGeometry";
import { cross, normalize, rotateAround, type Vec3 } from "./vec";

export interface TreeSpec {
  skeleton: Skeleton;
  leaves: LeafSystemSpec;
  fruit: FruitParams;
  appearance: TreeAppearance;
  fruitColors: { unripe: string; ripe: string };
}

export interface TreeModel {
  group: THREE.Group;
  wood: THREE.Mesh;
  fruit: THREE.InstancedMesh;
  skeleton: Skeleton;
  rotations: number;
  onLanding?: (x: number, z: number, size: number) => void;
  applyRotation(rotations: number, deferPose?: boolean): void;
  tick(
    deltaSeconds: number,
    reducedMotion: boolean,
    rotations?: number,
    reception?: Reception,
  ): void;
  setQuality(leafDetail: number, leafShadows: boolean): void;
  dispose(): void;
}

const DRY_HUSK = new THREE.Color("#593b2f");
const SIDE: Vec3 = [1, 0, 0];

export function createTreeModel(
  spec: TreeSpec,
  groundHeight: GroundHeight = FLAT_GROUND,
  crop?: DurianCrop,
  materials = speciesMaterials,
): TreeModel {
  const { skeleton } = spec;
  const { appearance } = spec;
  // Each sucker has its own footing on the bank, including its leaves and bunch.
  for (const axis of skeleton.axes) {
    if (axis.parent < 0 && axis.offset) {
      const [x, , z] = axis.offset;
      const y = groundHeight(x, z);
      axis.offset = [x, y, z];
      if (axis.kind === "pseudostem") {
        const end = groundHeight(
          x + axis.maxLength * Math.cos(axis.azimuth),
          z + axis.maxLength * Math.sin(axis.azimuth),
        );
        axis.groundInclination = Math.atan2(end - y, axis.maxLength);
      }
    }
  }
  const fruitColors = {
    unripe: new THREE.Color(spec.fruitColors.unripe),
    ripe: new THREE.Color(spec.fruitColors.ripe),
  };
  const rng = makeRng(skeleton.seed);
  const organs = buildTreeOrgans(skeleton, spec.leaves, spec.fruit);

  const wood = createWoodGeometry(skeleton);
  const woodMesh = new THREE.Mesh(
    wood.geometry,
    materials.barkMaterial(appearance.bark),
  );
  woodMesh.castShadow = true;
  woodMesh.receiveShadow = true;

  const leafSystem = createLeafSystem(
    spec.leaves,
    skeleton,
    rng.fork(1),
    organs.leaves,
  );
  const blade = createLeafCardGeometry(appearance.leafShape);
  // Each banana crown advances independently, including when two views share a species.
  const bladeAge =
    leafSystem.bladeAge &&
    new THREE.InstancedBufferAttribute(leafSystem.bladeAge, 1).setUsage(
      THREE.DynamicDrawUsage,
    );
  const leafGeometry = bladeAge
    ? blade.clone().setAttribute("bladeAge", bladeAge)
    : blade;
  const leaves = new THREE.InstancedMesh(
    leafGeometry,
    materials.leafMaterial(
      appearance.leafSurface,
      appearance.leafShape.kind === "banana",
    ),
    leafSystem.capacity,
  );
  leaves.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  leaves.instanceColor = new THREE.InstancedBufferAttribute(
    new Float32Array(leafSystem.capacity * 3),
    3,
  );
  leaves.instanceColor.setUsage(THREE.DynamicDrawUsage);
  leaves.customDepthMaterial = canopyDepth(
    appearance.leafSurface.flutter,
    appearance.leafShape.kind === "banana",
  );
  leaves.count = 0;
  leaves.castShadow = true;
  leaves.receiveShadow = materials !== speciesMaterials;
  leaves.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(0, 0, 0),
    wood.boundingRadius,
  );

  const fruitSlots = organs.fruit;
  const fruit = new THREE.InstancedMesh(
    createFruitGeometry(appearance.fruitShape, skeleton.seed),
    materials.fruitMaterial(
      appearance.fruitSurface,
      spec.fruit.fate === "dryOnTree",
    ),
    Math.max(1, fruitSlots.length),
  );
  fruit.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  fruit.instanceColor = new THREE.InstancedBufferAttribute(
    new Float32Array(Math.max(1, fruitSlots.length) * 3),
    3,
  );
  fruit.instanceColor.setUsage(THREE.DynamicDrawUsage);
  fruit.count = 0;
  fruit.castShadow = true;
  fruit.receiveShadow = true;
  fruit.boundingSphere = new THREE.Sphere(
    new THREE.Vector3(0, 0, 0),
    wood.boundingRadius,
  );

  fruit.geometry.computeBoundingBox();
  const fruitBounds = fruit.geometry.boundingBox!;
  const restingRadius = Math.max(fruitBounds.max.x, -fruitBounds.min.x);
  const group = new THREE.Group();
  group.add(woodMesh, leaves, fruit);
  const poses: AxisPose[] = [];
  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  let rotations = Number.NaN;
  let fruitRotation = Number.NaN;
  let leafDetail = 1;
  let posedRotation = Number.NaN;
  let fruitReducedMotion = false;
  let receipt: Reception | undefined;
  let receiptStrength = 0;
  let receiptElement: Reception["element"] | undefined;

  const writeLeaves = (at: number): void => {
    leaves.count = leafSystem.write(
      poses,
      at,
      leaves.instanceMatrix.array as Float32Array,
      leaves.instanceColor!.array as Float32Array,
      leafDetail,
    );
    tintReception(
      leaves.instanceColor!.array as Float32Array,
      0,
      leaves.count,
      receipt,
    );
    if (bladeAge) bladeAge.needsUpdate = true;
    leaves.instanceMatrix.needsUpdate = true;
    leaves.instanceColor!.needsUpdate = true;
  };

  // Only the durian releases husked fruit through this tree model.
  const view = crop && Symbol();
  const landings: ReturnType<typeof durianLanding>[] = [];
  const maxAdvance = rotationAdvance(
    [1],
    getSceneCapability(skeleton.species).rhythm,
  );
  let movingFruit = false;
  const writeFruit = (
    reducedMotion: boolean,
    at = rotations,
    delta = 0,
  ): void => {
    const resuming = crop && crop.view !== view;
    if (crop) crop.view = view;
    const advance = at - fruitRotation;
    const playing =
      delta > 0 && advance >= 0 && advance <= delta * maxAdvance + 1e-7;
    movingFruit = false;
    const params = spec.fruit;
    const array = fruit.instanceMatrix.array as Float32Array;
    const colors = fruit.instanceColor!.array as Float32Array;

    fruitSlots.forEach((slot: FruitSlot, count) => {
      const state = fruitStateAt(skeleton, slot, at, params);
      const returning = state.stage === "dropping" || state.stage === "fallen";
      if (!returning) crop?.releases.delete(count);
      if (!returning || !playing || reducedMotion) landings[count]?.reset();
      const axis = skeleton.axes[slot.axisId];
      const pose = poses[slot.axisId];
      if (
        state.stage === "none" ||
        pose.length <= 0 ||
        (!axis.renewal && pose.length < slot.atMetres)
      ) {
        matrix.makeScale(0, 0, 0).toArray(array, count * 16);
        return;
      }
      const { anchor, hang } = fruitAttachment(axis, pose, slot, params);
      const size =
        params.size *
        state.size *
        slot.sizeJitter *
        (axis.renewal ? pose.length / axis.maxLength : 1);

      let yAxis: Vec3 = [-hang[0], -hang[1], -hang[2]];
      if (returning) {
        const fullSize = params.size * slot.sizeJitter;
        const path = (landings[count] ??= durianLanding(
          anchor,
          yAxis,
          slot.yaw,
          fullSize,
          restingRadius,
          -fruitBounds.min.y,
          groundHeight,
        ));
        // A seek samples the crop directly. A released husk keeps falling even
        // if the local exchange stops advancing while the fruit is in the air.
        const progress =
          reducedMotion || state.stage === "fallen" ? 1 : state.t;
        const turn = Math.floor(at + slot.stagger);
        const saved = crop?.releases.get(count);
        const resumeAt =
          resuming && saved?.turn === turn ? saved.seconds : undefined;
        const landed = path.pose(
          progress,
          size,
          playing && !reducedMotion ? delta : 0,
          advance > 0,
          resumeAt,
        );
        if (crop) {
          const elapsed = path.elapsed;
          if (elapsed === undefined) crop.releases.delete(count);
          else if (saved?.turn === turn) saved.seconds = elapsed;
          else crop.releases.set(count, { turn, seconds: elapsed });
        }
        if (landed.hit && !reducedMotion)
          model.onLanding?.(path.contactX, path.contactZ, fullSize);
        movingFruit ||= landed.moving;
        anchor[1] = landed.y;
        yAxis = landed.up;
      }

      const reference = SIDE;
      const xAxis = normalize(cross(reference, yAxis), SIDE);
      const spun = rotateAround(xAxis, yAxis, slot.yaw * 2);
      const spunZ = cross(spun, yAxis);
      const filling = state.stage === "growing" ? state.size : 1;
      const breadth =
        appearance.fruitShape === "cacao" ? 1 + 0.17 * Math.sin(slot.yaw) : 1;
      const girth = size * breadth * (0.54 + 0.46 * filling);
      const dryness = state.stage === "drying" ? state.t : 0;
      const depth = girth * (1 - 0.27 * dryness);
      matrix.set(
        spun[0] * girth,
        yAxis[0] * size,
        spunZ[0] * depth,
        anchor[0],
        spun[1] * girth,
        yAxis[1] * size,
        spunZ[1] * depth,
        anchor[1],
        spun[2] * girth,
        yAxis[2] * size,
        spunZ[2] * depth,
        anchor[2],
        0,
        0,
        0,
        1,
      );
      matrix.toArray(array, count * 16);
      color.copy(fruitColors.unripe).lerp(fruitColors.ripe, state.ripeness);
      if (dryness) color.lerp(DRY_HUSK, dryness);
      colors[count * 3] = color.r;
      colors[count * 3 + 1] = color.g;
      colors[count * 3 + 2] = color.b;
    });

    fruit.count = fruitSlots.length;
    fruit.instanceMatrix.needsUpdate = true;
    fruit.instanceColor!.needsUpdate = true;
    fruitRotation = at;
    fruitReducedMotion = reducedMotion;
  };

  const model: TreeModel = {
    group,
    wood: woodMesh,
    fruit,
    skeleton,
    get rotations() {
      return rotations;
    },
    applyRotation(next, deferPose = false) {
      const initialized = Number.isFinite(rotations);
      rotations = next;
      // A reading is a target, never another writer of the frame pose.
      if (deferPose && initialized) return;
      if (!initialized || leafSystem.renewingStructure) {
        evaluateSkeleton(skeleton, next, poses);
        updateWood(wood, skeleton, poses);
      }
      writeLeaves(rotations);
      posedRotation = rotations;
      writeFruit(false);
    },
    tick(deltaSeconds, reducedMotion, smoothRotation = rotations, reception) {
      if (!Number.isFinite(rotations)) return;
      const tintChanged =
        receiptStrength !== (reception?.strength ?? 0) ||
        receiptElement !== reception?.element;
      receipt = reception;
      receiptStrength = reception?.strength ?? 0;
      receiptElement = reception?.element;
      advanceWood(wood, deltaSeconds, reducedMotion);
      if (smoothRotation !== posedRotation || tintChanged) {
        if (leafSystem.renewingStructure) {
          evaluateSkeleton(skeleton, smoothRotation, poses);
          updateWood(wood, skeleton, poses);
        }
        writeLeaves(smoothRotation);
        posedRotation = smoothRotation;
      }
      if (
        crop?.view !== view ||
        movingFruit ||
        smoothRotation !== fruitRotation ||
        reducedMotion !== fruitReducedMotion
      )
        writeFruit(reducedMotion, smoothRotation, deltaSeconds);
    },
    setQuality(nextDetail, leafShadows) {
      leaves.castShadow = leafShadows;
      if (nextDetail === leafDetail) return;
      leafDetail = nextDetail;
      if (Number.isFinite(posedRotation)) writeLeaves(posedRotation);
    },
    dispose() {
      wood.geometry.dispose();
      if (bladeAge) leafGeometry.dispose();
      leaves.dispose();
      fruit.dispose();
    },
  };

  return model;
}
