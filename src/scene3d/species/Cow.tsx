import {
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useAnimalMesh } from "./animalMesh";
import { terrainHeight } from "../terrain";
import { tintReceptionColor } from "../elementalAppearance";
import { writeExchangeAnchor } from "../exchangePresentation";
import { useReducedMotionPref } from "../motion";
import { createSoilTrail } from "../soilMarks";
import { createForageContact } from "./forageContact";
import { createFootwork } from "./footwork";
import { advanceCowMotion } from "./cowMotion";
import type { CowTint } from "./cowRig";
import { paintCowCoat } from "./cowCoat";
import type { ExchangeView } from "../exchangePresentation";
export interface CowProps {
  exchange?: ExchangeView;
  position: [number, number, number];
  /** Per-cow phase so the cows never move in sync. */
  phase: number;
  seed?: number;
  tint?: CowTint;
  /** Resting cows lie in the grass: no wander, legs tucked. */
  resting?: boolean;
  /** Radius of an adult's slow graze wander around the base position. */
  grazeRadius?: number;
  /** Key into dynamicAnchors so the marker tracks the cow per frame. */
  anchorKey?: string;
  /** Mutable map of live anchor world positions, owned by the viewer. */
  dynamicAnchors?: Map<string, THREE.Vector3>;
}

const FallbackCow = lazy(() => import("./PrimitiveCow"));
export default function Cow(props: CowProps & { refine?: boolean }) {
  const {
    position,
    phase,
    seed = 0,
    resting = false,
    grazeRadius = 6.5,
    tint = "spotted",
    dynamicAnchors,
    anchorKey,
    exchange,
    refine = true,
  } = props;
  const { rig, observe } = useAnimalMesh("cow", refine);
  const root = useRef<THREE.Group>(null);
  const reduced = useReducedMotionPref();

  const state = useRef({
    time: 0,
    stridePhase: 0,
    moveBlend: 0,
    lastX: position[0],
    lastZ: position[2],
    heading: phase,
    strideLength: 1.08,
    initialized: false,
    graze: resting ? 0.05 : 0.06,
  });
  const contact = useMemo(() => createForageContact("cow"), []);
  const feet = useMemo(() => createFootwork("cow"), []);
  const trail = useMemo(
    () =>
      createSoilTrail({
        capacity: 12,
        contactCount: feet.contacts.length,
        bodyRadius: 0.69,
        spacing: 0.32,
        radius: 0.24,
        lifetime: 4,
      }),
    [feet],
  );
  const anchor = useMemo(() => new THREE.Vector3(), []);
  useLayoutEffect(() => {
    if (!rig) return;
    paintCowCoat(rig.material, tint);
  }, [rig, tint]);
  useEffect(() => () => trail.dispose(), [trail]);
  useEffect(
    () => () => {
      if (anchorKey) {
        dynamicAnchors?.delete(anchorKey);
        exchange?.anchors.delete(anchorKey);
      }
    },
    [anchorKey, dynamicAnchors, exchange],
  );

  useFrame(({ camera, size }, delta) => {
    const group = root.current;
    if (!group) return;
    const s = state.current;
    const dt = Math.min(delta, 0.05);
    if (!reduced) s.time += dt;
    if (!resting && !reduced) {
      advanceCowMotion(s, { position, phase, seed, grazeRadius }, dt);
      trail.advance(s.lastX, s.lastZ, dt);
    }
    const x = s.lastX,
      z = s.lastZ,
      y = terrainHeight(x, z);
    trail.shade(x, z, s.heading);
    group.position.set(x, y, z);
    group.rotation.y = s.heading;
    anchor.set(x, y + 1.45, z);
    if (anchorKey) {
      dynamicAnchors?.set(anchorKey, anchor);
      writeExchangeAnchor(exchange, anchorKey, x, y + 0.85, z);
    }
    observe(camera, anchor, 1.25, size.height);
    if (!rig) return;
    feet.advance(x, z, s.heading, dt, terrainHeight);
    let support = 0,
      lift = 0;
    feet.contacts.forEach((foot, index) => {
      trail.contact(index, foot.position, foot.grounded);
      if (!foot.grounded) {
        const swing = Math.sin((Math.PI * foot.elapsed) / foot.duration);
        lift += swing * swing;
        support -= Math.sign(foot.x) * swing * swing;
      }
    });
    const { bones, scene, material } = rig;
    const t = s.time;
    const walk = reduced || resting ? 0 : s.moveBlend;
    const breeze = reduced ? 0 : 1;
    const dy = resting ? -0.57 : -0.07 + 0.009 * walk * lift;
    // Shift the chest toward the supporting hooves while the other foot lifts.
    scene.position.x = THREE.MathUtils.damp(
      scene.position.x,
      0.036 * support * walk,
      9,
      dt,
    );
    scene.rotation.z = THREE.MathUtils.damp(
      scene.rotation.z,
      -0.03 * support * walk,
      8,
      dt,
    );
    const breath = Math.sin(t * 1.63 + phase) * breeze * (1 - walk);
    scene.position.y = dy + 0.004 * breath;
    const yaw = s.heading;
    const groundAt = (lateral: number, forward: number) =>
      terrainHeight(
        x + lateral * Math.cos(yaw) + forward * Math.sin(yaw),
        z - lateral * Math.sin(yaw) + forward * Math.cos(yaw),
      ) - y;
    const tilt = Math.atan2(groundAt(0, -0.65) - groundAt(0, 0.55), 1.2);
    scene.rotation.x = tilt;
    // Named joints share a local lateral axis. Body carries the GLB basis rotation.
    const stride = s.stridePhase * Math.PI * 4;
    bones.neck.rotation.x =
      s.graze * 1.18 + 0.031 * walk * Math.sin(stride - 0.45) + 0.008 * breath;
    const chew = s.graze * breeze * (0.5 + 0.5 * Math.sin(t * 5.6 + phase));
    if (bones.jaw) {
      bones.jaw.rotation.x = 0.073 * chew;
      bones.jaw.rotation.z = 0.023 * chew * Math.cos(t * 5.6 + phase);
    }
    bones.head.rotation.x =
      s.graze * 0.21 + 0.018 * walk * Math.sin(stride - 1.25);
    bones.head.rotation.z =
      0.022 * Math.sin(t * 1.4 + phase) * s.graze * breeze;
    bones.tail.rotation.y =
      (0.06 + 0.34 * Math.max(0, Math.sin(t * 0.43 + phase)) ** 4) *
      Math.sin(t * 2.1 + phase) *
      breeze;
    bones.earL.rotation.y =
      0.09 *
      Math.sin(t * 5 + phase) *
      Math.max(0, Math.sin(t * 0.4)) ** 5 *
      breeze;
    bones.earR.rotation.y =
      -0.08 *
      Math.sin(t * 4 + phase) *
      Math.max(0, Math.cos(t * 0.4)) ** 5 *
      breeze;
    if (!reduced && !resting && exchange)
      contact(bones.head, s.graze, t, exchange.forageContact);
    feet.pose(scene, bones);
    tintReceptionColor(
      material.color.setRGB(1, 1, 1),
      anchorKey ? exchange?.receptions.get(anchorKey) : undefined,
    );
  }, -0.5);
  return (
    <>
      <primitive object={trail.mesh} />
      <group ref={root} position={position}>
        {rig ? (
          <primitive object={rig.scene} dispose={null} />
        ) : (
          <Suspense fallback={null}>
            <FallbackCow
              motion={state.current}
              phase={phase}
              tint={tint}
              resting={resting}
              reception={() =>
                anchorKey ? exchange?.receptions.get(anchorKey) : undefined
              }
            />
          </Suspense>
        )}
      </group>
    </>
  );
}
