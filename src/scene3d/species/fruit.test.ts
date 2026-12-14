import { describe, expect, it } from "vitest";
import { DURIAN_FRUIT, buildDurianSkeleton } from "./durian";
import { CACAO_FRUIT, buildCacaoSkeleton } from "./cacao";
import { JACKFRUIT_FRUIT, buildJackfruitSkeleton } from "./jackfruit";
import { axisPoint, evaluateSkeleton } from "./skeleton";
import { dot, sub } from "./vec";
import { woodTaper } from "./wood";
import {
  fruitAttachment,
  buildFruitSlots,
  fruitStateAt,
  type FruitStage,
} from "./fruit";
import { makeRng } from "./rng";
describe("fruit renewal", () => {
  it("keeps seeded fruit attached to their species' permitted hosts", () => {
    for (const [skeleton, params] of [
      [buildDurianSkeleton(3), DURIAN_FRUIT],
      [buildCacaoSkeleton(3), CACAO_FRUIT],
      [buildJackfruitSkeleton(3), JACKFRUIT_FRUIT],
    ] as const) {
      const slots = buildFruitSlots(skeleton, params, makeRng(3));
      expect(slots).toHaveLength(params.slots);
      expect(buildFruitSlots(skeleton, params, makeRng(3))).toEqual(slots);
      for (const slot of slots) {
        const host = skeleton.axes[slot.axisId];
        expect(params.hostKinds).toContain(host.kind);
        expect(slot.atMetres).toBeLessThanOrEqual(host.maxLength);
        expect(host.storey).toBeLessThanOrEqual(params.hostMaxStorey);
      }
    }
  });
  it("develops, ripens, drops, and returns within one earned rotation", () => {
    const skeleton = buildDurianSkeleton(3);
    const slot = buildFruitSlots(skeleton, DURIAN_FRUIT, makeRng(3))[0];
    const seen: FruitStage[] = [];
    for (let step = 0; step < 100; step++) {
      const rotations = 1 - slot.stagger + step / 100;
      const state = fruitStateAt(skeleton, slot, rotations, DURIAN_FRUIT);
      if (seen[seen.length - 1] !== state.stage) seen.push(state.stage);
      expect(state.size).toBeGreaterThanOrEqual(0);
      expect(state.size).toBeLessThanOrEqual(1);
      const repeated = fruitStateAt(
        skeleton,
        slot,
        rotations + 1000,
        DURIAN_FRUIT,
      );
      expect(repeated.size).toBeCloseTo(state.size, 8);
    }
    expect(seen).toEqual(["none", "growing", "ripe", "dropping", "fallen"]);
  });
  it("renews cacao pods in place and holds a phase without new rotation", () => {
    const skeleton = buildCacaoSkeleton(3);
    const slot = buildFruitSlots(skeleton, CACAO_FRUIT, makeRng(3))[0];
    const aged = fruitStateAt(
      skeleton,
      slot,
      1 - slot.stagger + 0.98,
      CACAO_FRUIT,
    );
    expect(aged.stage).toBe("drying");
    expect(aged.size).toBeGreaterThan(0.8);
    for (let step = 0; step < 100; step++) {
      const rotation = step / 100;
      const state = fruitStateAt(skeleton, slot, rotation, CACAO_FRUIT);
      expect(["none", "growing", "ripe", "drying"]).toContain(state.stage);
      expect(fruitStateAt(skeleton, slot, rotation, CACAO_FRUIT)).toEqual(
        state,
      );
    }
  });
});

it("anchors trunk pods on the bark at their assigned height", () => {
  const tree = buildCacaoSkeleton(3);
  const poses = evaluateSkeleton(tree);
  const slot = buildFruitSlots(tree, CACAO_FRUIT, makeRng(3)).find(
    (s) => tree.axes[s.axisId].kind === "chupon",
  )!;
  const axis = tree.axes[slot.axisId],
    pose = poses[axis.id];
  const { position, tangent } = axisPoint(axis, pose, slot.atMetres);
  const radial = sub(
    fruitAttachment(axis, pose, slot, CACAO_FRUIT).anchor,
    position,
  );
  expect(dot(radial, tangent)).toBeCloseTo(0);
  expect(Math.hypot(...radial)).toBeCloseTo(
    pose.radius * woodTaper(axis.kind, slot.atMetres / pose.length),
  );
});
