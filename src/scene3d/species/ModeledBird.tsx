import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { createForageContact } from "./forageContact";
import { createFootwork } from "./footwork";
import { terrainHeight } from "../terrain";
import { useAnimalMesh } from "./animalMesh";
import type { BirdPose } from "./BirdFlock";
import { tintReceptionColor, type Reception } from "../elementalAppearance";

const neckAngle = 2.15,
  billAngle = neckAngle + 0.11;
const reach =
  0.2 +
  0.28 * Math.sin(neckAngle) +
  0.13 * Math.cos(neckAngle) +
  0.044 * Math.sin(billAngle) +
  0.202 * Math.cos(billAngle);
const billHeight =
  0.5 +
  0.28 * Math.cos(neckAngle) -
  0.13 * Math.sin(neckAngle) +
  0.044 * Math.cos(billAngle) -
  0.202 * Math.sin(billAngle);

export function ModeledBird({
  species,
  seed,
  pose,
  refine,
  reception,
  onForage,
  reduced,
}: {
  species: "hen" | "duck";
  seed: number;
  pose: BirdPose;
  refine: boolean;
  reception: () => Reception | undefined;
  onForage?: import("../exchangePresentation").ExchangeView["forageContact"];
  reduced: boolean;
}) {
  const { rig, observe } = useAnimalMesh(species, refine);
  const root = useRef<THREE.Group>(null);
  const feet = useMemo(
    () => (species === "hen" ? createFootwork("hen") : undefined),
    [species],
  );
  const contact = useMemo(() => createForageContact("hen"), []);
  const location = useMemo(() => new THREE.Vector3(), []);
  const plumage = useMemo(
    () => new THREE.Color(seed % 3 === 0 ? "#ffe9b9" : "#edd5ac"),
    [seed],
  );
  useLayoutEffect(() => {
    pose.modeled = !!rig;
    return () => {
      pose.modeled = false;
    };
  }, [pose, rig]);
  useFrame(({ clock, camera, size }, delta) => {
    if (!root.current) return;
    root.current.visible = pose.visible;
    if (!pose.visible) return;
    root.current.matrix.copy(pose.matrix);
    root.current.matrixWorldNeedsUpdate = true;
    observe(
      camera,
      location.setFromMatrixPosition(pose.matrix),
      0.34,
      size.height,
    );
    if (!rig) return;
    const phase = reduced ? 0 : pose.stride * Math.PI * 2;
    const walk = reduced ? 0 : pose.speed;
    if (!feet) {
      rig.bones.paddleL.rotation.x = 0.9 * pose.paddle;
      rig.bones.paddleR.rotation.x = -0.9 * pose.paddle;
      rig.bones.neck.rotation.x = 1.18 * pose.feeding + 0.045 * pose.paddle;
      tintReceptionColor(rig.material.color.setScalar(1), reception());
      return;
    }
    const t = reduced ? 0 : clock.elapsedTime + seed;
    // A short downstroke and a longer recovery between foraging steps.
    const beat = (t * 0.67) % 1;
    const peck = reduced
      ? 0
      : (1 - walk) *
        (beat < 0.23
          ? THREE.MathUtils.smoothstep(beat, 0, 0.23)
          : 1 - THREE.MathUtils.smoothstep(beat, 0.23, 0.86));
    const scale = root.current.matrix.getMaxScaleOnAxis();
    const headHold = Math.sin(phase) * walk;
    rig.bones.neck.rotation.x = neckAngle * peck - 0.14 * headHold;

    rig.bones.head.rotation.x =
      (billAngle - neckAngle) * peck + 0.14 * headHold;
    rig.bones.tail.rotation.x = -0.13 * peck + 0.04 * Math.sin(phase) * walk;
    // At full reach, solve the crouch from the authored bill tip and the
    // terrain at that point. The supporting toe stays planted through the dip.
    const ground = terrainHeight(
      location.x + scale * reach * Math.sin(pose.heading),
      location.z + scale * reach * Math.cos(pose.heading),
    );
    rig.scene.position.y = THREE.MathUtils.lerp(
      -0.035,
      (ground - location.y) / scale - billHeight,
      peck,
    );
    if (!reduced && onForage)
      contact(rig.bones.head, peck, clock.elapsedTime, onForage);
    feet.advance(
      location.x,
      location.z,
      pose.heading,
      Math.min(delta, 0.05),
      terrainHeight,
      scale,
    );
    feet.pose(rig.scene, rig.bones);
    tintReceptionColor(rig.material.color.copy(plumage), reception());
  }, -0.4);
  return (
    <group ref={root} matrixAutoUpdate={false}>
      {rig && <primitive object={rig.scene} dispose={null} />}
    </group>
  );
}
