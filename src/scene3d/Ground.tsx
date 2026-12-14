import { WorldGraphicsContext } from "./worldGraphicsContext";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { visibleDiameter, showDetail } from "./screenDetail";
import { createTerrainSurface } from "./terrainSurface";
import * as THREE from "three";
import { hash01 } from "./sharedAssets";
import {
  createLeafSprayGeometry,
  createGrassBladeGeometry,
  createTerrainGeometry,
} from "./organicGeometry";
import { terrainHeight } from "./terrain";
import { isWater, shoreRockiness } from "./coast";
import { seaBreeze, windClock } from "./breeze";
import { useReducedMotionPref } from "./motion";
import type { ExchangeView } from "./exchangePresentation";
import { createFoliageMaterial } from "./foliageMaterial";
import Garden from "./Garden";
import { gardenCoverAt } from "./gardenModel";
import { rockCoverAt } from "./coastalRockModel";
import { BankUnderstory } from "./BankUnderstory";
import CoastalRocks from "./CoastalRocks";
import type { LandscapeDetail } from "./quality";

/**
 * Wooded coastal ground: vertex-colored terrain, thousands of
 * wind-blown instanced grass blades, scattered flowers, leafy shrub clumps,
 * and a few rocks. Grass wind is a tiny vertex-shader injection driven by a
 * shared time uniform — one draw call for the whole field.
 */

const GRASS_COUNT = 6200;
const SHRUB_COUNT = 85;
const FIELD_RADIUS = 38;

function createGrassMaterial(contacts: THREE.Vector4[]) {
  const grassMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    side: THREE.DoubleSide,
  });
  grassMaterial.onBeforeCompile = (shader, renderer) => {
    shader.uniforms.uWindTime = windClock(renderer);
    shader.uniforms.uContacts = { value: contacts };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
      ${seaBreeze}
      uniform float uWindTime;
      uniform vec4 uContacts[${contacts.length}];`,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec2 anchor = instanceMatrix[3].xz;
        float gust = seaBreeze(anchor, uWindTime - 0.1);
        float rustle = sin(uWindTime * 2.4 + anchor.x + anchor.y);
        vec2 bend = vec2(-0.32, 1.0) * (0.09 * gust + 0.025 * rustle);
        float press = 0.0;
        for (int i = 0; i < ${contacts.length}; i++) {
          vec4 contact = uContacts[i];
          if (contact.w <= 0.0) break;
          vec2 away = (anchor - contact.xy) / contact.z;
          float impact = contact.w * max(0.0, 1.0 - dot(away,away));
          bend += away * impact;
          press = max(press, impact);
        }
        vec3 drift = vec3(bend.x,0.,bend.y) * position.y * position.y;
        transformed.xz += vec2(dot(drift,instanceMatrix[0].xyz), dot(drift,instanceMatrix[2].xyz));
        transformed.y *= 1.0 - 0.63 * press;
      #endif
      `,
      );
  };
  grassMaterial.customProgramCacheKey = () => "scene3d-grass-wind";

  return grassMaterial;
}
const shrubMaterial = createFoliageMaterial({ vertexColors: true });

const GRASS_DARK = new THREE.Color("#39572c");
const GRASS_LIGHT = new THREE.Color("#7a9047");
const GRASS_WARM = new THREE.Color("#a8a65b");

const SHRUB_DARK = new THREE.Color("#2e5e26");
const SHRUB_LIGHT = new THREE.Color("#4d8a33");

/** Deterministic scatter leaves open water, beach and exposed rock clear. */
const scatterPoint = (
  seed: number,
  maxRadius: number,
  shoreMargin: number,
): [number, number] | null => {
  const angle = hash01(seed) * Math.PI * 2;
  const radius = Math.sqrt(hash01(seed + 0.17)) * maxRadius;
  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  if (
    isWater(x, z, shoreMargin) ||
    shoreRockiness(x, z) > 0.65 ||
    rockCoverAt(x, z, 0.2)
  )
    return null;
  return [x, z];
};

// Sample metre-wide patches of actual dry ground. Only a patch with visible grain needs the scan.
const soilPatches: THREE.Vector3[] = [];
for (let x = -FIELD_RADIUS; x <= FIELD_RADIUS; x += 6) {
  for (let z = -FIELD_RADIUS; z <= FIELD_RADIUS; z += 6) {
    if (!isWater(x, z, 1))
      soilPatches.push(new THREE.Vector3(x, terrainHeight(x, z), z));
  }
}

interface GroundProps {
  exchange?: ExchangeView;
  /** Blades drawn; the buffer always holds the full field. */
  grassCount?: number;
  flowerDetail?: number;
  landscapeDetail?: LandscapeDetail;
}

export default function Ground({
  exchange,
  grassCount = GRASS_COUNT,
  flowerDetail = 1,
  landscapeDetail = "full",
}: GroundProps) {
  const world = useContext(WorldGraphicsContext);
  const surface = useMemo(() => {
    const terrain = createTerrainSurface();
    world?.surfaces.refine(terrain.material, false);
    return terrain;
  }, [world]);
  const reduced = useReducedMotionPref();
  const contacts = useMemo(
    () => Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, 0)),
    [],
  );
  const grassMaterial = useMemo(
    () => createGrassMaterial(contacts),
    [contacts],
  );
  useEffect(() => () => grassMaterial.dispose(), [grassMaterial]);
  const rendered = useRef(false);
  const soilDetail = useRef({ near: false, nextCheck: 0 });
  useFrame(({ camera, size, clock }, delta) => {
    // Only recent physical contacts bend the grass. The exchange view owns expiry.
    const hits = exchange?.contacts;
    for (let i = 0; i < contacts.length; i++) {
      const hit = hits?.[hits.length - 1 - i];
      if (reduced || !hit) {
        contacts[i].w = 0;
        break;
      }
      contacts[i].set(
        hit.x,
        hit.z,
        hit.radius + 0.33,
        hit.strength * (1 - hit.age) ** 2,
      );
    }
    const state = soilDetail.current;
    if (rendered.current && clock.elapsedTime >= state.nextCheck) {
      state.nextCheck = clock.elapsedTime + 0.2;
      state.near = soilPatches.some((patch) =>
        showDetail(
          visibleDiameter(camera, patch, 0.5, size.height),
          landscapeDetail === "full" ? 36 : 75,
          state.near,
        ),
      );
      if (state.near) surface.prepare();
    }
    surface.advance(Math.min(delta, 0.05), state.near);
  });
  useEffect(() => () => surface.dispose(), [surface]);
  const terrainGeometry = useMemo(createTerrainGeometry, []);
  const placedGrassRef = useRef(0);
  const bladeGeometry = useMemo(createGrassBladeGeometry, []);
  const shrubGeometry = useMemo(() => createLeafSprayGeometry(31), []);

  const grassRef = useRef<THREE.InstancedMesh>(null);
  const shrubsRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const meshes = [grassRef.current, shrubsRef.current];
    return () => meshes.forEach((mesh) => mesh?.dispose());
  }, []);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    const grass = grassRef.current;
    if (grass) {
      let count = 0;
      for (let i = 0; i < GRASS_COUNT; i += 1) {
        const point = scatterPoint(i * 1.13, FIELD_RADIUS, 2.4);
        if (!point) continue;
        const [x, z] = point;

        dummy.position.set(x, terrainHeight(x, z) - 0.02, z);
        dummy.rotation.set(
          (hash01(i + 0.31) - 0.5) * 0.35,
          hash01(i + 0.57) * Math.PI * 2,
          (hash01(i + 0.79) - 0.5) * 0.45,
        );
        const height =
          (0.35 + hash01(i + 0.91) * 0.55) * (1 - gardenCoverAt(x, z) * 0.85);
        dummy.scale.set(0.9 + hash01(i + 1.7) * 0.8, height, 1);
        dummy.updateMatrix();
        grass.setMatrixAt(count, dummy.matrix);

        color.copy(GRASS_DARK).lerp(GRASS_LIGHT, hash01(i + 2.3));
        if (hash01(i + 3.7) < 0.12) color.lerp(GRASS_WARM, 0.7);
        grass.setColorAt(count, color);
        count += 1;
      }
      placedGrassRef.current = count;
      grass.count = count;
      grass.instanceMatrix.needsUpdate = true;
      if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
    }

    const shrubs = shrubsRef.current;
    if (shrubs) {
      let count = 0;
      for (let i = 0; i < SHRUB_COUNT; i += 1) {
        const point = scatterPoint(i * 2 * 3.77 + 500, FIELD_RADIUS, 3);
        if (!point) continue;
        const [x, z] = point;

        if (gardenCoverAt(x, z) > 0.2) continue;
        const size = 0.35 + hash01(i + 11.3) * 0.6;
        dummy.position.set(x, terrainHeight(x, z) + size * 0.3, z);
        dummy.rotation.set(0, hash01(i + 13.1) * Math.PI * 2, 0);
        dummy.scale.set(size, size * 0.6, size);
        dummy.updateMatrix();
        shrubs.setMatrixAt(count, dummy.matrix);

        color.copy(SHRUB_DARK).lerp(SHRUB_LIGHT, hash01(i + 17.9));
        shrubs.setColorAt(count, color);
        count += 1;
      }
      shrubs.count = count;
      shrubs.instanceMatrix.needsUpdate = true;
      if (shrubs.instanceColor) shrubs.instanceColor.needsUpdate = true;
    }
  }, []);

  // Lower tiers draw fewer of the placed blades; the buffer stays whole.
  useLayoutEffect(() => {
    const grass = grassRef.current;
    if (!grass) return;
    grass.count = Math.min(placedGrassRef.current, grassCount);
  }, [grassCount]);

  return (
    <group dispose={null}>
      <mesh
        geometry={terrainGeometry}
        material={surface.material}
        onAfterRender={() => {
          rendered.current = true;
        }}
        receiveShadow
      />

      {/* Thousands of instances leave every pointer raycast; a click on
          grass hits the terrain beneath and still deselects. */}
      <instancedMesh
        ref={grassRef}
        args={[bladeGeometry, grassMaterial, GRASS_COUNT]}
        frustumCulled={false}
        receiveShadow
        raycast={() => null}
      />
      <Garden detail={flowerDetail} />
      <instancedMesh
        ref={shrubsRef}
        args={[shrubGeometry, shrubMaterial, SHRUB_COUNT]}
        frustumCulled={false}
        receiveShadow
        raycast={() => null}
      />

      <CoastalRocks detail={landscapeDetail} />
      <BankUnderstory />
    </group>
  );
}
