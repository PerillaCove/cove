import { readFile } from "node:fs/promises";
import { Group, Vector3, type SkinnedMesh } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { expect, it } from "vitest";
import { createFootwork } from "./footwork";

it.each(["cow", "hen"] as const)(
  "keeps the posed %s contact on the bank through a turn",
  async (species) => {
    const data = await readFile(`public/cove/${species}-detail.glb`);
    const { scene } = await new GLTFLoader().parseAsync(
      Uint8Array.from(data).buffer,
      "",
    );
    const skin = scene.getObjectByProperty(
      "type",
      "SkinnedMesh",
    ) as SkinnedMesh;
    const bones = Object.fromEntries(
      skin.skeleton.bones.map((b) => [b.name, b]),
    );
    const feet = createFootwork(species);
    const root = new Group();
    root.add(scene);
    const hen = species === "hen",
      scale = hen ? 0.55 : 1;
    root.scale.setScalar(scale);
    scene.position.y = hen ? -0.035 : -0.07;
    const ground = (x: number, z: number) => 0.028 * x + 0.047 * z;
    const contact = new Vector3();
    let maxError = 0,
      steps = 0;
    for (let i = 0; i < 420; i++) {
      const z = Math.min(i, 300) * 0.002,
        yaw = 0.25 * Math.sin(i / 85);
      root.position.set(0, ground(0, z), z);
      root.rotation.y = yaw;
      feet.advance(0, z, yaw, 1 / 60, ground, scale);
      feet.pose(scene, bones);
      for (const foot of feet.contacts) {
        if (!foot.grounded) {
          steps++;
          continue;
        }
        if (hen) {
          // Authored tip of the long toe relative to the shank pivot, in GLB axes.
          bones["shank" + foot.name.slice(-1)].localToWorld(
            contact.set(0, -0.171, -0.153),
          );
        } else bones[foot.name + "Hoof"].getWorldPosition(contact);
        maxError = Math.max(maxError, contact.distanceTo(foot.position));
      }
    }
    expect(steps).toBeGreaterThan(0);
    expect(maxError).toBeLessThan(0.005);
  },
);
