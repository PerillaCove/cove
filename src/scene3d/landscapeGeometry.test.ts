import { readFile } from "node:fs/promises";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as THREE from "three";
import { expect, it } from "vitest";
import { coastalRockGeometry } from "./coastalRockGeometry";
import { ROCK_FORMS } from "./coastalRockModel";
import { backdropGeometry } from "./backgroundForestGeometry";
import {
  BACKDROP_ARCHETYPES,
  BACKDROP_FORMS,
  backdropCrownRadius,
} from "./backgroundForestModel";

const triangles = (g: THREE.BufferGeometry) =>
  (g.index?.count ?? g.attributes.position.count) / 3;
function validGeometry(g: THREE.BufferGeometry) {
  for (const name of ["position", "normal"]) {
    const attr = g.getAttribute(name);
    expect(Array.from(attr.array).every(Number.isFinite)).toBe(true);
  }
  if (g.index)
    expect(
      g.index.array.every((index) => index < g.attributes.position.count),
    ).toBe(true);
  expect(g.boundingSphere!.radius).toBeGreaterThan(0);
}

it("keeps the exposed shoreline in place when the authored rocks arrive", async () => {
  const file = await readFile("public/cove/shore-stone.glb");
  const { scene } = await new GLTFLoader().parseAsync(
    Uint8Array.from(file).buffer,
    "",
  );
  for (const form of ROCK_FORMS) {
    const opening = coastalRockGeometry(form);
    validGeometry(opening);
    const model = scene.getObjectByName(form) as THREE.Mesh;
    expect(triangles(opening)).toBeLessThan(triangles(model.geometry));
    const stone = new THREE.Mesh(opening);
    const ray = new THREE.Raycaster();
    for (const x of [-0.45, 0, 0.45]) {
      for (const z of [-0.45, 0, 0.45]) {
        ray.set(new THREE.Vector3(x, 2, z), new THREE.Vector3(0, -1, 0));
        const height = (mesh: THREE.Mesh) =>
          ray.intersectObject(mesh)[0].point.y;
        expect(Math.abs(height(stone) - height(model)), form).toBeLessThan(0.1);
      }
    }
  }
});

it.each(BACKDROP_ARCHETYPES)(
  "keeps %s foliage within its placement envelope at both budgets",
  (archetype) => {
    const full = backdropGeometry(archetype, "full"),
      reduced = backdropGeometry(archetype, "reduced");
    expect(full).toBe(backdropGeometry(archetype, "full"));
    expect(triangles(reduced.foliage)).toBeLessThan(triangles(full.foliage));
    expect(triangles(reduced.wood)).toBeLessThan(triangles(full.wood));
    const radius = backdropCrownRadius({
      archetype,
      height: BACKDROP_FORMS[archetype].height,
      crownScale: 1,
    });
    for (const g of [full.wood, full.foliage, reduced.wood, reduced.foliage]) {
      validGeometry(g);
      const points = g.attributes.position;
      let extent = 0;
      for (let i = 0; i < points.count; i++)
        extent = Math.max(extent, Math.hypot(points.getX(i), points.getZ(i)));
      expect(extent).toBeLessThan(radius);
    }
    // Changing surface detail must not thin out the forest.
    expect(full.foliage.attributes.position.count / 12).toBe(
      reduced.foliage.attributes.position.count / 9,
    );
  },
);
