import { expect, it } from "vitest";
import { DURIAN, buildDurianSkeleton } from "./durian";
import { JACKFRUIT, buildJackfruitSkeleton } from "./jackfruit";
import { CACAO, buildCacaoSkeleton } from "./cacao";
import { BANANA, buildBananaSkeleton } from "./banana";
import { evaluateSkeleton } from "./skeleton";

it("authors durian branch curvature without changing branch identity", () => {
  const original = buildDurianSkeleton(7);
  const changed = buildDurianSkeleton(7, { ...DURIAN, branchSagPerMetre: 0.2 });
  expect(changed.axes.map((axis) => [axis.id, axis.parent, axis.kind])).toEqual(
    original.axes.map((axis) => [axis.id, axis.parent, axis.kind]),
  );
  expect(
    changed.axes
      .filter((axis) => axis.kind === "tier")
      .every((axis) => axis.sagPerMetre > original.axes[axis.id].sagPerMetre),
  ).toBe(true);
  expect(buildDurianSkeleton(7)).toEqual(original);
});

it("derives jackfruit limb count from its authored levels", () => {
  const tree = buildJackfruitSkeleton(7, { ...JACKFRUIT, limbLevels: 8 });
  expect(tree.axes.filter((axis) => axis.kind === "limb")).toHaveLength(16);
  for (const axis of tree.axes) expect(axis.parent).toBeLessThan(axis.id);
});

it("keeps cacao fans while authoring their spread", () => {
  const original = buildCacaoSkeleton(7);
  const changed = buildCacaoSkeleton(7, { ...CACAO, fanMaxLength: [3, 4] });
  expect(
    changed.axes
      .filter((axis) => axis.kind === "fan" && axis.storey === 0)
      .every((axis) => axis.maxLength >= 3),
  ).toBe(true);
  expect(changed.axes.map((axis) => axis.kind)).toEqual(
    original.axes.map((axis) => axis.kind),
  );
});

it("authors banana stem height without changing its renewal rhythm", () => {
  const tree = buildBananaSkeleton(7, { ...BANANA, stemHeight: [4, 5] });
  const original = buildBananaSkeleton(7);
  expect(tree.height).toBe(5);
  expect(tree.axes.map((axis) => axis.renewal)).toEqual(
    original.axes.map((axis) => axis.renewal),
  );
  expect(
    evaluateSkeleton(tree, 0.4).every((pose) => Number.isFinite(pose.length)),
  ).toBe(true);
});
