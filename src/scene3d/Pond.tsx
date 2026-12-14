import { ELEMENT_COLORS, type Receptions } from "./elementalAppearance";
import type { ContextType } from "react";
import { WorldGraphicsContext } from "./worldGraphicsContext";
import { useContext, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { SCENE_PLACEMENTS, placementKey } from "./layout";
import {
  createShoreReflection,
  type ReflectionBudget,
} from "./shoreReflection";
import { sunsetGradient, sunsetUniforms } from "./sunset";
import { COVE, innerShorePoint } from "./coast";
import { createCoastalWaterGeometry } from "./organicGeometry";
import type { CoveIntegrationState } from "../integration/simulation";
import { duckPoseAt } from "./species/birdMotion";
import { terrainHeight } from "./terrain";
import { hash01, standardMaterial, unitCone } from "./sharedAssets";
import { seaBreeze, bendStem } from "./breeze";
import { useReducedMotionPref } from "./motion";

/**
 * Cove water: fresnel mix of deep water and warm sky reflection, animated
 * ripple normals, and a sun glint streak — all in one small shader, no
 * env-map fetch.
 */
const DUCKS = SCENE_PLACEMENTS.filter(
  (placement) => placement.species === "muscovy_duck",
);
const createWaterMaterial = (
  sunDirection: THREE.Vector3,
  reflectShore: boolean,
  world: ContextType<typeof WorldGraphicsContext>,
) =>
  new THREE.ShaderMaterial({
    defines: reflectShore ? { SHORE_REFLECTION: 1 } : {},
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uShoreMap: { value: null },
      uShoreProjection: { value: new THREE.Matrix4() },
      uShoreReady: { value: 0 },
      uReception: { value: 0 },
      uElement: { value: ELEMENT_COLORS.water },
      uDucks: {
        value: Array.from(
          { length: Math.max(1, DUCKS.length) },
          () => new THREE.Vector4(),
        ),
      },
      uFeeding: { value: new Float32Array(Math.max(1, DUCKS.length)) },
      uSunDir: { value: sunDirection.clone().normalize() },
      uDeep: { value: new THREE.Color("#164960") },
      uShallow: { value: new THREE.Color("#61ac99") },
      uSky: { value: new THREE.Color("#a9cfd0") },
      ...sunsetUniforms,
      ...world?.skyUniforms,
    },
    vertexShader: /* glsl */ `
      attribute float waterDepth;
      varying float vDepth;
      varying vec3 vWorldPos;
      void main() {
        vDepth = waterDepth;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      #ifdef SHORE_REFLECTION
      uniform sampler2D uShoreMap;
      uniform mat4 uShoreProjection;
      uniform float uShoreReady;
      #endif
      uniform float uTime;
      uniform float uReception;
      uniform vec3 uElement;
      uniform vec4 uDucks[${Math.max(1, DUCKS.length)}];
      uniform float uFeeding[${Math.max(1, DUCKS.length)}];
      uniform vec3 uSunDir;
      ${seaBreeze}
      uniform vec3 uDeep;
      uniform vec3 uShallow;
      uniform vec3 uSky;
      ${sunsetGradient}
      ${world?.capturedSky ?? ""}
      varying float vDepth;
      varying vec3 vWorldPos;

      void main() {
        if (vDepth <= 0.0) discard;
        float viewDistance = length(cameraPosition - vWorldPos);
        float detail = 1.0 - smoothstep(50.0, 180.0, viewDistance);

        // Animated ripple normal from layered moving waves.
        // Long crosswind ripples curve around a slower swell. Warping their
        // phase keeps intersecting wave fronts from forming a square lattice.
        vec2 p = vWorldPos.xz;
        float swell = sin(dot(p, vec2(0.29, 0.17)) - uTime * 0.33);
        vec2 eddy = vec2(sin(p.y * 0.74 - p.x * 0.21), cos(p.x * 0.83 + uTime * 0.21));
        p += eddy * (0.45 + swell * 0.29);
        float crest = cos(dot(p, vec2(1.35, 2.8)) + 1.3 * swell - uTime * 1.15);
        float chop = cos(dot(p, vec2(-2.6, 4.4)) + 2.0 * swell - uTime * 1.7);
        float r1 = (0.34 + 0.14 * eddy.x) * crest - 0.22 * chop + 0.24 * swell;
        float r2 = (0.48 + 0.16 * eddy.y) * crest + 0.30 * chop;
        ${world?.waterRipples ?? "float exposure = 0.0;"}
        vec2 wake = vec2(0.0);
        for (int i = 0; i < ${DUCKS.length}; i++) {
          vec2 offset = vWorldPos.xz - uDucks[i].xy;
          if (dot(offset,offset) > 3.0) continue;
          float distance = length(offset);
          float envelope = smoothstep(0.18, 0.38, distance)
                         * (1.0 - smoothstep(0.4, 1.7, distance));
          vec2 forward = vec2(sin(uDucks[i].z), cos(uDucks[i].z));
          vec2 bill = offset - forward * 0.37;
          float ring = length(bill);
          float ripple = sin(31.0 * ring - 6.5 * uTime) * (1.0 - smoothstep(0.08,0.75,ring));
          wake += bill / max(ring,0.001) * ripple * uFeeding[i];
          float aft = -dot(offset, forward);
          float across = abs(dot(offset, vec2(-forward.y, forward.x)));
          envelope *= smoothstep(-0.15, 0.28, aft) * exp(-4.0 * abs(across - aft * 0.45));
          float wave = sin((aft + across) * 18.0 - uTime * 3.1);
          wake += offset / max(distance, 0.001) * wave * envelope * uDucks[i].w;
        }
        // Shallow wavelets run along the depth contours of the actual bank.
        float wash = sin(vDepth * 24.0 + 1.6 * uTime + swell + eddy.x);
        float strand = (1.0 - smoothstep(0.0,0.44,vDepth)) * (0.5 + 0.5 * wash);
        r2 += strand * 0.25;
        vec3 normal = normalize(vec3((r1 * 0.035 + wake.x * 0.1) * detail, 1.0, (r2 * 0.035 + wake.y * 0.1) * detail));

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), 2.4);

        // Patchy beds of stone and sand break up the depth bands seen from above.
        vec2 bed = vWorldPos.xz;
        float shelf = sin(bed.x * 0.71 + sin(bed.y * 0.92)) * cos(bed.y * 0.55 + sin(bed.x * 1.63));
        float sand = sin(bed.x * 2.5 + shelf * 4.0) * sin(bed.y * 1.7 + 1.5 * shelf);
        float channel = smoothstep(0.16, 3.9, vDepth * (1.32 + 0.25*shelf + 0.09*sand));
        vec3 shallows = mix(uShallow, uDeep, 0.18 + 0.08*shelf + 0.04*sand);
        vec3 color = mix(shallows, uDeep * (0.96 + 0.07*shelf), channel);
        vec3 reflected = reflect(-viewDir, normal);
        vec3 sky = ${world ? "coastalSky" : "sunsetSky"}(reflected, uSunDir);
        vec3 reflection = sky;
        #ifdef SHORE_REFLECTION
        if (uShoreReady > 0.5) {
          vec4 projected = uShoreProjection * vec4(vWorldPos, 1.0);
          vec2 uv = projected.xy / max(projected.w, 0.001) + normal.xz * 0.045;
          vec2 edge = min(uv, 1.0 - uv);
          float coverage = smoothstep(0.0, 0.04, min(edge.x, edge.y)) * (1.0 - smoothstep(45.0, 80.0, viewDistance));
          vec2 blur = normal.xz * (0.014 + 0.15 * exposure);
          vec3 shore = 0.5 * texture2D(uShoreMap, uv).rgb +
            0.25 * (texture2D(uShoreMap, uv + blur).rgb + texture2D(uShoreMap, uv - blur).rgb);
          reflection = mix(reflection, shore, coverage * (0.91 - exposure * 0.18));
        }
        #endif
        color = mix(color, reflection, 0.085 + fresnel * 0.66);
        color = mix(color, uSky, length(wake) * 0.075);

        float wetRim = (1.0 - smoothstep(0.04, 0.24, vDepth));
        color = mix(color, uSky, wetRim * (0.06 + 0.29 * strand * strand));
        color = mix(color, uElement, uReception * (1.0 - smoothstep(0.2, 2.0, vDepth)));

        // The low sun leaves a narrow, broken path down the inlet.
        float acrossSun = reflected.x * uSunDir.z - reflected.z * uSunDir.x;
        float aboveSun = reflected.y - uSunDir.y;
        float path = exp2(-530.0 * acrossSun * acrossSun - 12.0 * aboveSun * aboveSun);
        float facing = smoothstep(0.35, 0.90, dot(reflected.xz, uSunDir.xz));
        float facets = mix(0.68, 0.15 + 0.85 * smoothstep(-0.28, 0.38, r2), detail);
        vec3 glint = mix(uHorizon, uSunGlow, path * facets);
        color += glint * path * facing * facets * (0.2 + 0.74 * detail);

        color = mix(color, distantSea(sky, dot(reflected, uSunDir)), smoothstep(90.0, 260.0, viewDistance));

        // Soft shoreline edge.
        float alpha = mix(0.12 + fresnel * 0.34 + strand * 0.17, 0.98, smoothstep(0.02, 1.42, vDepth));
        gl_FragColor = vec4(color, alpha);
        #include <colorspace_fragment>
      }
    `,
  });

// One instanced draw for every reed; green or dry is per instance.
const REED_MATERIAL = new THREE.MeshStandardMaterial({
  roughness: 0.9,
  flatShading: true,
});
REED_MATERIAL.onBeforeCompile = (shader, renderer) =>
  bendStem(shader, renderer, true);
const REED_GREEN = new THREE.Color("#5f7e35");
const REED_DRY = new THREE.Color("#8d9450");
const LILY = standardMaterial("#3c6e33", { roughness: 0.6 });
const LILY_GEOMETRY = new THREE.CircleGeometry(1, 9, 0.5, Math.PI * 1.8);

const REED_COUNT = 34;
const LILY_COUNT = 6;

interface ReedSpec {
  position: [number, number, number];
  height: number;
  lean: number;
  rotationY: number;
  dry: boolean;
}

const buildReeds = (): ReedSpec[] =>
  Array.from({ length: REED_COUNT }, (_, i) => {
    // Two sheltered pockets leave the beach and seaward entrance open.
    const angle = (i % 2 ? 2.55 : 0.55) + hash01(i + 0.3) * 0.35;
    const [x, z] = innerShorePoint(angle, 0.2 + hash01(i + 7.1) * 0.8);
    return {
      position: [x, terrainHeight(x, z), z],
      height: 0.5 + hash01(i + 13.7) * 0.8,
      lean: (hash01(i + 23.9) - 0.5) * 0.5,
      rotationY: hash01(i + 31.3) * Math.PI * 2,
      dry: hash01(i + 41.7) < 0.35,
    };
  });

const buildLilies = (): {
  position: [number, number, number];
  scale: number;
}[] =>
  Array.from({ length: LILY_COUNT }, (_, i) => {
    const angle = 0.7 + hash01(i + 3.7) * 0.5;
    const [x, z] = innerShorePoint(angle, -0.8 - hash01(i + 5.3) * 0.7);
    return {
      position: [x, COVE.waterLevel + 0.02, z],
      scale: 0.22 + hash01(i + 9.1) * 0.18,
    };
  });

interface PondProps {
  reflectShore?: boolean;
  reflectionBudget?: ReflectionBudget;
  receptions?: Receptions;
  sunDirection: THREE.Vector3;
  integration?: CoveIntegrationState;
}

export default function Pond({
  reflectShore = false,
  reflectionBudget,
  sunDirection,
  integration,
  receptions,
}: PondProps) {
  const world = useContext(WorldGraphicsContext);
  const reduced = useReducedMotionPref();
  const waterGeometry = useMemo(createCoastalWaterGeometry, []);
  const waterMaterial = useMemo(
    () => createWaterMaterial(sunDirection, reflectShore, world),
    [sunDirection, reflectShore, world],
  );
  const water =
    useRef<THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>(null);
  useLayoutEffect(() => {
    if (reflectShore && water.current)
      return createShoreReflection(water.current, reflectionBudget);
  }, [reflectShore, waterMaterial, reflectionBudget]);
  // Water uniforms belong to this view; the shared lily geometry does not.
  useEffect(() => () => waterMaterial.dispose(), [waterMaterial]);
  const reeds = useMemo(buildReeds, []);
  const lilies = useMemo(buildLilies, []);
  const reedMeshRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const mesh = reedMeshRef.current;
    return () => mesh?.dispose();
  }, []);

  // Each reed is a tall cone with a shorter one leaning beside it.
  useLayoutEffect(() => {
    const mesh = reedMeshRef.current;
    if (!mesh) return;
    const clump = new THREE.Object3D();
    const cone = new THREE.Object3D();
    const matrix = new THREE.Matrix4();
    reeds.forEach((reed, i) => {
      clump.position.set(...reed.position);
      clump.rotation.set(0, reed.rotationY, reed.lean);
      clump.updateMatrix();
      const color = reed.dry ? REED_DRY : REED_GREEN;

      cone.position.set(0, reed.height / 2, 0);
      cone.rotation.set(0, 0, 0);
      cone.scale.set(0.045, reed.height, 0.045);
      cone.updateMatrix();
      mesh.setMatrixAt(
        i * 2,
        matrix.multiplyMatrices(clump.matrix, cone.matrix),
      );
      mesh.setColorAt(i * 2, color);

      cone.position.set(0.08, (reed.height * 0.8) / 2, 0.04);
      cone.rotation.set(0, 0, -0.18);
      cone.scale.set(0.04, reed.height * 0.8, 0.04);
      cone.updateMatrix();
      mesh.setMatrixAt(
        i * 2 + 1,
        matrix.multiplyMatrices(clump.matrix, cone.matrix),
      );
      mesh.setColorAt(i * 2 + 1, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [reeds]);

  useFrame(({ clock }) => {
    waterMaterial.uniforms.uReception.value =
      receptions?.get("pond:0")?.strength ?? 0;
    DUCKS.forEach((placement, index) => {
      const pose = duckPoseAt(placement, reduced ? 0 : clock.elapsedTime);
      const active =
        !reduced && integration?.placements[placementKey(placement)];
      waterMaterial.uniforms.uFeeding.value[index] = active ? pose.feeding : 0;
      waterMaterial.uniforms.uDucks.value[index].set(
        pose.x,
        pose.z,
        pose.heading,
        active ? pose.wake : 0,
      );
    });
    if (reduced) return;
    waterMaterial.uniforms.uTime.value = clock.elapsedTime;
  });

  return (
    <group dispose={null}>
      <mesh
        ref={water}
        material={waterMaterial}
        geometry={waterGeometry}
        dispose={null}
        renderOrder={1}
      />

      <instancedMesh
        ref={reedMeshRef}
        args={[unitCone, REED_MATERIAL, REED_COUNT * 2]}
        raycast={() => null}
      />

      {lilies.map((lily, i) => (
        <mesh
          key={i}
          material={LILY}
          geometry={LILY_GEOMETRY}
          rotation={[-Math.PI / 2, 0, hash01(i + 51.3) * Math.PI * 2]}
          position={lily.position}
          scale={lily.scale}
          renderOrder={2}
        />
      ))}
    </group>
  );
}
