import { buildReturnSites } from "../../integration/return-sites";
import { SCENE_PLACEMENTS } from "../layout";
// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { buildBananaSkeleton } from "./banana";
import { evaluateSkeleton } from "./skeleton";
import { advanceWood, createWoodGeometry, updateWood } from "./treeGeometry";
import { createSpeciesTree } from "./speciesSpecs";
import type { InstancedMesh } from "three";
import { buildFruitSlots } from "./fruit";
import { DURIAN_FRUIT } from "./durian";
import { createDurianCrop } from "./durianLanding";
import { makeRng } from "./rng";
import { RENEWAL } from "../../integration/renewal";
import { TREE_DEFINITIONS } from "./treePresets";
import { buildTreeOrgans } from "./treeOrgans";

it("returns fruit to the placed terrain", () => {
  const flat = createSpeciesTree("durian", 3);
  const raised = createSpeciesTree("durian", 3, () => 0.6);
  const slot = buildFruitSlots(
    flat.skeleton,
    DURIAN_FRUIT,
    makeRng(3).fork(2),
  )[0];
  const rotation = 1 - slot.stagger + RENEWAL.returned + 0.01;
  flat.applyRotation(rotation);
  raised.applyRotation(rotation);
  const fruit = (model: typeof flat) =>
    model.group.children[2] as InstancedMesh;
  expect(
    fruit(raised).instanceMatrix.array[13] -
      fruit(flat).instanceMatrix.array[13],
  ).toBeCloseTo(0.6);
  flat.dispose();
  raised.dispose();
});

it("finishes a released durian's fall and signals its first contact even if growth pauses", () => {
  const model = createSpeciesTree("durian", 3);
  try {
    const slot = buildFruitSlots(
      model.skeleton,
      DURIAN_FRUIT,
      makeRng(3).fork(2),
    )[0];
    const release = 1 + RENEWAL.returning - slot.stagger;
    model.applyRotation(release - 0.0001);
    const contact = vi.fn();
    model.onLanding = contact;
    model.tick(1 / 60, false, release + 0.0001);
    const hangingY = model.fruit.instanceMatrix.array[13];
    for (let frame = 0; frame < 240; frame++)
      model.tick(1 / 60, false, release + 0.0001);
    expect(model.fruit.instanceMatrix.array[13]).toBeLessThan(hangingY - 0.1);
    const firstSlotSize = DURIAN_FRUIT.size * slot.sizeJitter;
    expect(
      contact.mock.calls.filter((call) => call[2] === firstSlotSize),
    ).toHaveLength(1);
  } finally {
    model.dispose();
  }
});

it("retains a durian release across a change of view without replaying its impact", () => {
  const crop = createDurianCrop();
  const open = () => createSpeciesTree("durian", 3, undefined, crop);
  let tree = open();
  const docked = tree;
  try {
    const slot = buildFruitSlots(
      tree.skeleton,
      DURIAN_FRUIT,
      makeRng(3).fork(2),
    )[0];
    const rotation = 1 + RENEWAL.returning - slot.stagger + 0.0001;
    const impacts: number[] = [];
    const observe = () => {
      tree.onLanding = (_x, _z, size) => impacts.push(size);
    };
    observe();
    tree.applyRotation(rotation - 0.0002);
    for (const frames of [20, 150]) {
      for (let frame = 0; frame < frames; frame++)
        tree.tick(1 / 60, false, rotation);
      const height = tree.fruit.instanceMatrix.array[13];
      if (tree === docked) {
        tree = open();
        observe();
        tree.applyRotation(rotation);
      } else {
        tree.dispose();
        tree = docked;
        tree.tick(1 / 60, false, rotation);
      }
      expect(tree.fruit.instanceMatrix.array[13]).toBeCloseTo(height, 5);
    }
    expect(
      impacts.filter((size) => size === DURIAN_FRUIT.size * slot.sizeJitter),
    ).toHaveLength(1);
  } finally {
    tree.dispose();
  }
});

describe("queued wood geometry", () => {
  it("keeps the displayed pose when a new growth target arrives", () => {
    const skeleton = buildBananaSkeleton(3);
    const wood = createWoodGeometry(skeleton);
    updateWood(wood, skeleton, evaluateSkeleton(skeleton, 4));
    const displayed = wood.positions.slice();
    updateWood(wood, skeleton, evaluateSkeleton(skeleton, 4.1), true);
    expect(
      wood.positions.every((value, index) => value === displayed[index]),
    ).toBe(true);
    const positions = wood.positions;
    for (let frame = 0; frame < 60; frame += 1) advanceWood(wood, 1 / 60);
    expect(wood.positions).toBe(positions);
    expect(
      wood.positions.every(
        (value, index) => value === wood.targetPositions[index],
      ),
    ).toBe(true);
    const settled = wood.positions.slice();
    advanceWood(wood, 100);
    expect(
      wood.positions.every((value, index) => value === settled[index]),
    ).toBe(true);
    wood.geometry.dispose();
  });
});

it("places falling fruit at the same local rotation regardless of frame history", () => {
  const played = createSpeciesTree("durian", 3);
  const scrubbed = createSpeciesTree("durian", 3);
  played.applyRotation(0.84);
  played.tick(0.1, false);
  scrubbed.applyRotation(0.84);
  const playedFruit = played.group.children[2] as InstancedMesh;
  const scrubbedFruit = scrubbed.group.children[2] as InstancedMesh;
  expect(playedFruit.count).toBeGreaterThan(0);
  const actual = playedFruit.instanceMatrix.array;
  const expected = scrubbedFruit.instanceMatrix.array;
  expect(
    Array.from(actual).every(
      (value, index) => Math.abs(value - expected[index]) < 1e-6,
    ),
  ).toBe(true);
  played.dispose();
  scrubbed.dispose();
});

it("keeps shared jackfruit shapes independent of construction order", async () => {
  vi.resetModules();
  const first = await import("./treeGeometry");
  const forward = first.createFruitGeometry("jackfruit", 37);
  expect(first.createFruitGeometry("jackfruit", 73)).toBe(forward);
  const expected = forward.attributes.position.array.slice();
  vi.resetModules();
  const second = await import("./treeGeometry");
  const reversed = second.createFruitGeometry("jackfruit", 73);
  expect(second.createFruitGeometry("jackfruit", 37)).toBe(reversed);
  expect(reversed.attributes.position.array).toEqual(expected);
  const variants = new Set(
    Array.from({ length: 60 }, (_, seed) =>
      second.createFruitGeometry("jackfruit", seed),
    ),
  );
  expect(variants.size).toBe(3);
});

it.each(["durian", "cacao", "banana", "jackfruit"] as const)(
  "%s renewal follows the displayed rotation, regardless of queued readings",
  (species) => {
    const live = createSpeciesTree(species, 3);
    const direct = createSpeciesTree(species, 3);
    live.applyRotation(0.4);
    live.tick(1 / 60, false, 0.43);
    // A deferred React reading must not rewind the newer frame pose.
    live.applyRotation(0.41, true);
    direct.applyRotation(0.43);
    for (const index of [1, 2]) {
      const actual = live.group.children[index] as InstancedMesh;
      const expected = direct.group.children[index] as InstancedMesh;
      expect(actual.count).toBe(expected.count);
      expect(
        actual.instanceMatrix.array.every(
          (value, i) => value === expected.instanceMatrix.array[i],
        ),
      ).toBe(true);
    }
    live.dispose();
    direct.dispose();
  },
);

it.each(["durian", "cacao", "banana", "jackfruit"] as const)(
  "%s reuses organ instances across renewal and complete rotations",
  (species) => {
    const model = createSpeciesTree(species, 3);
    model.applyRotation(0);
    const organs = [1, 2].map(
      (index) => model.group.children[index] as InstancedMesh,
    );
    const original = organs.map((mesh) => ({
      count: mesh.count,
      buffer: mesh.instanceMatrix.array,
    }));
    try {
      for (const rotation of [RENEWAL.developed, RENEWAL.returned, 1, 2]) {
        model.tick(1 / 60, false, rotation);
        organs.forEach((mesh, index) => {
          expect(model.group.children[index + 1]).toBe(mesh);
          expect(mesh.count).toBe(original[index].count);
          expect(mesh.instanceMatrix.array).toBe(original[index].buffer);
        });
      }
    } finally {
      model.dispose();
    }
  },
);

it("places the material account exactly under its falling fruit", () => {
  const placement = SCENE_PLACEMENTS.find((p) => p.species === "durian")!;
  const model = createSpeciesTree("durian", placement.seed);
  const slot = buildFruitSlots(
    model.skeleton,
    DURIAN_FRUIT,
    makeRng(placement.seed).fork(2),
  )[0];
  model.applyRotation(1 - slot.stagger + RENEWAL.returned + 0.01);
  const fruit = model.group.children[2] as InstancedMesh;
  const site = buildReturnSites([placement], []).find(
    (s) => s.kind === "fruit",
  )!;
  expect(site.position[0]).toBeCloseTo(
    placement.position[0] +
      fruit.instanceMatrix.array[12] * (placement.scale ?? 1),
    5,
  );
  expect(site.position[2]).toBeCloseTo(
    placement.position[2] +
      fruit.instanceMatrix.array[14] * (placement.scale ?? 1),
    5,
  );
  model.dispose();
});

it("places every banana bunch's return under its mature rendered fruit", () => {
  for (const placement of SCENE_PLACEMENTS.filter(
    (p) => p.species === "banana",
  )) {
    const model = createSpeciesTree("banana", placement.seed);
    try {
      const definition = TREE_DEFINITIONS.banana;
      const organs = buildTreeOrgans(
        model.skeleton,
        definition.leaves,
        definition.fruit,
      );
      const sites = buildReturnSites([placement], []).filter(
        (site) => site.kind === "fruit",
      );
      expect(sites).toHaveLength(organs.fruit.length);
      for (const [index, slot] of organs.fruit.entries()) {
        const axis = model.skeleton.axes[slot.axisId];
        const renewal = axis.renewal!;
        model.applyRotation(
          renewal.emergence + RENEWAL.developed - renewal.offset,
        );
        const fruit = model.group.children[2] as InstancedMesh;
        const matrix = fruit.instanceMatrix.array;
        // A hidden zero-size slot cannot stand in for the mature organ.
        expect(
          Math.hypot(
            matrix[index * 16],
            matrix[index * 16 + 1],
            matrix[index * 16 + 2],
          ),
        ).toBeGreaterThan(0);
        for (const coordinate of [0, 2] as const) {
          expect(sites[index].position[coordinate]).toBeCloseTo(
            placement.position[coordinate] +
              matrix[index * 16 + 12 + coordinate] * (placement.scale ?? 1),
            5,
          );
        }
      }
    } finally {
      model.dispose();
    }
  }
});
