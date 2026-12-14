import { WorldGraphicsContext } from "./worldGraphicsContext";
import { fruitMaterial } from "./species/materials";
import { useReducedMotionPref } from "./motion";
import { smoothstep } from "./species/curves";
import { pearFallPose } from "./biology/pearFall";
import type { CoveSession } from "../integration/simulation";
import { renewalPhase } from "../integration/renewal";
import { createFruitGeometry } from "./species/treeGeometry";
import { PEAR_DEFINITION } from "./species/pear";
import { ELEMENT_COLORS, type Receptions } from "./elementalAppearance";
import { refineVisibleFruit } from "./species/fruitDetail";
import {
  useContext,
  useEffect,
  useMemo,
  useRef,
  type MutableRefObject,
} from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { CoveIntegrationState } from "../integration/simulation";
import {
  flowerStateAt,
  pollinationForCycle,
  type FlowerSlot,
} from "./biology/flowering";
import { terrainHeight } from "./terrain";
import type { FlowerMorphology } from "./species/capabilities";

const MORPHOLOGIES: FlowerMorphology[] = [
  "pear_blossom",
  "trumpet",
  "peanut_bloom",
];

const FLOWER_COLORS: Record<FlowerMorphology, THREE.Color> = {
  pear_blossom: new THREE.Color("#fff4dd"),
  trumpet: new THREE.Color("#b86fcb"),
  peanut_bloom: new THREE.Color("#f5d33d"),
};
const BUD_COLOR = new THREE.Color("#84a548");
const FLOWER_VISUAL_SCALE = 0.32;
const PEAR_VISUAL_SCALE = 0.54;

const flowerMaterial = (color: THREE.Color) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.78 });

const createPearBlossomGeometry = (): THREE.BufferGeometry => {
  const base = new THREE.SphereGeometry(0.5, 8, 6);
  const petals = Array.from({ length: 5 }, (_, index) => {
    const angle = (index / 5) * Math.PI * 2;
    const geometry = base.clone();
    geometry.scale(0.72, 0.3, 0.48);
    geometry.rotateY(angle);
    geometry.translate(Math.cos(angle) * 0.42, 0, Math.sin(angle) * 0.42);
    return geometry;
  });
  base.dispose();
  const merged = mergeGeometries(petals, false)!;
  petals.forEach((petal) => petal.dispose());
  merged.computeVertexNormals();
  return merged;
};

const createTrumpetGeometry = (): THREE.BufferGeometry => {
  const profile = [
    new THREE.Vector2(0.12, 0),
    new THREE.Vector2(0.18, 0.28),
    new THREE.Vector2(0.42, 0.58),
    new THREE.Vector2(0.82, 0.82),
    new THREE.Vector2(0.95, 0.92),
  ];
  const geometry = new THREE.LatheGeometry(profile, 10);
  geometry.rotateX(Math.PI / 2);
  geometry.translate(0, 0, 0.08);
  return geometry;
};

const createPeanutBloomGeometry = (): THREE.BufferGeometry => {
  const base = new THREE.SphereGeometry(0.5, 8, 6);
  const petals = Array.from({ length: 4 }, (_, index) => {
    const angle = (index / 4) * Math.PI * 2;
    const geometry = base.clone();
    geometry.scale(0.62, 0.16, 0.42);
    geometry.rotateY(angle);
    geometry.translate(Math.cos(angle) * 0.32, 0, Math.sin(angle) * 0.32);
    return geometry;
  });
  base.dispose();
  const merged = mergeGeometries(petals, false)!;
  petals.forEach((petal) => petal.dispose());
  merged.computeVertexNormals();
  return merged;
};

const FLOWER_GEOMETRIES: Record<FlowerMorphology, THREE.BufferGeometry> = {
  pear_blossom: createPearBlossomGeometry(),
  trumpet: createTrumpetGeometry(),
  peanut_bloom: createPeanutBloomGeometry(),
};

const FLOWER_MATERIALS = Object.fromEntries(
  MORPHOLOGIES.map((morphology) => [
    morphology,
    flowerMaterial(FLOWER_COLORS[morphology]),
  ]),
) as Record<FlowerMorphology, THREE.MeshStandardMaterial>;

const PEAR_GEOMETRY = createFruitGeometry("pear", 0);
const PEAR_GREEN = new THREE.Color(PEAR_DEFINITION.fruitColors(0).unripe);
const PEAR_RIPE = new THREE.Color(PEAR_DEFINITION.fruitColors(0).ripe);

interface Release {
  landed?: boolean;
  cycle: number;
  time: number;
  size: number;
}
const sessionReleases = new WeakMap<CoveSession, Map<string, Release>>();

interface FloweringGuildProps {
  refineFruit?: boolean;
  onLanding?: (x: number, y: number, z: number, size: number) => void;
  session?: CoveSession;
  receptions?: Receptions;
  slots: readonly FlowerSlot[];
  integration: CoveIntegrationState;
  smoothRotationsRef: MutableRefObject<Record<string, number>>;
}

/** Flowers and fruit share pure slots with pollination and add four draws total. */
export default function FloweringGuild({
  refineFruit = false,
  receptions,
  onLanding,
  session,
  slots,
  integration,
  smoothRotationsRef,
}: FloweringGuildProps) {
  const reduced = useReducedMotionPref();
  const world = useContext(WorldGraphicsContext);
  const pearMaterial = useMemo(
    () =>
      (world?.grove.fruitMaterial ?? fruitMaterial)(
        PEAR_DEFINITION.appearance.fruitSurface,
      ),
    [world],
  );
  const releases = useMemo(() => {
    const retained = session && sessionReleases.get(session);
    if (retained) return retained;
    const events = new Map<string, Release>();
    if (session) sessionReleases.set(session, events);
    return events;
  }, [session]);
  const byMorphology = useMemo(
    () =>
      Object.fromEntries(
        MORPHOLOGIES.map((morphology) => [
          morphology,
          slots
            .filter((slot) => slot.morphology === morphology)
            .map((slot) => ({
              ...slot,
              groundY: terrainHeight(slot.position[0], slot.position[2]),
              slopeX:
                terrainHeight(slot.position[0] - 0.5, slot.position[2]) -
                terrainHeight(slot.position[0] + 0.5, slot.position[2]),
              slopeZ:
                terrainHeight(slot.position[0], slot.position[2] - 0.5) -
                terrainHeight(slot.position[0], slot.position[2] + 0.5),
            })),
        ]),
      ) as Record<
        FlowerMorphology,
        (FlowerSlot & { groundY: number; slopeX: number; slopeZ: number })[]
      >,
    [slots],
  );
  const refs = useRef<Record<FlowerMorphology, THREE.InstancedMesh | null>>({
    pear_blossom: null,
    trumpet: null,
    peanut_bloom: null,
  });
  const fruitRef = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    if (refineFruit && fruitRef.current)
      return refineVisibleFruit(fruitRef.current, () =>
        createFruitGeometry("pear", 0, true),
      );
  }, [refineFruit, byMorphology]);
  const scratch = useMemo(
    () => ({
      dummy: new THREE.Object3D(),
      color: new THREE.Color(),
      pose: { height: 0, travel: 0, tilt: 0 },
    }),
    [],
  );

  useFrame(({ clock }) => {
    const time = session
      ? session.current.round + session.progress
      : clock.elapsedTime;
    const { dummy, color } = scratch;
    for (const morphology of MORPHOLOGIES) {
      const mesh = refs.current[morphology];
      if (!mesh) continue;
      for (const [index, slot] of byMorphology[morphology].entries()) {
        const reading = integration.placements[slot.placementKey];
        if (!reading) continue;
        const state = flowerStateAt(
          slot,
          smoothRotationsRef.current[slot.placementKey] ?? reading.rotations,
          pollinationForCycle(
            slot,
            smoothRotationsRef.current[slot.placementKey] ?? reading.rotations,
            integration.flowers[slot.id],
          ),
        );
        const presence = Math.max(state.flower, state.bud * 0.48);

        const { groundY } = slot;
        dummy.position.set(
          slot.position[0],
          groundY + slot.position[1],
          slot.position[2],
        );
        dummy.rotation.set(...slot.rotation);
        // Only the visited flower dips. Its anchored slot and earned fruit stay put.
        const visit = receptions?.get(slot.id)?.strength ?? 0;
        if (!reduced) dummy.rotation.x += visit * state.flower * 0.82;
        dummy.scale.setScalar(
          slot.scale * FLOWER_VISUAL_SCALE * Math.max(presence, 0.0001),
        );
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
        const budShare = state.bud / Math.max(state.bud + state.flower, 1e-6);
        color.copy(FLOWER_COLORS[morphology]).lerp(BUD_COLOR, budShare * 0.75);
        const receipt = receptions?.get(slot.id)?.strength
          ? receptions.get(slot.id)
          : receptions?.get(slot.placementKey);
        if (receipt)
          color.lerp(ELEMENT_COLORS[receipt.element], receipt.strength);
        mesh.setColorAt(index, color);
      }
      mesh.count = byMorphology[morphology].length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    const fruit = fruitRef.current;
    if (!fruit) return;
    for (const [index, slot] of byMorphology.pear_blossom.entries()) {
      const reading = integration.placements[slot.placementKey];
      if (!reading) continue;
      const rotation =
        smoothRotationsRef.current[slot.placementKey] ?? reading.rotations;
      // Trees enter the clearing with a standing crop. Only flowers already
      // past receptivity at the opening can carry it, and it earns no credit.
      const openingCrop =
        slot.phaseOffset >= 0.72 && rotation + slot.phaseOffset < 1;
      const fill = openingCrop
        ? 1
        : pollinationForCycle(slot, rotation, integration.flowers[slot.id]);
      const state = flowerStateAt(slot, rotation, fill);
      const { groundY } = slot;
      const phase = renewalPhase(rotation, slot.phaseOffset);
      const cycle = Math.floor(rotation + slot.phaseOffset);
      const slope = Math.hypot(slot.slopeX, slot.slopeZ);
      const yaw =
        slope > 0.02 ? Math.atan2(slot.slopeX, slot.slopeZ) : slot.rotation[1];
      const lean = 0.13 + slot.rotation[2] * 0.35;
      let size = slot.scale * PEAR_VISUAL_SCALE * Math.cbrt(state.fruit);
      let release = releases.get(slot.id);
      if (phase >= 0.93 && size > 0 && release?.cycle !== cycle) {
        release = { cycle, time, size };
        releases.set(slot.id, release);
      }
      const age = release ? Math.max(0, time - release.time) : 0;
      const falling = release && (release.cycle === cycle || age < 4);
      if (release && falling)
        size = Math.max(size, release.size * (1 - smoothstep(2.8, 4, age)));
      const pose = pearFallPose(
        falling ? (reduced ? 4 : age) : 0,
        slot.position[1],
        size,
        lean,
        slope,
        scratch.pose,
      );
      dummy.rotation.set(pose.tilt, yaw, 0, "YXZ");
      // Keep the belly over its point of contact as the stem swings up.
      const offset =
        pose.travel + 0.65 * size * (Math.sin(pose.tilt) - Math.sin(lean));
      dummy.position.set(
        slot.position[0] + Math.sin(yaw) * offset,
        groundY + pose.height,
        slot.position[2] + Math.cos(yaw) * offset,
      );
      const maturity = smoothstep(0.62, 0.79, phase);
      // The ovary fills first; the distinctive neck lengthens later.
      dummy.scale.set(
        size * (1 + 0.18 * Math.sin(slot.rotation[1])),
        size * (falling ? 1 : 0.56 + 0.44 * maturity),
        size,
      );
      if (release && falling && !release.landed && pose.tilt !== lean) {
        release.landed = true;
        onLanding?.(
          dummy.position.x,
          terrainHeight(dummy.position.x, dummy.position.z),
          dummy.position.z,
          size,
        );
      }
      dummy.updateMatrix();
      fruit.setMatrixAt(index, dummy.matrix);
      fruit.setColorAt(
        index,
        color
          .copy(PEAR_GREEN)
          .lerp(PEAR_RIPE, falling ? 1 : smoothstep(0.7, 0.92, phase)),
      );
    }
    fruit.count = byMorphology.pear_blossom.length;
    fruit.instanceMatrix.needsUpdate = true;
    if (fruit.instanceColor) fruit.instanceColor.needsUpdate = true;
  });

  const meshRef =
    (morphology: FlowerMorphology) => (mesh: THREE.InstancedMesh | null) => {
      refs.current[morphology] = mesh;
    };

  return (
    <group>
      {MORPHOLOGIES.map((morphology) => (
        <instancedMesh
          receiveShadow
          key={morphology}
          ref={meshRef(morphology)}
          args={[
            FLOWER_GEOMETRIES[morphology],
            FLOWER_MATERIALS[morphology],
            byMorphology[morphology].length,
          ]}
          frustumCulled={false}
          raycast={() => null}
        />
      ))}
      <instancedMesh
        receiveShadow
        ref={fruitRef}
        args={[PEAR_GEOMETRY, pearMaterial, byMorphology.pear_blossom.length]}
        frustumCulled={false}
        raycast={() => null}
      />
    </group>
  );
}
