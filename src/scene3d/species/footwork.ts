import { MathUtils, Quaternion, Vector3, type Object3D } from "three";

const cowLegs = [
  { name: "hindL", x: 0.225, z: -0.69, kneeOffset: -0.12, bend: -1 },
  { name: "foreL", x: 0.225, z: 0.5, kneeOffset: 0.015, bend: 1 },
  { name: "hindR", x: -0.225, z: -0.69, kneeOffset: -0.12, bend: -1 },
  { name: "foreR", x: -0.225, z: 0.5, kneeOffset: 0.015, bend: 1 },
] as const;

const henLegs = [
  { name: "thighL", x: 0.1, z: 0, kneeOffset: -0.032, bend: 1 },
  { name: "thighR", x: -0.1, z: 0, kneeOffset: -0.032, bend: 1 },
] as const;

const clampCos = (n: number) => Math.acos(MathUtils.clamp(n, -1, 1));
/** Both rigs use the same Blender bone basis. The hen's middle toe is
 * weighted to its shank, so that toe is the endpoint of its second link. */
export function createFootwork(species: "cow" | "hen") {
  const hen = species === "hen";
  const limbs = hen ? henLegs : cowLegs;
  const hipHeight = hen ? 0.34 : 0.92;
  const contactHeight = hen ? 0.009 : 0.06;
  const toeForward = hen ? 0.139 : 0;
  const upperDrop = hen ? 0.178 : 0.49;
  const lowerDrop = hipHeight - upperDrop - contactHeight;
  const contacts = limbs.map((limb) => ({
    ...limb,
    shinName: hen ? "shank" + limb.name.slice(-1) : limb.name + "Shin",
    upper: Math.hypot(upperDrop, limb.kneeOffset),
    lower: Math.hypot(lowerDrop, toeForward - limb.kneeOffset),
    upperRest: -Math.atan2(limb.kneeOffset, upperDrop),
    lowerRest: -Math.atan2(toeForward - limb.kneeOffset, lowerDrop),
    grounded: true,
    position: new Vector3(),
    from: new Vector3(),
    to: new Vector3(),
    neutral: new Vector3(),
    velocity: new Vector3(),
    elapsed: 0,
    duration: 0.35,
    lift: 0,
  }));
  const target = new Vector3(),
    local = new Vector3(),
    inverseFoot = new Quaternion();
  let initialized = false,
    lastStep = 0,
    previousX = 0,
    previousZ = 0;
  function advance(
    x: number,
    z: number,
    yaw: number,
    dt: number,
    ground: (x: number, z: number) => number,
    scale = 1,
  ) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    // A seek, reduced-motion toggle or resumed view can place the whole rig
    // elsewhere between frames. Start there with a fresh set of contacts.
    if (Math.hypot(x - previousX, z - previousZ) > scale) initialized = false;
    previousX = x;
    previousZ = z;
    let swinging = 0;
    for (const foot of contacts) {
      const forward = foot.z + toeForward;
      target.set(
        x + scale * (foot.x * c + forward * s),
        0,
        z + scale * (forward * c - foot.x * s),
      );
      if (initialized)
        foot.velocity
          .subVectors(target, foot.neutral)
          .multiplyScalar(1 / Math.max(0.001, dt));
      foot.neutral.copy(target);
      if (!initialized) {
        foot.grounded = true;
        foot.velocity.set(0, 0, 0);
        foot.position.copy(target);
        foot.position.y = ground(target.x, target.z) + contactHeight * scale;
      }
      if (!foot.grounded) {
        foot.elapsed += dt;
        const t = Math.min(1, foot.elapsed / foot.duration);
        foot.position.lerpVectors(
          foot.from,
          foot.to,
          MathUtils.smootherstep(t, 0, 1),
        );
        foot.position.y += foot.lift * Math.sin(Math.PI * t) ** 2;
        foot.grounded = t === 1;
        if (!foot.grounded) swinging++;
      }
    }
    initialized = true;
    if (swinging >= (hen ? 1 : 2)) return;
    if (
      !hen &&
      contacts.some(
        (foot) => !foot.grounded && foot.elapsed < foot.duration * 0.68,
      )
    )
      return;
    // Follow the lateral walking sequence. A turn may leave the inside hoof
    // close to neutral, in which case the next displaced hoof takes its turn.
    let chosen = -1;
    for (let i = 1; i <= contacts.length; i++) {
      const index = (lastStep + i) % contacts.length;
      const foot = contacts[index];
      const drift = Math.hypot(
        foot.position.x - foot.neutral.x,
        foot.position.z - foot.neutral.z,
      );
      if (foot.grounded && drift > (hen ? 0.058 : 0.11) * scale) {
        chosen = index;
        break;
      }
    }
    if (chosen < 0) return;
    const foot = contacts[chosen];
    if (
      contacts.some(
        (other) =>
          !other.grounded && (other.x === foot.x || other.z === foot.z),
      )
    )
      return;
    foot.from.copy(foot.position);
    foot.to
      .copy(foot.velocity)
      .multiplyScalar(hen ? 0.13 : 0.51)
      .clampLength(0, (hen ? 0.13 : 0.23) * scale)
      .add(foot.neutral);
    foot.to.y = ground(foot.to.x, foot.to.z) + contactHeight * scale;
    const span = foot.from.distanceTo(foot.to);
    foot.lift = Math.min(
      (hen ? 0.07 : 0.16) * scale,
      (hen ? 0.014 : 0.023) * scale + span * (hen ? 0.24 : 0.17),
    );
    foot.duration = hen
      ? MathUtils.clamp(
          (0.1 * scale) / Math.max(0.01, foot.velocity.length()),
          0.07,
          0.22,
        )
      : MathUtils.clamp(0.42 - foot.velocity.length() * 0.21, 0.22, 0.42);
    foot.elapsed = 0;
    foot.grounded = false;
    lastStep = chosen;
  }
  function pose(scene: Object3D, bones: Record<string, Object3D>) {
    scene.updateWorldMatrix(true, false);
    for (const foot of contacts) {
      scene.worldToLocal(local.copy(foot.position));
      const dx = local.x - foot.x,
        forward = local.z - foot.z,
        down = hipHeight - local.y;
      const vertical = Math.hypot(dx, down);
      const { upper, lower, upperRest, lowerRest } = foot;
      const reach = MathUtils.clamp(
        Math.hypot(vertical, forward),
        Math.abs(upper - lower) + 0.0001,
        upper + lower - 0.0001,
      );
      const upperAngle =
        -Math.atan2(forward, vertical) +
        foot.bend *
          clampCos(
            (reach * reach + upper * upper - lower * lower) /
              (2 * reach * upper),
          );
      const kneeAngle =
        -foot.bend *
        (Math.PI -
          clampCos(
            (upper * upper + lower * lower - reach * reach) /
              (2 * upper * lower),
          ));
      const hip = bones[foot.name],
        shin = bones[foot.shinName];
      hip.rotation.set(upperAngle - upperRest, -Math.atan2(dx, down), 0, "YXZ");
      shin.rotation.x = kneeAngle + upperRest - lowerRest;
      // Keep the soles level with the bank as the hock flexes above them.
      if (!hen)
        bones[foot.name + "Hoof"].quaternion.copy(
          inverseFoot.copy(hip.quaternion).multiply(shin.quaternion).invert(),
        );
    }
  }
  return { contacts, advance, pose };
}
