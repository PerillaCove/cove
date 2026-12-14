// @vitest-environment node
import { expect, it, vi } from "vitest";
import { Mesh, InstancedMesh } from "three";
import { DURIAN_DEFINITION } from "./durian";
import { BANANA_DEFINITION } from "./banana";
import { leafMaterial } from "./materials";
import { createLeafCardGeometry } from "./treeGeometry";
import { createSpeciesTree } from "./speciesSpecs";

it("authors banana blade width and droop without replacing its seeded notches", () => {
  const shape = BANANA_DEFINITION.appearance.leafShape;
  if (shape.kind !== "banana") throw new Error("Expected banana blade");
  const original = createLeafCardGeometry(shape);
  const changed = createLeafCardGeometry({ ...shape, width: 0.4, droop: 0.5 });
  expect(changed).not.toBe(original);
  expect(changed.index?.array).toEqual(original.index?.array);
  expect(changed.attributes.position.array).not.toEqual(
    original.attributes.position.array,
  );
});

it("shares equal leaf styles while isolating a different creative preset", () => {
  const style = DURIAN_DEFINITION.appearance.leafSurface;
  const original = leafMaterial(style);
  expect(leafMaterial({ ...style })).toBe(original);
  const changed = leafMaterial({ ...style, flutter: 0.3, back: "#ffeeaa" });
  expect(changed).not.toBe(original);
  expect(leafMaterial(style)).toBe(original);
  const shader = {
    uniforms: {},
    vertexShader: "#include <common>",
    fragmentShader: "#include <common>",
  };
  changed.onBeforeCompile(shader as never, {} as never);
  expect(shader.uniforms).toMatchObject({ uFlutter: { value: 0.3 } });
});

it("authors blade curvature without mutating shared geometry", () => {
  const blade = DURIAN_DEFINITION.appearance.leafShape;
  if (blade.kind !== "blade") throw new Error("Expected a blade");
  const original = createLeafCardGeometry(blade);
  const positions = original.attributes.position.array.slice();
  const changed = createLeafCardGeometry({ ...blade, droop: 0.5 });
  expect(changed).not.toBe(original);
  expect(changed.attributes.position.array).not.toEqual(positions);
  expect(original.attributes.position.array).toEqual(positions);
  expect(createLeafCardGeometry({ ...blade })).toBe(original);
});

it("releases private tree resources without invalidating a surviving tree", () => {
  const first = createSpeciesTree("durian", 7);
  const second = createSpeciesTree("durian", 8);
  const firstWood = first.group.children[0] as Mesh;
  const firstLeaves = first.group.children[1] as InstancedMesh;
  const secondLeaves = second.group.children[1] as InstancedMesh;
  expect(firstLeaves.geometry).toBe(secondLeaves.geometry);
  expect(firstLeaves.material).toBe(secondLeaves.material);
  expect(firstLeaves.instanceMatrix.array).not.toBe(
    secondLeaves.instanceMatrix.array,
  );
  const sharedDispose = vi.spyOn(firstLeaves.geometry, "dispose");
  const woodDispose = vi.spyOn(firstWood.geometry, "dispose");
  const instanceDispose = vi.spyOn(firstLeaves, "dispose");
  try {
    first.dispose();
    expect(woodDispose).toHaveBeenCalledOnce();
    expect(instanceDispose).toHaveBeenCalledOnce();
    expect(sharedDispose).not.toHaveBeenCalled();
    second.applyRotation(0.43);
    expect(secondLeaves.count).toBeGreaterThan(0);
  } finally {
    second.dispose();
    vi.restoreAllMocks();
  }
});
