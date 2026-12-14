import { WorldGraphicsContext } from "./worldGraphicsContext";
import { useContext, useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { surfaceDetail } from "./species/surfaceDetail";
import SkyDome from "./SkyDome";
import { windClock } from "./breeze";
import { useReducedMotionPref } from "./motion";

// The sunset stays on the water. Light the grove from the same bearing,
// high enough for broken canopy shadows to reach the cacao below.
export const SUN_DIRECTION = new THREE.Vector3(7.6, 0.85, -30).normalize();
export const COASTAL_KEY_POSITION = new THREE.Vector3(7.6, 30, -30);
const SUN_LIGHT_POSITION = SUN_DIRECTION.clone().multiplyScalar(32);

/**
 * Sky, fog and lights shared by the cove scene and the species lab. Also
 * advances the wind clock every vertex-shader flutter reads.
 */
interface SceneLightingProps {
  shadowMapSize?: number;
  refineSurfaces?: boolean;
}

export default function SceneLighting({
  shadowMapSize = 2048,
  refineSurfaces = true,
}: SceneLightingProps) {
  const world = useContext(WorldGraphicsContext);
  const reduced = useReducedMotionPref();
  const sunRef = useRef<THREE.DirectionalLight>(null);

  const previous = useRef(new THREE.Vector3());
  const detail = useRef(0);
  useFrame(({ gl, clock, camera }, delta) => {
    const travel = previous.current.distanceTo(camera.position);
    previous.current.copy(camera.position);
    const settled =
      refineSurfaces && (world || (delta < 0.05 && travel < 2.2 * delta));
    detail.current = THREE.MathUtils.damp(
      detail.current,
      settled ? 1 : 0,
      settled ? 2 : 6,
      Math.min(delta, 0.05),
    );
    (world?.surfaceDetail ?? surfaceDetail).value = detail.current;
    windClock(gl).value = reduced ? 0 : clock.elapsedTime;
    world?.advanceSurfaces(delta);
  });

  // A shadow map is allocated at its first size; changing tiers must drop
  // it so the next frame allocates the new one.
  useEffect(() => {
    const sun = sunRef.current;
    if (!sun) return;
    sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    if (sun.shadow.map) {
      sun.shadow.map.dispose();
      sun.shadow.map = null;
    }
  }, [shadowMapSize]);

  return (
    <>
      <fog
        attach="fog"
        args={world ? ["#aea4b6", 18, 100] : ["#879bb4", 33, 154]}
      />

      <SkyDome sunDirection={SUN_DIRECTION} />

      {/* Keep a cool sky fill in the understory while direct light warms the canopy. */}
      <hemisphereLight
        args={
          world ? ["#c0daff", "#8f7058", 0.88] : ["#d4e2fa", "#767363", 0.79]
        }
      />
      <ambientLight intensity={0.12} color="#e3e6ef" />
      <directionalLight
        ref={sunRef}
        castShadow
        position={world ? COASTAL_KEY_POSITION : SUN_LIGHT_POSITION}
        intensity={world ? 3.2 : 2.85}
        color={world ? "#ffbc90" : "#ffae8e"}
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-camera-left={-36}
        shadow-camera-right={36}
        shadow-camera-top={36}
        shadow-camera-bottom={-36}
        shadow-camera-near={1}
        shadow-camera-far={90}
        shadow-bias={-0.0006}
        shadow-normalBias={0.12}
      />
      {/* Soft fill from the camera side so backlit faces stay readable */}
      <directionalLight
        position={[-14, 12, 26]}
        intensity={world ? 0.35 : 0.24}
        color="#bccfed"
      />
    </>
  );
}
